const {
    applyPokemonTypeSystem,
    getActivePokemonTypes,
    getJohtoStarterEvolutionReplacement,
    getPokemonMoveType,
    getPokemonSkinTypeOverride,
    getPokemonTypeEffectiveness,
} = require('./pokemonTypeSystem');
const { resolveDittoTransformationFacePicture } = require('./pokemonDittoTransformationFaces');
const { queuedSkills, resolveCastEffects, recordCommittedCast, resolveReactiveDefense, buildSkillReplacementMap, resolveCatalogSkill, absorbDamage, applyResolvedDamage, applyResolvedHealing, selectSkillTargets,
    tickCooldown, commitCastCooldown, skillClassIsBlocked, skillInterruptionRules, skillMatchesReflectRule, resolveCastRecipients, selectReflectedTarget } = require('./scripts/battle-resolution');
const { refundReservedChakra } = require('./scripts/battle-chakra');
const arenaClassRules = require('./scripts/arena-class-rules');
const defaultCharacters = applyPokemonTypeSystem(require('./characters.js'), { strict: true });

const defaultBattleRandom = () => Math.random();
const defaultBattleNow = () => Date.now();
let battleRandomProvider = defaultBattleRandom;
let battleNowProvider = defaultBattleNow;
const battleRandom = () => battleRandomProvider();
const battleNow = () => battleNowProvider();
const configureBattleRuntime = ({ random = defaultBattleRandom, now = defaultBattleNow } = {}) => {
    if (typeof random !== 'function' || typeof now !== 'function') {
        throw new TypeError('Battle runtime providers must be functions.');
    }
    battleRandomProvider = random;
    battleNowProvider = now;
};
const resetBattleRuntime = () => configureBattleRuntime();

// Weather: a single match-wide field effect (see characters.js `set_weather`/`clear_weather`
// skill effects). Unlike team-wide statuses, weather is not duplicated per-unit — there is at
// most one active weather regardless of which player summoned it.
const WEATHER_TURNS_PER_ROUND = 2;

const getWeatherViewerPayload = (weather) => {
    if (!weather || typeof weather !== 'object') return null;
    return {
        key: weather.key,
        name: weather.name || weather.key,
        description: weather.description || '',
        sourcePlayer: weather.sourcePlayer || null,
        sourceSlot: Number.isInteger(weather.sourceSlot) ? weather.sourceSlot : null,
        roundsRemaining: Math.max(0, Number(weather.roundsRemaining) || 0),
        totalRounds: Math.max(0, Number(weather.totalRounds) || 0),
    };
};

const setWeather = (match, weatherConfig = {}) => {
    if (!match || !weatherConfig || !weatherConfig.key) return match?.weather || null;
    const current = match.weather || null;
    if (current && current.key === weatherConfig.key && current.blockRefreshIfActive) {
        return current;
    }
    const rounds = Math.max(1, Number(weatherConfig.rounds) || 1);
    const currentTurnNumber = Math.max(0, Number(match.turnNumber) || 0) + 1;
    const next = {
        key: weatherConfig.key,
        name: weatherConfig.name || weatherConfig.key,
        description: weatherConfig.description || '',
        sourcePlayer: weatherConfig.sourcePlayer || null,
        sourceSlot: Number.isInteger(weatherConfig.sourceSlot) ? weatherConfig.sourceSlot : null,
        sourceSkillId: weatherConfig.sourceSkillId || null,
        excludeSkillId: weatherConfig.excludeSkillId || weatherConfig.sourceSkillId || null,
        roundsRemaining: rounds,
        totalRounds: rounds,
        lastDecrementTurnNumber: currentTurnNumber,
        blockRefreshIfActive: Boolean(weatherConfig.blockRefreshIfActive),
        damageTypeModifiers: { ...(weatherConfig.damageTypeModifiers || {}) },
        afflictionDamageBonusFlat: Number(weatherConfig.afflictionDamageBonusFlat) || 0,
        costTypeModifiers: { ...(weatherConfig.costTypeModifiers || {}) },
        evasionBonusByType: { ...(weatherConfig.evasionBonusByType || {}) },
        evasionImmuneTypes: Array.isArray(weatherConfig.evasionImmuneTypes)
            ? [...weatherConfig.evasionImmuneTypes]
            : [],
        periodicNonTypeDamage: weatherConfig.periodicNonTypeDamage
            ? { ...weatherConfig.periodicNonTypeDamage }
            : null,
        transformMoveType: weatherConfig.transformMoveType ? { ...weatherConfig.transformMoveType } : null,
        periodicRandomTargetDamage: weatherConfig.periodicRandomTargetDamage
            ? { ...weatherConfig.periodicRandomTargetDamage }
            : null,
    };
    match.weather = next;
    return next;
};

const clearWeather = (match) => {
    if (!match) return null;
    match.weather = null;
    return null;
};

const weatherDamageTypeBonus = (match, { moveType, sourceSkillId } = {}) => {
    const weather = match?.weather;
    if (!weather || !moveType) return 0;
    if (weather.excludeSkillId && sourceSkillId && weather.excludeSkillId === sourceSkillId) return 0;
    return Number(weather.damageTypeModifiers?.[moveType]) || 0;
};

const weatherAfflictionBonus = (match, { damageKind } = {}) => {
    const weather = match?.weather;
    if (!weather || damageKind !== 'affliction') return 0;
    return Number(weather.afflictionDamageBonusFlat) || 0;
};

const weatherEvasionImmune = (match, { moveType } = {}) => {
    const weather = match?.weather;
    if (!weather || !moveType) return false;
    return Array.isArray(weather.evasionImmuneTypes) && weather.evasionImmuneTypes.includes(moveType);
};

// Lets a weather config read `evasionBonusByType: {Type: percent}` to grant flat evasion to any
// unit whose active Pokemon types include that type, for as long as the weather is active.
const weatherEvasionBonusForActiveTypes = (match, activeTypes = []) => {
    const weather = match?.weather;
    if (!weather || !Array.isArray(activeTypes) || !activeTypes.length) return 0;
    const bonusByType = weather.evasionBonusByType || {};
    return activeTypes.reduce((sum, type) => sum + (Number(bonusByType[type]) || 0), 0);
};

const weatherCostModifierFor = (match, { moveType } = {}) => {
    const weather = match?.weather;
    if (!weather || !moveType) return 0;
    return Number(weather.costTypeModifiers?.[moveType]) || 0;
};

// Lets a weather config read `transformMoveType: {FromType: ToType}` so e.g. Water skills become
// Ice-typed piercing damage during Snowstorm. Returns the input unchanged when no transform applies.
const weatherEffectiveMoveType = (match, moveType) => {
    const transform = match?.weather?.transformMoveType;
    if (!transform || !moveType) return moveType;
    return transform[moveType] || moveType;
};

// Lets a skill effect read `bonusFromWeather: {weatherKey, sourceMustMatch, amount}` to grant a
// conditional bonus only while a matching weather (optionally the actor's own) is active.
const weatherStatusFieldBonus = (match, { effect, sourceUsername, sourceSlot } = {}) => {
    const bonus = effect?.bonusFromWeather;
    if (!bonus || !bonus.weatherKey) return 0;
    const weather = match?.weather;
    if (!weather || weather.key !== bonus.weatherKey) return 0;
    if (
        bonus.sourceMustMatch &&
        (weather.sourcePlayer !== sourceUsername || weather.sourceSlot !== sourceSlot)
    ) {
        return 0;
    }
    return Number(bonus.amount) || 0;
};

// Lets a skill effect read `chanceCertainDuringWeatherKey` to become a guaranteed (100%) chance
// while a matching weather is active.
const isChanceCertainDuringWeather = (match, effect) => {
    const key = effect?.chanceCertainDuringWeatherKey;
    if (!key) return false;
    return Boolean(match?.weather && match.weather.key === key);
};

const DEFAULT_HP = 100;
const chakraTypes = ['taijutsu', 'ninjutsu', 'bloodline', 'genjutsu'];
const PARASITE_ASSET_BASE = 'assets/images/';
const PARASITE_ICONS = {
    negativeDamage: `${PARASITE_ASSET_BASE}parasite-neg-damage.svg`,
    negativeNonAffliction: `${PARASITE_ASSET_BASE}parasite-neg-nonaffliction.svg`,
    negativeAffliction: `${PARASITE_ASSET_BASE}parasite-neg-affliction.svg`,
    negativeComplete: `${PARASITE_ASSET_BASE}parasite-neg-complete.svg`,
    positiveDamage: `${PARASITE_ASSET_BASE}parasite-pos-damage.svg`,
    positiveDefense: `${PARASITE_ASSET_BASE}parasite-pos-defense.svg`,
    positiveRegen: `${PARASITE_ASSET_BASE}parasite-pos-regen.svg`,
    positiveComplete: `${PARASITE_ASSET_BASE}parasite-pos-complete.svg`,
    debuffCooldown: `${PARASITE_ASSET_BASE}parasite-debuff-cooldown.svg`,
    debuffHeal: `${PARASITE_ASSET_BASE}parasite-debuff-heal.svg`,
    debuffDefense: `${PARASITE_ASSET_BASE}parasite-debuff-defense.svg`,
};

const roundCombatAmountUp = (amount) => {
    const numericAmount = Math.max(0, Number(amount) || 0);
    return numericAmount > 0 ? Math.ceil(numericAmount) : 0;
};

const createEmptyChakraCost = () => ({
    taijutsu: 0,
    ninjutsu: 0,
    bloodline: 0,
    genjutsu: 0,
});

const moveRandomChakra = ({ match, fromUsername, toUsername = null, count = 1 }) => {
    if (!match || !fromUsername) return;
    match.chakraPools = match.chakraPools || {};
    const fromPool = match.chakraPools[fromUsername] || createEmptyChakraCost();
    const toPool = toUsername ? (match.chakraPools[toUsername] || createEmptyChakraCost()) : null;
    for (let i = 0; i < Math.max(0, Number(count) || 0); i += 1) {
        const available = chakraTypes.filter((type) => (Number(fromPool[type]) || 0) > 0);
        if (!available.length) break;
        const picked = available[Math.floor(battleRandom() * available.length)];
        fromPool[picked] = Math.max(0, (Number(fromPool[picked]) || 0) - 1);
        if (toPool) toPool[picked] = (Number(toPool[picked]) || 0) + 1;
    }
    match.chakraPools[fromUsername] = fromPool;
    if (toUsername) match.chakraPools[toUsername] = toPool;
};

const ensureUnitStateShape = (unit) => {
    if (!unit || typeof unit !== 'object') return { statuses: [], cooldowns: {}, skillUses: {} };
    if (!unit.state || typeof unit.state !== 'object') {
        unit.state = { statuses: [], cooldowns: {}, skillUses: {} };
    }
    if (!Array.isArray(unit.state.statuses)) {
        unit.state.statuses = [];
    }
    if (!unit.state.cooldowns || typeof unit.state.cooldowns !== 'object') {
        unit.state.cooldowns = {};
    }
    if (!unit.state.skillUses || typeof unit.state.skillUses !== 'object') {
        unit.state.skillUses = {};
    }
    if (!unit.state._cooldownsStartedThisTurn || typeof unit.state._cooldownsStartedThisTurn !== 'object') {
        unit.state._cooldownsStartedThisTurn = {};
    }
    if (typeof unit.state._lastEvadeTurnMarker !== 'string') {
        unit.state._lastEvadeTurnMarker = '';
    }
    if (!unit.state.snapshots || typeof unit.state.snapshots !== 'object') {
        unit.state.snapshots = {};
    }
    if (!Number.isFinite(unit.state._damageDealtThisTurn)) {
        unit.state._damageDealtThisTurn = 0;
    }
    if (!Number.isFinite(unit.state._damageDealtThisTurnTurnCount)) {
        unit.state._damageDealtThisTurnTurnCount = -1;
    }
    if (!Number.isFinite(unit.state._damageTakenThisTurn)) {
        unit.state._damageTakenThisTurn = 0;
    }
    if (!Number.isFinite(unit.state._damageTakenThisTurnTurnCount)) {
        unit.state._damageTakenThisTurnTurnCount = -1;
    }
    return unit.state;
};

const normalizeBattleCharacterId = (character = null) =>
    String(character?.characterId || character?.id || '').trim().toLowerCase();

const getPlayerForBattleUsername = (players = [], username = '') =>
    (Array.isArray(players) ? players : []).find(
        (player) =>
            typeof player?.username === 'string' &&
            player.username.trim().toLowerCase() === String(username || '').trim().toLowerCase()
    ) || null;

const getPlayerEquippedSkinId = (players = [], username = '', characterId = '') => {
    const player = getPlayerForBattleUsername(players, username);
    const profile = player?.profile && typeof player.profile === 'object' ? player.profile : {};
    const pokemonArena =
        profile?.arenas?.pokemon && typeof profile.arenas.pokemon === 'object'
            ? profile.arenas.pokemon
            : profile;
    const skins = pokemonArena?.skins && typeof pokemonArena.skins === 'object' ? pokemonArena.skins : {};
    const equipped =
        skins?.equippedSkinByCharacterId && typeof skins.equippedSkinByCharacterId === 'object'
            ? skins.equippedSkinByCharacterId
            : {};
    const normalizedCharacterId = String(characterId || '').trim().toLowerCase();
    const entry = Object.entries(equipped).find(
        ([key]) => String(key || '').trim().toLowerCase() === normalizedCharacterId
    );
    return typeof entry?.[1] === 'string' ? entry[1].trim().toLowerCase() : '';
};

const getActiveStatusMetadataValue = (actorState, metadataKey) =>
    (Array.isArray(actorState?.statuses) ? actorState.statuses : [])
        .filter((status) => (Number(status?.remainingTurns) || 0) > 0)
        .map((status) => status?.metadata?.[metadataKey])
        .filter((value) => value !== undefined && value !== null && value !== '')
        .pop();

const buildCopiedCharacterMetadata = ({
    players = [],
    characters = defaultCharacters,
    targetUsername = '',
    targetUnit = null,
    copyBaseCharacter = false,
    applyDittoModifiers = false,
    tooltipTextTemplate = '',
} = {}) => {
    if (!targetUnit || !Number.isInteger(targetUnit.rosterIndex) || !Array.isArray(characters)) {
        return {};
    }
    const targetState = ensureUnitStateShape(targetUnit);
    const baseCharacter = characters[targetUnit.rosterIndex] || null;
    const targetCharacter = copyBaseCharacter
        ? baseCharacter
        : resolveEffectiveCharacter({
              characters,
              rosterIndex: targetUnit.rosterIndex,
              actorState: targetState,
          });
    const targetCharacterId = normalizeBattleCharacterId(targetCharacter);
    const activeSkinId = copyBaseCharacter
        ? ''
        : String(getActiveStatusMetadataValue(targetState, 'effectiveSkinId') || '').trim().toLowerCase();
    const effectiveSkinId =
        activeSkinId ||
        getPlayerEquippedSkinId(players, targetUsername, targetCharacterId);
    const targetFaceOverride = copyBaseCharacter
        ? ''
        : String(getActiveStatusMetadataValue(targetState, 'facePictureOverride') || '').trim();
    const targetReplacementMap = copyBaseCharacter ? {} : buildSkillReplacementMap(targetState?.statuses);
    const targetPokemonTypes = copyBaseCharacter
        ? []
        : getActivePokemonTypes({ character: targetCharacter, unit: targetUnit });
    const targetUsesEvolvedSkills =
        !copyBaseCharacter &&
        (Array.isArray(targetState.statuses) ? targetState.statuses : []).some(
            (status) =>
                (Number(status?.remainingTurns) || 0) > 0 &&
                Boolean(status?.metadata?.useEvolvedSkills)
        );
    const copyableStartStatuses =
        applyDittoModifiers
            ? (Array.isArray(targetCharacter?.startStatuses) ? targetCharacter.startStatuses : [])
                  .filter((status) => status && typeof status === 'object')
                  .map((status) => ({
                      statusId: status.statusId || status.id || '',
                      duration: status.duration ?? status.remainingTurns ?? 0,
                      sourceSkillId: status.sourceSkillId || null,
                      metadata:
                          status.metadata && typeof status.metadata === 'object'
                              ? { ...status.metadata }
                              : {},
                  }))
                  .filter((status) => status.statusId)
            : [];
    const copiedStartStatusIds = applyDittoModifiers
        ? (Array.isArray(characters) ? characters : [])
              .flatMap((character) =>
                  (Array.isArray(character?.startStatuses) ? character.startStatuses : [])
                      .map((status) => status?.statusId || status?.id || '')
              )
              .filter(Boolean)
        : [];
    const effectiveStatusIds = copyBaseCharacter
        ? []
        : (Array.isArray(targetState.statuses) ? targetState.statuses : [])
              .filter((status) => (Number(status?.remainingTurns) || 0) > 0 && typeof status?.id === 'string')
              .map((status) => status.id);
    const tooltipText =
        tooltipTextTemplate && typeof targetCharacter?.name === 'string'
            ? tooltipTextTemplate.replace(/\{characterName\}/g, targetCharacter.name.trim())
            : '';
    const copiedFacePicture = applyDittoModifiers
        ? resolveDittoTransformationFacePicture({
              characterId: targetCharacterId,
              effectiveSkinId,
              activeStatusIds: effectiveStatusIds,
              targetFacePicture: targetFaceOverride,
              characterFacePicture: targetCharacter?.facePicture,
          })
        : targetFaceOverride ||
          (typeof targetCharacter?.facePicture === 'string' ? targetCharacter.facePicture.trim() : '');
    return {
        infiniteDuration: true,
        unremovable: true,
        replaceExistingStatusMetadata: true,
        ...(targetCharacterId ? { effectiveCharacterId: targetCharacterId } : {}),
        ...(effectiveSkinId ? { effectiveSkinId } : {}),
        ...(targetPokemonTypes.length ? { pokemonTypeOverride: targetPokemonTypes } : {}),
        ...(effectiveStatusIds.length ? { effectiveStatusIds } : {}),
        ...(copiedFacePicture ? { facePictureOverride: copiedFacePicture } : {}),
        ...(Object.keys(targetReplacementMap).length
            ? { skillReplacements: targetReplacementMap }
            : {}),
        ...(targetUsesEvolvedSkills ? { useEvolvedSkills: true } : {}),
        ...(applyDittoModifiers
            ? {
                  DamageDebuff: 5,
                  overrideAllSkillsToAllRandom: true,
                  ...(copiedStartStatusIds.length
                      ? { removeStatusIdsOnApply: copiedStartStatusIds }
                      : {}),
              }
            : {}),
        ...(copyableStartStatuses.length
            ? { _copiedStartStatuses: copyableStartStatuses }
            : {}),
        ...(tooltipText ? { tooltipText } : {}),
    };
};

const applyCopiedCharacterStartStatuses = ({
    targetUnit,
    entries = [],
    sourceUsername = null,
    sourceSlot = null,
}) => {
    if (!targetUnit || !Array.isArray(entries) || entries.length === 0) return;
    const targetState = ensureUnitStateShape(targetUnit);
    entries.forEach((entry) => {
        if (!entry?.statusId) return;
        applyStatus({
            targetState,
            targetUnit,
            statusId: entry.statusId,
            duration: entry.duration,
            sourceSkillId: entry.sourceSkillId || null,
            sourceUsername,
            sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
            metadata:
                entry.metadata && typeof entry.metadata === 'object'
                    ? { ...entry.metadata }
                    : {},
            fresh: false,
        });
    });
};

const buildInitialBoard = (players = [], characters = defaultCharacters) => {
    const board = {};
    players.forEach((player) => {
        const team = Array.isArray(player.team) ? player.team : [];
        board[player.username] = team.map((rosterIndex, slot) => {
            const character = Array.isArray(characters) ? characters[rosterIndex] : null;
            const startStatuses = Array.isArray(character?.startStatuses) ? character.startStatuses : [];
            const equippedSkinId = getPlayerEquippedSkinId(
                players,
                player.username,
                normalizeBattleCharacterId(character)
            );
            const skinTypeOverride = getPokemonSkinTypeOverride(equippedSkinId);
            const statuses = startStatuses
                .map((status) => {
                    if (!status || typeof status !== 'object') return null;
                    const statusId =
                        typeof status.statusId === 'string' && status.statusId
                            ? status.statusId
                            : typeof status.id === 'string' && status.id
                            ? status.id
                            : '';
                    if (!statusId) return null;
                    const duration = Number.isFinite(status.duration)
                        ? status.duration
                        : Number(status.remainingTurns) || 0;
                    return {
                        id: statusId,
                        remainingTurns: Math.max(0, Number(duration) || 0),
                        sourceSkillId:
                            typeof status.sourceSkillId === 'string' && status.sourceSkillId
                                ? status.sourceSkillId
                                : null,
                        sourceUsername:
                            typeof status.sourceUsername === 'string' && status.sourceUsername
                                ? status.sourceUsername
                                : null,
                        sourceSlot: Number.isInteger(status.sourceSlot) ? status.sourceSlot : null,
                        metadata:
                            status.metadata && typeof status.metadata === 'object'
                                ? (() => {
                                      const created = { ...status.metadata };
                                      const randomizeConfig =
                                          created?.randomizeMetadataKeyFromOptions &&
                                          typeof created.randomizeMetadataKeyFromOptions === 'object'
                                              ? created.randomizeMetadataKeyFromOptions
                                              : null;
                                      if (randomizeConfig) {
                                          const metadataKey =
                                              typeof randomizeConfig.metadataKey === 'string' &&
                                              randomizeConfig.metadataKey
                                                  ? randomizeConfig.metadataKey
                                                  : '';
                                          const options = Array.isArray(randomizeConfig.options)
                                              ? randomizeConfig.options
                                              : Array.isArray(randomizeConfig.values)
                                              ? randomizeConfig.values
                                              : [];
                                          if (metadataKey && options.length > 0) {
                                              const currentValue = created?.[metadataKey];
                                              const pool = options.filter(
                                                  (entry) =>
                                                      !Boolean(randomizeConfig.excludeCurrentValue) ||
                                                      entry !== currentValue
                                              );
                                              const chosenValue =
                                                  pool[Math.floor(battleRandom() * pool.length)] ??
                                                  currentValue ??
                                                  options[0];
                                              created[metadataKey] = chosenValue;
                                          }
                                      }
                                      return created;
                                  })()
                                : {},
                        fresh: Boolean(status.fresh),
                    };
                })
                .filter(Boolean);
            if (skinTypeOverride.length) {
                statuses.push({
                    id: 'pokemon_skin_type_override',
                    remainingTurns: 999,
                    sourceSkillId: null,
                    sourceUsername: player.username,
                    sourceSlot: slot,
                    metadata: {
                        infiniteDuration: true,
                        unremovable: true,
                        pokemonTypeOverride: skinTypeOverride,
                        forcePokemonTypeOverride:
                            equippedSkinId === 'charmander-gigantamax-charizard',
                        hideTooltip: true,
                    },
                    fresh: false,
                });
            }
            const johtoEvolution = getJohtoStarterEvolutionReplacement(equippedSkinId);
            if (johtoEvolution) {
                statuses.push({
                    id: johtoEvolution.markerStatusId,
                    remainingTurns: 999,
                    sourceSkillId: null,
                    sourceUsername: player.username,
                    sourceSlot: slot,
                    metadata: {
                        infiniteDuration: true,
                        unremovable: true,
                        skillReplacements: johtoEvolution.skillReplacements,
                        hideTooltip: true,
                    },
                    fresh: false,
                });
            }
            // Lance's three starting Pokemon are the only characters with a
            // non-default max HP (50 each instead of the usual 100) - everyone
            // else keeps DEFAULT_HP untouched.
            const startingHp = Number.isFinite(character?.maxHp) && character.maxHp > 0
                ? character.maxHp
                : DEFAULT_HP;
            return {
                slot,
                rosterIndex,
                alive: true,
                hp: startingHp,
                hpCap: startingHp,
                maxHp: startingHp,
                state: {
                    statuses,
                    cooldowns: {},
                    skillUses: {},
                },
            };
        });
    });
    players.forEach((player) => {
        const username = player?.username;
        const opponent = (Array.isArray(players) ? players : []).find(
            (candidate) => candidate?.username && candidate.username !== username
        );
        if (!username || !opponent?.username) return;
        const team = Array.isArray(player.team) ? player.team : [];
        team.forEach((rosterIndex, slot) => {
            const character = Array.isArray(characters) ? characters[rosterIndex] : null;
            if (normalizeBattleCharacterId(character) !== 'ditto') return;
            const targetUnit = board?.[opponent.username]?.[slot] || null;
            const targetBaseCharacter =
                targetUnit && Number.isInteger(targetUnit.rosterIndex) && Array.isArray(characters)
                    ? characters[targetUnit.rosterIndex]
                    : null;
            if (!targetUnit || normalizeBattleCharacterId(targetBaseCharacter) === 'ditto') return;
            const actorUnit = board?.[username]?.[slot];
            if (!actorUnit) return;
            const copiedMetadata = buildCopiedCharacterMetadata({
                players,
                characters,
                targetUsername: opponent.username,
                targetUnit,
                applyDittoModifiers: true,
                tooltipTextTemplate:
                    "Ditto transformed into {characterName}. Its copied skills deal 5 less damage and cost only Random energy.",
            });
            const copiedStartStatuses = Array.isArray(copiedMetadata?._copiedStartStatuses)
                ? copiedMetadata._copiedStartStatuses
                : [];
            delete copiedMetadata._copiedStartStatuses;
            actorUnit.state.statuses.push({
                id: 'ditto_transformation',
                remainingTurns: 999,
                sourceSkillId: 'ditto-passive-transform',
                sourceUsername: username,
                sourceSlot: slot,
                metadata: copiedMetadata,
                fresh: false,
            });
            applyCopiedCharacterStartStatuses({
                targetUnit: actorUnit,
                entries: copiedStartStatuses,
                sourceUsername: username,
                sourceSlot: slot,
            });
        });
    });
    return board;
};

const getSkillTargetType = (characters, rosterIndex, skillIndex) => {
    const character = Array.isArray(characters) ? characters[rosterIndex] : null;
    const skill = character?.skills?.[skillIndex];
    return skill?.target || null;
};

const getEffectiveCharacterOverrideId = (actorState) => {
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    return statuses
        .filter(
            (status) =>
                (Number(status?.remainingTurns) || 0) > 0 &&
                typeof status?.metadata?.effectiveCharacterId === 'string' &&
                status.metadata.effectiveCharacterId.trim()
        )
        .map((status) => status.metadata.effectiveCharacterId.trim())
        .pop() || '';
};

const resolveEffectiveCharacter = ({ characters, rosterIndex, actorState = null }) => {
    const baseCharacter = Array.isArray(characters) ? characters[rosterIndex] : null;
    const overrideId = getEffectiveCharacterOverrideId(actorState);
    if (!overrideId || !Array.isArray(characters)) return baseCharacter;
    const battleForms = characters.flatMap((character) =>
        Array.isArray(character?.battleForms) ? character.battleForms : []
    );
    return (
        [...characters, ...battleForms].find(
            (character) =>
                character?.id === overrideId ||
                character?.characterId === overrideId
        ) || baseCharacter
    );
};

const formatDebugIdentifier = (value) => {
    if (typeof value !== 'string' || !value.trim()) return '';
    return value
        .trim()
        .split('-')
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
};

const setLastDamageDebug = (targetState, amount, context = {}) => {
    if (!targetState) return;
    const numericAmount = Math.max(0, Number(amount) || 0);
    if (numericAmount <= 0) return;
    const sourceLabel =
        (typeof context?.damageDebugLabel === 'string' && context.damageDebugLabel.trim()) ||
        formatDebugIdentifier(context?.sourceSkillId) ||
        (typeof context?.sourceUsername === 'string' && context.sourceUsername.trim()) ||
        'Unknown';
    const reasonLabel =
        typeof context?.damageDebugReason === 'string' && context.damageDebugReason.trim()
            ? ` (${context.damageDebugReason.trim()})`
            : '';
    targetState.lastDamageDebugText = `${numericAmount} from ${sourceLabel}${reasonLabel}`;
    const sequence = Math.max(0, Number(targetState._combatAnimationSequence) || 0) + 1;
    targetState._combatAnimationSequence = sequence;
    targetState.lastCombatEvent = {
        sequence,
        type: 'damage',
        amount: numericAmount,
        sourceUsername:
            typeof context?.sourceUsername === 'string' && context.sourceUsername
                ? context.sourceUsername
                : null,
        sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
        sourceCharacterId:
            typeof context?.sourceCharacterId === 'string' && context.sourceCharacterId
                ? context.sourceCharacterId
                : null,
        sourceSkillId:
            typeof context?.sourceSkillId === 'string' && context.sourceSkillId
                ? context.sourceSkillId
                : null,
        skillClasses: Array.isArray(context?.skillClasses)
            ? context.skillClasses
                  .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                  .filter(Boolean)
            : [],
        affliction: Boolean(context?.afflictionDamage),
        piercing:
            !Boolean(context?.afflictionDamage) &&
            (Boolean(context?.ignoreDamageReduction) || Boolean(context?.ignoreDestructibleDefense)),
        fixed: Boolean(context?.fixedDamage),
        reason:
            typeof context?.damageDebugReason === 'string' && context.damageDebugReason
                ? context.damageDebugReason
                : null,
    };
};

const resolveEffectiveSkill = ({ characters, rosterIndex, skillIndex, actorState }) => {
    const character = resolveEffectiveCharacter({ characters, rosterIndex, actorState });
    const baseSkill = character?.skills?.[skillIndex] || null;
    if (!baseSkill) return null;
    return resolveCatalogSkill(baseSkill, character?.skills, buildSkillReplacementMap(actorState?.statuses), actorState?.statuses);
};

const isStatusActiveForMetadata = (status, ownerUnit = null) => {
    const remaining = Number(status?.remainingTurns) || 0;
    if (remaining <= 0) return false;
    // An Action effect paused by its class (its user is stunned, or its harmful target is invulnerable) does nothing
    // until it resumes; see sweepOngoingClassStatuses.
    if (status?.halted) return false;
    const metadata = status?.metadata || {};
    if (ownerUnit) {
        const currentHp = Math.max(0, Number(ownerUnit?.hp) || 0);
        const hpAtLeast = Number(metadata?.activeWhileOwnerCurrentHpAtLeast);
        if (Number.isFinite(hpAtLeast) && currentHp < hpAtLeast) {
            return false;
        }
        const hpAtMost = Number(metadata?.activeWhileOwnerCurrentHpAtMost);
        if (Number.isFinite(hpAtMost) && currentHp > hpAtMost) {
            return false;
        }
    }
    return true;
};

const isUnitBanished = (unit) => {
    if (!unit || typeof unit !== 'object') return false;
    const state = ensureUnitStateShape(unit);
    return (Array.isArray(state?.statuses) ? state.statuses : []).some((status) => {
        if (!isStatusActiveForMetadata(status, unit)) return false;
        return Boolean(status?.metadata?.banished);
    });
};

const getStatusMetadataTotals = (actorState, ownerUnit = null) => {
    const totals = {
        damageReductionFlat: 0,
        damageReductionPercent: 0,
        unpierceableDamageReductionFlat: 0,
        unpierceableDamageReductionPercent: 0,
        physicalDamageReductionFlat: 0,
        physicalDamageTakenBonusFlat: 0,
        damageTakenBonusFlat: 0,
        nonAfflictionDamageTakenBonusFlat: 0,
        damageTakenMultiplier: 1,
        nonAfflictionDamageMultiplier: 1,
        healReceivedMultiplier: 1,
        healingBonusFlat: 0,
        minimumHp: 0,
        randomCostReduction: 0,
        randomCostIncrease: 0,
        taijutsuCostReduction: 0,
        ninjutsuCostReduction: 0,
        bloodlineCostReduction: 0,
        genjutsuCostReduction: 0,
        taijutsuCostIncrease: 0,
        ninjutsuCostIncrease: 0,
        bloodlineCostIncrease: 0,
        genjutsuCostIncrease: 0,
        cannotUseSkills: false,
        damageBonusFlat: 0,
        nonAfflictionDamageBonusFlat: 0,
        damageDebuffFlat: 0,
        nonAfflictionDamageDebuffFlat: 0,
        invulnerable: false,
    };
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, ownerUnit)) return;
        const metadata = status?.metadata || {};
        let statusHealReceivedMultiplier = 1;
        totals.damageReductionFlat += Number(metadata.damageReductionFlat) || 0;
        totals.unpierceableDamageReductionFlat += Number(metadata.unpierceableDamageReductionFlat) || 0;
        if (
            typeof metadata.unpierceableDamageReductionFlatPerStatusMetadataKey === 'string' &&
            metadata.unpierceableDamageReductionFlatPerStatusMetadataKey
        ) {
            const stackValue = Math.max(
                0,
                Number(metadata[metadata.unpierceableDamageReductionFlatPerStatusMetadataKey]) || 0
            );
            const step = Math.max(1, Number(metadata.unpierceableDamageReductionFlatPerStatusMetadataStep) || 1);
            const amount = Number(metadata.unpierceableDamageReductionFlatPerStatusMetadataAmount) || 0;
            const scaledAmount = Math.floor(stackValue / step) * amount;
            const maximum = Number.isFinite(Number(metadata.unpierceableDamageReductionFlatPerStatusMetadataMaximum))
                ? Math.max(0, Number(metadata.unpierceableDamageReductionFlatPerStatusMetadataMaximum) || 0)
                : null;
            totals.unpierceableDamageReductionFlat +=
                maximum === null ? scaledAmount : Math.min(maximum, scaledAmount);
        }
        totals.damageReductionPercent += Math.max(0, Number(metadata.damageReductionPercent) || 0);
        totals.unpierceableDamageReductionPercent += Math.max(
            0,
            Number(metadata.unpierceableDamageReductionPercent) || 0
        );
        totals.physicalDamageReductionFlat += Number(metadata.physicalDamageReductionFlat) || 0;
        totals.physicalDamageTakenBonusFlat += Number(metadata.physicalDamageTakenBonusFlat) || 0;
        totals.damageTakenBonusFlat += Number(metadata.damageTakenBonusFlat) || 0;
        totals.nonAfflictionDamageTakenBonusFlat +=
            Number(metadata.nonAfflictionDamageTakenBonusFlat) || 0;
        if (Number.isFinite(metadata.damageTakenMultiplier)) {
            totals.damageTakenMultiplier *= Math.max(0, Number(metadata.damageTakenMultiplier) || 1);
        }
        if (Number.isFinite(metadata.nonAfflictionDamageMultiplier)) {
            totals.nonAfflictionDamageMultiplier *= Math.max(0, Number(metadata.nonAfflictionDamageMultiplier) || 1);
        }
        if (Number.isFinite(metadata.healReceivedMultiplier)) {
            statusHealReceivedMultiplier = Math.max(0, Number(metadata.healReceivedMultiplier));
        }
        const healMultiplierAtMostThreshold = Number(
            metadata.healReceivedMultiplierWhenOwnerCurrentHpAtMostThreshold
        );
        const healMultiplierAtMostValue = Number(metadata.healReceivedMultiplierWhenOwnerCurrentHpAtMost);
        const healMultiplierAtLeastThreshold = Number(
            metadata.healReceivedMultiplierWhenOwnerCurrentHpAtLeastThreshold
        );
        const healMultiplierAtLeastValue = Number(metadata.healReceivedMultiplierWhenOwnerCurrentHpAtLeast);
        if (ownerUnit) {
            const currentHp = Math.max(0, Number(ownerUnit?.hp) || 0);
            if (Number.isFinite(healMultiplierAtMostThreshold) && Number.isFinite(healMultiplierAtMostValue)) {
                if (currentHp <= healMultiplierAtMostThreshold) {
                    statusHealReceivedMultiplier = Math.max(0, healMultiplierAtMostValue);
                }
            }
            if (Number.isFinite(healMultiplierAtLeastThreshold) && Number.isFinite(healMultiplierAtLeastValue)) {
                if (currentHp >= healMultiplierAtLeastThreshold) {
                    statusHealReceivedMultiplier = Math.max(0, healMultiplierAtLeastValue);
                }
            }
        }
        totals.healReceivedMultiplier *= statusHealReceivedMultiplier;
        totals.minimumHp = Math.max(totals.minimumHp, Math.max(0, Number(metadata.minimumHp) || 0));
        totals.randomCostReduction += Number(metadata.randomCostReduction) || 0;
        totals.randomCostIncrease += Number(metadata.randomCostIncrease) || 0;
        totals.taijutsuCostReduction += Number(metadata.taijutsuCostReduction) || 0;
        totals.ninjutsuCostReduction += Number(metadata.ninjutsuCostReduction) || 0;
        totals.bloodlineCostReduction += Number(metadata.bloodlineCostReduction) || 0;
        totals.genjutsuCostReduction += Number(metadata.genjutsuCostReduction) || 0;
        totals.taijutsuCostIncrease += Number(metadata.taijutsuCostIncrease) || 0;
        totals.ninjutsuCostIncrease += Number(metadata.ninjutsuCostIncrease) || 0;
        totals.bloodlineCostIncrease += Number(metadata.bloodlineCostIncrease) || 0;
        totals.genjutsuCostIncrease += Number(metadata.genjutsuCostIncrease) || 0;
        totals.damageBonusFlat += Number(metadata.damageBonusFlat) || 0;
        totals.healingBonusFlat += Number(metadata.healingBonusFlat) || 0;
        totals.nonAfflictionDamageBonusFlat += Number(metadata.nonAfflictionDamageBonusFlat) || 0;
        totals.damageDebuffFlat += Math.max(0, Number(metadata.DamageDebuff) || 0);
        totals.nonAfflictionDamageDebuffFlat += Math.max(
            0,
            Number(metadata.NonAfflictionDamageDebuff) || 0
        );
        if (metadata.cannotUseSkills) {
            totals.cannotUseSkills = true;
        }
        if (metadata.invulnerable) {
            totals.invulnerable = true;
        }
    });
    return totals;
};

const getContextualMinimumHp = (targetState, ownerUnit, context = {}) => {
    const totals = getStatusMetadataTotals(targetState, ownerUnit);
    let minimumHp = Math.max(0, Number(totals.minimumHp) || 0);
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, ownerUnit)) return;
        const scopedMinimumHp = Math.max(0, Number(status?.metadata?.minimumHp) || 0);
        if (scopedMinimumHp <= 0) return;
        const sourceKey =
            typeof status?.metadata?.minimumHpFromSourceKey === 'string'
                ? status.metadata.minimumHpFromSourceKey
                : '';
        if (sourceKey) {
            const contextKey =
                context?.sourceUsername && Number.isInteger(context?.sourceSlot)
                    ? `${context.sourceUsername}:${context.sourceSlot}`
                    : '';
            if (!contextKey || contextKey !== sourceKey) return;
        }
        minimumHp = Math.max(minimumHp, scopedMinimumHp);
    });
    const isSelfSkillDamage =
        typeof context?.sourceSkillId === 'string' &&
        context.sourceSkillId &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername === context.targetUsername &&
        Number.isInteger(context?.sourceSlot) &&
        Number.isInteger(context?.targetSlot) &&
        context.sourceSlot === context.targetSlot;
    if (!isSelfSkillDamage) {
        return minimumHp;
    }
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, ownerUnit)) return;
        const scopedMinimumHp = Math.max(
            0,
            Number(status?.metadata?.minimumHpFromSelfSkillDamage) || 0
        );
        minimumHp = Math.max(minimumHp, scopedMinimumHp);
    });
    return minimumHp;
};

const isSelfSkillDamageContext = (context = {}) =>
    typeof context?.sourceSkillId === 'string' &&
    context.sourceSkillId &&
    context?.sourceUsername &&
    context?.targetUsername &&
    context.sourceUsername === context.targetUsername &&
    Number.isInteger(context?.sourceSlot) &&
    Number.isInteger(context?.targetSlot) &&
    context.sourceSlot === context.targetSlot;

const grantDestructibleDefenseFromSelfSkillHealthLoss = (unit, lostAmount, context = {}) => {
    if (!unit || unit.alive === false || !isSelfSkillDamageContext(context)) return;
    const shieldAmount = Math.max(0, roundCombatAmountUp(lostAmount));
    if (shieldAmount <= 0) return;
    const targetState = ensureUnitStateShape(unit);
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, unit)) return;
        const shieldStatusId =
            typeof status?.metadata?.selfSkillHealthLossShieldStatusId === 'string'
                ? status.metadata.selfSkillHealthLossShieldStatusId
                : '';
        if (!shieldStatusId) return;
        const tooltipTextTemplate =
            typeof status?.metadata?.selfSkillHealthLossShieldTooltipTextTemplate === 'string'
                ? status.metadata.selfSkillHealthLossShieldTooltipTextTemplate
                : 'This character has {destructibleDefensePoints} destructible defense.';
        applyStatus({
            targetState,
            statusId: shieldStatusId,
            duration: Math.max(1, Number(status?.metadata?.selfSkillHealthLossShieldDuration) || 99),
            sourceSkillId: context.sourceSkillId || null,
            sourceUsername: context.sourceUsername || null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            metadata: {
                infiniteDuration: status?.metadata?.selfSkillHealthLossShieldInfiniteDuration !== false,
                destructibleDefensePoints: shieldAmount,
                mergeNumericAddKeys: ['destructibleDefensePoints'],
                statusIconUrl:
                    status?.metadata?.selfSkillHealthLossShieldStatusIconUrl ||
                    status?.metadata?.statusIconUrl ||
                    '',
                tooltipTextTemplate,
            },
            fresh: false,
        });
    });
};

const getSkillCooldownRemaining = (actorState, skillId) => {
    if (!actorState || !skillId) return 0;
    const cooldowns =
        actorState.cooldowns && typeof actorState.cooldowns === 'object' ? actorState.cooldowns : {};
    return Math.max(0, Number(cooldowns[skillId]) || 0);
};

const getSkillUseCount = (actorState, skillId) => {
    if (!actorState || !skillId) return 0;
    const skillUses =
        actorState.skillUses && typeof actorState.skillUses === 'object' ? actorState.skillUses : {};
    return Math.max(0, Number(skillUses[skillId]) || 0);
};

const getTurnCountForUsername = (match, username) =>
    Math.max(0, Number(match?.economy?.turnCounts?.[username]) || 0);

const getDamageDealtThisTurnForUnit = (unit, match, username) => {
    if (!unit || !match || !username) return 0;
    const state = ensureUnitStateShape(unit);
    const turnCount = getTurnCountForUsername(match, username);
    if (Number(state._damageDealtThisTurnTurnCount) !== turnCount) return 0;
    return Math.max(0, Number(state._damageDealtThisTurn) || 0);
};

const recordDamageDealtForUnit = ({ match, sourceUnit, sourceUsername, amount }) => {
    if (!match || !sourceUnit || !sourceUsername) return;
    const dealt = Math.max(0, Number(amount) || 0);
    if (dealt <= 0) return;
    const state = ensureUnitStateShape(sourceUnit);
    const turnCount = getTurnCountForUsername(match, sourceUsername);
    if (Number(state._damageDealtThisTurnTurnCount) !== turnCount) {
        state._damageDealtThisTurnTurnCount = turnCount;
        state._damageDealtThisTurn = 0;
    }
    state._damageDealtThisTurn += dealt;
};

const recordDamageTakenForUnit = ({ match, targetUnit, targetUsername, amount, sourceUsername = null }) => {
    if (!match || !targetUnit || !targetUsername) return;
    const dealt = Math.max(0, Number(amount) || 0);
    if (dealt <= 0) return;
    const state = ensureUnitStateShape(targetUnit);
    // Enemy damage since this unit's own last turn start (read and reset by the
    // turnStartHealIfNoEnemyDamage passive, e.g. Deadpool's Cancer Factor).
    if (sourceUsername && sourceUsername !== targetUsername) {
        state._enemyDamageSinceOwnTurnStart = Math.max(0, Number(state._enemyDamageSinceOwnTurnStart) || 0) + dealt;
    }
    const turnCount = getTurnCountForUsername(match, targetUsername);
    if (Number(state._damageTakenThisTurnTurnCount) !== turnCount) {
        state._damageTakenThisTurnTurnCount = turnCount;
        state._damageTakenThisTurn = 0;
    }
    state._damageTakenThisTurn += dealt;
};

const getCharacterCooldownSkillIds = ({ characters, unit }) => {
    const rosterIndex = Number.isInteger(unit?.rosterIndex) ? Number(unit.rosterIndex) : null;
    const character = Number.isInteger(rosterIndex) && Array.isArray(characters) ? characters[rosterIndex] : null;
    if (!character) return [];
    const activeIndices = getCharacterActiveSkillIndices(character);
    return activeIndices
        .map((index) => character?.skills?.[index]?.id)
        .filter((skillId) => typeof skillId === 'string' && skillId);
};

const isActorUnableToUseSkills = (actorState) => getStatusMetadataTotals(actorState).cannotUseSkills;

const isUnitInvulnerable = (unit) => {
    if (!unit) return false;
    const state = ensureUnitStateShape(unit);
    return getStatusMetadataTotals(state).invulnerable;
};

const skillHasAfflictionClass = (skillClasses = []) =>
    Array.isArray(skillClasses) &&
    skillClasses.some(
        (entry) => typeof entry === 'string' && entry.trim().toLowerCase() === 'affliction'
    );

const isUnitInvulnerableForSkill = (unit, skillClasses = []) => {
    if (!unit) return false;
    const state = ensureUnitStateShape(unit);
    const statuses = Array.isArray(state?.statuses) ? state.statuses : [];
    const afflictionSkill = skillHasAfflictionClass(skillClasses);
    const cannotBecomeInvulnerableActive = statuses.some((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return false;
        return Boolean(status?.metadata?.cannotBecomeInvulnerable);
    });
    if (cannotBecomeInvulnerableActive) {
        return false;
    }
    for (const status of statuses) {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) continue;
        const metadata = status?.metadata || {};
        if (metadata.invulnerable) return true;
        if (metadata.invulnerableToNonAffliction && !afflictionSkill) return true;
        if (metadata.invulnerableToNonMentalSkills && hasSkillClass(skillClasses, 'mental') === false) {
            return true;
        }
        if (
            Array.isArray(metadata.invulnerableToSkillClasses) &&
            metadata.invulnerableToSkillClasses.some((entry) => hasSkillClass(skillClasses, entry))
        ) {
            return true;
        }
    }
    return false;
};

const canActorIgnoreEnemyInvulnerability = (actorUnit) => {
    if (!actorUnit) return false;
    const actorState = ensureUnitStateShape(actorUnit);
    return hasStatusMetadataFlag(actorState, 'ignoreEnemyInvulnerability');
};

const canActorIgnoreTargetInvulnerabilityBySourceMark = ({ actorCharacterId, actorSkillId = null, targetUnit }) => {
    if ((!actorCharacterId && !actorSkillId) || !targetUnit) return false;
    const state = ensureUnitStateShape(targetUnit);
    const statuses = Array.isArray(state?.statuses) ? state.statuses : [];
    return statuses.some((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return false;
        const allowedSkillIds = Array.isArray(status?.metadata?.ignoreInvulnerabilityFromSourceSkillIdsAny)
            ? status.metadata.ignoreInvulnerabilityFromSourceSkillIdsAny
                  .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
                  .filter(Boolean)
            : [];
        if (allowedSkillIds.length > 0) {
            return Boolean(actorSkillId) && allowedSkillIds.includes(actorSkillId);
        }
        return status?.metadata?.ignoreInvulnerabilityFromSourceCharacterId === actorCharacterId;
    });
};

const canActorTargetUnit = ({ actorState, targetUsername, targetSlot }) => {
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    for (const status of statuses) {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) continue;
        const blockedUsername = status?.metadata?.cannotTargetAlliesOfUsername;
        if (!blockedUsername || blockedUsername !== targetUsername) continue;
        const allowedSlot = Number.isInteger(status?.metadata?.allowedTargetSlot)
            ? Number(status.metadata.allowedTargetSlot)
            : null;
        if (allowedSlot !== null && allowedSlot === targetSlot) {
            continue;
        }
        return false;
    }
    return true;
};

const isUnitInvulnerableToHelpfulSkills = (unit) => {
    if (!unit) return false;
    const state = ensureUnitStateShape(unit);
    const statuses = Array.isArray(state?.statuses) ? state.statuses : [];
    return statuses.some((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return false;
        return Boolean(status?.metadata?.invulnerableToHelpfulSkills);
    });
};

const doesEffectTargetHelpfulRecipient = ({ effect, recipient, actingUsername }) => {
    if (!effect || !recipient || !actingUsername) return false;
    if (recipient.username !== actingUsername) return false;
    const scope = typeof effect?.scope === 'string' ? effect.scope.trim().toLowerCase() : '';
    return scope === 'self' || scope === 'target' || scope === 'all-allies';
};

const doesEffectIgnoreHelpfulInvulnerability = (effect) =>
    Boolean(effect?.ignoreHelpfulInvulnerability) || Boolean(effect?.metadata?.ignoreHelpfulInvulnerability);

const doesTargetIgnoreHelpfulNonDamageEffects = (targetState) =>
    hasStatusMetadataFlag(targetState, 'ignoreHelpfulNonDamageEffects') ||
    hasStatusMetadataFlag(targetState, 'ignoreHelpfulEffects');

const filterHelpfulImmuneRecipients = ({ effect, recipients, actingUsername }) =>
    (Array.isArray(recipients) ? recipients : []).filter((recipient) => {
        if (!recipient?.unit) return false;
        const allowsDefeatedRecipient =
            typeof effect?.type === 'string' && effect.type.trim().toLowerCase() === 'revive';
        if (recipient.unit.alive === false && !allowsDefeatedRecipient) return false;
        if (!doesEffectTargetHelpfulRecipient({ effect, recipient, actingUsername })) return true;
        if (doesEffectIgnoreHelpfulInvulnerability(effect)) return true;
        return !isUnitInvulnerableToHelpfulSkills(recipient.unit);
    });

const doesUnitSatisfySkillTargetCondition = (unit, skill, context = {}) => {
    const condition = skill?.targetCondition;
    const state = ensureUnitStateShape(unit);
    if (condition?.statusId && !hasStatus(state, condition.statusId)) return false;
    if (
        Array.isArray(condition?.statusIdsAny) &&
        condition.statusIdsAny.length > 0 &&
        !condition.statusIdsAny.some((statusId) => hasStatus(state, statusId))
    ) {
        return false;
    }
    if (condition?.missingStatusId && hasStatus(state, condition.missingStatusId)) return false;
    if (condition?.missingStatusIdFromActorSource) {
        const blockedByActorSource = (Array.isArray(state?.statuses) ? state.statuses : []).some(
            (status) =>
                status?.id === condition.missingStatusIdFromActorSource &&
                (Number(status?.remainingTurns) || 0) > 0 &&
                status?.sourceUsername === context?.actorUsername &&
                Number(status?.sourceSlot) === Number(context?.actorSlot)
        );
        if (blockedByActorSource) return false;
    }
    return true;
};

const doesActorSatisfySkillCondition = (actorUnit, actorState, skill, context = {}) => {
    const condition = skill?.actorCondition;
    const maxUses = Number(skill?.maxUses);
    if (
        !Boolean(context?.ignoreMaxUses) &&
        Number.isFinite(maxUses) &&
        maxUses >= 0 &&
        getSkillUseCount(actorState, skill?.id) >= maxUses
    ) {
        return false;
    }
    if (!condition || typeof condition !== 'object') return true;
    if (condition?.statusId && !hasStatus(actorState, condition.statusId)) return false;
    if (
        Array.isArray(condition?.statusIdsAny) &&
        condition.statusIdsAny.length > 0 &&
        !condition.statusIdsAny.some((statusId) => hasStatus(actorState, statusId))
    ) {
        return false;
    }
    if (condition?.missingStatusId && hasStatus(actorState, condition.missingStatusId)) return false;
    if (condition.statusMetadataAtLeast && typeof condition.statusMetadataAtLeast === 'object') {
        const statusId = condition.statusMetadataAtLeast.statusId;
        const metadataKey = condition.statusMetadataAtLeast.metadataKey;
        const minValue = Number(condition.statusMetadataAtLeast.value) || 0;
        if (!statusId || !metadataKey) return false;
        const status = Array.isArray(actorState?.statuses)
            ? actorState.statuses.find(
                  (entry) => entry?.id === statusId && (Number(entry?.remainingTurns) || 0) > 0
              )
            : null;
        if (Math.max(0, Number(status?.metadata?.[metadataKey]) || 0) < minValue) return false;
    }
    const currentHp = Math.max(0, Number(actorUnit?.hp) || 0);
    const hpAtMost = Number(condition?.sourceCurrentHpAtMost);
    if (Number.isFinite(hpAtMost) && currentHp > hpAtMost) return false;
    const hpAtLeast = Number(condition?.sourceCurrentHpAtLeast);
    if (Number.isFinite(hpAtLeast) && currentHp < hpAtLeast) return false;
    if (condition?.sourceSkillUsesAtLeast && typeof condition.sourceSkillUsesAtLeast === 'object') {
        const skillId = condition.sourceSkillUsesAtLeast.skillId;
        const minValue = Math.max(0, Number(condition.sourceSkillUsesAtLeast.value) || 0);
        if (!skillId || getSkillUseCount(actorState, skillId) < minValue) return false;
    }
    if (condition?.sourceSkillUsesAtMost && typeof condition.sourceSkillUsesAtMost === 'object') {
        const skillId = condition.sourceSkillUsesAtMost.skillId;
        const maxValue = Math.max(0, Number(condition.sourceSkillUsesAtMost.value) || 0);
        if (!skillId || getSkillUseCount(actorState, skillId) > maxValue) return false;
    }
    if (Boolean(condition?.allOtherSkillsOnCooldown)) {
        const characters = Array.isArray(context?.characters) ? context.characters : [];
        const effectiveCharacter =
            Number.isInteger(actorUnit?.rosterIndex) && characters.length > 0
                ? resolveEffectiveCharacter({
                      characters,
                      rosterIndex: actorUnit.rosterIndex,
                      actorState,
                  })
                : null;
        const activeSkills = Array.isArray(effectiveCharacter?.skills)
            ? effectiveCharacter.skills.filter((entry) => {
                  if (!entry || Boolean(entry.hiddenFromSelectionViewer)) return false;
                  const classes = Array.isArray(entry.classes) ? entry.classes : [];
                  return !classes.some(
                      (className) => typeof className === 'string' && className.trim().toLowerCase() === 'passive'
                  );
              })
            : [];
        const otherSkills = activeSkills.filter((entry) => (entry?.id || '') !== (skill?.id || ''));
        if (
            otherSkills.some((entry) => {
                if (!doesActorSatisfySkillCondition(actorUnit, actorState, entry, context)) {
                    return false;
                }
                return getSkillCooldownRemaining(actorState, entry?.id || '') <= 0;
            })
        ) {
            return false;
        }
    }
    return true;
};

const computeTargetOptions = ({ match, actingUsername, actorSlot, skillIndex, characters }) => {
    const result = {
        targetType: null,
        mode: 'single',
        targets: [],
    };
    if (!match || !actingUsername) return result;

    const actorBoard = match.board?.[actingUsername] || [];
    const actorUnit = actorBoard[actorSlot];
    if (!actorUnit || actorUnit.alive === false || isUnitBanished(actorUnit)) return result;
    const actorState = ensureUnitStateShape(actorUnit);
    const actorCharacter =
        Number.isInteger(actorUnit?.rosterIndex) && Array.isArray(characters)
            ? characters[actorUnit.rosterIndex]
            : null;
    const actorCharacterId =
        (typeof actorCharacter?.id === 'string' && actorCharacter.id) ||
        (typeof actorCharacter?.characterId === 'string' && actorCharacter.characterId) ||
        null;
    const effectiveSkill = resolveEffectiveSkill({
        characters,
        rosterIndex: actorUnit.rosterIndex,
        skillIndex,
        actorState,
    });
    if (!doesActorSatisfySkillCondition(actorUnit, actorState, effectiveSkill, { characters })) {
        return result;
    }
    const bypassEnemyInvulnerability =
        canActorIgnoreEnemyInvulnerability(actorUnit) ||
        Boolean(effectiveSkill?.ignoreInvulnerability) ||
        hasSkillClass(effectiveSkill?.classes || [], 'bypassing');
    const targetType = effectiveSkill?.target || null;
    result.targetType = targetType;

    const opponentEntry = (match.players || []).find((p) => p.username !== actingUsername);
    const opponentUsername = opponentEntry?.username;
    const opponentBoard = opponentUsername ? match.board?.[opponentUsername] || [] : [];

    const aliveFilter = (unit) => unit && unit.alive !== false && !isUnitBanished(unit);
    const mapTargets = (
        username,
        units,
        { enemyTargeting = false, helpfulTargeting = false, skillClasses = [] } = {}
    ) =>
        units
            .map((unit, slot) => ({ unit, slot }))
            .filter(({ unit, slot }) => {
                if (!aliveFilter(unit)) return false;
                if (
                    enemyTargeting &&
                    isUnitInvulnerableForSkill(unit, skillClasses) &&
                    !bypassEnemyInvulnerability &&
                    !canActorIgnoreTargetInvulnerabilityBySourceMark({
                        actorCharacterId,
                        actorSkillId: effectiveSkill?.id || null,
                        targetUnit: unit,
                    })
                ) {
                    return false;
                }
                if (helpfulTargeting && isUnitInvulnerableToHelpfulSkills(unit)) {
                    return false;
                }
                if (!canActorTargetUnit({ actorState, targetUsername: username, targetSlot: slot })) return false;
                if (
                    !doesUnitSatisfySkillTargetCondition(unit, effectiveSkill, {
                        actorUsername: actingUsername,
                        actorSlot,
                    })
                ) return false;
                return true;
            })
            .map(({ unit, slot }) => ({
                username,
                slot,
                rosterIndex: unit.rosterIndex,
                alive: true,
            }));
    const mapDeadTargets = (username, units) =>
        units
            .map((unit, slot) => ({ unit, slot }))
            .filter(({ unit }) => unit && unit.alive === false && !isUnitBanished(unit))
            .map(({ unit, slot }) => ({
                username,
                slot,
                rosterIndex: unit.rosterIndex,
                alive: false,
            }));

    Object.assign(result, selectSkillTargets({
        type: targetType,
        actorSlot,
        allies: helpful => mapTargets(actingUsername, actorBoard, helpful ? { helpfulTargeting: true } : undefined),
        enemies: () => mapTargets(opponentUsername, opponentBoard, {
            enemyTargeting: true,
            skillClasses: effectiveSkill?.classes || [],
        }),
        deadAllies: () => mapDeadTargets(actingUsername, actorBoard),
    }));

    return result;
};

const validateTargetSelection = ({ mode, targets }, selection) => {
    if (!selection) return false;
    const selectionArr = Array.isArray(selection) ? selection : [selection];
    const availableKeys = new Set((targets || []).map((t) => `${t.username}:${t.slot}`));

    if (mode === 'single' || mode === 'self') {
        if (selectionArr.length !== 1) return false;
        const key = `${selectionArr[0].username}:${selectionArr[0].slot}`;
        return availableKeys.has(key);
    }

    return selectionArr.every((sel) => availableKeys.has(`${sel.username}:${sel.slot}`));
};

const getUnitState = (match, username, slot) => {
    const unit = match?.board?.[username]?.[slot];
    if (!unit) return null;
    return ensureUnitStateShape(unit);
};

const normalizeEnergyCost = (energy = []) => {
    const reservedSpecific = createEmptyChakraCost();
    let requiredRandom = 0;
    (Array.isArray(energy) ? energy : []).forEach((entry) => {
        const normalized = typeof entry === 'string' ? entry.trim().toLowerCase() : '';
        if (normalized === 'random') {
            requiredRandom += 1;
            return;
        }
        if (Object.prototype.hasOwnProperty.call(reservedSpecific, normalized)) {
            reservedSpecific[normalized] += 1;
        }
    });
    return { reservedSpecific, requiredRandom };
};

const normalizeSkillCostOverride = (override = {}) => {
    const normalized = normalizeEnergyCost(Array.isArray(override?.energy) ? override.energy : []);
    if (Number.isFinite(override?.requiredRandom)) {
        normalized.requiredRandom = Math.max(0, Number(override.requiredRandom) || 0);
    }
    if (Number.isFinite(override?.random)) {
        normalized.requiredRandom = Math.max(0, Number(override.random) || 0);
    }
    if (override?.reservedSpecific && typeof override.reservedSpecific === 'object') {
        chakraTypes.forEach((type) => {
            if (Number.isFinite(override.reservedSpecific[type])) {
                normalized.reservedSpecific[type] = Math.max(0, Number(override.reservedSpecific[type]) || 0);
            }
        });
    }
    chakraTypes.forEach((type) => {
        if (Number.isFinite(override?.[type])) {
            normalized.reservedSpecific[type] = Math.max(0, Number(override[type]) || 0);
        }
    });
    return normalized;
};

const getSkillCostOverrideForSkill = (actorState, skillId) => {
    if (!skillId) return null;
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    let resolvedOverride = null;
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const overrides = status?.metadata?.skillCostOverridesBySkillId;
        if (!overrides || typeof overrides !== 'object') return;
        const overrideByRemaining = status?.metadata?.skillCostOverridesByRemainingTurns;
        const override =
            (overrideByRemaining && typeof overrideByRemaining === 'object'
                ? overrideByRemaining[String(remaining)] || overrideByRemaining[remaining]
                : null) || overrides[skillId];
        if (!override || typeof override !== 'object') return;
        resolvedOverride = normalizeSkillCostOverride(override);
    });
    return resolvedOverride;
};

const getOverrideAllSkillsToAllRandomConfig = (actorState, skillId) => {
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    let resolvedConfig = null;
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const metadata = status?.metadata || {};
        if (!Boolean(metadata.overrideAllSkillsToAllRandom)) return;
        const restrictedSkillIds = Array.isArray(metadata.overrideAllSkillsToAllRandomSkillIdsAny)
            ? metadata.overrideAllSkillsToAllRandomSkillIdsAny
                  .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
                  .filter(Boolean)
            : [];
        if (restrictedSkillIds.length > 0 && !restrictedSkillIds.includes(skillId || '')) {
            return;
        }
        resolvedConfig = metadata;
    });
    return resolvedConfig;
};

const computeEffectiveEnergyCost = ({ skill, actorState, match = null }) => {
    const base = normalizeEnergyCost(skill?.energy || []);
    const skillOverride = getSkillCostOverrideForSkill(actorState, skill?.id || null);
    if (skillOverride) {
        return skillOverride;
    }
    const allRandomOverride = getOverrideAllSkillsToAllRandomConfig(actorState, skill?.id || null);
    if (allRandomOverride) {
        const totalCost =
            chakraTypes.reduce((sum, type) => sum + Math.max(0, Number(base.reservedSpecific?.[type]) || 0), 0) +
            Math.max(0, Number(base.requiredRandom) || 0);
        const reduction = Math.max(
            0,
            Number(allRandomOverride.overrideAllSkillsToAllRandomReduction) || 0
        );
        return {
            reservedSpecific: createEmptyChakraCost(),
            requiredRandom: Math.max(0, totalCost - reduction),
        };
    }
    const totals = getStatusMetadataTotals(actorState || { statuses: [] });
    const reservedSpecific = { ...base.reservedSpecific };
    chakraTypes.forEach((type) => {
        const reductionKey = `${type}CostReduction`;
        const increaseKey = `${type}CostIncrease`;
        const reduction = Math.max(0, Number(totals[reductionKey]) || 0);
        const increase = Math.max(0, Number(totals[increaseKey]) || 0);
        reservedSpecific[type] = Math.max(0, (reservedSpecific[type] || 0) - reduction + increase);
    });
    const stackBasedRandomReduction = (Array.isArray(actorState?.statuses) ? actorState.statuses : []).reduce(
        (sum, status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return sum;
            const config = status?.metadata?.randomCostReductionPerStatusMetadata;
            if (!config || typeof config !== 'object') return sum;
            const skillIds = Array.isArray(config.skillIds)
                ? config.skillIds.filter((id) => typeof id === 'string' && id)
                : typeof config.skillId === 'string' && config.skillId
                ? [config.skillId]
                : [];
            if (skillIds.length > 0 && !skillIds.includes(skill?.id || '')) return sum;
            const metadataKey =
                typeof config.metadataKey === 'string' && config.metadataKey ? config.metadataKey : '';
            const multiplier = Number(config.multiplier) || 0;
            if (!metadataKey || multiplier === 0) return sum;
            const value = Math.max(0, Number(status?.metadata?.[metadataKey]) || 0);
            return sum + value * multiplier;
        },
        0
    );
    const randomReduction = Math.max(0, totals.randomCostReduction) + stackBasedRandomReduction;
    let randomIncrease = Math.max(0, totals.randomCostIncrease);
    const skillIsMental =
        Array.isArray(skill?.classes) &&
        skill.classes.some(
            (entry) => typeof entry === 'string' && entry.trim().toLowerCase() === 'mental'
        );
    if (!skillIsMental) {
        const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
        const nonMentalIncrease = statuses.reduce((sum, status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return sum;
            return sum + Math.max(0, Number(status?.metadata?.nonMentalRandomCostIncrease) || 0);
        }, 0);
        randomIncrease += nonMentalIncrease;
    }
    const weatherCostAdjustment = weatherCostModifierFor(match, {
        moveType: weatherEffectiveMoveType(match, getPokemonMoveType(skill?.classes || [])),
    });
    return {
        reservedSpecific,
        requiredRandom: Math.max(0, base.requiredRandom + randomIncrease - randomReduction + weatherCostAdjustment),
    };
};

const getEffectiveEnergyCostCountForTypes = (skill, actorState, energyTypes = []) => {
    const normalizedTypes = Array.isArray(energyTypes)
        ? energyTypes
              .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
              .filter(Boolean)
        : [];
    if (!normalizedTypes.length) return 0;
    const effectiveCost = computeEffectiveEnergyCost({ skill, actorState });
    return normalizedTypes.reduce(
        (sum, type) => sum + Math.max(0, Number(effectiveCost?.reservedSpecific?.[type]) || 0),
        0
    );
};

const hasStatus = (actorState, statusId) =>
    Array.isArray(actorState?.statuses) &&
    actorState.statuses.some((status) => status?.id === statusId && (status.remainingTurns || 0) > 0);

const hasStatusMetadataFlag = (actorState, flagName) =>
    Array.isArray(actorState?.statuses) &&
    actorState.statuses.some((status) => {
        return isStatusActiveForMetadata(status) && Boolean(status?.metadata?.[flagName]);
    });

const hasActiveStunLikeEffect = (actorState) =>
    Array.isArray(actorState?.statuses) &&
    actorState.statuses.some((status) => {
        if (!isStatusActiveForMetadata(status)) return false;
        const metadata = status?.metadata || {};
        return Boolean(
            metadata.stunLikeEffect ||
                metadata.cannotUseSkills ||
                metadata.cannotUseHarmfulSkills ||
                metadata.cannotUseHelpfulSkills ||
                metadata.cannotUseAoeSkills ||
                metadata.cannotUseNonMentalSkills ||
                (Array.isArray(metadata.cannotUseSkillClasses) &&
                    metadata.cannotUseSkillClasses.length > 0) ||
                (Array.isArray(metadata.cannotUseSkillIndices) &&
                    metadata.cannotUseSkillIndices.length > 0)
        );
    });

const pickRandomEntry = (entries = []) => {
    if (!Array.isArray(entries) || !entries.length) return null;
    return entries[Math.floor(battleRandom() * entries.length)] || null;
};

const parseTrackedUnitKey = (rawValue) => {
    if (typeof rawValue !== 'string' || !rawValue) return null;
    const [username, slotRaw] = rawValue.split(':');
    const slot = Number.parseInt(slotRaw, 10);
    if (!username || !Number.isInteger(slot) || slot < 0) return null;
    return { username, slot };
};

const pickTrackedEnemyEntry = ({
    aliveEnemyEntries = [],
    opponentUsername = '',
    strategy = '',
    previousKey = '',
    mustChangeTarget = false,
}) => {
    if (!Array.isArray(aliveEnemyEntries) || !aliveEnemyEntries.length) return null;
    const normalizedStrategy =
        typeof strategy === 'string' ? strategy.trim().toLowerCase() : '';
    const previous = parseTrackedUnitKey(previousKey);
    let pool = aliveEnemyEntries.slice();
    const shouldAvoidPrevious =
        mustChangeTarget ||
        normalizedStrategy === 'nearest-other-enemy' ||
        normalizedStrategy === 'different-random-enemy';
    if (shouldAvoidPrevious && previous && pool.length > 1) {
        const filtered = pool.filter((entry) => {
            const slot = Number.isInteger(entry?.enemySlot) ? entry.enemySlot : Number.parseInt(entry?.enemySlot, 10);
            return !(opponentUsername === previous.username && slot === previous.slot);
        });
        if (filtered.length > 0) {
            pool = filtered;
        }
    }
    if (
        (normalizedStrategy === 'nearest-enemy' || normalizedStrategy === 'nearest-other-enemy') &&
        previous
    ) {
        const sameTeamPool = pool.filter(
            (entry) => entry && opponentUsername === previous.username && Number.isInteger(entry.enemySlot)
        );
        const distancePool = sameTeamPool.length > 0 ? sameTeamPool : pool;
        const entriesByDistance = distancePool
            .map((entry) => ({
                entry,
                distance: Math.abs(Number(entry.enemySlot) - previous.slot),
            }))
            .filter((entry) => Number.isFinite(entry.distance));
        if (!entriesByDistance.length) return null;
        const nearestDistance = Math.min(...entriesByDistance.map((entry) => entry.distance));
        const nearestEntries = entriesByDistance
            .filter((entry) => entry.distance === nearestDistance)
            .map((entry) => entry.entry);
        return pickRandomEntry(nearestEntries);
    }
    if (normalizedStrategy === 'lowest-hp' || normalizedStrategy === 'alive-enemy-lowest-hp') {
        const sortedByHp = pool
            .map((entry) => ({
                entry,
                hp: Math.max(0, Number(entry?.enemyUnit?.hp) || 0),
            }))
            .sort((left, right) => {
                if (left.hp !== right.hp) return left.hp - right.hp;
                return (Number(left.entry?.enemySlot) || 0) - (Number(right.entry?.enemySlot) || 0);
            });
        return sortedByHp[0]?.entry || null;
    }
    return pickRandomEntry(pool);
};

const getTemplateMetadataValue = (metadata = {}, key = '') => {
    if (!metadata || typeof metadata !== 'object' || !key) return undefined;
    if (metadata[key] !== undefined && metadata[key] !== null) {
        return metadata[key];
    }
    const normalizedKey = String(key).toLowerCase();
    const matchedEntry = Object.entries(metadata).find(([entryKey, entryValue]) => {
        if (entryValue === undefined || entryValue === null) return false;
        return String(entryKey).toLowerCase() === normalizedKey;
    });
    return matchedEntry ? matchedEntry[1] : undefined;
};

const renderTooltipTemplate = (template, metadata = {}) => {
    if (typeof template !== 'string' || !template) return template;
    const stackKey =
        typeof metadata?.unpierceableDamageReductionFlatPerStatusMetadataKey === 'string'
            ? metadata.unpierceableDamageReductionFlatPerStatusMetadataKey
            : '';
    const stackValue = stackKey ? Math.max(0, Number(metadata?.[stackKey]) || 0) : 0;
    const step = Math.max(1, Number(metadata?.unpierceableDamageReductionFlatPerStatusMetadataStep) || 1);
    const amount = Number(metadata?.unpierceableDamageReductionFlatPerStatusMetadataAmount) || 0;
    const currentUnpierceableDamageReductionFlat = stackKey
        ? Math.floor(stackValue / step) * amount
        : Number(metadata?.currentUnpierceableDamageReductionFlat) || 0;
    const templateMetadata = {
        ...(metadata || {}),
        currentUnpierceableDamageReductionFlat,
        currentUnpierceableDamageReduction: currentUnpierceableDamageReductionFlat,
    };
    return template.replace(/\{([a-zA-Z0-9_]+)\}|\[([a-zA-Z0-9_]+)\]/g, (_, braceKey, bracketKey) => {
        const key = braceKey || bracketKey || '';
        const value = getTemplateMetadataValue(templateMetadata, key);
        if (value === undefined || value === null) return '';
        return String(value);
    });
};

const refreshDerivedStatusTooltips = (targetState) => {
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    if (!statuses.length) return;
    const activeStatuses = statuses.filter((status) => (Number(status?.remainingTurns) || 0) > 0);
    statuses.forEach((status) => {
        const metadata = status?.metadata || {};
        const aggregateStatusIds = Array.isArray(metadata.tooltipAggregateStatusIds)
            ? metadata.tooltipAggregateStatusIds.filter((entry) => typeof entry === 'string' && entry)
            : [];
        const aggregateMetadataKey =
            typeof metadata.tooltipAggregateMetadataKey === 'string' && metadata.tooltipAggregateMetadataKey
                ? metadata.tooltipAggregateMetadataKey
                : '';
        if (!aggregateStatusIds.length || !aggregateMetadataKey) return;
        const aggregateSet = new Set(aggregateStatusIds);
        const total = activeStatuses.reduce((sum, entry) => {
            if (!aggregateSet.has(entry?.id)) return sum;
            return sum + Math.max(0, Number(entry?.metadata?.[aggregateMetadataKey]) || 0);
        }, 0);
        const nextMetadata = {
            ...metadata,
            [aggregateMetadataKey]: total,
        };
        if (typeof metadata.tooltipTextTemplate === 'string' && metadata.tooltipTextTemplate) {
            nextMetadata.tooltipText = renderTooltipTemplate(metadata.tooltipTextTemplate, nextMetadata);
        }
        status.metadata = nextMetadata;
    });
};

const consumeStatus = (actorState, statusId) => {
    if (!Array.isArray(actorState?.statuses)) return;
    const nextStatuses = actorState.statuses.filter((status) => status?.id !== statusId);
    if (nextStatuses.length !== actorState.statuses.length) {
        actorState.statuses = nextStatuses;
        refreshDerivedStatusTooltips(actorState);
    }
};

const getCastStartNextUsedSkillCooldownAdjustment = (castStartStatuses = []) => {
    if (!Array.isArray(castStartStatuses) || !castStartStatuses.length) {
        return { amount: 0, statusIdsToConsume: [] };
    }
    return castStartStatuses.reduce(
        (result, status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return result;
            const metadata = status?.metadata || {};
            const adjustment = Number(metadata?.nextUsedSkillCooldownAdjustment) || 0;
            if (!adjustment) return result;
            result.amount += adjustment;
            if (metadata?.consumeOnNextSkillUse !== false && typeof status?.id === 'string' && status.id) {
                result.statusIdsToConsume.push(status.id);
            }
            return result;
        },
        { amount: 0, statusIdsToConsume: [] }
    );
};

const doesEffectConditionMatch = ({
    condition,
    actorState,
    targetState,
    actorUnit,
    targetUnit,
    actorUsername = null,
    targetUsername = null,
    match = null,
}) => {
    if (!condition || typeof condition !== 'object') return true;
    const scope = condition.scope === 'target' ? 'target' : 'self';
    const scopedState = scope === 'target' ? targetState : actorState;
    if (!scopedState) return false;
    const targetRelation = typeof condition?.targetRelation === 'string' ? condition.targetRelation.trim().toLowerCase() : '';
    if (targetRelation) {
        const sameUnit = Boolean(actorUnit && targetUnit && actorUnit === targetUnit);
        const sameTeam = Boolean(
            typeof actorUsername === 'string' &&
                typeof targetUsername === 'string' &&
                actorUsername &&
                targetUsername &&
                actorUsername === targetUsername
        );
        if (targetRelation === 'self' && !sameUnit) return false;
        if (targetRelation === 'ally' && (!sameTeam || sameUnit)) return false;
        if (targetRelation === 'enemy' && sameTeam) return false;
    }
    if (condition.statusId && !hasStatus(scopedState, condition.statusId)) return false;
    if (condition.hasStunLikeEffect && !hasActiveStunLikeEffect(scopedState)) return false;
    if (condition.missingStunLikeEffect && hasActiveStunLikeEffect(scopedState)) return false;
    if (
        Array.isArray(condition?.statusIdsAny) &&
        condition.statusIdsAny.length > 0 &&
        !condition.statusIdsAny.some((statusId) => hasStatus(scopedState, statusId))
    ) {
        return false;
    }
    if (
        Array.isArray(condition?.statusIdsAll) &&
        condition.statusIdsAll.length > 0 &&
        !condition.statusIdsAll.every((statusId) => hasStatus(scopedState, statusId))
    ) {
        return false;
    }
    if (condition.missingStatusId && hasStatus(scopedState, condition.missingStatusId)) return false;
    if (
        condition.actorSkillUseCountModulo &&
        typeof condition.actorSkillUseCountModulo === 'object'
    ) {
        const skillId =
            typeof condition.actorSkillUseCountModulo.skillId === 'string'
                ? condition.actorSkillUseCountModulo.skillId
                : '';
        const divisor = Math.max(
            1,
            Math.floor(Number(condition.actorSkillUseCountModulo.divisor) || 1)
        );
        const remainder = Math.max(
            0,
            Math.floor(Number(condition.actorSkillUseCountModulo.remainder) || 0)
        ) % divisor;
        if (!skillId || getSkillUseCount(actorState, skillId) % divisor !== remainder) {
            return false;
        }
    }

    const resolveConditionalHpThresholdBonus = (bonusConfig) => {
        if (!bonusConfig || typeof bonusConfig !== 'object') return 0;
        const bonus = Number(bonusConfig.value);
        if (!Number.isFinite(bonus) || bonus === 0) return 0;
        const activeStatuses = Array.isArray(scopedState.statuses)
            ? scopedState.statuses.filter((status) => (Number(status?.remainingTurns) || 0) > 0)
            : [];
        const statusIdsAny = Array.isArray(bonusConfig.statusIdsAny)
            ? bonusConfig.statusIdsAny.filter((statusId) => typeof statusId === 'string' && statusId)
            : [];
        const statusMetadataAny = Array.isArray(bonusConfig.statusMetadataAny)
            ? bonusConfig.statusMetadataAny.filter((key) => typeof key === 'string' && key)
            : [];
        const matchesStatusId =
            statusIdsAny.length > 0 &&
            statusIdsAny.some((statusId) => activeStatuses.some((status) => status?.id === statusId));
        const matchesStatusMetadata =
            statusMetadataAny.length > 0 &&
            activeStatuses.some((status) => statusMetadataAny.some((key) => Boolean(status?.metadata?.[key])));
        return matchesStatusId || matchesStatusMetadata ? bonus : 0;
    };

    const scopedUnit = scope === 'target' ? targetUnit : actorUnit;
    const scopedUnitCharacter =
        Number.isInteger(scopedUnit?.rosterIndex) && Array.isArray(defaultCharacters)
            ? defaultCharacters[scopedUnit.rosterIndex]
            : null;
    const scopedUnitCharacterId =
        (typeof scopedUnitCharacter?.id === 'string' && scopedUnitCharacter.id) ||
        (typeof scopedUnitCharacter?.characterId === 'string' && scopedUnitCharacter.characterId) ||
        '';

    if (condition.characterId && scopedUnitCharacterId !== condition.characterId) return false;
    if (
        Array.isArray(condition.characterIdsAny) &&
        condition.characterIdsAny.length > 0 &&
        !condition.characterIdsAny.includes(scopedUnitCharacterId)
    ) {
        return false;
    }
    if (condition.missingCharacterId && scopedUnitCharacterId === condition.missingCharacterId) return false;
    if (
        Array.isArray(condition.missingCharacterIdsAny) &&
        condition.missingCharacterIdsAny.length > 0 &&
        condition.missingCharacterIdsAny.includes(scopedUnitCharacterId)
    ) {
        return false;
    }

    if (Array.isArray(condition?.missingStatusMetadataAny) && condition.missingStatusMetadataAny.length > 0) {
        const blockedKeys = condition.missingStatusMetadataAny.filter((key) => typeof key === 'string' && key);
        if (
            blockedKeys.length > 0 &&
            Array.isArray(scopedState.statuses) &&
            scopedState.statuses.some(
                (status) =>
                    status &&
                    (Number(status?.remainingTurns) || 0) > 0 &&
                    blockedKeys.some((key) => Boolean(status?.metadata?.[key]))
            )
        ) {
            return false;
        }
    }
    if (condition.statusMetadataAtLeast && typeof condition.statusMetadataAtLeast === 'object') {
        const statusId = condition.statusMetadataAtLeast.statusId;
        const metadataKey = condition.statusMetadataAtLeast.metadataKey;
        const minValue = Number(condition.statusMetadataAtLeast.value) || 0;
        if (!statusId || !metadataKey) return false;
        const status = Array.isArray(scopedState.statuses)
            ? scopedState.statuses.find(
                  (entry) => entry?.id === statusId && (Number(entry?.remainingTurns) || 0) > 0
              )
            : null;
        const metadataValue = Math.max(0, Number(status?.metadata?.[metadataKey]) || 0);
        if (metadataValue < minValue) return false;
    }
    if (condition.statusMetadataAtMost && typeof condition.statusMetadataAtMost === 'object') {
        const statusId = condition.statusMetadataAtMost.statusId;
        const metadataKey = condition.statusMetadataAtMost.metadataKey;
        const maxValue = Number(condition.statusMetadataAtMost.value) || 0;
        if (!statusId || !metadataKey) return false;
        const status = Array.isArray(scopedState.statuses)
            ? scopedState.statuses.find(
                  (entry) => entry?.id === statusId && (Number(entry?.remainingTurns) || 0) > 0
              )
            : null;
        const metadataValue = Math.max(0, Number(status?.metadata?.[metadataKey]) || 0);
        if (metadataValue > maxValue) return false;
    }
    if (condition.statusMetadataEquals && typeof condition.statusMetadataEquals === 'object') {
        const statusId = condition.statusMetadataEquals.statusId;
        const metadataKey = condition.statusMetadataEquals.metadataKey;
        const expectedValue = condition.statusMetadataEquals.value;
        if (!statusId || !metadataKey) return false;
        const status = Array.isArray(scopedState.statuses)
            ? scopedState.statuses.find(
                  (entry) => entry?.id === statusId && (Number(entry?.remainingTurns) || 0) > 0
              )
            : null;
        if (!status || status?.metadata?.[metadataKey] !== expectedValue) return false;
    }
    const sourceCurrentHpAtMost = Number(condition?.sourceCurrentHpAtMost);
    if (Number.isFinite(sourceCurrentHpAtMost)) {
        const threshold =
            sourceCurrentHpAtMost +
            resolveConditionalHpThresholdBonus(condition?.sourceCurrentHpAtMostConditionalBonus);
        const currentHp = Math.max(0, Number(scopedUnit?.hp) || 0);
        if (currentHp > threshold) return false;
    }
    const sourceCurrentHpAtLeast = Number(condition?.sourceCurrentHpAtLeast);
    if (Number.isFinite(sourceCurrentHpAtLeast)) {
        const threshold =
            sourceCurrentHpAtLeast +
            resolveConditionalHpThresholdBonus(condition?.sourceCurrentHpAtLeastConditionalBonus);
        const currentHp = Math.max(0, Number(scopedUnit?.hp) || 0);
        if (currentHp < threshold) return false;
    }
    if (condition?.targetDamageDealtThisTurnAtLeast !== undefined) {
        const minDamage = Math.max(0, Number(condition.targetDamageDealtThisTurnAtLeast) || 0);
        const targetDamageDealtThisTurn = getDamageDealtThisTurnForUnit(targetUnit, match, targetUsername);
        if (targetDamageDealtThisTurn < minDamage) return false;
    }
    if (condition?.targetDamageDealtThisTurnAtMost !== undefined) {
        const maxDamage = Math.max(0, Number(condition.targetDamageDealtThisTurnAtMost) || 0);
        const targetDamageDealtThisTurn = getDamageDealtThisTurnForUnit(targetUnit, match, targetUsername);
        if (targetDamageDealtThisTurn > maxDamage) return false;
    }
    if (scope === 'self' && condition?.sourceSkillUsesAtLeast && typeof condition.sourceSkillUsesAtLeast === 'object') {
        const skillId = condition.sourceSkillUsesAtLeast.skillId;
        const minValue = Math.max(0, Number(condition.sourceSkillUsesAtLeast.value) || 0);
        if (!skillId || getSkillUseCount(actorState, skillId) < minValue) return false;
    }
    if (scope === 'self' && condition?.sourceSkillUsesAtMost && typeof condition.sourceSkillUsesAtMost === 'object') {
        const skillId = condition.sourceSkillUsesAtMost.skillId;
        const maxValue = Math.max(0, Number(condition.sourceSkillUsesAtMost.value) || 0);
        if (!skillId || getSkillUseCount(actorState, skillId) > maxValue) return false;
    }
    if (condition?.hasAnyActiveSkillStatus) {
        const hasActiveSkillStatus = Array.isArray(scopedState.statuses)
            ? scopedState.statuses.some(
                  (status) =>
                      status &&
                      (Number(status?.remainingTurns) || 0) > 0 &&
                      typeof status?.sourceSkillId === 'string' &&
                      status.sourceSkillId
              )
            : false;
        if (!hasActiveSkillStatus) return false;
    }
    return true;
};

const isConditionalDamageOverrideOnly = (condition) => {
    if (!condition || typeof condition !== 'object') return false;
    if (!Number.isFinite(condition?.conditionalAmount)) return false;
    const recognizedKeys = new Set([
        'statusId',
        'scope',
        'conditionalAmount',
        'consumeOnMatch',
    ]);
    return Object.keys(condition).every((key) => recognizedKeys.has(key));
};

const chooseRandomOption = (options = [], excludeValue = undefined) => {
    const pool = Array.isArray(options)
        ? options.filter((entry) => entry !== undefined && entry !== null && entry !== excludeValue)
        : [];
    if (!pool.length) return excludeValue;
    return pool[Math.floor(battleRandom() * pool.length)];
};

const resolveMetadataScaledFromSourceStatus = (metadata = {}, sourceStatus = {}) => {
    const config =
        metadata?.scaleFromSourceStatusMetadata && typeof metadata.scaleFromSourceStatusMetadata === 'object'
            ? metadata.scaleFromSourceStatusMetadata
            : null;
    if (!config?.metadataKey) return metadata || {};
    const sourceMetadata = sourceStatus?.metadata && typeof sourceStatus.metadata === 'object' ? sourceStatus.metadata : {};
    const sourceValue = Math.max(0, Number(sourceMetadata?.[config.metadataKey]) || 0);
    const multiplier = Number(config.multiplier) || 0;
    const targetKeys = Array.isArray(config.targetKeys)
        ? config.targetKeys.filter((key) => typeof key === 'string' && key)
        : [];
    if (targetKeys.length <= 0) return metadata || {};

    const nextMetadata = { ...(metadata || {}) };
    targetKeys.forEach((key) => {
        nextMetadata[key] = sourceValue * multiplier;
    });
    return nextMetadata;
};

const resolveDurationFromStatusMetadata = ({ effect = {}, actorState, targetState }) => {
    const config =
        effect?.durationFromStatusMetadata && typeof effect.durationFromStatusMetadata === 'object'
            ? effect.durationFromStatusMetadata
            : null;
    if (!config?.statusId || !config?.metadataKey) return null;
    const scope = config.scope === 'self' ? 'self' : 'target';
    const scopedState = scope === 'self' ? actorState : targetState;
    const status = Array.isArray(scopedState?.statuses)
        ? scopedState.statuses.find((entry) => entry?.id === config.statusId && (Number(entry?.remainingTurns) || 0) > 0)
        : null;
    const value = Math.max(0, Number(status?.metadata?.[config.metadataKey]) || 0);
    const multiplier = Number(config.multiplier) || 1;
    const minimum = Number.isFinite(Number(config.minimum)) ? Number(config.minimum) : 0;
    const maximum = Number.isFinite(Number(config.maximum)) ? Number(config.maximum) : null;
    const resolved = Math.max(minimum, Math.floor(value * multiplier));
    return maximum === null ? resolved : Math.min(maximum, resolved);
};

const applyStatus = ({
    targetState,
    targetUnit = null,
    statusId,
    duration,
    sourceSkillId,
    sourceUsername = null,
    sourceSlot = null,
    metadata,
    fresh = false,
}) => {
    if (!targetState || !statusId) return false;
    const incomingDestructibleDefense = Math.max(
        0,
        Number(metadata?.destructibleDefensePoints) || 0
    );
    if (
        incomingDestructibleDefense > 0 &&
        hasStatusMetadataFlag(targetState, 'preventDestructibleDefenseGain')
    ) {
        return false;
    }
    const applyStackDerivedNumericKeys = (nextMetadata) => {
        if (!nextMetadata || typeof nextMetadata !== 'object') return nextMetadata;
        const stackKey =
            typeof nextMetadata?.stackMetadataKey === 'string' && nextMetadata.stackMetadataKey
                ? nextMetadata.stackMetadataKey
                : '';
        const derivedConfig =
            nextMetadata?.stackDerivedNumericKeys && typeof nextMetadata.stackDerivedNumericKeys === 'object'
                ? nextMetadata.stackDerivedNumericKeys
                : null;
        if (!stackKey || !derivedConfig) return nextMetadata;
        const stackValue = Math.max(0, Number(nextMetadata?.[stackKey]) || 0);
        const updated = { ...(nextMetadata || {}) };
        Object.entries(derivedConfig).forEach(([key, multiplier]) => {
            if (!key) return;
            updated[key] = stackValue * (Number(multiplier) || 0);
        });
        return updated;
    };
    const normalizedDuration = Math.max(0, Number(duration) || 0);
    const allowDuplicateStatusInstances = Boolean(
        metadata?.allowDuplicateStatusInstances || metadata?.allowDuplicateStatusInstance
    );
    const bypassTargetNonDamageIgnores = Boolean(metadata?.bypassTargetNonDamageIgnores);
    if (!bypassTargetNonDamageIgnores) {
        const harmful = Boolean(metadata?.harmful);
        if (harmful && hasStatusMetadataFlag(targetState, 'ignoreHarmfulNonDamageEffects')) {
            return false;
        }
        if (!harmful && doesTargetIgnoreHelpfulNonDamageEffects(targetState)) {
            return false;
        }
    }
    const existing = allowDuplicateStatusInstances
        ? null
        : targetState.statuses.find((status) => status?.id === statusId);
    if (existing) {
        const addToExistingDuration = Math.max(
            0,
            Number(metadata?.addToExistingDuration) || 0
        );
        existing.remainingTurns = addToExistingDuration > 0
            ? Math.max(0, Number(existing.remainingTurns) || 0) + addToExistingDuration
            : Math.max(existing.remainingTurns || 0, normalizedDuration);
        existing.sourceSkillId = sourceSkillId || existing.sourceSkillId;
        existing.sourceUsername = sourceUsername || existing.sourceUsername || null;
        existing.sourceSlot = Number.isInteger(sourceSlot) ? sourceSlot : existing.sourceSlot ?? null;
        let nextMetadata = metadata?.replaceExistingStatusMetadata
            ? { ...(metadata || {}) }
            : { ...(existing.metadata || {}), ...(metadata || {}) };
        delete nextMetadata.replaceExistingStatusMetadata;
        delete nextMetadata.addToExistingDuration;
        const mergeNumericAddKeys = Array.isArray(metadata?.mergeNumericAddKeys)
            ? metadata.mergeNumericAddKeys.filter((key) => typeof key === 'string' && key)
            : [];
        mergeNumericAddKeys.forEach((key) => {
            const previousValue = Number(existing?.metadata?.[key]) || 0;
            const incomingValue = Number(metadata?.[key]) || 0;
            nextMetadata[key] = previousValue + incomingValue;
        });
        const doubleNumericMetadataKeys = Array.isArray(metadata?.doubleNumericMetadataKeys)
            ? metadata.doubleNumericMetadataKeys.filter((key) => typeof key === 'string' && key)
            : [];
        doubleNumericMetadataKeys.forEach((key) => {
            const previousValue = Number(existing?.metadata?.[key]) || 0;
            nextMetadata[key] = previousValue * 2;
        });
        const stackKey =
            typeof metadata?.stackMetadataKey === 'string' && metadata.stackMetadataKey
                ? metadata.stackMetadataKey
                : '';
        if (stackKey) {
            const delta = Number(metadata?.stackDelta) || 0;
            const cap = Math.max(1, Number(metadata?.stackMax) || 1);
            const previous = Math.max(0, Number(existing?.metadata?.[stackKey]) || 0);
            nextMetadata[stackKey] = Math.min(cap, Math.max(0, previous + delta));
        }
        nextMetadata = applyStackDerivedNumericKeys(nextMetadata);
        if (
            Number(nextMetadata?.turnEndDamage) > 0 &&
            nextMetadata?.triggerOnApply === undefined
        ) {
            nextMetadata.triggerOnApply = true;
        }
        const tooltipTemplate =
            typeof metadata?.tooltipTextTemplate === 'string' && metadata.tooltipTextTemplate
                ? metadata.tooltipTextTemplate
                : typeof existing?.metadata?.tooltipTextTemplate === 'string' && existing.metadata.tooltipTextTemplate
                ? existing.metadata.tooltipTextTemplate
                : '';
        if (tooltipTemplate) {
            nextMetadata.tooltipText = renderTooltipTemplate(tooltipTemplate, nextMetadata);
        }
        const prevBonuses =
            existing?.metadata?.skillDamageBonuses &&
            typeof existing.metadata.skillDamageBonuses === 'object'
                ? existing.metadata.skillDamageBonuses
                : null;
        const incomingBonuses =
            metadata?.skillDamageBonuses && typeof metadata.skillDamageBonuses === 'object'
                ? metadata.skillDamageBonuses
                : null;
        if (prevBonuses || incomingBonuses) {
            const mergedBonuses = { ...(prevBonuses || {}) };
            Object.entries(incomingBonuses || {}).forEach(([skillId, value]) => {
                mergedBonuses[skillId] = (Number(mergedBonuses[skillId]) || 0) + (Number(value) || 0);
            });
            nextMetadata.skillDamageBonuses = mergedBonuses;
        }
        const mergeObjectNumericAddKeys = Array.isArray(metadata?.mergeObjectNumericAddKeys)
            ? metadata.mergeObjectNumericAddKeys.filter((key) => typeof key === 'string' && key)
            : [];
        mergeObjectNumericAddKeys.forEach((key) => {
            const previousObject =
                existing?.metadata?.[key] && typeof existing.metadata[key] === 'object' ? existing.metadata[key] : {};
            const incomingObject = metadata?.[key] && typeof metadata[key] === 'object' ? metadata[key] : {};
            const mergedObject = { ...previousObject };
            Object.entries(incomingObject).forEach(([entryKey, value]) => {
                mergedObject[entryKey] = (Number(mergedObject[entryKey]) || 0) + (Number(value) || 0);
            });
            nextMetadata[key] = mergedObject;
        });
        existing.metadata = nextMetadata;
        const randomizeOnRefreshConfig =
            nextMetadata?.randomizeMetadataKeyFromOptions &&
            typeof nextMetadata.randomizeMetadataKeyFromOptions === 'object'
                ? nextMetadata.randomizeMetadataKeyFromOptions
                : null;
        if (randomizeOnRefreshConfig) {
            const metadataKey =
                typeof randomizeOnRefreshConfig.metadataKey === 'string' &&
                randomizeOnRefreshConfig.metadataKey
                    ? randomizeOnRefreshConfig.metadataKey
                    : '';
            const options = Array.isArray(randomizeOnRefreshConfig.options)
                ? randomizeOnRefreshConfig.options
                : Array.isArray(randomizeOnRefreshConfig.values)
                ? randomizeOnRefreshConfig.values
                : [];
            if (metadataKey && options.length > 0) {
                const currentValue = existing.metadata?.[metadataKey];
                existing.metadata[metadataKey] = chooseRandomOption(
                    options.filter(
                        (entry) =>
                            !Boolean(randomizeOnRefreshConfig.excludeCurrentValue) ||
                            entry !== currentValue
                    ),
                    currentValue
                );
            }
        }
        existing.fresh = Boolean(fresh);
        const applyStatusAtStack = nextMetadata?.applyStatusAtStack;
        if (applyStatusAtStack && typeof applyStatusAtStack === 'object') {
            const stackKey =
                typeof applyStatusAtStack.metadataKey === 'string' && applyStatusAtStack.metadataKey
                    ? applyStatusAtStack.metadataKey
                    : '';
            const stackValue = Math.max(0, Number(nextMetadata?.[stackKey]) || 0);
            const threshold = Math.max(1, Number(applyStatusAtStack.value) || 1);
            if (stackKey && stackValue >= threshold && applyStatusAtStack.statusId) {
                applyStatus({
                    targetState,
                    targetUnit,
                    statusId: applyStatusAtStack.statusId,
                    duration: applyStatusAtStack.duration,
                    sourceSkillId: sourceSkillId || null,
                    sourceUsername: sourceUsername || null,
                    sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
                    metadata: applyStatusAtStack.metadata || {},
                    fresh: false,
                });
            }
        }
        refreshDerivedStatusTooltips(targetState);
        return true;
    }
    let createdMetadata =
        typeof metadata?.stackMetadataKey === 'string' &&
        metadata.stackMetadataKey &&
        typeof metadata?.tooltipTextTemplate === 'string' &&
        metadata.tooltipTextTemplate
            ? {
                  ...(metadata || {}),
              }
            : metadata || {};
    if (createdMetadata && typeof createdMetadata === 'object') {
        createdMetadata = { ...createdMetadata };
        delete createdMetadata.replaceExistingStatusMetadata;
    }
    if (typeof metadata?.stackMetadataKey === 'string' && metadata.stackMetadataKey) {
        const stackKey = metadata.stackMetadataKey;
        const cap = Math.max(1, Number(metadata?.stackMax) || 1);
        const initialFromMetadata = Number(metadata?.[stackKey]);
        const initialFromDelta = Number(metadata?.stackDelta);
        const fallbackInitial = Number.isFinite(initialFromDelta) ? initialFromDelta : 1;
        const normalizedInitial = Number.isFinite(initialFromMetadata) ? initialFromMetadata : fallbackInitial;
        createdMetadata = {
            ...(createdMetadata || {}),
            [stackKey]: Math.min(cap, Math.max(0, normalizedInitial)),
        };
    }
    createdMetadata = applyStackDerivedNumericKeys(createdMetadata);
    if (
        Number(createdMetadata?.turnEndDamage) > 0 &&
        createdMetadata?.triggerOnApply === undefined
    ) {
        createdMetadata.triggerOnApply = true;
    }
    const randomizeOnApplyConfig =
        createdMetadata?.randomizeMetadataKeyFromOptions &&
        typeof createdMetadata.randomizeMetadataKeyFromOptions === 'object'
            ? createdMetadata.randomizeMetadataKeyFromOptions
            : null;
    if (randomizeOnApplyConfig) {
        const metadataKey =
            typeof randomizeOnApplyConfig.metadataKey === 'string' && randomizeOnApplyConfig.metadataKey
                ? randomizeOnApplyConfig.metadataKey
                : '';
        const options = Array.isArray(randomizeOnApplyConfig.options)
            ? randomizeOnApplyConfig.options
            : Array.isArray(randomizeOnApplyConfig.values)
            ? randomizeOnApplyConfig.values
            : [];
        if (metadataKey && options.length > 0) {
            const currentValue = createdMetadata?.[metadataKey];
            const chosenValue = chooseRandomOption(
                options.filter((entry) => !Boolean(randomizeOnApplyConfig.excludeCurrentValue) || entry !== currentValue),
                currentValue
            );
            createdMetadata[metadataKey] = chosenValue;
        }
    }
    if (typeof metadata?.tooltipTextTemplate === 'string' && metadata.tooltipTextTemplate) {
        createdMetadata.tooltipText = renderTooltipTemplate(metadata.tooltipTextTemplate, createdMetadata);
    }
    const createdStatus = {
        id: statusId,
        remainingTurns: normalizedDuration,
        sourceSkillId: sourceSkillId || null,
        sourceUsername: sourceUsername || null,
        sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
        metadata: createdMetadata,
        fresh: Boolean(fresh),
    };
    targetState.statuses.push(createdStatus);
    const healOnApplyFlat = Math.max(0, Number(createdStatus?.metadata?.healOnApplyFlat) || 0);
    if (healOnApplyFlat > 0 && targetUnit) {
        applyHealToUnit(targetUnit, healOnApplyFlat, {
            sourceSkillId: sourceSkillId || null,
            sourceUsername: sourceUsername || null,
            sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
        });
    }
    const removeStatusIdsOnApply = Array.isArray(createdStatus?.metadata?.removeStatusIdsOnApply)
        ? createdStatus.metadata.removeStatusIdsOnApply.filter((id) => typeof id === 'string' && id)
        : [];
    if (removeStatusIdsOnApply.length > 0) {
        targetState.statuses = targetState.statuses.filter(
            (status) => !removeStatusIdsOnApply.includes(status?.id)
        );
    }
    const applyStatusAtStack = createdStatus?.metadata?.applyStatusAtStack;
    if (applyStatusAtStack && typeof applyStatusAtStack === 'object') {
        const stackKey =
            typeof applyStatusAtStack.metadataKey === 'string' && applyStatusAtStack.metadataKey
                ? applyStatusAtStack.metadataKey
                : '';
        const stackValue = Math.max(0, Number(createdStatus?.metadata?.[stackKey]) || 0);
        const threshold = Math.max(1, Number(applyStatusAtStack.value) || 1);
        if (stackKey && stackValue >= threshold && applyStatusAtStack.statusId) {
            applyStatus({
                targetState,
                targetUnit,
                statusId: applyStatusAtStack.statusId,
                duration: applyStatusAtStack.duration,
                sourceSkillId: sourceSkillId || null,
                sourceUsername: sourceUsername || null,
                sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
                metadata: applyStatusAtStack.metadata || {},
                fresh: false,
            });
        }
    }
    refreshDerivedStatusTooltips(targetState);
    return true;
};

const applyParasiteAbsorptionState = ({
    targetState,
    kind = 'negative',
    variant = 'random',
    sourceSkillId = null,
    sourceUsername = null,
    sourceSlot = null,
    fresh = true,
}) => {
    if (!targetState) return;
    const negativeStates = {
        damage: {
            statusId: 'parasite_negative_absorption_damage',
            icon: PARASITE_ICONS.negativeDamage,
            metadata: {
                harmful: true,
                infiniteDuration: true,
                turnEndDamage: 5,
                afflictionDamage: true,
                mergeNumericAddKeys: ['turnEndDamage'],
                statusIconUrl: PARASITE_ICONS.negativeDamage,
                specialStatusVisual: 'parasite-negative-single',
                tooltipTextTemplate:
                    'Negative Absorption: This character takes {turnEndDamage} affliction damage each turn.',
            },
        },
        nonaffliction: {
            statusId: 'parasite_negative_absorption_nonaffliction',
            icon: PARASITE_ICONS.negativeNonAffliction,
            metadata: {
                harmful: true,
                infiniteDuration: true,
                NonAfflictionDamageDebuff: 5,
                mergeNumericAddKeys: ['NonAfflictionDamageDebuff'],
                statusIconUrl: PARASITE_ICONS.negativeNonAffliction,
                specialStatusVisual: 'parasite-negative-single',
                tooltipTextTemplate:
                    'Negative Absorption: This character deals {NonAfflictionDamageDebuff} less non-affliction damage.',
            },
        },
        affliction: {
            statusId: 'parasite_negative_absorption_affliction',
            icon: PARASITE_ICONS.negativeAffliction,
            metadata: {
                harmful: true,
                infiniteDuration: true,
                nonAfflictionDamageTakenBonusFlat: 5,
                mergeNumericAddKeys: ['nonAfflictionDamageTakenBonusFlat'],
                statusIconUrl: PARASITE_ICONS.negativeAffliction,
                specialStatusVisual: 'parasite-negative-single',
                tooltipTextTemplate:
                    'Negative Absorption: This character takes {nonAfflictionDamageTakenBonusFlat} more non-affliction damage.',
            },
        },
    };
    const positiveStates = {
        damage: {
            statusId: 'parasite_positive_absorption_damage',
            icon: PARASITE_ICONS.positiveDamage,
            metadata: {
                infiniteDuration: true,
                nonAfflictionDamageBonusFlat: 5,
                mergeNumericAddKeys: ['nonAfflictionDamageBonusFlat'],
                statusIconUrl: PARASITE_ICONS.positiveDamage,
                specialStatusVisual: 'parasite-positive-single',
                tooltipTextTemplate:
                    'Positive Absorption: This character deals {nonAfflictionDamageBonusFlat} additional non-affliction damage.',
            },
        },
        defense: {
            statusId: 'parasite_positive_absorption_defense',
            icon: PARASITE_ICONS.positiveDefense,
            metadata: {
                infiniteDuration: true,
                unpierceableDamageReductionPercent: 5,
                mergeNumericAddKeys: ['unpierceableDamageReductionPercent'],
                statusIconUrl: PARASITE_ICONS.positiveDefense,
                specialStatusVisual: 'parasite-positive-single',
                tooltipTextTemplate:
                    'Positive Absorption: This character has {unpierceableDamageReductionPercent}% unpierceable damage reduction.',
            },
        },
        regen: {
            statusId: 'parasite_positive_absorption_regen',
            icon: PARASITE_ICONS.positiveRegen,
            metadata: {
                infiniteDuration: true,
                turnEndHealFlat: 5,
                mergeNumericAddKeys: ['turnEndHealFlat'],
                statusIconUrl: PARASITE_ICONS.positiveRegen,
                specialStatusVisual: 'parasite-positive-single',
                tooltipTextTemplate:
                    'Positive Absorption: This character heals {turnEndHealFlat} HP each turn.',
            },
        },
    };
    const selectedPool = kind === 'positive' ? positiveStates : negativeStates;
    const selectedKeys = Object.keys(selectedPool);
    const applyEntry = (entry) => {
        applyStatus({
            targetState,
            statusId: entry.statusId,
            duration: 99,
            sourceSkillId,
            sourceUsername,
            sourceSlot,
            metadata: entry.metadata,
            fresh,
        });
    };
    if (variant === 'complete') {
        if (kind === 'positive') {
            applyStatus({
                targetState,
                statusId: 'parasite_positive_absorption_complete',
                duration: 99,
                sourceSkillId,
                sourceUsername,
                sourceSlot,
                metadata: {
                    infiniteDuration: true,
                    nonAfflictionDamageBonusFlat: 5,
                    unpierceableDamageReductionPercent: 5,
                    turnEndHealFlat: 5,
                    mergeNumericAddKeys: [
                        'nonAfflictionDamageBonusFlat',
                        'unpierceableDamageReductionPercent',
                        'turnEndHealFlat',
                    ],
                    statusIconUrl: PARASITE_ICONS.positiveComplete,
                    specialStatusVisual: 'parasite-positive-complete',
                    tooltipTextTemplate:
                        'Complete Positive Absorption: This character deals {nonAfflictionDamageBonusFlat} additional non-affliction damage, has {unpierceableDamageReductionPercent}% unpierceable damage reduction, and heals {turnEndHealFlat} HP each turn.',
                },
                fresh,
            });
            return;
        }
        applyStatus({
            targetState,
            statusId: 'parasite_negative_absorption_complete',
            duration: 99,
            sourceSkillId,
            sourceUsername,
            sourceSlot,
            metadata: {
                harmful: true,
                infiniteDuration: true,
                turnEndDamage: 5,
                afflictionDamage: true,
                NonAfflictionDamageDebuff: 5,
                nonAfflictionDamageTakenBonusFlat: 5,
                mergeNumericAddKeys: [
                    'turnEndDamage',
                    'NonAfflictionDamageDebuff',
                    'nonAfflictionDamageTakenBonusFlat',
                ],
                statusIconUrl: PARASITE_ICONS.negativeComplete,
                specialStatusVisual: 'parasite-negative-complete',
                tooltipTextTemplate:
                    'Complete Negative Absorption: This character takes {turnEndDamage} affliction damage each turn, deals {NonAfflictionDamageDebuff} less non-affliction damage, and takes {nonAfflictionDamageTakenBonusFlat} more non-affliction damage.',
            },
            fresh,
        });
        return;
    }
    const resolvedKey = selectedPool[variant] ? variant : selectedKeys[Math.floor(battleRandom() * selectedKeys.length)];
    applyEntry(selectedPool[resolvedKey]);
};

const applyExpireReplacementStatus = ({
    pendingExpireStatuses,
    sourceStatus,
    replacement,
}) => {
    if (!replacement || typeof replacement !== 'object' || !replacement.statusId) return;
    const inheritSourceMetadata = Boolean(
        replacement?.inheritSourceMetadata || replacement?.metadata?.inheritSourceMetadata
    );
    const sourceMetadata =
        sourceStatus?.metadata && typeof sourceStatus.metadata === 'object' ? sourceStatus.metadata : {};
    const replacementMetadata = {
        ...(inheritSourceMetadata ? sourceMetadata : {}),
        ...(replacement.metadata || {}),
    };
    delete replacementMetadata.inheritSourceMetadata;
    applyStatus({
        targetState: { statuses: pendingExpireStatuses },
        statusId: replacement.statusId,
        duration: replacement.duration,
        sourceSkillId:
            typeof replacement.sourceSkillId === 'string' && replacement.sourceSkillId
                ? replacement.sourceSkillId
                : sourceStatus?.sourceSkillId || null,
        sourceUsername:
            typeof replacement.sourceUsername === 'string' && replacement.sourceUsername
                ? replacement.sourceUsername
                : sourceStatus?.sourceUsername || null,
        sourceSlot: Number.isInteger(replacement.sourceSlot)
            ? replacement.sourceSlot
            : Number.isInteger(sourceStatus?.sourceSlot)
            ? sourceStatus.sourceSlot
            : null,
        metadata: replacementMetadata,
        fresh: false,
    });
};

const queueExpireReplacementStatuses = ({
    pendingExpireStatuses,
    sourceStatus,
    actorState,
    targetState,
    actorUnit,
    targetUnit,
    actorUsername,
    targetUsername,
    replacements,
}) => {
    const entries = Array.isArray(replacements)
        ? replacements
        : replacements?.statusId
        ? [replacements]
        : [];
    entries.forEach((replacement) => {
        if (!replacement?.statusId) return;
        if (
            replacement.condition &&
            !doesEffectConditionMatch({
                condition: replacement.condition,
                actorState,
                targetState,
                actorUnit,
                targetUnit,
                actorUsername,
                targetUsername,
            })
        ) {
            return;
        }
        applyExpireReplacementStatus({
            pendingExpireStatuses,
            sourceStatus,
            replacement,
        });
    });
};

const refreshStatusOnTeam = ({ match, username, statusId, duration }) => {
    if (!match || !username || !statusId) return;
    const units = Array.isArray(match.board?.[username]) ? match.board[username] : [];
    const normalizedDuration = Math.max(0, Number(duration) || 0);
    units.forEach((unit) => {
        if (!unit || unit.alive === false) return;
        const state = ensureUnitStateShape(unit);
        const statuses = Array.isArray(state.statuses) ? state.statuses : [];
        statuses.forEach((status) => {
            if (status?.id !== statusId) return;
            if ((Number(status?.remainingTurns) || 0) <= 0) return;
            status.remainingTurns = normalizedDuration;
        });
    });
};

const normalizeTargetSelection = (selection) => {
    const arr = Array.isArray(selection) ? selection : selection ? [selection] : [];
    return arr
        .map((target) => ({
            username: target?.username,
            slot: Number.parseInt(target?.slot, 10),
        }))
        .filter((target) => target.username && Number.isInteger(target.slot) && target.slot >= 0);
};

const setUnitHpFromSnapshot = (unit, snapshotKey) => {
    if (!unit || !snapshotKey) return false;
    const state = ensureUnitStateShape(unit);
    const snapshots = state?.snapshots && typeof state.snapshots === 'object' ? state.snapshots : {};
    const snapshotValue = Number(snapshots[snapshotKey]);
    if (!Number.isFinite(snapshotValue)) return false;
    unit.hp = Math.max(0, snapshotValue);
    unit.alive = unit.hp > 0;
    return true;
};

const resolveScalarEffectAmount = ({ effect, actorUnit, targetUnit = null }) => {
    let amount = Number(effect?.amount) || 0;
    if (Boolean(effect?.metadata?.amountFromSourceCurrentHp)) {
        amount += Math.max(0, Number(actorUnit?.hp) || 0);
    }
    if (Boolean(effect?.metadata?.amountFromSourceMissingHp)) {
        amount += Math.max(0, DEFAULT_HP - Math.max(0, Number(actorUnit?.hp) || 0));
    }
    if (Boolean(effect?.metadata?.amountFromTargetCurrentHp)) {
        amount += Math.max(0, Number(targetUnit?.hp) || 0);
    }
    return Math.max(0, amount);
};

const getOutgoingDamageCap = (actorState, actorUnit = null) => {
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    let cap = null;
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, actorUnit)) return;
        const nextCap = Number(status?.metadata?.maxDamageOutput);
        if (!Number.isFinite(nextCap) || nextCap < 0) return;
        cap = cap === null ? nextCap : Math.min(cap, nextCap);
    });
    return cap;
};

const resolveStatusMetadataThresholdAdjustment = ({
    actorState,
    targetState,
    config,
    valueKey = 'amount',
}) => {
    if (!config || typeof config !== 'object' || !config.statusId || !config.metadataKey) return 0;
    const scope = config.scope === 'target' ? 'target' : 'self';
    const scopedState = scope === 'target' ? targetState : actorState;
    const status = Array.isArray(scopedState?.statuses)
        ? scopedState.statuses.find(
              (entry) => entry?.id === config.statusId && (Number(entry?.remainingTurns) || 0) > 0
          )
        : null;
    if (!status?.metadata) return 0;
    const currentValue = Math.max(0, Number(status.metadata[config.metadataKey]) || 0);
    const thresholds = Array.isArray(config.thresholds) ? config.thresholds : [];
    const match = thresholds
        .filter((entry) => currentValue >= Math.max(0, Number(entry?.atLeast) || 0))
        .sort((a, b) => (Number(b?.atLeast) || 0) - (Number(a?.atLeast) || 0))[0];
    if (!match) return 0;
    const adjustment = Number(match?.[valueKey]) || 0;
    const consume = Math.max(0, Number(match?.consume) || 0);
    if (consume > 0) {
        status.metadata[config.metadataKey] = Math.max(0, currentValue - consume);
        if (typeof status.metadata.tooltipTextTemplate === 'string' && status.metadata.tooltipTextTemplate) {
            status.metadata.tooltipText = renderTooltipTemplate(status.metadata.tooltipTextTemplate, status.metadata);
        }
    }
    return adjustment;
};

const countAliveTeamMembersForScaling = ({
    match,
    username,
    characterId = '',
    statusId = '',
    includeSelf = true,
    sourceSlot = null,
}) => {
    if (!match || !username) return 0;
    const teamUnits = Array.isArray(match.board?.[username]) ? match.board[username] : [];
    return teamUnits.reduce((count, unit, slot) => {
        if (!unit || unit.alive === false) return count;
        if (!includeSelf && Number.isInteger(sourceSlot) && Number(slot) === Number(sourceSlot)) return count;
        const character =
            Number.isInteger(unit?.rosterIndex) && Array.isArray(defaultCharacters)
                ? defaultCharacters[unit.rosterIndex]
                : null;
        const matchesCharacter =
            characterId && (character?.characterId === characterId || character?.id === characterId);
        const state = ensureUnitStateShape(unit);
        const matchesStatus =
            statusId &&
            Array.isArray(state.statuses) &&
            state.statuses.some(
                (status) => status?.id === statusId && (Number(status?.remainingTurns) || 0) > 0
            );
        return matchesCharacter || matchesStatus ? count + 1 : count;
    }, 0);
};

const getAliveTeamMemberScalingBonus = ({ metadata, match, username, sourceSlot = null }) => {
    const teamScaling = metadata?.bonusPerAliveTeamMember;
    if (!teamScaling || typeof teamScaling !== 'object') return 0;
    const count = countAliveTeamMembersForScaling({
        match,
        username,
        characterId: typeof teamScaling.characterId === 'string' ? teamScaling.characterId : '',
        statusId: typeof teamScaling.statusId === 'string' ? teamScaling.statusId : '',
        includeSelf: teamScaling.includeSelf !== false,
        sourceSlot,
    });
    return count * (Number(teamScaling.amount) || 0);
};

const resolveEffectDamageAmount = ({
    effect,
    actorState,
    actorUnit,
    targetState,
    targetUnit = null,
    skillClasses = [],
    match = null,
    actorUsername = '',
    actorSlot = null,
    targetUsername = '',
}) => {
    let amount = Number(effect?.amount) || 0;
    if (Boolean(effect?.metadata?.fixedDamage)) {
        return Math.max(0, amount);
    }
    if (
        (Array.isArray(actorState?.statuses) ? actorState.statuses : []).some(
            (status) =>
                isStatusActiveForMetadata(status, actorUnit) &&
                Math.max(0, Number(status?.metadata?.destructibleDefensePoints) || 0) > 0
        )
    ) {
        amount += Math.max(
            0,
            Number(effect?.metadata?.bonusDamageIfActorHasDestructibleDefense) || 0
        );
    }
    // A damage effect can name its own classes (e.g. the physical half of a mixed skill), the same
    // way the damage queue below reads effect.metadata.skillClasses.
    const effectiveSkillClasses = Array.isArray(effect?.metadata?.skillClasses)
        ? [...effect.metadata.skillClasses]
        : Array.isArray(skillClasses)
        ? [...skillClasses]
        : [];
    if (Boolean(effect?.metadata?.afflictionDamage) && !hasSkillClass(effectiveSkillClasses, 'affliction')) {
        effectiveSkillClasses.push('affliction');
    }
    const afflictionDamage =
        hasSkillClass(effectiveSkillClasses, 'affliction') || Boolean(effect?.metadata?.afflictionDamage);
    const sourceTotals = getStatusMetadataTotals(actorState);
    const classScopedSourceTotals = getSourceClassScopedDamageModifiers(actorState, effectiveSkillClasses);
    amount += (Number(sourceTotals.damageBonusFlat) || 0) - (Number(sourceTotals.damageDebuffFlat) || 0);
    // Area damage (the enemy team or the other enemies) gets the source's area bonus (Aerodactyl's Gust).
    // (A skill's extra hit on the same targets, e.g. a Mega bonus, sets noAreaBonus so it isn't counted twice.)
    if (AREA_EFFECT_SCOPES.has(String(effect?.scope || '').trim().toLowerCase()) && !effect?.metadata?.noAreaBonus) {
        amount += Math.max(0, Number(getStatusMetadataSum(actorState, 'aoeSkillDamageBonusFlat')) || 0);
    }
    amount += resolveStatusMetadataThresholdAdjustment({
        actorState,
        targetState,
        config: effect?.metadata?.bonusFromStatusMetadataThresholds,
        valueKey: 'bonus',
    });
    amount +=
        (Number(classScopedSourceTotals.damageBonusFlat) || 0) -
        (Number(classScopedSourceTotals.damageDebuffFlat) || 0);
    amount *= Math.max(0, Number(classScopedSourceTotals.damageMultiplier) || 0);
    if (!afflictionDamage && !Boolean(effect?.metadata?.ignoreSourceNonAfflictionDamageBonus)) {
        amount +=
            (Number(sourceTotals.nonAfflictionDamageBonusFlat) || 0) -
            (Number(sourceTotals.nonAfflictionDamageDebuffFlat) || 0);
        amount +=
            (Number(classScopedSourceTotals.nonAfflictionDamageBonusFlat) || 0) -
            (Number(classScopedSourceTotals.nonAfflictionDamageDebuffFlat) || 0);
        amount *=
            Math.max(0, Number(sourceTotals.nonAfflictionDamageMultiplier) || 1) *
            Math.max(0, Number(classScopedSourceTotals.nonAfflictionDamageMultiplier) || 1);
    }
    if (hasActiveStunLikeEffect(targetState)) {
        amount += Math.max(0, Number(effect?.metadata?.bonusDamageWhenTargetStunned) || 0);
    }
    const applyStackBonus = (currentAmount) => {
        let nextAmount = currentAmount;
        const stackBonus = effect?.metadata?.bonusPerStatusMetadata;
        if (!stackBonus || typeof stackBonus !== 'object') return nextAmount;
        const statusId = stackBonus.statusId;
        const metadataKey = stackBonus.metadataKey;
        const multiplier = Number(stackBonus.multiplier) || 0;
        if (!statusId || !metadataKey || multiplier === 0) return nextAmount;
        const scope = stackBonus.scope === 'self' ? 'self' : 'target';
        const scopedState = scope === 'self' ? actorState : targetState;
        const scopedStatus = Array.isArray(scopedState?.statuses)
            ? scopedState.statuses.find(
                  (status) => status?.id === statusId && (Number(status?.remainingTurns) || 0) > 0
              )
            : null;
        const value = Math.max(0, Number(scopedStatus?.metadata?.[metadataKey]) || 0);
        nextAmount += value * multiplier;
        if (Boolean(stackBonus.consumeStatus) && scopedStatus) {
            consumeStatus(scopedState, statusId);
        }
        return nextAmount;
    };
    const condition = effect?.condition;
    if (!condition || !condition.statusId) {
        let resolvedAmount = applyStackBonus(amount);
        if (condition?.missingStatusId && hasStatus(targetState, condition.missingStatusId)) {
            resolvedAmount = applyStackBonus(amount);
        }
        if (Boolean(effect?.metadata?.amountFromSourceMissingHp)) {
            const currentHp = Math.max(0, Number(actorUnit?.hp) || 0);
            resolvedAmount += Math.max(0, DEFAULT_HP - currentHp);
        }
        if (Boolean(effect?.metadata?.amountFromSourceCurrentHp)) {
            resolvedAmount += Math.max(0, Number(actorUnit?.hp) || 0);
        }
        if (Boolean(effect?.metadata?.amountFromTargetDamageDealtThisTurn)) {
            const targetDamageDealtThisTurn = getDamageDealtThisTurnForUnit(targetUnit, match, targetUsername);
            const maxValue = Number(effect?.metadata?.amountFromTargetDamageDealtThisTurnMax);
            resolvedAmount += Number.isFinite(maxValue)
                ? Math.min(Math.max(0, maxValue), targetDamageDealtThisTurn)
                : targetDamageDealtThisTurn;
        }
        resolvedAmount += getAliveTeamMemberScalingBonus({
            metadata: effect?.metadata,
            match,
            username: actorUsername,
            sourceSlot: actorSlot,
        });
        const outgoingCap = getOutgoingDamageCap(actorState, actorUnit);
        return outgoingCap === null ? resolvedAmount : Math.min(resolvedAmount, outgoingCap);
    }
    const scope = condition.scope === 'target' ? 'target' : 'self';
    const scopedState = scope === 'target' ? targetState : actorState;
    if (!hasStatus(scopedState, condition.statusId)) {
        let resolvedAmount = applyStackBonus(amount);
        if (Boolean(effect?.metadata?.amountFromSourceMissingHp)) {
            const currentHp = Math.max(0, Number(actorUnit?.hp) || 0);
            resolvedAmount += Math.max(0, DEFAULT_HP - currentHp);
        }
        if (Boolean(effect?.metadata?.amountFromSourceCurrentHp)) {
            resolvedAmount += Math.max(0, Number(actorUnit?.hp) || 0);
        }
        if (Boolean(effect?.metadata?.amountFromTargetDamageDealtThisTurn)) {
            const targetDamageDealtThisTurn = getDamageDealtThisTurnForUnit(targetUnit, match, targetUsername);
            const maxValue = Number(effect?.metadata?.amountFromTargetDamageDealtThisTurnMax);
            resolvedAmount += Number.isFinite(maxValue)
                ? Math.min(Math.max(0, maxValue), targetDamageDealtThisTurn)
                : targetDamageDealtThisTurn;
        }
        resolvedAmount += getAliveTeamMemberScalingBonus({
            metadata: effect?.metadata,
            match,
            username: actorUsername,
            sourceSlot: actorSlot,
        });
        return resolvedAmount;
    }
    if (Number.isFinite(condition.conditionalAmount)) {
        amount = Number(condition.conditionalAmount) || amount;
    }
    if (condition.consumeOnMatch) {
        consumeStatus(scopedState, condition.statusId);
    }
    let resolvedAmount = applyStackBonus(amount);
    if (Boolean(effect?.metadata?.amountFromSourceMissingHp)) {
        const currentHp = Math.max(0, Number(actorUnit?.hp) || 0);
        resolvedAmount += Math.max(0, DEFAULT_HP - currentHp);
    }
    if (Boolean(effect?.metadata?.amountFromSourceCurrentHp)) {
        resolvedAmount += Math.max(0, Number(actorUnit?.hp) || 0);
    }
    resolvedAmount += getAliveTeamMemberScalingBonus({
        metadata: effect?.metadata,
        match,
        username: actorUsername,
        sourceSlot: actorSlot,
    });
    const missingHpStep = Math.max(0, Number(effect?.metadata?.amountFromSourceMissingHpStep) || 0);
    const missingHpDivisor = Math.max(1, Number(effect?.metadata?.amountFromSourceMissingHpDivisor) || 0);
    if (missingHpStep > 0 && missingHpDivisor > 0) {
        const currentHp = Math.max(0, Number(actorUnit?.hp) || 0);
        const missingHp = Math.max(0, DEFAULT_HP - currentHp);
        resolvedAmount += Math.floor(missingHp / missingHpDivisor) * missingHpStep;
    }
    const outgoingCap = getOutgoingDamageCap(actorState, actorUnit);
    return outgoingCap === null ? resolvedAmount : Math.min(resolvedAmount, outgoingCap);
};

const resolveEffectChancePercent = ({
    effect,
    actorState,
    actorUnit = null,
    targetState = null,
    targetUnit = null,
    match = null,
}) => {
    let chance = Number(effect?.chance);
    if (!Number.isFinite(chance)) return chance;
    if (isChanceCertainDuringWeather(match, effect)) return 100;
    const stackBonus = effect?.metadata?.chancePerStatusMetadata;
    if (stackBonus && typeof stackBonus === 'object') {
        const statusId = typeof stackBonus.statusId === 'string' ? stackBonus.statusId : '';
        const metadataKey = typeof stackBonus.metadataKey === 'string' ? stackBonus.metadataKey : '';
        const multiplier = Number(stackBonus.multiplier) || 0;
        const scope = stackBonus.scope === 'target' ? 'target' : 'self';
        const scopedState = scope === 'target' ? targetState : actorState;
        const scopedStatus = Array.isArray(scopedState?.statuses)
            ? scopedState.statuses.find(
                  (status) => status?.id === statusId && (Number(status?.remainingTurns) || 0) > 0
              )
            : null;
        const value = Math.max(0, Number(scopedStatus?.metadata?.[metadataKey]) || 0);
        if (statusId && metadataKey && multiplier !== 0) {
            chance += value * multiplier;
        }
    }
    const actorStatusChanceBonus = effect?.metadata?.chanceBonusIfActorStatus;
    if (
        actorStatusChanceBonus &&
        typeof actorStatusChanceBonus === 'object' &&
        typeof actorStatusChanceBonus.statusId === 'string' &&
        hasStatus(actorState, actorStatusChanceBonus.statusId)
    ) {
        chance += Number(actorStatusChanceBonus.amount) || 0;
    }
    const targetHpChanceBonus = effect?.metadata?.chanceBonusIfTargetCurrentHpAtMost;
    if (targetHpChanceBonus && typeof targetHpChanceBonus === 'object') {
        const currentHp = Math.max(0, Number(targetUnit?.hp) || 0);
        const threshold = Math.max(0, Number(targetHpChanceBonus.threshold) || 0);
        if (targetUnit && currentHp <= threshold) {
            chance += Number(targetHpChanceBonus.amount) || 0;
        }
    }
    const missingHpChanceStep = Math.max(0, Number(effect?.metadata?.chanceFromSourceMissingHpStep) || 0);
    const missingHpChanceDivisor = Math.max(1, Number(effect?.metadata?.chanceFromSourceMissingHpDivisor) || 0);
    if (missingHpChanceStep > 0 && actorUnit) {
        const currentHp = Math.max(0, Number(actorUnit?.hp) || 0);
        const missingHp = Math.max(0, DEFAULT_HP - currentHp);
        chance += Math.floor(missingHp / missingHpChanceDivisor) * missingHpChanceStep;
    }
    return Math.max(0, Math.min(100, chance));
};

const computeTargetDamagePreviews = ({
    match,
    actingUsername,
    actorSlot,
    skillIndex,
    characters,
    targets = [],
}) => {
    if (!match || !actingUsername || !Number.isInteger(actorSlot) || !Number.isInteger(skillIndex)) {
        return [];
    }
    const actorUnit = match.board?.[actingUsername]?.[actorSlot] || null;
    if (!actorUnit || actorUnit.alive === false) return [];
    const actorState = ensureUnitStateShape(actorUnit);
    const actorCharacter = resolveEffectiveCharacter({
        characters,
        rosterIndex: actorUnit.rosterIndex,
        actorState,
    });
    const skill = resolveEffectiveSkill({
        characters,
        rosterIndex: actorUnit.rosterIndex,
        skillIndex,
        actorState,
    });
    if (!skill) return [];

    const effects = Array.isArray(skill.effects) ? skill.effects : [];
    const damagingEffects = effects.filter((effect) => {
        const type = typeof effect?.type === 'string' ? effect.type.trim().toLowerCase() : '';
        return type === 'damage' || type === 'health_steal_damage';
    });
    const moveType = weatherEffectiveMoveType(match, getPokemonMoveType(skill.classes || []));
    const actorArena = String(actorCharacter?.arena || actorCharacter?.universe || '').trim().toLowerCase();
    const descriptionMentionsDamage = /\b(?:deal|deals|take|takes|inflict|inflicts)\b[^.]{0,80}\bdamage\b/i.test(
        `${skill.skilldescription || ''} ${skill.description || ''}`
    );
    const cloneValue = (value) => {
        if (typeof structuredClone === 'function') return structuredClone(value);
        return JSON.parse(JSON.stringify(value));
    };

    return (Array.isArray(targets) ? targets : []).map((target) => {
        const targetUsername = typeof target?.username === 'string' ? target.username : '';
        const targetSlot = Number.parseInt(target?.slot, 10);
        const targetUnit = Number.isInteger(targetSlot) ? match.board?.[targetUsername]?.[targetSlot] || null : null;
        if (!targetUnit) return { username: targetUsername, slot: targetSlot, available: false };

        const previewActorUnit = cloneValue(actorUnit);
        const previewTargetUnit = cloneValue(targetUnit);
        const previewActorState = ensureUnitStateShape(previewActorUnit);
        const previewTargetState = ensureUnitStateShape(previewTargetUnit);
        const isEnemy = targetUsername !== actingUsername;
        const applicableEffects = damagingEffects.filter((effect) => {
            const scope = typeof effect?.scope === 'string' ? effect.scope.trim().toLowerCase() : 'target';
            if (scope === 'self') return !isEnemy && targetSlot === actorSlot;
            if (scope === 'all-enemy' || scope === 'random-enemy') return isEnemy;
            if (scope === 'all-other-enemies' || scope === 'other-enemies' || scope === 'random-other-enemy') {
                return isEnemy;
            }
            return true;
        });

        const packets = applicableEffects
            .filter((effect) =>
                !effect?.condition ||
                doesEffectConditionMatch({
                    condition: effect.condition,
                    actorState: previewActorState,
                    targetState: previewTargetState,
                    actorUnit: previewActorUnit,
                    actorUsername: actingUsername,
                    targetUnit: previewTargetUnit,
                    targetUsername,
                    match,
                })
            )
            .map((effect) => ({
                amount: Math.max(
                    0,
                    resolveEffectDamageAmount({
                        effect,
                        actorState: previewActorState,
                        actorUnit: previewActorUnit,
                        targetState: previewTargetState,
                        targetUnit: previewTargetUnit,
                        skillClasses: skill.classes || [],
                        match,
                        actorUsername: actingUsername,
                        actorSlot,
                        targetUsername,
                    })
                ),
                fixedDamage: Boolean(effect?.metadata?.fixedDamage),
                chance: Number.isFinite(Number(effect?.chance)) ? Number(effect.chance) : null,
            }))
            .filter((packet) => packet.amount > 0);

        const targetCharacter = resolveEffectiveCharacter({
            characters,
            rosterIndex: targetUnit.rosterIndex,
            actorState: previewTargetState,
        });
        const targetArena = String(targetCharacter?.arena || targetCharacter?.universe || '').trim().toLowerCase();
        const defendingTypes =
            actorArena === 'pokemon' && targetArena === 'pokemon'
                ? getActivePokemonTypes({ character: targetCharacter, unit: targetUnit })
                : [];
        const effectiveness = getPokemonTypeEffectiveness(moveType, defendingTypes);
        // Applies the same effectiveness + weather-bonus adjustment used for the full total to
        // whatever packet subset is passed in — used once for every packet (totalDamage) and
        // once for only the guaranteed ones (certainDamage), so a chance-gated bonus on top of
        // a guaranteed base doesn't get counted as if it were guaranteed too.
        const sumPacketsForPreview = (packetSubset) => {
            let sum = packetSubset.reduce((total, packet) => total + packet.amount, 0);
            const typeEligiblePacket = packetSubset.find((packet) => !packet.fixedDamage);
            const modifier =
                typeEligiblePacket || (descriptionMentionsDamage && packetSubset.length === 0)
                    ? effectiveness.modifier
                    : 0;
            if (typeEligiblePacket && modifier !== 0) {
                sum =
                    modifier < 0
                        ? sum - typeEligiblePacket.amount + Math.max(5, typeEligiblePacket.amount + modifier)
                        : sum + modifier;
            }
            if (packetSubset.length > 0) {
                // Mirrors the weather bonus applied inside applyDamageToUnit so this preview
                // doesn't lie to players when weather is active — keep these two in sync.
                const weatherBonus =
                    weatherDamageTypeBonus(match, { moveType, sourceSkillId: skill.id || null }) +
                    (hasSkillClass(skill.classes || [], 'affliction')
                        ? weatherAfflictionBonus(match, { damageKind: 'affliction', sourceSkillId: skill.id || null })
                        : 0);
                if (weatherBonus !== 0) sum += weatherBonus;
            }
            return { sum, modifier };
        };

        const certainPackets = packets.filter((packet) => packet.chance === null || packet.chance >= 100);
        const isVariable =
            packets.some((packet) => packet.chance !== null && packet.chance < 100) ||
            (descriptionMentionsDamage && packets.length === 0);
        const { sum: totalDamage, modifier: appliedModifier } = sumPacketsForPreview(packets);
        const { sum: certainDamage } = isVariable && certainPackets.length > 0
            ? sumPacketsForPreview(certainPackets)
            : { sum: 0 };

        return {
            username: targetUsername,
            slot: targetSlot,
            available: packets.length > 0,
            baseDamage: roundCombatAmountUp(packets.reduce((sum, packet) => sum + packet.amount, 0)),
            totalDamage: roundCombatAmountUp(totalDamage),
            certainDamage: isVariable && certainPackets.length > 0 ? roundCombatAmountUp(certainDamage) : null,
            moveType: moveType || '',
            defendingTypes,
            effectivenessLabel: appliedModifier === 0 ? '' : effectiveness.label,
            effectivenessModifier: appliedModifier,
            variable: isVariable,
        };
    });
};

const getTargetBonusDamageFromSource = ({
    targetState,
    sourceCharacterId,
    sourceSkillId = null,
    sourceSkillClasses = [],
    sourceUsername = null,
    targetUsername = null,
}) => {
    if (!targetState || !sourceCharacterId) return 0;
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        const metadata = status?.metadata || {};
        if (
            Boolean(metadata?.bonusDamageFromSourceEnemyOnly) &&
            sourceUsername &&
            targetUsername &&
            sourceUsername === targetUsername
        ) {
            return sum;
        }
        if (
            Boolean(metadata?.bonusDamageFromSourceNonAfflictionOnly) &&
            hasSkillClass(sourceSkillClasses, 'affliction')
        ) {
            return sum;
        }
        if (
            Boolean(metadata?.bonusDamageFromSourceAfflictionOnly) &&
            !hasSkillClass(sourceSkillClasses, 'affliction')
        ) {
            return sum;
        }
        const flatBonus = Number(metadata?.bonusDamageFromSourceSkillsFlat) || 0;
        let bonus =
            flatBonus +
            (hasSkillClass(sourceSkillClasses, 'affliction')
                ? Number(metadata?.bonusDamageFromSourceSkillsFlatAffliction) || 0
                : Number(metadata?.bonusDamageFromSourceSkillsFlatNonAffliction) || 0);
        const perStack = Number(metadata?.bonusDamageFromSourceSkillsPerStack) || 0;
        const stackKey =
            typeof metadata?.bonusDamageFromSourceSkillsPerStackMetadataKey === 'string'
                ? metadata.bonusDamageFromSourceSkillsPerStackMetadataKey
                : '';
        if (perStack > 0 && stackKey) {
            bonus += perStack * Math.max(0, Number(metadata?.[stackKey]) || 0);
        }
        if (bonus <= 0) return sum;
        const requiredCharacterId =
            typeof metadata?.bonusDamageFromSourceCharacterId === 'string'
                ? metadata.bonusDamageFromSourceCharacterId
                : '';
        if (requiredCharacterId && requiredCharacterId !== sourceCharacterId) return sum;
        const requiredSkillIds = Array.isArray(metadata?.bonusDamageAppliesToSkillIds)
            ? metadata.bonusDamageAppliesToSkillIds
            : null;
        if (requiredSkillIds && requiredSkillIds.length > 0) {
            if (
                !sourceSkillId ||
                !requiredSkillIds.some((entry) => typeof entry === 'string' && entry === sourceSkillId)
            ) {
                return sum;
            }
        }
        return sum + bonus;
    }, 0);
};

const hasSkillClass = (skillClasses = [], className = '') =>
    Array.isArray(skillClasses) &&
    skillClasses.some(
        (entry) =>
            typeof entry === 'string' &&
            typeof className === 'string' &&
            entry.trim().toLowerCase() === className.trim().toLowerCase()
    );

const normalizeSkillClassName = (value) =>
    typeof value === 'string' ? value.trim().toLowerCase() : '';

const normalizeAbsorptionChoice = (value) =>
    typeof value === 'string' ? value.trim().toLowerCase() : '';

const getParasiteAbsorptionChoiceOptions = (kind = 'negative') =>
    kind === 'positive' ? ['damage', 'defense', 'regen'] : ['damage', 'nonaffliction', 'affliction'];

const resolveParasiteAbsorptionVariant = ({ kind = 'negative', configuredVariant = 'random', queued = null }) => {
    const variant = normalizeAbsorptionChoice(configuredVariant);
    const options = getParasiteAbsorptionChoiceOptions(kind);
    if (variant === 'choice') {
        const queuedChoice = normalizeAbsorptionChoice(queued?.absorptionChoice);
        return options.includes(queuedChoice) ? queuedChoice : 'random';
    }
    return options.includes(variant) || variant === 'complete' ? variant : 'random';
};

const formatSkillClassLabel = (value = '') => {
    const normalized = normalizeSkillClassName(value);
    if (!normalized) return '';
    return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

const getSourceClassScopedDamageModifiers = (actorState, skillClasses = []) => {
    const totals = {
        damageBonusFlat: 0,
        damageDebuffFlat: 0,
        damageMultiplier: 1,
        nonAfflictionDamageBonusFlat: 0,
        nonAfflictionDamageDebuffFlat: 0,
        nonAfflictionDamageMultiplier: 1,
    };
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const metadata = status?.metadata || {};
        const classBonusMap =
            metadata?.damageBonusBySkillClass && typeof metadata.damageBonusBySkillClass === 'object'
                ? metadata.damageBonusBySkillClass
                : {};
        Object.entries(classBonusMap).forEach(([className, amount]) => {
            if (!hasSkillClass(skillClasses, className)) return;
            totals.damageBonusFlat += Number(amount) || 0;
        });
        const classDebuffMap =
            metadata?.damageDebuffBySkillClass && typeof metadata.damageDebuffBySkillClass === 'object'
                ? metadata.damageDebuffBySkillClass
                : {};
        Object.entries(classDebuffMap).forEach(([className, amount]) => {
            if (!hasSkillClass(skillClasses, className)) return;
            totals.damageDebuffFlat += Math.max(0, Number(amount) || 0);
        });
        const classMultiplierMap =
            metadata?.damageMultiplierBySkillClass &&
            typeof metadata.damageMultiplierBySkillClass === 'object'
                ? metadata.damageMultiplierBySkillClass
                : {};
        Object.entries(classMultiplierMap).forEach(([className, multiplier]) => {
            if (!hasSkillClass(skillClasses, className)) return;
            totals.damageMultiplier *= Math.max(0, Number(multiplier) || 0);
        });
        const classNonAfflictionBonusMap =
            metadata?.nonAfflictionDamageBonusBySkillClass &&
            typeof metadata.nonAfflictionDamageBonusBySkillClass === 'object'
                ? metadata.nonAfflictionDamageBonusBySkillClass
                : {};
        Object.entries(classNonAfflictionBonusMap).forEach(([className, amount]) => {
            if (!hasSkillClass(skillClasses, className)) return;
            totals.nonAfflictionDamageBonusFlat += Number(amount) || 0;
        });
        const classNonAfflictionDebuffMap =
            metadata?.nonAfflictionDamageDebuffBySkillClass &&
            typeof metadata.nonAfflictionDamageDebuffBySkillClass === 'object'
                ? metadata.nonAfflictionDamageDebuffBySkillClass
                : {};
        Object.entries(classNonAfflictionDebuffMap).forEach(([className, amount]) => {
            if (!hasSkillClass(skillClasses, className)) return;
            totals.nonAfflictionDamageDebuffFlat += Math.max(0, Number(amount) || 0);
        });
        if (Number.isFinite(metadata.nonAfflictionDamageMultiplier)) {
            totals.nonAfflictionDamageMultiplier *= Math.max(0, Number(metadata.nonAfflictionDamageMultiplier) || 1);
        }
    });
    return totals;
};

const resolveSkillClassChoiceForCast = ({ skill, queued }) => {
    const options = Array.isArray(skill?.classChoiceOptions)
        ? skill.classChoiceOptions.map(normalizeSkillClassName).filter(Boolean)
        : [];
    if (!options.length) return null;
    const queuedChoice = normalizeSkillClassName(queued?.classChoice);
    if (queuedChoice && options.includes(queuedChoice)) return queuedChoice;
    return options[Math.floor(battleRandom() * options.length)];
};

const materializeEffectWithSkillClassChoice = (effect, chosenSkillClass) => {
    if (!effect || !chosenSkillClass) return effect;
    if (
        effect.requiredChosenSkillClass &&
        normalizeSkillClassName(effect.requiredChosenSkillClass) !== chosenSkillClass
    ) {
        return null;
    }
    const metadata = effect?.metadata && typeof effect.metadata === 'object' ? { ...effect.metadata } : null;
    let next = effect;
    const placeholders = {
        '{selectedSkillClass}': chosenSkillClass,
        '{selectedSkillClassLabel}': formatSkillClassLabel(chosenSkillClass),
    };
    const replacePlaceholders = (value) => {
        if (typeof value === 'string') {
            return Object.entries(placeholders).reduce((result, [token, replacement]) => {
                if (!token) return result;
                return result.split(token).join(replacement);
            }, value);
        }
        if (Array.isArray(value)) {
            return value.map(replacePlaceholders);
        }
        if (value && typeof value === 'object') {
            const result = {};
            Object.entries(value).forEach(([key, val]) => {
                result[key] = replacePlaceholders(val);
            });
            return result;
        }
        return value;
    };
    if (effect?.useChosenSkillClassForSourceSkillClassesAny) {
        const { useChosenSkillClassForSourceSkillClassesAny, ...rest } = next;
        next = { ...rest, sourceSkillClassesAny: [chosenSkillClass] };
    }
    if (metadata) {
        if (metadata?.useChosenSkillClassForCannotUseSkillClasses) {
            metadata.cannotUseSkillClasses = [chosenSkillClass];
            delete metadata.useChosenSkillClassForCannotUseSkillClasses;
        }
        if (metadata?.useChosenSkillClassForOnOwnerUseSkillClassesAny) {
            metadata.onOwnerUseSkillClassesAny = [chosenSkillClass];
            delete metadata.useChosenSkillClassForOnOwnerUseSkillClassesAny;
        }
        if (metadata?.useChosenSkillClassForDamageDebuffBySkillClass) {
            const amount = Math.max(0, Number(metadata?.chosenSkillClassDamageDebuffAmount) || 0);
            metadata.damageDebuffBySkillClass = { [chosenSkillClass]: amount };
            delete metadata.useChosenSkillClassForDamageDebuffBySkillClass;
            delete metadata.chosenSkillClassDamageDebuffAmount;
        }
        next = { ...next, metadata: replacePlaceholders(metadata) };
    }
    if (typeof next?.statusId === 'string') {
        next = { ...next, statusId: replacePlaceholders(next.statusId) };
    }
    return next;
};

const getSkillClassSet = (skillClasses = []) =>
    new Set(
        (Array.isArray(skillClasses) ? skillClasses : [])
            .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
            .filter(Boolean)
    );

const getBlockedSkillIndices = (actorState) => {
    const blocked = new Set();
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const indices = status?.metadata?.cannotUseSkillIndices;
        if (!Array.isArray(indices)) return;
        indices.forEach((index) => {
            const parsed = Number.parseInt(index, 10);
            if (Number.isInteger(parsed) && parsed >= 0) {
                blocked.add(parsed);
            }
        });
    });
    return blocked;
};

const isSkillIndexBlockedForActor = (actorState, skillIndex) => {
    const parsed = Number.parseInt(skillIndex, 10);
    if (!Number.isInteger(parsed) || parsed < 0) return false;
    return getBlockedSkillIndices(actorState).has(parsed);
};

const doesTargetIgnoreSkillByClass = ({ targetState, skillClasses = [], isEnemySkill = false }) => {
    if (!isEnemySkill) return false;
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    if (!statuses.length) return false;
    const classSet = getSkillClassSet(skillClasses);
    if (!classSet.size) return false;
    return statuses.some((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return false;
        const ignored = status?.metadata?.ignoreSkillClasses;
        if (Array.isArray(ignored) && ignored.length > 0) {
            if (
                ignored.some((entry) =>
                    classSet.has(typeof entry === 'string' ? entry.trim().toLowerCase() : '')
                )
            ) {
                return true;
            }
        }
        if (Boolean(status?.metadata?.ignoreEnemyPhysicalSkills) && classSet.has('physical')) {
            return true;
        }
        return false;
    });
};

const getCharacterActiveSkillIndices = (character) => {
    const skills = Array.isArray(character?.skills) ? character.skills : [];
    const visible = [];
    for (let i = 0; i < skills.length; i += 1) {
        const skill = skills[i];
        if (!skill || skill.isHidden) continue;
        visible.push(i);
        if (visible.length >= 4) break;
    }
    if (visible.length >= 4) return visible;
    const fallback = [];
    for (let i = 0; i < skills.length && fallback.length < 4; i += 1) {
        fallback.push(i);
    }
    return fallback;
};

const getAdditionalIncomingStatusDuration = ({ targetState, incomingStatusId, incomingMetadata }) => {
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    if (!statuses.length) return 0;
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        const rules = Array.isArray(status?.metadata?.extendIncomingStatusDuration)
            ? status.metadata.extendIncomingStatusDuration
            : [];
        if (!rules.length) return sum;
        const bonus = rules.reduce((acc, rule) => {
            const by = Number(rule?.by) || 0;
            if (by <= 0) return acc;
            if (rule?.whenStatusId && rule.whenStatusId !== incomingStatusId) return acc;
            if (
                rule?.whenStatusHasMetadataFlag &&
                !Boolean(incomingMetadata?.[rule.whenStatusHasMetadataFlag])
            ) {
                return acc;
            }
            return acc + by;
        }, 0);
        return sum + bonus;
    }, 0);
};

const getIncomingStatusDurationReduction = ({ targetState, incomingStatusId, incomingMetadata }) => {
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    if (!statuses.length) return 0;
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        const rules = Array.isArray(status?.metadata?.reduceIncomingStatusDuration)
            ? status.metadata.reduceIncomingStatusDuration
            : [];
        if (!rules.length) return sum;
        const reduction = rules.reduce((acc, rule) => {
            const by = Number(rule?.by) || 0;
            if (by <= 0) return acc;
            if (rule?.whenStatusId && rule.whenStatusId !== incomingStatusId) return acc;
            if (
                rule?.whenStatusHasMetadataFlag &&
                !Boolean(incomingMetadata?.[rule.whenStatusHasMetadataFlag])
            ) {
                return acc;
            }
            return acc + by;
        }, 0);
        return sum + reduction;
    }, 0);
};

const getAdditionalIncomingProtectionPoints = ({
    targetState,
    incomingMetadata,
    metadataKey,
    allowMetadataKey,
}) => {
    if (!targetState || !incomingMetadata || incomingMetadata?.harmful) {
        return 0;
    }
    if (allowMetadataKey && incomingMetadata?.[allowMetadataKey] === false) {
        return 0;
    }
    return (Array.isArray(targetState?.statuses) ? targetState.statuses : []).reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        return sum + Math.max(0, Number(status?.metadata?.[metadataKey]) || 0);
    }, 0);
};

const getSkillSpecificDamageBonus = (actorState, skillId) => {
    if (!skillId) return 0;
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        const bonuses = status?.metadata?.skillDamageBonuses;
        if (!bonuses || typeof bonuses !== 'object') return sum;
        return sum + (Number(bonuses[skillId]) || 0);
    }, 0);
};

const hasSkillSpecificStatusFlag = (actorState, skillId, metadataKey) => {
    if (!skillId || !metadataKey) return false;
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    const matchesSkillId = (value) => {
        if (Array.isArray(value)) {
            return value.some((entry) => entry === skillId);
        }
        if (value && typeof value === 'object') {
            return Boolean(value[skillId]);
        }
        return value === skillId;
    };
    return statuses.some((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return false;
        return matchesSkillId(status?.metadata?.[metadataKey]);
    });
};

const rollPercentSuccess = (chancePercent) => {
    const chance = Math.max(0, Math.min(100, Number(chancePercent) || 0));
    if (chance <= 0) return false;
    return battleRandom() * 100 < chance;
};

const isPassiveSourceSkillId = (sourceSkillId) =>
    typeof sourceSkillId === 'string' && /passive/i.test(sourceSkillId);

const resolveTriggeredEffectSourceSkillId = ({ status = null, config = null, fallbackSkillId = null } = {}) => {
    const statusSourceSkillId =
        typeof status?.sourceSkillId === 'string' && status.sourceSkillId
            ? status.sourceSkillId
            : null;
    if (isPassiveSourceSkillId(statusSourceSkillId)) {
        return statusSourceSkillId;
    }
    return (
        (typeof config?.sourceSkillId === 'string' && config.sourceSkillId
            ? config.sourceSkillId
            : null) ||
        statusSourceSkillId ||
        (typeof fallbackSkillId === 'string' && fallbackSkillId ? fallbackSkillId : null)
    );
};

const getEvadeChanceAgainstSkill = ({ targetState, skillClasses, isEnemySkill }) => {
    if (!isEnemySkill) return 0;
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    const skillIsMental = hasSkillClass(skillClasses, 'mental');
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        const metadata = status?.metadata || {};
        const evade = Math.max(0, Number(metadata.evadeChancePercent) || 0);
        if (evade <= 0) return sum;
        if (metadata.evadeAgainstNonMental && skillIsMental) return sum;
        sum += evade;
        return sum;
    }, 0);
};

const applyOnEvadeBonuses = ({
    targetState,
    sourceUsername,
    sourceSlot,
    sourceSkillId,
    skillClasses,
}) => {
    const statuses = Array.isArray(targetState?.statuses) ? targetState.statuses : [];
    const consumedStatusIds = new Set();
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const metadata = status?.metadata || {};
        const bonusSourceSkillId = status?.sourceSkillId || sourceSkillId || null;
        const classBonuses = metadata.onEvadeSkillClassBonuses;
        if (classBonuses && typeof classBonuses === 'object') {
            Object.entries(classBonuses).forEach(([skillClass, bonus]) => {
                if (!hasSkillClass(skillClasses, skillClass)) return;
                const statusId = bonus?.statusId;
                if (!statusId) return;
                applyStatus({
                    targetState,
                    statusId,
                    duration: Number(bonus?.duration) || 99,
                    sourceSkillId: bonusSourceSkillId,
                    sourceUsername: sourceUsername || null,
                    sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
                    metadata: bonus?.metadata || {},
                    fresh: false,
                });
            });
        }
        const onEvadeApplyStatus = metadata.onEvadeApplyStatus;
        if (onEvadeApplyStatus?.statusId) {
            applyStatus({
                targetState,
                statusId: onEvadeApplyStatus.statusId,
                duration: Number(onEvadeApplyStatus?.duration) || 1,
                sourceSkillId: bonusSourceSkillId,
                sourceUsername: sourceUsername || null,
                sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
                metadata: onEvadeApplyStatus?.metadata || {},
                fresh: false,
            });
        }
        if (status?.id && Boolean(metadata.consumeOnEvade)) {
            consumedStatusIds.add(status.id);
        }
    });
    if (consumedStatusIds.size > 0) {
        targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
            (status) => !consumedStatusIds.has(status?.id)
        );
    }
};

const applyOnSkillEvadedBonuses = ({
    actorState,
    ownerUsername,
    ownerSlot,
    sourceUsername,
    sourceSlot,
    sourceSkillId,
}) => {
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    const triggeredStatusIds = new Set();
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const applyStatusToOwner = status?.metadata?.onOwnerSkillEvadedApplyStatusToOwner;
        if (!applyStatusToOwner?.statusId) return;
        applyStatus({
            targetState: actorState,
            statusId: applyStatusToOwner.statusId,
            duration: applyStatusToOwner.duration,
            sourceSkillId: resolveTriggeredEffectSourceSkillId({
                status,
                config: applyStatusToOwner,
                fallbackSkillId: sourceSkillId,
            }),
            sourceUsername: ownerUsername || sourceUsername || null,
            sourceSlot: Number.isInteger(ownerSlot)
                ? ownerSlot
                : Number.isInteger(sourceSlot)
                ? sourceSlot
                : null,
            metadata: applyStatusToOwner.metadata || {},
            fresh: false,
        });
        if (status?.id && !Boolean(status?.metadata?.persistOnOwnerSkillEvadedTrigger)) {
            triggeredStatusIds.add(status.id);
        }
    });
    if (triggeredStatusIds.size > 0) {
        actorState.statuses = (Array.isArray(actorState.statuses) ? actorState.statuses : []).filter(
            (status) => !triggeredStatusIds.has(status?.id)
        );
    }
};

const applyOnSkillCounteredOrIgnoredBonuses = ({
    match = null,
    actorState,
    ownerUsername,
    ownerSlot,
    sourceUsername,
    sourceSlot,
    sourceSkillId,
}) => {
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    const triggeredStatusIds = new Set();
    statuses.forEach((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return;
        const applyStatusToOwner = status?.metadata?.onOwnerSkillCounteredOrIgnoredApplyStatusToOwner;
        if (!applyStatusToOwner?.statusId) return;
        actorState.snapshots = actorState.snapshots || {};
        const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[ownerUsername || '']) || 0);
        const triggerKey = [
            ownerUsername || '',
            Number.isInteger(ownerSlot) ? ownerSlot : '',
            sourceSkillId || '',
            turnCount,
            status?.id || '',
        ].join('|');
        if (actorState.snapshots._ownerSkillCounteredOrIgnoredTriggerKey === triggerKey) return;
        actorState.snapshots._ownerSkillCounteredOrIgnoredTriggerKey = triggerKey;
        applyStatus({
            targetState: actorState,
            statusId: applyStatusToOwner.statusId,
            duration: applyStatusToOwner.duration,
            sourceSkillId: resolveTriggeredEffectSourceSkillId({
                status,
                config: applyStatusToOwner,
                fallbackSkillId: sourceSkillId,
            }),
            sourceUsername: ownerUsername || sourceUsername || null,
            sourceSlot: Number.isInteger(ownerSlot)
                ? ownerSlot
                : Number.isInteger(sourceSlot)
                ? sourceSlot
                : null,
            metadata: applyStatusToOwner.metadata || {},
            fresh: false,
        });
        if (status?.id && !Boolean(status?.metadata?.persistOnOwnerSkillCounteredOrIgnoredTrigger)) {
            triggeredStatusIds.add(status.id);
        }
    });
    if (triggeredStatusIds.size > 0) {
        actorState.statuses = (Array.isArray(actorState.statuses) ? actorState.statuses : []).filter(
            (status) => !triggeredStatusIds.has(status?.id)
        );
    }
};

const isHarmfulEffect = (effect) => {
    const type = effect?.type;
    if (type === 'damage' || type === 'health_steal_damage') return true;
    if (type === 'execute_below_hp' || type === 'pinsir_guillotine') return true;
    if (type === 'destroy_destructible_defense') return true;
    if (type === 'reduce_destructible_defense') return true;
    if (type === 'modify_cooldowns') {
        const amount = Number(effect?.amount) || 0;
        return amount > 0 || Boolean(effect?.metadata?.harmful);
    }
    if (type === 'apply_status') {
        const metadata = effect?.metadata || {};
        return Boolean(
            metadata.harmful ||
                metadata.cannotUseSkills ||
                metadata.cannotUseHelpfulSkills ||
                metadata.cannotUseHarmfulSkills ||
                metadata.cannotUseAoeSkills ||
                metadata.cannotUseNonMentalSkills ||
                metadata.useChosenSkillClassForCannotUseSkillClasses ||
                (Array.isArray(metadata.cannotUseSkillClasses) && metadata.cannotUseSkillClasses.length > 0) ||
                metadata.cannotReduceDamage ||
                metadata.cannotBecomeInvulnerable ||
                metadata.taunt
        );
    }
    return false;
};

// An area skill hits more than one enemy: it targets the whole enemy team, or one of its harmful
// effects lands on the enemy team / the other enemies (e.g. a splash).
const AREA_EFFECT_SCOPES = new Set(['all-enemy', 'other-enemies', 'all-other-enemies']);
const isAreaSkill = (skill) => {
    if (!skill) return false;
    if (String(skill.target || '').trim().toLowerCase() === 'all-enemy') return true;
    return (Array.isArray(skill.effects) ? skill.effects : []).some((effect) => {
        const scope = String(effect?.scope || '').trim().toLowerCase();
        if (!AREA_EFFECT_SCOPES.has(scope)) return false;
        return isHarmfulEffect(effect);
    });
};

const skillHasHarmfulEffects = (skill) => {
    const effects = Array.isArray(skill?.effects) ? skill.effects : [];
    return effects.some((effect) => isHarmfulEffect(effect));
};

const getTeamStatusMetadataMax = ({ match, username, metadataKey }) => {
    if (!match || !username || !metadataKey) return 0;
    const units = Array.isArray(match.board?.[username]) ? match.board[username] : [];
    let maxValue = 0;
    units.forEach((unit) => {
        if (!unit || unit.alive === false) return;
        const state = ensureUnitStateShape(unit);
        const statuses = Array.isArray(state.statuses) ? state.statuses : [];
        statuses.forEach((status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return;
            const value = Math.max(0, Number(status?.metadata?.[metadataKey]) || 0);
            maxValue = Math.max(maxValue, value);
        });
    });
    return maxValue;
};

const getStatusMetadataSum = (actorState, metadataKey) => {
    if (!actorState || !metadataKey) return 0;
    const statuses = Array.isArray(actorState.statuses) ? actorState.statuses : [];
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        return sum + Math.max(0, Number(status?.metadata?.[metadataKey]) || 0);
    }, 0);
};

const maybeTriggerReflectDamage = ({ match, turnMarker, actingUsername, recipient, actorUnit }) => {
    if (!recipient?.unit || recipient.unit.alive === false) return;
    if (!actorUnit || actorUnit.alive === false) return;
    if (recipient.username === actingUsername) return;

    const targetState = ensureUnitStateShape(recipient.unit);
    const statuses = Array.isArray(targetState.statuses) ? targetState.statuses : [];
    const sharinganStatus = statuses.find((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        const reflectAmount = Number(status?.metadata?.reflectFirstHarmfulDamage) || 0;
        return remaining > 0 && reflectAmount > 0;
    });
    if (!sharinganStatus) return;

    const metadata = sharinganStatus.metadata || {};
    if (metadata._lastReflectTurnMarker === turnMarker) return;
    metadata._lastReflectTurnMarker = turnMarker;
    sharinganStatus.metadata = metadata;

    const reflectAmount = Number(metadata.reflectFirstHarmfulDamage) || 0;
    if (reflectAmount <= 0) return;
    applyDamageToUnit(actorUnit, reflectAmount, {
        match,
        sourceUsername: recipient.username,
        sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
        targetUsername: actingUsername,
        sourceSkillId: sharinganStatus?.sourceSkillId || null,
        damageDebugReason: 'reflect',
    });
};

const maybeTriggerReactiveDefenses = ({
    match,
    turnMarker,
    actingUsername,
    recipient,
    actorUnit,
    skillClasses = [],
    skillIsHarmful = false,
    sourceSkillId = null,
    allowSelfTrapTrigger = false,
}) => {
    if (!recipient?.unit || recipient.unit.alive === false) return false;
    if (!actorUnit || actorUnit.alive === false) return false;
    const isSelfTrapTrigger = recipient.username === actingUsername;
    if (isSelfTrapTrigger && !allowSelfTrapTrigger) return false;

    if (!isSelfTrapTrigger) {
        maybeTriggerReflectDamage({
            match,
            turnMarker,
            actingUsername,
            recipient,
            actorUnit,
        });
    }

    const targetState = ensureUnitStateShape(recipient.unit);
    const statuses = Array.isArray(targetState.statuses) ? targetState.statuses : [];
    if (skillIsHarmful) {
        const removeStatusIdsOnEnemyHarmfulSkill = new Set();
        statuses.forEach((status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return;
            const removeIds = Array.isArray(status?.metadata?.removeStatusIdsOnEnemyHarmfulSkill)
                ? status.metadata.removeStatusIdsOnEnemyHarmfulSkill.filter((id) => typeof id === 'string' && id)
                : [];
            removeIds.forEach((id) => removeStatusIdsOnEnemyHarmfulSkill.add(id));
        });
        if (removeStatusIdsOnEnemyHarmfulSkill.size > 0) {
            targetState.statuses = statuses.filter(
                (status) => !removeStatusIdsOnEnemyHarmfulSkill.has(status?.id)
            );
        }
    }
    const trapIndex = statuses.findIndex((status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        const metadata = status?.metadata || {};
        if (Boolean(metadata?.triggerOnOwnerHarmfulSkillOnly) && !isSelfTrapTrigger) return false;
        // A counter a character put on itself or an ally (Sky Uppercut, Whirling Blades, Sith
        // Brutality) waits for the ENEMY's skill: its owner's own harmful skill never sets it off.
        // Traps an enemy placed on the caster (Omni-Guard, Sneaky Portal) still trigger here.
        if (
            isSelfTrapTrigger &&
            !Boolean(metadata?.triggerOnOwnerHarmfulSkillOnly) &&
            status?.sourceUsername &&
            status.sourceUsername === actingUsername
        ) {
            return false;
        }
        if (
            (Boolean(metadata?.triggerOnEnemyHarmfulNonMental) ||
                Boolean(metadata?.triggerOnEnemyHarmfulSkill)) &&
            !skillIsHarmful
        ) {
            return false;
        }
        return (
            remaining > 0 &&
            (Boolean(metadata?.triggerOnEnemyHarmfulNonMental) ||
                Boolean(metadata?.triggerOnEnemyHarmfulSkill))
        );
    });
    if (trapIndex < 0) return false;

    const trapStatus = statuses[trapIndex];
    const trapMetadata = trapStatus?.metadata || {};
    if (trapMetadata?.triggerOnEnemyHarmfulNonMental && hasSkillClass(skillClasses, 'mental')) {
        return false;
    }
    const classFilter = Array.isArray(trapMetadata?.triggerOnEnemyHarmfulSkillClassesAny)
        ? trapMetadata.triggerOnEnemyHarmfulSkillClassesAny
              .map((entry) => normalizeSkillClassName(entry))
              .filter(Boolean)
        : [];
    if (classFilter.length > 0 && !classFilter.some((entry) => hasSkillClass(skillClasses, entry))) {
        return false;
    }
    return resolveReactiveDefense({
        trigger: () => applyReactiveTrapEffects({
            match, actingUsername, recipient, actorUnit, sourceSkillId, targetState, trapStatus, trapMetadata,
        }),
        consume: () => {
            if (!Boolean(trapMetadata?.persistOnTrigger)) statuses.splice(trapIndex, 1);
            targetState.statuses = statuses;
        },
        cancels: trapMetadata?.counterCancelsSkill,
    });
};

const applyReactiveTrapEffects = ({
    match, actingUsername, recipient, actorUnit, sourceSkillId, targetState, trapStatus, trapMetadata,
}) => {
    const counterDamage =
        Math.max(0, Number(trapMetadata?.counterDamage) || 0) +
        getAliveTeamMemberScalingBonus({
            metadata: trapMetadata?.counterDamageMetadata,
            match,
            username: recipient.username,
            sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
        }) +
        (() => {
            const stackBonus = trapMetadata?.counterDamageMetadata?.bonusPerStatusMetadata;
            if (!stackBonus || typeof stackBonus !== 'object') return 0;
            const statusId = stackBonus.statusId;
            const metadataKey = stackBonus.metadataKey;
            const multiplier = Number(stackBonus.multiplier) || 0;
            if (!statusId || !metadataKey || multiplier === 0) return 0;
            const holderState = ensureUnitStateShape(recipient.unit);
            const status = Array.isArray(holderState.statuses)
                ? holderState.statuses.find(
                      (entry) => entry?.id === statusId && (Number(entry?.remainingTurns) || 0) > 0
                  )
                : null;
            return Math.max(0, Number(status?.metadata?.[metadataKey]) || 0) * multiplier;
        })();
    if (counterDamage > 0) {
        applyDamageToUnit(actorUnit, counterDamage, {
            match,
            sourceUsername: recipient.username,
            sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
            targetUsername: actingUsername,
            sourceSkillId: trapStatus?.sourceSkillId || null,
            damageDebugReason: 'counter',
            ignoreDamageReduction: Boolean(trapMetadata?.counterDamageIgnoresReduction),
            ignoreDestructibleDefense: Boolean(trapMetadata?.counterDamageIgnoresDestructibleDefense),
            afflictionDamage: Array.isArray(trapMetadata?.counterDamageSkillClasses)
                ? trapMetadata.counterDamageSkillClasses.some(
                      (entry) => normalizeSkillClassName(entry) === 'affliction'
                  )
                : false,
            skillClasses: Array.isArray(trapMetadata?.counterDamageSkillClasses)
                ? trapMetadata.counterDamageSkillClasses
                : [],
        });
    }

    if (trapMetadata?.counterStatusId) {
        const actorState = ensureUnitStateShape(actorUnit);
        const counterStatusMetadata =
            trapMetadata?.counterStatusMetadata && typeof trapMetadata.counterStatusMetadata === 'object'
                ? { ...trapMetadata.counterStatusMetadata }
                : {};
        if (Boolean(counterStatusMetadata?.taunt) && trapStatus?.sourceUsername) {
            counterStatusMetadata.cannotTargetAlliesOfUsername = trapStatus.sourceUsername;
            if (Number.isInteger(trapStatus?.sourceSlot)) {
                counterStatusMetadata.allowedTargetSlot = trapStatus.sourceSlot;
            }
        }
        applyStatus({
            targetState: actorState,
            statusId: trapMetadata.counterStatusId,
            duration: Math.max(0, Number(trapMetadata?.counterStatusDuration) || 0),
            sourceSkillId: trapStatus?.sourceSkillId || null,
            sourceUsername: recipient.username || null,
            sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
            metadata: counterStatusMetadata,
            // Counter-applied statuses land during the triggering unit's turn, so they
            // need to start fresh or a 1-turn effect expires at that same turn end.
            fresh: true,
        });
    }
    const cancelEnemyStatusesByIdFromSelfSource = Array.isArray(
        trapMetadata?.cancelEnemyStatusesByIdFromSelfSource
    )
        ? trapMetadata.cancelEnemyStatusesByIdFromSelfSource.filter((id) => typeof id === 'string' && id)
        : [];
    if (
        cancelEnemyStatusesByIdFromSelfSource.length > 0 &&
        recipient.username &&
        Number.isInteger(recipient.slot) &&
        match
    ) {
        (match.players || [])
            .filter((player) => player?.username && player.username !== recipient.username)
            .forEach((player) => {
                const units = Array.isArray(match.board?.[player.username]) ? match.board[player.username] : [];
                units.forEach((unit) => {
                    if (!unit || unit.alive === false) return;
                    const state = ensureUnitStateShape(unit);
                    state.statuses = (Array.isArray(state.statuses) ? state.statuses : []).filter((status) => {
                        if (!status?.id || !cancelEnemyStatusesByIdFromSelfSource.includes(status.id)) {
                            return true;
                        }
                        return !(
                            status?.sourceUsername === recipient.username &&
                            Number(status?.sourceSlot) === Number(recipient.slot)
                        );
                    });
                });
            });
    }
    const counterApplyStatusToSourceOwner = trapMetadata?.counterApplyStatusToSourceOwner;
    if (
        counterApplyStatusToSourceOwner?.statusId &&
        trapStatus?.sourceUsername &&
        Number.isInteger(trapStatus?.sourceSlot)
    ) {
        const sourceUnit = match.board?.[trapStatus.sourceUsername]?.[Number(trapStatus.sourceSlot)] || null;
        if (sourceUnit && sourceUnit.alive !== false) {
            const sourceState = ensureUnitStateShape(sourceUnit);
            applyStatus({
                targetState: sourceState,
                statusId: counterApplyStatusToSourceOwner.statusId,
                duration: counterApplyStatusToSourceOwner.duration,
                sourceSkillId: trapStatus?.sourceSkillId || null,
                sourceUsername: trapStatus?.sourceUsername || null,
                sourceSlot: Number.isInteger(trapStatus?.sourceSlot) ? trapStatus.sourceSlot : null,
                metadata: counterApplyStatusToSourceOwner.metadata || {},
                fresh: false,
            });
        }
    }
    const counterEffectsToSourceOwner = Array.isArray(trapMetadata?.counterEffectsToSourceOwner)
        ? trapMetadata.counterEffectsToSourceOwner.filter((entry) => entry && typeof entry === 'object')
        : [];
    if (counterEffectsToSourceOwner.length > 0 && trapStatus?.sourceUsername && Number.isInteger(trapStatus?.sourceSlot)) {
        const sourceUnit = match.board?.[trapStatus.sourceUsername]?.[Number(trapStatus.sourceSlot)] || null;
        if (sourceUnit && sourceUnit.alive !== false) {
            const sourceState = ensureUnitStateShape(sourceUnit);
            const materializedEffects = counterEffectsToSourceOwner.map((effect) => {
                if (
                    effect?.type === 'modify_cooldowns' &&
                    Boolean(effect?.metadata?.targetTriggeredSkillOnly) &&
                    typeof sourceSkillId === 'string' &&
                    sourceSkillId
                ) {
                    return {
                        ...effect,
                        skillIds: [sourceSkillId],
                    };
                }
                return effect;
            });
            applyTriggeredEffectsFromStatus({
                effects: materializedEffects,
                match,
                status: trapStatus,
                targetUnit: sourceUnit,
                targetState: sourceState,
                targetUsername: trapStatus.sourceUsername,
                targetSlot: Number.isInteger(trapStatus.sourceSlot) ? trapStatus.sourceSlot : null,
            });
        }
    }
    const counterStealRandomChakraToSourceOwner = Math.max(
        0,
        Number(trapMetadata?.counterStealRandomChakraToSourceOwner) || 0
    );
    if (
        counterStealRandomChakraToSourceOwner > 0 &&
        match &&
        actingUsername &&
        trapStatus?.sourceUsername &&
        actingUsername !== trapStatus.sourceUsername
    ) {
        match.chakraPools = match.chakraPools || {};
        const targetPool = match.chakraPools[actingUsername] || createEmptyChakraCost();
        const sourcePool = match.chakraPools[trapStatus.sourceUsername] || createEmptyChakraCost();
        for (let i = 0; i < counterStealRandomChakraToSourceOwner; i += 1) {
            const available = chakraTypes.filter((type) => (Number(targetPool[type]) || 0) > 0);
            if (!available.length) break;
            const picked = available[Math.floor(battleRandom() * available.length)];
            targetPool[picked] = Math.max(0, (Number(targetPool[picked]) || 0) - 1);
            sourcePool[picked] = (Number(sourcePool[picked]) || 0) + 1;
            recordEnergyLoss(match, { username: actingUsername, type: picked, kind: 'stolen', toUsername: trapStatus.sourceUsername, sourceSkillId: trapStatus.sourceSkillId, sourceSlot: trapStatus.sourceSlot });
        }
        match.chakraPools[actingUsername] = targetPool;
        match.chakraPools[trapStatus.sourceUsername] = sourcePool;
    }
    if (Array.isArray(trapMetadata?.counterEffectsToEnemiesOfSource) && trapMetadata.counterEffectsToEnemiesOfSource.length > 0) {
        applyTriggeredEffectsToRecipients({
            effects: trapMetadata.counterEffectsToEnemiesOfSource,
            match,
            status: trapStatus,
            recipients: getAliveEnemyRecipients({
                match,
                username: trapStatus?.sourceUsername || '',
            }),
        });
    }
    const removeStatusGroupIdsOnTrigger = [
        ...(typeof trapMetadata?.removeStatusGroupIdOnTrigger === 'string' && trapMetadata.removeStatusGroupIdOnTrigger
            ? [trapMetadata.removeStatusGroupIdOnTrigger]
            : []),
        ...(Array.isArray(trapMetadata?.removeStatusGroupIdsOnTrigger)
            ? trapMetadata.removeStatusGroupIdsOnTrigger.filter((entry) => typeof entry === 'string' && entry)
            : []),
    ];
    if (removeStatusGroupIdsOnTrigger.length > 0 && recipient.username && match) {
        const removeGroups = new Set(removeStatusGroupIdsOnTrigger);
        const teamUnits = Array.isArray(match.board?.[recipient.username]) ? match.board[recipient.username] : [];
        teamUnits.forEach((teamUnit) => {
            if (!teamUnit || teamUnit.alive === false) return;
            const teamState = ensureUnitStateShape(teamUnit);
            teamState.statuses = (Array.isArray(teamState.statuses) ? teamState.statuses : []).filter((status) => {
                const groupId = status?.metadata?.statusGroupId;
                return !groupId || !removeGroups.has(groupId);
            });
        });
    }
    if (trapMetadata?.usedStatusId) {
        applyStatus({
            targetState,
            statusId: trapMetadata.usedStatusId,
            duration: Math.max(0, Number(trapMetadata?.usedStatusDuration) || 1),
            sourceSkillId: trapStatus?.sourceSkillId || null,
            sourceUsername: trapStatus?.sourceUsername || null,
            sourceSlot: Number.isInteger(trapStatus?.sourceSlot) ? trapStatus.sourceSlot : null,
            metadata: trapMetadata?.usedStatusMetadata || {},
            fresh: false,
        });
    }
};

// Lance's Champion's Six: each of his 3 starting Pokemon carries a hidden
// lance_reserve_pending status naming its bench partner. When the active one
// would otherwise die, this swaps the SAME unit (same slot, same match state
// object) into that partner instead - same battle-form mechanism Nincada uses
// to become Ninjask/Shedinja (effectiveCharacterId + facePictureOverride +
// pokemonTypeOverride), just triggered by fainting instead of a cast skill.
// Returns true if a swap happened (caller should not finalize the unit as dead).
const tryLanceReserveSwap = (unit, targetState) => {
    const pendingStatus = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
        (status) => status?.id === 'lance_reserve_pending' && (Number(status?.remainingTurns) || 0) > 0
    );
    const reserveCharacterId =
        typeof pendingStatus?.metadata?.reserveCharacterId === 'string'
            ? pendingStatus.metadata.reserveCharacterId
            : '';
    if (!reserveCharacterId) return false;
    const allCharacterForms = [
        ...defaultCharacters,
        ...defaultCharacters.flatMap((entry) => (Array.isArray(entry?.battleForms) ? entry.battleForms : [])),
    ];
    const reserveCharacter = allCharacterForms.find(
        (entry) => entry?.id === reserveCharacterId || entry?.characterId === reserveCharacterId
    );
    if (!reserveCharacter) return false;
    const reserveMaxHp = Math.max(1, Number(reserveCharacter.maxHp) || 50);
    targetState.statuses = [];
    targetState.cooldowns = {};
    targetState.skillUses = {};
    unit.hp = reserveMaxHp;
    unit.hpCap = reserveMaxHp;
    unit.maxHp = reserveMaxHp;
    unit.alive = true;
    applyStatus({
        targetState,
        targetUnit: unit,
        statusId: 'lance_reserve_active',
        duration: 999,
        sourceSkillId: null,
        sourceUsername: null,
        sourceSlot: null,
        metadata: {
            harmful: false,
            infiniteDuration: true,
            unremovable: true,
            effectiveCharacterId: reserveCharacterId,
            facePictureOverride: reserveCharacter.facePicture,
            pokemonTypeOverride: Array.isArray(reserveCharacter.pokemonTypes) ? reserveCharacter.pokemonTypes : [],
            statusIconUrl: reserveCharacter.facePicture,
            tooltipText: `${reserveCharacter.name} has taken the field for Lance.`,
        },
        fresh: false,
    });
    return true;
};

const applyDamageToUnit = (unit, rawAmount, context = {}) => {
    if (!unit || unit.alive === false || isUnitBanished(unit)) return 0;
    const targetState = ensureUnitStateShape(unit);
    const hiveSwarm = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
        (status) =>
            status?.id === 'beedrill_hive_swarm' &&
            (Number(status?.remainingTurns) || 0) > 0 &&
            Math.max(0, Number(status?.metadata?.ignoreNextEnemyDamageEffects) || 0) > 0
    );
    if (
        hiveSwarm &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername !== context.targetUsername
    ) {
        hiveSwarm.metadata.ignoreNextEnemyDamageEffects = Math.max(
            0,
            Number(hiveSwarm.metadata.ignoreNextEnemyDamageEffects) - 1
        );
        return 0;
    }
    const fixedDamage = Boolean(context?.fixedDamage);
    const ownerDamagedReactiveStatuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter((status) => {
        if (!isStatusActiveForMetadata(status, unit)) return false;
        const amount = Math.max(0, Number(status?.metadata?.onOwnerDamagedDamageToSourceAmount) || 0);
        return amount > 0;
    });
    applyOnOwnerDamagedByBaseDamageBonuses({
        match: context?.match || null,
        targetState,
        targetUnit: unit,
        sourceUsername: context?.sourceUsername || null,
        targetUsername: context?.targetUsername || null,
        sourceSkillId: context?.sourceSkillId || null,
        sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
        sourceBaseDamage:
            Number.isFinite(context?.sourceBaseDamage) || Number(context?.sourceBaseDamage) === 0
                ? Number(context.sourceBaseDamage) || 0
                : Math.max(0, Number(rawAmount) || 0),
    });
    const wasAlive = unit.alive !== false;
    const hpBeforeDamage = Math.max(0, Number(unit.hp) || 0);
    const skillClasses = Array.isArray(context?.skillClasses) ? context.skillClasses : [];
    const isPhysical = skillClasses.some(
        (entry) => typeof entry === 'string' && entry.trim().toLowerCase() === 'physical'
    );
    const rawMoveType = getPokemonMoveType(skillClasses);
    const weatherMoveType = weatherEffectiveMoveType(context?.match || null, rawMoveType);
    const isWeatherTypeTransformed = Boolean(rawMoveType) && weatherMoveType !== rawMoveType;
    const ignoreDamageImmunity = Boolean(context?.ignoreDamageImmunity);
    const ignoreEnemyDamage =
        !ignoreDamageImmunity &&
        hasStatusMetadataFlag(targetState, 'ignoreEnemyDamage') &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername !== context.targetUsername;
    if (ignoreEnemyDamage) {
        return 0;
    }
    const skillIsMental = hasSkillClass(context?.skillClasses || [], 'mental');
    const ignoreEnemyPhysicalDamage =
        !ignoreDamageImmunity &&
        hasStatusMetadataFlag(targetState, 'ignoreEnemyPhysicalDamage') &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername !== context.targetUsername &&
        isPhysical;
    const ignoreEnemyNonMentalDamage =
        !ignoreDamageImmunity &&
        hasStatusMetadataFlag(targetState, 'ignoreEnemyNonMentalDamage') &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername !== context.targetUsername &&
        !skillIsMental;
    const damageForReflection = ignoreEnemyNonMentalDamage ? Math.max(0, Number(rawAmount) || 0) : 0;
    const cannotReduceDamage = hasStatusMetadataFlag(targetState, 'cannotReduceDamage');
    let incoming = Math.max(0, Number(rawAmount) || 0);
    const additionalDamageTakenBySkillClass = (Array.isArray(targetState.statuses) ? targetState.statuses : [])
        .filter((status) => (Number(status?.remainingTurns) || 0) > 0)
        .reduce((sum, status) => {
            const bonuses = status?.metadata?.additionalDamageTakenBySkillClass;
            if (!bonuses || typeof bonuses !== 'object') return sum;
            return sum + Object.entries(bonuses).reduce(
                (classSum, [className, amount]) =>
                    hasSkillClass(skillClasses, className) ? classSum + Math.max(0, Number(amount) || 0) : classSum,
                0
            );
        }, 0);
    const weatherDamageBonusAmount = fixedDamage
        ? 0
        : weatherDamageTypeBonus(context?.match || null, {
              moveType: weatherMoveType,
              sourceSkillId: context?.sourceSkillId || null,
          });
    incoming += additionalDamageTakenBySkillClass + weatherDamageBonusAmount;
    if (ignoreEnemyPhysicalDamage) {
        incoming = 0;
    }
    if (ignoreEnemyNonMentalDamage) {
        incoming = 0;
    }
    const incomingMultiplier = fixedDamage
        ? 1
        : Math.max(0, Number(getStatusMetadataTotals(targetState, unit).damageTakenMultiplier) || 1);
    incoming *= incomingMultiplier;
    if (incoming <= 0 && !ignoreEnemyNonMentalDamage) return 0;
    const afflictionDamage =
        Boolean(context?.afflictionDamage) ||
        skillClasses.some((entry) => typeof entry === 'string' && entry.trim().toLowerCase() === 'affliction');
    if (afflictionDamage && !fixedDamage) {
        const weatherAfflictionBonusAmount = weatherAfflictionBonus(context?.match || null, {
            damageKind: 'affliction',
            sourceSkillId: context?.sourceSkillId || null,
        });
        incoming +=
            Math.max(0, Number(getStatusMetadataSum(targetState, 'additionalAfflictionDamageTaken')) || 0) +
            weatherAfflictionBonusAmount;
    }
    if (
        afflictionDamage &&
        !Boolean(context?.ignoreAfflictionDamageImmunity) &&
        hasStatusMetadataFlag(targetState, 'ignoreAfflictionDamage')
    ) {
        return 0;
    }
    if (incoming > 0 && !afflictionDamage) {
        const sourceBarrierResult = consumeOutgoingBarrierOnSource({
            match: context?.match || null,
            sourceUsername: context?.sourceUsername || null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            amount: incoming,
            afflictionDamage,
        });
        incoming = sourceBarrierResult.amount;
    }
    if (incoming <= 0 && !ignoreEnemyNonMentalDamage) return 0;

    // Destructible defense absorbs incoming damage first unless the hit is affliction or explicitly bypasses it.
    const ignoreDestructibleDefense =
        afflictionDamage || Boolean(context?.ignoreDestructibleDefense);
    if (!ignoreDestructibleDefense) {
        for (let i = 0; i < targetState.statuses.length && incoming > 0; i += 1) {
            const status = targetState.statuses[i];
            const points = Math.max(0, Number(status?.metadata?.destructibleDefensePoints) || 0);
            if (points <= 0) continue;
            const { absorbed, remainingDamage, remainingPoints } = absorbDamage(incoming, points);
            incoming = remainingDamage;
            const nextMetadata = { ...(status.metadata || {}), destructibleDefensePoints: remainingPoints };
            const restoreConfig =
                nextMetadata?.destructibleDefenseRestore &&
                typeof nextMetadata.destructibleDefenseRestore === 'object'
                    ? nextMetadata.destructibleDefenseRestore
                    : null;
            if (restoreConfig && absorbed > 0) {
                const thresholdDamageTaken = Math.max(1, Number(restoreConfig.thresholdDamageTaken) || 0);
                const triggerAtOrBelowPoints = Math.max(
                    0,
                    Number(restoreConfig.triggerAtOrBelowPoints)
                );
                const totalTaken = Math.max(0, Number(nextMetadata._destructibleDefenseDamageTaken) || 0) + absorbed;
                nextMetadata._destructibleDefenseDamageTaken = totalTaken;
                const alreadyTriggered = Boolean(nextMetadata._destructibleDefenseRestoreTriggered);
                const triggeredByDamageTaken = thresholdDamageTaken > 0 && totalTaken >= thresholdDamageTaken;
                const triggeredByRemainingPoints =
                    Number.isFinite(triggerAtOrBelowPoints) && remainingPoints <= triggerAtOrBelowPoints;
                if (!alreadyTriggered && (triggeredByDamageTaken || triggeredByRemainingPoints)) {
                    const delayTurns = Math.max(
                        0,
                        Number(restoreConfig.delayOwnerTurns ?? restoreConfig.ownerTurnRestoreCount) || 0
                    );
                    nextMetadata._destructibleDefenseRestoreTriggered = true;
                    nextMetadata._destructibleDefenseRestoreTurnsLeft = delayTurns;
                }
            }
            status.metadata = nextMetadata;
            if (remainingPoints <= 0) {
                const breakDamageToSource = Math.max(0, Number(status?.metadata?.onBreakDamageToSourceAmount) || 0);
                if (
                    breakDamageToSource > 0 &&
                    context?.match &&
                    context?.sourceUsername &&
                    context?.targetUsername &&
                    context.sourceUsername !== context.targetUsername
                ) {
                    const sourceUnit =
                        context.match.board?.[context.sourceUsername]?.[Number(context?.sourceSlot)] || null;
                    if (sourceUnit && sourceUnit.alive !== false) {
                        applyDamageToUnit(sourceUnit, breakDamageToSource, {
                            match: context.match,
                            sourceUsername: context.targetUsername,
                            sourceSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
                            targetUsername: context.sourceUsername,
                            targetSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
                            sourceSkillId: status?.sourceSkillId || context?.sourceSkillId || null,
                            skillClasses: Array.isArray(status?.metadata?.onBreakDamageToSourceSkillClasses)
                                ? status.metadata.onBreakDamageToSourceSkillClasses
                                : [],
                            damageDebugLabel:
                                typeof status?.metadata?.onBreakDamageToSourceLabel === 'string'
                                    ? status.metadata.onBreakDamageToSourceLabel
                                    : 'Destructible Defense Break',
                            damageDebugReason:
                                typeof status?.metadata?.onBreakDamageToSourceReason === 'string'
                                    ? status.metadata.onBreakDamageToSourceReason
                                    : 'defense break',
                            skipDamageReflection: true,
                        });
                    }
                }
                const removeStatusIdsFromEnemyTeamOnBreak = Array.isArray(
                    status?.metadata?.removeStatusIdsFromEnemyTeamOnBreak
                )
                    ? status.metadata.removeStatusIdsFromEnemyTeamOnBreak.filter((id) => typeof id === 'string' && id)
                    : [];
                if (removeStatusIdsFromEnemyTeamOnBreak.length > 0) {
                    removeStatusIdsFromTeamsExcept({
                        match: context?.match || null,
                        exceptUsername: context?.targetUsername || '',
                        statusIds: removeStatusIdsFromEnemyTeamOnBreak,
                    });
                }
                const removeStatusIdsOnBreak = Array.isArray(status?.metadata?.removeStatusIdsOnBreak)
                    ? status.metadata.removeStatusIdsOnBreak.filter((id) => typeof id === 'string' && id)
                    : [];
                if (removeStatusIdsOnBreak.length > 0) {
                    targetState.statuses = targetState.statuses.filter(
                        (entry) => !removeStatusIdsOnBreak.includes(entry?.id)
                    );
                    i = -1;
                    continue;
                }
                if (
                    Boolean(status?.metadata?.loseRandomChakraOnBreakByEnemy) &&
                    context?.match &&
                    context?.sourceUsername &&
                    context?.targetUsername &&
                    context.sourceUsername !== context.targetUsername
                ) {
                    removeRandomChakraFromMatch({
                        match: context.match,
                        username: context.sourceUsername,
                        amount: 1,
                        sourceUsername: context.targetUsername,
                    });
                }
                targetState.statuses.splice(i, 1);
                i -= 1;
            }
        }
    }

    const totals = getStatusMetadataTotals(targetState, unit);
    const contextualMinimumHp = getContextualMinimumHp(targetState, unit, context);
    const ignoreDamageReduction = isWeatherTypeTransformed || Boolean(context?.ignoreDamageReduction);
    const damageTakenBonusFlat = fixedDamage
        ? 0
        : Math.max(0, Number(totals.damageTakenBonusFlat) || 0);
    if (damageTakenBonusFlat > 0) {
        incoming += damageTakenBonusFlat;
    }
    if (isPhysical) {
        incoming += Math.max(0, Number(totals.physicalDamageTakenBonusFlat) || 0);
    }
    if (!afflictionDamage) {
        incoming += Math.max(0, Number(totals.nonAfflictionDamageTakenBonusFlat) || 0);
    }
    const standardPercentReduction = ignoreDamageReduction
        ? 0
        : cannotReduceDamage
        ? 0
        : Math.min(100, Math.max(0, Number(totals.damageReductionPercent) || 0));
    let afterStandardPercent = incoming * (1 - standardPercentReduction / 100);
    const percentMitigationStateMap = context?.percentMitigationStateMap;
    const percentMitigationStateKey = context?.percentMitigationStateKey;
    if (
        standardPercentReduction > 0 &&
        percentMitigationStateMap instanceof Map &&
        percentMitigationStateKey
    ) {
        const existing = percentMitigationStateMap.get(`standard:${percentMitigationStateKey}`);
        const state =
            existing && typeof existing === 'object'
                ? existing
                : { gross: 0, prevented: 0, percent: standardPercentReduction };
        const stablePercent = Math.max(
            0,
            Math.min(100, Number(state.percent) || standardPercentReduction)
        );
        const nextGross = Math.max(0, Number(state.gross) || 0) + incoming;
        const targetPreventedTotal = nextGross * (stablePercent / 100);
        const preventedThisHit = Math.max(
            0,
            targetPreventedTotal - Math.max(0, Number(state.prevented) || 0)
        );
        afterStandardPercent = Math.max(0, incoming - preventedThisHit);
        state.gross = nextGross;
        state.prevented = Math.max(0, Number(state.prevented) || 0) + preventedThisHit;
        state.percent = stablePercent;
        percentMitigationStateMap.set(`standard:${percentMitigationStateKey}`, state);
    }
    const unpierceablePercentReduction = cannotReduceDamage
        ? 0
        : Math.min(100, Math.max(0, Number(totals.unpierceableDamageReductionPercent) || 0));
    let afterPercent = afterStandardPercent * (1 - unpierceablePercentReduction / 100);
    if (
        unpierceablePercentReduction > 0 &&
        percentMitigationStateMap instanceof Map &&
        percentMitigationStateKey
    ) {
        const existing = percentMitigationStateMap.get(`unpierceable:${percentMitigationStateKey}`);
        const state =
            existing && typeof existing === 'object'
                ? existing
                : { gross: 0, prevented: 0, percent: unpierceablePercentReduction };
        const stablePercent = Math.max(
            0,
            Math.min(100, Number(state.percent) || unpierceablePercentReduction)
        );
        const nextGross = Math.max(0, Number(state.gross) || 0) + afterStandardPercent;
        const targetPreventedTotal = nextGross * (stablePercent / 100);
        const preventedThisHit = Math.max(
            0,
            targetPreventedTotal - Math.max(0, Number(state.prevented) || 0)
        );
        afterPercent = Math.max(0, afterStandardPercent - preventedThisHit);
        state.gross = nextGross;
        state.prevented = Math.max(0, Number(state.prevented) || 0) + preventedThisHit;
        state.percent = stablePercent;
        percentMitigationStateMap.set(`unpierceable:${percentMitigationStateKey}`, state);
    }
    const baseGeneralMitigation =
        ignoreDamageReduction || cannotReduceDamage
            ? 0
            : Math.max(0, Number(totals.damageReductionFlat) || 0);
    const basePhysicalMitigation =
        ignoreDamageReduction || cannotReduceDamage || !isPhysical
            ? 0
            : Math.max(0, Number(totals.physicalDamageReductionFlat) || 0);
    let appliedGeneralMitigation = baseGeneralMitigation;
    let appliedPhysicalMitigation = basePhysicalMitigation;
    const standardBudgetMap = context?.standardMitigationBudgetMap;
    const standardBudgetKey = context?.standardMitigationBudgetKey;
    if (standardBudgetMap instanceof Map && standardBudgetKey) {
        const generalKey = `g:${standardBudgetKey}`;
        const physicalKey = `p:${standardBudgetKey}`;
        const generalBudget = standardBudgetMap.has(generalKey)
            ? Math.max(0, Number(standardBudgetMap.get(generalKey)) || 0)
            : baseGeneralMitigation;
        appliedGeneralMitigation = Math.min(generalBudget, afterPercent);
        standardBudgetMap.set(generalKey, Math.max(0, generalBudget - appliedGeneralMitigation));

        const remainingAfterGeneral = Math.max(0, afterPercent - appliedGeneralMitigation);
        const physicalBudget = standardBudgetMap.has(physicalKey)
            ? Math.max(0, Number(standardBudgetMap.get(physicalKey)) || 0)
            : basePhysicalMitigation;
        appliedPhysicalMitigation = Math.min(physicalBudget, remainingAfterGeneral);
        standardBudgetMap.set(physicalKey, Math.max(0, physicalBudget - appliedPhysicalMitigation));
    } else {
        appliedGeneralMitigation = Math.min(baseGeneralMitigation, afterPercent);
        appliedPhysicalMitigation = Math.min(
            basePhysicalMitigation,
            Math.max(0, afterPercent - appliedGeneralMitigation)
        );
    }
    const postStandardMitigation = Math.max(0, afterPercent - appliedGeneralMitigation - appliedPhysicalMitigation);
    const baseUnpierceableMitigation = cannotReduceDamage || afflictionDamage
        ? 0
        : Math.max(0, Number(totals.unpierceableDamageReductionFlat) || 0);
    let appliedUnpierceableMitigation = baseUnpierceableMitigation;
    const budgetMap = context?.unpierceableBudgetMap;
    const budgetKey = context?.unpierceableBudgetKey;
    if (budgetMap instanceof Map && budgetKey) {
        const currentBudget = budgetMap.has(budgetKey)
            ? Math.max(0, Number(budgetMap.get(budgetKey)) || 0)
            : baseUnpierceableMitigation;
        appliedUnpierceableMitigation = Math.min(currentBudget, postStandardMitigation);
        budgetMap.set(budgetKey, Math.max(0, currentBudget - appliedUnpierceableMitigation));
    } else {
        appliedUnpierceableMitigation = Math.min(baseUnpierceableMitigation, postStandardMitigation);
    }
    const dealt = roundCombatAmountUp(postStandardMitigation - appliedUnpierceableMitigation);
    // Marowak's Bone Club: a flat, decaying shield (modeled as unpierceableDamageReductionFlat,
    // already applied above). It loses 5 reduction every time Marowak takes non-affliction
    // damage, ending once it hits 0 -- narrow, ID-gated side effect, mirrors the hiveSwarm
    // check near the top of this function.
    if (!afflictionDamage) {
        const boneClub = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
            (entry) => entry?.id === 'marowak_bone_club_active' && (Number(entry?.remainingTurns) || 0) > 0
        );
        if (boneClub) {
            const nextReduction = Math.max(
                0,
                (Math.max(0, Number(boneClub.metadata?.unpierceableDamageReductionFlat) || 0)) - 5
            );
            if (nextReduction <= 0) {
                targetState.statuses = targetState.statuses.filter((entry) => entry !== boneClub);
            } else {
                boneClub.metadata = { ...(boneClub.metadata || {}), unpierceableDamageReductionFlat: nextReduction };
            }
        }
    }
    if (
        dealt > 0 &&
        !Boolean(context?.ignoreDamageDelay) &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername !== context.targetUsername
    ) {
        const delayStatus = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
            (status) =>
                isStatusActiveForMetadata(status, unit) &&
                Boolean(status?.metadata?.delayEnemyDamageUntilExpire)
        );
        if (delayStatus) {
            const metadata =
                delayStatus?.metadata && typeof delayStatus.metadata === 'object'
                    ? { ...delayStatus.metadata }
                    : {};
            metadata.delayedDamage = Math.max(0, Number(metadata.delayedDamage) || 0) + dealt;
            if (typeof metadata.tooltipTextTemplate === 'string' && metadata.tooltipTextTemplate) {
                metadata.tooltipText = renderTooltipTemplate(metadata.tooltipTextTemplate, metadata);
            }
            delayStatus.metadata = metadata;
            return 0;
        }
    }
    if (dealt > 0) {
        const conversionStatus = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find((status) => {
            if (!isStatusActiveForMetadata(status, unit)) return false;
            if (Boolean(status?.metadata?._firstDamageConverted)) return false;
            return Boolean(
                status?.metadata?.convertFirstDamageTakenToHeal ||
                    status?.metadata?.convertFirstDamageTakenToHealth
            );
        });
        if (conversionStatus) {
            conversionStatus.metadata = {
                ...(conversionStatus.metadata || {}),
                _firstDamageConverted: true,
            };
            applyHealToUnit(unit, dealt);
            targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                (status) => status !== conversionStatus
            );
            refreshDerivedStatusTooltips(targetState);
            return 0;
        }
    }
    const { preventedDefeat } = applyResolvedDamage(unit, dealt, contextualMinimumHp);
    if (preventedDefeat) {
        const preventedDeathStatus = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
            (status) =>
                isStatusActiveForMetadata(status, unit) &&
                Boolean(status?.metadata?.consumeOnPreventedDeath)
        );
        if (preventedDeathStatus) {
            targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                (status) => status !== preventedDeathStatus
            );
            refreshDerivedStatusTooltips(targetState);
        }
    }
    if (dealt > 0) {
        setLastDamageDebug(targetState, dealt, context);
    }
    if (dealt > 0 && context?.sourceSkillId) {
        const damageTakenTrackerStatuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
            (status) =>
                status?.id &&
                isStatusActiveForMetadata(status, unit) &&
                Boolean(status?.metadata?.stackDeltaFromDamageTaken)
        );
        damageTakenTrackerStatuses.forEach((status) => {
            const sourceUsernameKey =
                typeof status?.metadata?.stackDeltaFromDamageTakenSourceUsernameKey === 'string'
                    ? status.metadata.stackDeltaFromDamageTakenSourceUsernameKey
                    : '';
            const sourceSlotKey =
                typeof status?.metadata?.stackDeltaFromDamageTakenSourceSlotKey === 'string'
                    ? status.metadata.stackDeltaFromDamageTakenSourceSlotKey
                    : '';
            if (
                sourceUsernameKey &&
                (status?.metadata?.[sourceUsernameKey] || null) !== (context?.sourceUsername || null)
            ) {
                return;
            }
            if (sourceSlotKey) {
                const expectedSlot = Number.isInteger(status?.metadata?.[sourceSlotKey])
                    ? Number(status.metadata[sourceSlotKey])
                    : null;
                const actualSlot = Number.isInteger(context?.sourceSlot) ? Number(context.sourceSlot) : null;
                if (expectedSlot !== actualSlot) {
                    return;
                }
            }
            applyStatus({
                targetState,
                statusId: status.id,
                duration: status.remainingTurns,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                metadata: {
                    ...(status?.metadata || {}),
                    stackDelta: dealt,
                },
                fresh: false,
            });
        });
    }
    if (
        dealt > 0 &&
        context?.match &&
        context?.sourceUsername &&
        Number.isInteger(context?.sourceSlot)
    ) {
        const sourceUnit = context.match.board?.[context.sourceUsername]?.[Number(context.sourceSlot)] || null;
        if (sourceUnit && sourceUnit.alive !== false) {
            const sourceState = ensureUnitStateShape(sourceUnit);
            const damageDealtTrackerStatuses = (Array.isArray(sourceState.statuses) ? sourceState.statuses : []).filter(
                (status) =>
                    status?.id &&
                    isStatusActiveForMetadata(status, sourceUnit) &&
                    (Boolean(status?.metadata?.stackDeltaFromDamageDealtToSourceOwner) ||
                        Boolean(status?.metadata?.stackDeltaFromAnyDamageDealtByOwner))
            );
            damageDealtTrackerStatuses.forEach((status) => {
                const tracksAnyDamageDealtByOwner = Boolean(
                    status?.metadata?.stackDeltaFromAnyDamageDealtByOwner
                );
                const expectedUsername = status?.sourceUsername || null;
                const expectedSlot = Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null;
                const actualUsername = context?.targetUsername || null;
                const actualSlot = Number.isInteger(context?.targetSlot) ? context.targetSlot : null;
                if (!tracksAnyDamageDealtByOwner && expectedUsername !== actualUsername) {
                    return;
                }
                if (
                    !tracksAnyDamageDealtByOwner &&
                    expectedSlot !== null &&
                    expectedSlot !== actualSlot
                ) {
                    return;
                }
                applyStatus({
                    targetState: sourceState,
                    statusId: status.id,
                    duration: status.remainingTurns,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: status?.sourceUsername || null,
                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                    metadata: {
                        ...(status?.metadata || {}),
                        stackDelta: dealt,
                    },
                    fresh: false,
                });
            });
        }
    }
    if (dealt > 0) {
        const removeIds = new Set();
        (Array.isArray(targetState.statuses) ? targetState.statuses : []).forEach((status) => {
            if (!isStatusActiveForMetadata(status, unit)) return;
            const ids = Array.isArray(status?.metadata?.removeStatusIdsOnNewDamage)
                ? status.metadata.removeStatusIdsOnNewDamage.filter((id) => typeof id === 'string' && id)
                : [];
            ids.forEach((id) => removeIds.add(id));
        });
        const struggleBug = targetState.statuses.find((status) => status.id === 'pinsir_struggle_bug_evasion');
        if (struggleBug && removeIds.has(struggleBug.id)) {
            Object.entries(context?.match?.board || {}).forEach(([username, units]) => {
                if (username === struggleBug.sourceUsername) return;
                units.forEach((enemy) => {
                    if (!enemy) return;
                    const state = ensureUnitStateShape(enemy);
                    state.statuses = state.statuses.filter((status) =>
                        status.id !== 'pinsir_struggle_bug_guillotine_mark' ||
                        status.sourceUsername !== struggleBug.sourceUsername ||
                        status.sourceSlot !== struggleBug.sourceSlot);
                });
            });
        }
        if (removeIds.size > 0) {
            targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                (status) => !removeIds.has(status?.id)
            );
            refreshDerivedStatusTooltips(targetState);
        }
        const executeThreshold = (Array.isArray(targetState.statuses) ? targetState.statuses : []).reduce(
            (lowest, status) => {
                if (!isStatusActiveForMetadata(status, unit)) return lowest;
                const threshold = Number(status?.metadata?.executeBelowHpThreshold);
                if (!Number.isFinite(threshold) || threshold < 0) return lowest;
                return lowest === null ? threshold : Math.min(lowest, threshold);
            },
            null
        );
        if (
            executeThreshold !== null &&
            unit.hp <= executeThreshold &&
            !hasStatusMetadataFlag(targetState, 'ignoreExecutionEffects')
        ) {
            unit.hp = 0;
            unit.alive = false;
        }
    }
    if (unit.hp <= 0) {
        if (!tryLanceReserveSwap(unit, targetState)) {
            unit.alive = false;
        }
    }
    if (wasAlive && unit.alive === false && context?.match && context?.targetUsername) {
        if (typeof context?.sourceCharacterId === 'string' && context.sourceCharacterId) {
            targetState.killedByCharacterId = context.sourceCharacterId;
        }
        // The killing skill, so the client can pick its death animation (e.g. by Pokemon move type).
        targetState.killedBySkillId = typeof context?.sourceSkillId === 'string' ? context.sourceSkillId : null;
        triggerTeamMemberDeathHooks({
            match: context.match,
            deadUsername: context.targetUsername,
            deadSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerOwnerDeathHooks({
            unit,
            match: context.match,
            username: context.targetUsername,
            slot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerSourceKillHooks({
            match: context.match,
            sourceUsername: context?.sourceUsername || null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            targetUsername: context.targetUsername,
            sourceSkillId: context?.sourceSkillId || null,
            sourceSkillClasses: skillClasses,
        });
    }
    if (
        (dealt > 0 || damageForReflection > 0) &&
        !Boolean(context?.skipDamageReflection) &&
        !hasSkillClass(skillClasses, 'unreflectable') &&
        context?.match &&
        context?.sourceUsername &&
        context?.targetUsername &&
        context.sourceUsername !== context.targetUsername &&
        Array.isArray(skillClasses) &&
        skillClasses.length > 0
    ) {
        const skillIsMental = hasSkillClass(skillClasses, 'mental');
        const sourceUnit = context?.match?.board?.[context.sourceUsername]?.[Number(context?.sourceSlot)] || null;
        if (sourceUnit && sourceUnit.alive !== false) {
            const reflectStatuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter((status) => {
                const remaining = Number(status?.remainingTurns) || 0;
                if (remaining <= 0) return false;
                const percent = Math.max(0, Number(status?.metadata?.reflectDamagePercent) || 0);
                if (percent <= 0) return false;
                if (skillIsMental && !Boolean(status?.metadata?.reflectDamageIncludeMental)) {
                    return false;
                }
                const excludeClasses = Array.isArray(status?.metadata?.reflectDamageExcludeSkillClasses)
                    ? status.metadata.reflectDamageExcludeSkillClasses
                          .map((entry) => normalizeSkillClassName(entry))
                          .filter(Boolean)
                    : [];
                if (
                    excludeClasses.length > 0 &&
                    excludeClasses.some((entry) => hasSkillClass(skillClasses, entry))
                ) {
                    return false;
                }
                const includeClasses = Array.isArray(status?.metadata?.reflectDamageSkillClassesAny)
                    ? status.metadata.reflectDamageSkillClassesAny
                          .map((entry) => normalizeSkillClassName(entry))
                          .filter(Boolean)
                    : [];
                if (
                    includeClasses.length > 0 &&
                    !includeClasses.some((entry) => hasSkillClass(skillClasses, entry))
                ) {
                    return false;
                }
                return true;
            });
            const reflectionBase = dealt > 0 ? dealt : damageForReflection;
            const reflectAmount = reflectStatuses.reduce((sum, status) => {
                const percent = Math.max(0, Number(status?.metadata?.reflectDamagePercent) || 0);
                return sum + Math.max(0, Math.floor((reflectionBase * percent) / 100));
            }, 0);
            if (reflectAmount > 0) {
                applyDamageToUnit(sourceUnit, reflectAmount, {
                    match: context.match,
                    sourceUsername: context.targetUsername,
                    sourceSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
                    targetUsername: context.sourceUsername,
                    sourceSkillId: context?.sourceSkillId || null,
                    skillClasses: ['affliction'],
                    damageDebugLabel: 'Damage Reflect',
                    damageDebugReason: 'reflect',
                    skipDamageReflection: true,
                });
            }
        }
    }
    if (dealt > 0 && context?.match && context?.sourceUsername && context?.targetUsername) {
        const sourceUnit = context?.match?.board?.[context.sourceUsername]?.[Number(context?.sourceSlot)] || null;
        if (sourceUnit && sourceUnit.alive !== false) {
            recordDamageDealtForUnit({
                match: context.match,
                sourceUnit,
                sourceUsername: context.sourceUsername,
                amount: dealt,
            });
        }
        recordDamageTakenForUnit({
            match: context.match,
            targetUnit: unit,
            targetUsername: context.targetUsername,
            amount: dealt,
            sourceUsername: context.sourceUsername,
        });
    }
    if (dealt > 0 && context?.match && context?.sourceUsername && context?.targetUsername) {
        const sourceUnit = context?.match?.board?.[context.sourceUsername]?.[Number(context?.sourceSlot)] || null;
        const sourceState = sourceUnit ? ensureUnitStateShape(sourceUnit) : null;
        const sourceSkillClasses = Array.isArray(context?.skillClasses) ? context.skillClasses : [];
        // "When damaged, the attacker takes damage" (Ankh of Protection) only answers an enemy
        // attack, like reflection and shield-break damage. Self-inflicted damage (Carnage's skills
        // cost him health) would otherwise hit the owner again and again forever, and retaliation
        // never sets off another retaliation, so two such shields cannot bounce damage back and forth.
        const answersAttack =
            context.sourceUsername !== context.targetUsername && !context?.isRetaliationDamage;
        if (sourceUnit && sourceUnit.alive !== false && answersAttack) {
            ownerDamagedReactiveStatuses.forEach((status) => {
                const metadata = status?.metadata || {};
                const sourceRequiredStatuses = Array.isArray(metadata.onOwnerDamagedDamageToSourceBonusIfSourceStatusIdsAny)
                    ? metadata.onOwnerDamagedDamageToSourceBonusIfSourceStatusIdsAny.filter(
                          (entry) => typeof entry === 'string' && entry
                      )
                    : [];
                const hasSourceRequiredStatus =
                    sourceState &&
                    sourceRequiredStatuses.some((statusId) =>
                        Array.isArray(sourceState.statuses)
                            ? sourceState.statuses.some(
                                  (entry) => entry?.id === statusId && (Number(entry?.remainingTurns) || 0) > 0
                              )
                            : false
                    );
                const bonus = hasSourceRequiredStatus
                    ? Math.max(0, Number(metadata.onOwnerDamagedDamageToSourceBonusAmount) || 0)
                    : 0;
                const amount = Math.max(0, Number(metadata.onOwnerDamagedDamageToSourceAmount) || 0) + bonus;
                if (amount <= 0) return;
                applyDamageToUnit(sourceUnit, amount, {
                    match: context.match,
                    sourceUsername: context.targetUsername,
                    sourceSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
                    targetUsername: context.sourceUsername,
                    targetSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
                    sourceSkillId: status?.sourceSkillId || context?.sourceSkillId || null,
                    skillClasses: Array.isArray(metadata.onOwnerDamagedDamageToSourceSkillClasses)
                        ? metadata.onOwnerDamagedDamageToSourceSkillClasses
                        : ['affliction'],
                    afflictionDamage: Boolean(metadata.onOwnerDamagedDamageToSourceAfflictionDamage),
                    ignoreDamageReduction: metadata.onOwnerDamagedDamageToSourceIgnoreDamageReduction !== false,
                    ignoreDestructibleDefense:
                        metadata.onOwnerDamagedDamageToSourceIgnoreDestructibleDefense !== false,
                    damageDebugLabel:
                        typeof metadata.onOwnerDamagedDamageToSourceLabel === 'string'
                            ? metadata.onOwnerDamagedDamageToSourceLabel
                            : 'Reactive Damage',
                    damageDebugReason:
                        typeof metadata.onOwnerDamagedDamageToSourceReason === 'string'
                            ? metadata.onOwnerDamagedDamageToSourceReason
                            : 'owner damaged',
                    skipDamageReflection: true,
                    isRetaliationDamage: true,
                });
                // Mirrors the applyStatusToOwner-style hooks elsewhere: this reflect has
                // no separate "chance", so firing it at all counts as a success -- e.g.
                // Pinsir's Seismic Toss (self-targeted) rewarding a Guillotine bonus.
                const applyStatusOnReflect = metadata.onOwnerDamagedApplyStatusToOwner;
                if (applyStatusOnReflect?.statusId) {
                    applyStatus({
                        targetState,
                        targetUnit: unit,
                        statusId: applyStatusOnReflect.statusId,
                        duration: applyStatusOnReflect.duration,
                        sourceSkillId: applyStatusOnReflect.sourceSkillId || status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        metadata: applyStatusOnReflect.metadata || {},
                        fresh: false,
                    });
                }
            });
        }
        applyOnTeamMemberDamageTakenBonuses({
            match: context.match,
            actingUsername: context.sourceUsername,
            targetUnit: unit,
            targetUsername: context.targetUsername,
            targetSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
            targetHpBefore: hpBeforeDamage,
            sourceSkillId: context?.sourceSkillId || null,
            sourceSkillClasses,
            sourceSlot: context?.sourceSlot ?? null,
            afflictionDamage: Boolean(context?.afflictionDamage),
        });
    }
    if (dealt > 0) {
        targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
            (status) => status?.id !== 'cyndaquil_skyward_leap' && status?.id !== 'cyndaquil_skyward_bonus'
        );
    }
    return dealt;
};

const getAllLivingUnits = (match) => {
    const board = match?.board && typeof match.board === 'object' ? match.board : {};
    const result = [];
    Object.keys(board).forEach((username) => {
        const units = Array.isArray(board[username]) ? board[username] : [];
        units.forEach((unit, slot) => {
            if (!unit || unit.alive === false || isUnitBanished(unit)) return;
            result.push({ username, slot, unit });
        });
    });
    return result;
};

const resolveWeatherPeriodicDamage = (match, { characters } = {}) => {
    const weather = match?.weather;
    const config = weather?.periodicNonTypeDamage;
    if (!weather || !config) return;
    const amount = Math.max(0, Number(config.amount) || 0);
    if (amount <= 0) return;
    const immuneTypes = Array.isArray(config.immuneTypes) ? config.immuneTypes : [];
    getAllLivingUnits(match).forEach(({ username, slot, unit }) => {
        if (immuneTypes.length) {
            const character = resolveEffectiveCharacter({
                characters,
                rosterIndex: unit.rosterIndex,
                actorState: ensureUnitStateShape(unit),
            });
            const activeTypes = getActivePokemonTypes({ character, unit });
            if (activeTypes.some((type) => immuneTypes.includes(type))) return;
        }
        applyDamageToUnit(unit, amount, {
            match,
            sourceUsername: weather.sourcePlayer || username,
            targetUsername: username,
            sourceSlot: Number.isInteger(weather.sourceSlot) ? weather.sourceSlot : slot,
            afflictionDamage: true,
            damageDebugLabel: weather.name || weather.key,
            damageDebugReason: 'weather-tick',
        });
    });
};

const resolveWeatherRandomTargetDamage = (match, { characters } = {}) => {
    const weather = match?.weather;
    const config = weather?.periodicRandomTargetDamage;
    if (!weather || !config) return;
    const amount = Math.max(0, Number(config.amount) || 0);
    if (amount <= 0) return;
    const immuneTypes = Array.isArray(config.immuneTypes) ? config.immuneTypes : [];
    const candidates = getAllLivingUnits(match).filter(({ unit }) => {
        if (!immuneTypes.length) return true;
        const character = resolveEffectiveCharacter({
            characters,
            rosterIndex: unit.rosterIndex,
            actorState: ensureUnitStateShape(unit),
        });
        const activeTypes = getActivePokemonTypes({ character, unit });
        return !activeTypes.some((type) => immuneTypes.includes(type));
    });
    if (!candidates.length) return;
    const picked = pickRandomEntry(candidates);
    if (!picked) return;
    applyDamageToUnit(picked.unit, amount, {
        match,
        sourceUsername: weather.sourcePlayer || picked.username,
        targetUsername: picked.username,
        sourceSlot: Number.isInteger(weather.sourceSlot) ? weather.sourceSlot : picked.slot,
        ignoreDestructibleDefense: Boolean(config.piercing),
        damageDebugLabel: weather.name || weather.key,
        damageDebugReason: 'weather-random-target',
    });
    if (config.paralyzeCooldowns && picked.unit.alive !== false) {
        const targetState = ensureUnitStateShape(picked.unit);
        applyStatus({
            targetState,
            targetUnit: picked.unit,
            statusId: `${weather.key}_cooldown_freeze`,
            duration: 1,
            sourceSkillId: weather.sourceSkillId || null,
            sourceUsername: weather.sourcePlayer || picked.username,
            sourceSlot: Number.isInteger(weather.sourceSlot) ? weather.sourceSlot : null,
            metadata: {
                harmful: true,
                freezeCooldowns: true,
                tooltipText: `${weather.name || 'Weather'} paralyzed this character's cooldowns.`,
            },
            fresh: false,
        });
    }
};

// Mirrors the prototype's advanceWeather: periodic/random-target damage only resolves once per
// full round (every WEATHER_TURNS_PER_ROUND player turns), together with the round decrement —
// not on every single turn end.
const tickWeatherForTurnEnd = ({ match, characters } = {}) => {
    if (!match || !match.weather) return;
    const weather = match.weather;
    const currentTurnNumber = Math.max(0, Number(match.turnNumber) || 0) + 1;
    const turnsSinceDecrement = currentTurnNumber - (Number(weather.lastDecrementTurnNumber) || 0);
    if (turnsSinceDecrement < WEATHER_TURNS_PER_ROUND) return;
    weather.lastDecrementTurnNumber = currentTurnNumber;
    weather.roundsRemaining = Math.max(0, (Number(weather.roundsRemaining) || 0) - 1);
    resolveWeatherPeriodicDamage(match, { characters });
    resolveWeatherRandomTargetDamage(match, { characters });
    if (match.weather && match.weather.roundsRemaining <= 0) {
        match.weather = null;
    }
};

// Fire Spin sits on Moltres herself (scope: self) but its periodic damage hits her
// opponent's team, so it can't reuse the generic turnStartDamage/turnEndDamage tick
// (which always damages the status holder). Runs every finalizeTurn, matching the
// status's own per-individual-turn duration countdown.
const resolveMoltresFireSpinTeamDamage = (match) => {
    if (!match) return;
    getAllLivingUnits(match).forEach(({ username, unit }) => {
        const state = ensureUnitStateShape(unit);
        const fireSpin = (state.statuses || []).find(
            (status) => status?.id === 'moltres_fire_spin' && isStatusActiveForMetadata(status, unit)
        );
        if (!fireSpin) return;
        const amount = Math.max(0, Number(fireSpin?.metadata?.enemyTeamTurnDamage) || 0);
        if (amount <= 0) return;
        (match.players || [])
            .filter((player) => player?.username && player.username !== username)
            .forEach((player) => {
                (match.board?.[player.username] || []).forEach((enemyUnit, enemySlot) => {
                    if (!enemyUnit || enemyUnit.alive === false || isUnitBanished(enemyUnit)) return;
                    applyDamageToUnit(enemyUnit, amount, {
                        match,
                        sourceSkillId: fireSpin?.sourceSkillId || null,
                        sourceUsername: username,
                        sourceSlot: Number.isInteger(fireSpin?.sourceSlot) ? fireSpin.sourceSlot : null,
                        targetUsername: player.username,
                        targetSlot: enemySlot,
                        afflictionDamage: true,
                        damageDebugLabel: 'Fire Spin',
                        damageDebugReason: 'moltres-fire-spin-tick',
                    });
                });
            });
    });
};

const applyHealToUnit = (unit, rawAmount, context = {}) => {
    if (!unit || unit.alive === false || isUnitBanished(unit)) return 0;
    const targetState = ensureUnitStateShape(unit);
    if (Math.max(0, Number(rawAmount) || 0) > 0) {
        targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
            (status) => !Boolean(status?.metadata?.removeOnHealingEffect)
        );
        refreshDerivedStatusTooltips(targetState);
    }
    const totals = getStatusMetadataTotals(targetState);
    // Health is always a whole number: lowered healing (75% of 15) and percentage heals round to the
    // nearest point instead of leaving fractions such as 74.25 on the health bar.
    const heal = Math.round(
        Math.max(0, Number(rawAmount) || 0) * Math.max(0, Number(totals.healReceivedMultiplier) || 0)
    );
    const cap = Math.max(0, Number(unit?.hpCap) || DEFAULT_HP);
    const healed = applyResolvedHealing(unit, heal, Math.min(DEFAULT_HP, cap));
    if (healed > 0) {
        const sequence = Math.max(0, Number(targetState._combatAnimationSequence) || 0) + 1;
        targetState._combatAnimationSequence = sequence;
        targetState.lastCombatEvent = {
            sequence,
            type: 'heal',
            amount: healed,
            sourceUsername:
                typeof context?.sourceUsername === 'string' && context.sourceUsername
                    ? context.sourceUsername
                    : null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            sourceSkillId:
                typeof context?.sourceSkillId === 'string' && context.sourceSkillId
                    ? context.sourceSkillId
                    : null,
            skillClasses: Array.isArray(context?.skillClasses)
                ? context.skillClasses
                      .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                      .filter(Boolean)
                : [],
        };
    }
    const nextMetadata =
        context?.onSuccessfulHealApplyStatusToOwner?.metadata &&
        typeof context.onSuccessfulHealApplyStatusToOwner.metadata === 'object'
            ? { ...context.onSuccessfulHealApplyStatusToOwner.metadata }
            : null;
    if (healed > 0 && context?.sourceState && context?.onSuccessfulHealApplyStatusToOwner?.statusId) {
        if (nextMetadata && Boolean(nextMetadata.stackDeltaFromHealingDone)) {
            nextMetadata.stackDelta = healed;
        }
        applyStatus({
            targetState: context.sourceState,
            statusId: context.onSuccessfulHealApplyStatusToOwner.statusId,
            duration: context.onSuccessfulHealApplyStatusToOwner.duration,
            sourceSkillId: context.sourceSkillId || null,
            sourceUsername: context.sourceUsername || null,
            sourceSlot: Number.isInteger(context.sourceSlot) ? context.sourceSlot : null,
            metadata: nextMetadata || context.onSuccessfulHealApplyStatusToOwner.metadata || {},
            fresh: false,
        });
    }
    return healed;
};

const applyDirectHpGainToUnit = (unit, rawAmount) => {
    if (!unit || unit.alive === false || isUnitBanished(unit)) return 0;
    const gain = Math.max(0, Number(rawAmount) || 0);
    if (gain <= 0) return 0;
    const before = Number(unit.hp) || 0;
    const cap = Math.max(0, Number(unit?.hpCap) || DEFAULT_HP);
    unit.hp = Math.min(DEFAULT_HP, cap, before + gain);
    return Math.max(0, unit.hp - before);
};

const applyHealthStealToUnit = ({ targetUnit, sourceUnit, rawAmount, context = {} }) => {
    if (!targetUnit || !sourceUnit) {
        return applyDamageToUnit(targetUnit, rawAmount, {
            ...context,
            ignoreDamageReduction: true,
        });
    }
    const dealt = applyDamageToUnit(targetUnit, rawAmount, {
        ...context,
        ignoreDamageReduction: true,
    });
    if (dealt > 0) {
        applyDirectHpGainToUnit(sourceUnit, dealt);
    }
    return dealt;
};

const applyHealthLossToUnit = (unit, rawAmount, context = {}) => {
    if (!unit || unit.alive === false || isUnitBanished(unit)) return 0;
    const wasAlive = unit.alive !== false;
    const loss = roundCombatAmountUp(rawAmount);
    if (loss <= 0) return 0;
    const before = Math.max(0, Number(unit.hp) || 0);
    const targetState = ensureUnitStateShape(unit);
    const contextualMinimumHp = getContextualMinimumHp(targetState, unit, context);
    unit.hp = Math.max(contextualMinimumHp, before - loss);
    const lostAmount = Math.max(0, before - unit.hp);
    grantDestructibleDefenseFromSelfSkillHealthLoss(unit, lostAmount, context);
    setLastDamageDebug(targetState, loss, context);
    if (unit.hp <= 0) {
        if (!tryLanceReserveSwap(unit, targetState)) {
            unit.alive = false;
        }
    }
    if (wasAlive && unit.alive === false && context?.match && context?.targetUsername) {
        if (typeof context?.sourceCharacterId === 'string' && context.sourceCharacterId) {
            targetState.killedByCharacterId = context.sourceCharacterId;
        }
        // The killing skill, so the client can pick its death animation (e.g. by Pokemon move type).
        targetState.killedBySkillId = typeof context?.sourceSkillId === 'string' ? context.sourceSkillId : null;
        triggerTeamMemberDeathHooks({
            match: context.match,
            deadUsername: context.targetUsername,
            deadSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerOwnerDeathHooks({
            unit,
            match: context.match,
            username: context.targetUsername,
            slot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerSourceKillHooks({
            match: context.match,
            sourceUsername: context?.sourceUsername || null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            targetUsername: context.targetUsername,
            sourceSkillId: context?.sourceSkillId || null,
            sourceSkillClasses: Array.isArray(context?.skillClasses) ? context.skillClasses : [],
        });
    }
    return lostAmount;
};

const applyHealthCapLossToUnit = (unit, rawAmount, context = {}) => {
    if (!unit || unit.alive === false || isUnitBanished(unit)) return 0;
    const wasAlive = unit.alive !== false;
    const targetState = ensureUnitStateShape(unit);
    const loss = roundCombatAmountUp(rawAmount);
    if (loss <= 0) return 0;
    const beforeCap = Math.max(0, Number(unit.hpCap) || DEFAULT_HP);
    const nextCap = Math.max(0, beforeCap - loss);
    unit.hpCap = nextCap;
    const hpBeforeClamp = Math.max(0, Number(unit.hp) || 0);
    if (hpBeforeClamp > nextCap) {
        unit.hp = nextCap;
        if (unit.hp <= 0) {
            unit.alive = false;
        }
    }
    if (wasAlive && unit.alive === false && context?.match && context?.targetUsername) {
        if (typeof context?.sourceCharacterId === 'string' && context.sourceCharacterId) {
            targetState.killedByCharacterId = context.sourceCharacterId;
        }
        // The killing skill, so the client can pick its death animation (e.g. by Pokemon move type).
        targetState.killedBySkillId = typeof context?.sourceSkillId === 'string' ? context.sourceSkillId : null;
        triggerTeamMemberDeathHooks({
            match: context.match,
            deadUsername: context.targetUsername,
            deadSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerOwnerDeathHooks({
            unit,
            match: context.match,
            username: context.targetUsername,
            slot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerSourceKillHooks({
            match: context.match,
            sourceUsername: context?.sourceUsername || null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            targetUsername: context.targetUsername,
            sourceSkillId: context?.sourceSkillId || null,
            sourceSkillClasses: Array.isArray(context?.skillClasses) ? context.skillClasses : [],
        });
    }
    return Math.max(0, beforeCap - nextCap);
};

const applyHealthCapSetToUnit = (unit, rawAmount, context = {}) => {
    if (!unit || unit.alive === false || isUnitBanished(unit)) return 0;
    const wasAlive = unit.alive !== false;
    const targetState = ensureUnitStateShape(unit);
    const requestedCap = Math.max(0, roundCombatAmountUp(rawAmount));
    const beforeCap = Math.max(0, Number(unit.hpCap) || DEFAULT_HP);
    const nextCap = Math.min(beforeCap, requestedCap);
    unit.hpCap = nextCap;
    const hpBeforeClamp = Math.max(0, Number(unit.hp) || 0);
    if (hpBeforeClamp > nextCap) {
        unit.hp = nextCap;
        if (unit.hp <= 0) {
            unit.alive = false;
        }
    }
    if (wasAlive && unit.alive === false && context?.match && context?.targetUsername) {
        if (typeof context?.sourceCharacterId === 'string' && context.sourceCharacterId) {
            targetState.killedByCharacterId = context.sourceCharacterId;
        }
        // The killing skill, so the client can pick its death animation (e.g. by Pokemon move type).
        targetState.killedBySkillId = typeof context?.sourceSkillId === 'string' ? context.sourceSkillId : null;
        triggerTeamMemberDeathHooks({
            match: context.match,
            deadUsername: context.targetUsername,
            deadSlot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerOwnerDeathHooks({
            unit,
            match: context.match,
            username: context.targetUsername,
            slot: Number.isInteger(context?.targetSlot) ? context.targetSlot : null,
        });
        triggerSourceKillHooks({
            match: context.match,
            sourceUsername: context?.sourceUsername || null,
            sourceSlot: Number.isInteger(context?.sourceSlot) ? context.sourceSlot : null,
            targetUsername: context.targetUsername,
            sourceSkillId: context?.sourceSkillId || null,
            sourceSkillClasses: Array.isArray(context?.skillClasses) ? context.skillClasses : [],
        });
    }
    return Math.max(0, beforeCap - nextCap);
};

const removeStatusIdsFromTeamsExcept = ({ match, exceptUsername, statusIds = [] }) => {
    if (!match || !exceptUsername || !Array.isArray(statusIds) || statusIds.length === 0) return;
    const removeIds = new Set(statusIds.filter((id) => typeof id === 'string' && id));
    if (removeIds.size === 0) return;
    Object.entries(match.board || {}).forEach(([username, units]) => {
        if (username === exceptUsername || !Array.isArray(units)) return;
        units.forEach((unit) => {
            if (!unit) return;
            const state = ensureUnitStateShape(unit);
            state.statuses = (Array.isArray(state.statuses) ? state.statuses : []).filter(
                (status) => !removeIds.has(status?.id)
            );
            refreshDerivedStatusTooltips(state);
        });
    });
};

const reduceDestructibleDefenseOnUnit = (unit, amount) => {
    if (!unit || unit.alive === false) return 0;
    let remaining = Math.max(0, Number(amount) || 0);
    if (remaining <= 0) return 0;
    const targetState = ensureUnitStateShape(unit);
    let removedPoints = 0;
    for (let i = 0; i < targetState.statuses.length && remaining > 0; i += 1) {
        const status = targetState.statuses[i];
        const points = Math.max(0, Number(status?.metadata?.destructibleDefensePoints) || 0);
        if (points <= 0) continue;
        const removed = Math.min(points, remaining);
        remaining -= removed;
        removedPoints += removed;
        const nextPoints = points - removed;
        if (nextPoints <= 0) {
            const removeStatusIdsOnBreak = Array.isArray(status?.metadata?.removeStatusIdsOnBreak)
                ? status.metadata.removeStatusIdsOnBreak.filter((id) => typeof id === 'string' && id)
                : [];
            targetState.statuses = targetState.statuses.filter(
                (entry) => entry !== status && !removeStatusIdsOnBreak.includes(entry?.id)
            );
            i = -1;
            continue;
        }
        status.metadata = {
            ...(status.metadata || {}),
            destructibleDefensePoints: nextPoints,
        };
        if (typeof status.metadata.tooltipTextTemplate === 'string' && status.metadata.tooltipTextTemplate) {
            status.metadata.tooltipText = renderTooltipTemplate(status.metadata.tooltipTextTemplate, status.metadata);
        }
    }
    refreshDerivedStatusTooltips(targetState);
    return removedPoints;
};

const destroyAllDestructibleDefenseOnUnit = (unit) => {
    if (!unit || unit.alive === false) return 0;
    const targetState = ensureUnitStateShape(unit);
    const statuses = Array.isArray(targetState.statuses) ? targetState.statuses : [];
    let removedPoints = 0;
    const removeIds = new Set();
    const applyOnBreakStatuses = [];
    const survivors = [];
    statuses.forEach((status) => {
        const points = Math.max(0, Number(status?.metadata?.destructibleDefensePoints) || 0);
        if (points <= 0) {
            survivors.push(status);
            return;
        }
        removedPoints += points;
        const removeStatusIdsOnBreak = Array.isArray(status?.metadata?.removeStatusIdsOnBreak)
            ? status.metadata.removeStatusIdsOnBreak.filter((id) => typeof id === 'string' && id)
            : [];
        removeStatusIdsOnBreak.forEach((id) => removeIds.add(id));
        const onBreakApplyStatusToSelf = status?.metadata?.onBreakApplyStatusToSelf;
        if (onBreakApplyStatusToSelf?.statusId) {
            applyOnBreakStatuses.push({
                statusId: onBreakApplyStatusToSelf.statusId,
                duration: onBreakApplyStatusToSelf.duration,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                metadata: onBreakApplyStatusToSelf.metadata || {},
            });
        }
    });
    targetState.statuses = survivors.filter((entry) => !removeIds.has(entry?.id));
    applyOnBreakStatuses.forEach((statusConfig) => {
        applyStatus({
            targetState,
            statusId: statusConfig.statusId,
            duration: statusConfig.duration,
            sourceSkillId: statusConfig.sourceSkillId,
            sourceUsername: statusConfig.sourceUsername,
            sourceSlot: statusConfig.sourceSlot,
            metadata: statusConfig.metadata,
            fresh: false,
        });
    });
    return removedPoints;
};

const consumeOutgoingBarrierOnSource = ({
    match,
    sourceUsername,
    sourceSlot,
    amount,
    afflictionDamage = false,
}) => {
    const outgoingAmount = Math.max(0, Number(amount) || 0);
    if (
        outgoingAmount <= 0 ||
        afflictionDamage ||
        !match ||
        !sourceUsername ||
        !Number.isInteger(sourceSlot)
    ) {
        return { amount: outgoingAmount, consumed: 0 };
    }
    const sourceUnit = match.board?.[sourceUsername]?.[Number(sourceSlot)] || null;
    if (!sourceUnit) {
        return { amount: outgoingAmount, consumed: 0 };
    }
    const sourceState = ensureUnitStateShape(sourceUnit);
    const statuses = Array.isArray(sourceState.statuses) ? sourceState.statuses : [];
    let remainingAmount = outgoingAmount;
    const removeIds = new Set();
    const applyOnBreakStatuses = [];
    const survivors = [];
    let changed = false;

    statuses.forEach((status) => {
        const points = Math.max(0, Number(status?.metadata?.barrierPoints) || 0);
        if (points <= 0 || remainingAmount <= 0) {
            survivors.push(status);
            return;
        }
        const { absorbed, remainingDamage, remainingPoints } = absorbDamage(remainingAmount, points);
        if (absorbed <= 0) {
            survivors.push(status);
            return;
        }
        remainingAmount = remainingDamage;
        changed = true;
        const nextMetadata = { ...(status.metadata || {}), barrierPoints: remainingPoints };
        if (remainingPoints <= 0) {
            const removeStatusIdsOnBreak = Array.isArray(status?.metadata?.removeStatusIdsOnBreak)
                ? status.metadata.removeStatusIdsOnBreak.filter((id) => typeof id === 'string' && id)
                : [];
            removeStatusIdsOnBreak.forEach((id) => removeIds.add(id));
            const onBreakApplyStatusToSelf = status?.metadata?.onBreakApplyStatusToSelf;
            if (onBreakApplyStatusToSelf?.statusId) {
                applyOnBreakStatuses.push({
                    statusId: onBreakApplyStatusToSelf.statusId,
                    duration: onBreakApplyStatusToSelf.duration,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: status?.sourceUsername || null,
                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                    metadata: onBreakApplyStatusToSelf.metadata || {},
                });
            }
            return;
        }
        status.metadata = nextMetadata;
        survivors.push(status);
    });

    if (!changed) {
        return { amount: outgoingAmount, consumed: 0 };
    }

    sourceState.statuses = survivors.filter((entry) => !removeIds.has(entry?.id));
    applyOnBreakStatuses.forEach((statusConfig) => {
        applyStatus({
            targetState: sourceState,
            statusId: statusConfig.statusId,
            duration: statusConfig.duration,
            sourceSkillId: statusConfig.sourceSkillId,
            sourceUsername: statusConfig.sourceUsername,
            sourceSlot: statusConfig.sourceSlot,
            metadata: statusConfig.metadata,
            fresh: false,
        });
    });
    refreshDerivedStatusTooltips(sourceState);
    return {
        amount: remainingAmount,
        consumed: outgoingAmount - remainingAmount,
    };
};

const triggerTeamMemberDeathHooks = ({ match, deadUsername, deadSlot = null }) => {
    if (!match || !deadUsername) return;
    const teamUnits = Array.isArray(match.board?.[deadUsername]) ? match.board[deadUsername] : [];

    if (teamUnits.length > 0) {
        teamUnits.forEach((teamUnit, teamSlot) => {
            if (!teamUnit || teamUnit.alive === false) return;
            if (Number.isInteger(deadSlot) && teamSlot === deadSlot) return;
            const teamState = ensureUnitStateShape(teamUnit);
            let changed = false;
            (Array.isArray(teamState.statuses) ? teamState.statuses : []).forEach((status) => {
                if (!isStatusActiveForMetadata(status, teamUnit)) return;
                const metadata = status?.metadata || {};
                if (!Boolean(metadata.onTeamMemberDeathQueueTurnStartChoice)) return;
                const maxUses = Math.max(0, Number(metadata.turnStartChoiceMaxUses) || 0);
                const usesUsed = Math.max(0, Number(metadata.turnStartChoiceUsesUsed) || 0);
                if (maxUses > 0 && usesUsed >= maxUses) return;
                if (Boolean(metadata.turnStartChoiceQueued)) return;
                status.metadata = {
                    ...metadata,
                    turnStartChoiceQueued: true,
                    turnStartChoiceQueuedTurnCount: Number(match?.economy?.turnCounts?.[deadUsername]) || 0,
                };
                changed = true;
            });
            (Array.isArray(teamState.statuses) ? teamState.statuses : []).forEach((status) => {
                if (!isStatusActiveForMetadata(status, teamUnit)) return;
                const applyStatusToRandomEnemy = status?.metadata?.onTeamMemberDeathApplyStatusToRandomEnemy;
                if (!applyStatusToRandomEnemy?.statusId) return;
                const enemies = getAliveEnemyRecipients({ match, username: deadUsername });
                if (!enemies.length) return;
                const picked = pickRandomEntry(enemies);
                if (!picked?.unit) return;
                applyStatus({
                    targetState: ensureUnitStateShape(picked.unit),
                    statusId: applyStatusToRandomEnemy.statusId,
                    duration: applyStatusToRandomEnemy.duration,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: deadUsername,
                    sourceSlot: teamSlot,
                    metadata: applyStatusToRandomEnemy.metadata || {},
                    fresh: false,
                });
            });
            if (changed) {
                refreshDerivedStatusTooltips(teamState);
            }
        });
    }

    (match.players || []).forEach((player) => {
        const ownerUsername = player?.username;
        if (!ownerUsername) return;
        const ownerUnits = Array.isArray(match.board?.[ownerUsername]) ? match.board[ownerUsername] : [];
        ownerUnits.forEach((ownerUnit, ownerSlot) => {
            if (!ownerUnit || ownerUnit.alive === false) return;
            if (ownerUsername === deadUsername && Number.isInteger(deadSlot) && ownerSlot === deadSlot) return;
            const ownerState = ensureUnitStateShape(ownerUnit);
            (Array.isArray(ownerState.statuses) ? ownerState.statuses : []).forEach((status) => {
                if (!isStatusActiveForMetadata(status, ownerUnit)) return;
                const applyStatusToRandomEnemy = status?.metadata?.onAnyCharacterDeathApplyStatusToRandomEnemy;
                if (!applyStatusToRandomEnemy?.statusId) return;
                const enemies = getAliveEnemyRecipients({ match, username: ownerUsername });
                if (!enemies.length) return;
                const picked = pickRandomEntry(enemies);
                if (!picked?.unit) return;
                applyStatus({
                    targetState: ensureUnitStateShape(picked.unit),
                    statusId: applyStatusToRandomEnemy.statusId,
                    duration: applyStatusToRandomEnemy.duration,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: ownerUsername,
                    sourceSlot: ownerSlot,
                    metadata: applyStatusToRandomEnemy.metadata || {},
                    fresh: false,
                });
            });
        });
    });
};

const triggerOwnerDeathHooks = ({ unit, match, username, slot }) => {
    if (!unit || !match || !username || !Number.isInteger(slot)) return;
    const targetState = ensureUnitStateShape(unit);
    let changed = false;
    (Array.isArray(targetState.statuses) ? targetState.statuses : []).forEach((status) => {
        if (!isStatusActiveForMetadata(status, unit)) return;
        const metadata = status?.metadata || {};
        const onOwnerDeathApplyStatusToSelf = metadata?.onOwnerDeathApplyStatusToSelf;
        const onOwnerDeathApplyStatusToSource = metadata?.onOwnerDeathApplyStatusToSource;
        const onOwnerDeathDealDamageToEnemyTeam = metadata?.onOwnerDeathDealDamageToEnemyTeam;
        const reviveToHp = Number(metadata?.onOwnerDeathReviveToHp);

        const hasRevive = Number.isFinite(reviveToHp) && reviveToHp > 0;
        const hasApplyToSelf = onOwnerDeathApplyStatusToSelf?.statusId;
        const hasApplyToSource = onOwnerDeathApplyStatusToSource?.statusId;
        const hasDealDamageToEnemyTeam = onOwnerDeathDealDamageToEnemyTeam?.amount;

        if (!hasRevive && !hasApplyToSelf && !hasApplyToSource && !hasDealDamageToEnemyTeam) return;
        if (Boolean(metadata?._onOwnerDeathTriggered)) return;

        metadata._onOwnerDeathTriggered = true;
        status.metadata = metadata;

        if (hasRevive) {
            reviveUnitToHp(unit, reviveToHp);
        }

        if (hasApplyToSelf) {
            applyStatus({
                targetState,
                statusId: onOwnerDeathApplyStatusToSelf.statusId,
                duration: onOwnerDeathApplyStatusToSelf.duration,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                metadata: onOwnerDeathApplyStatusToSelf.metadata || {},
                fresh: false,
            });
        }

        if (hasApplyToSource && status.sourceUsername) {
            const sourceUnit = (match.board?.[status.sourceUsername] || [])[status.sourceSlot];
            if (sourceUnit) {
                applyStatus({
                    targetState: ensureUnitStateShape(sourceUnit),
                    statusId: onOwnerDeathApplyStatusToSource.statusId,
                    duration: onOwnerDeathApplyStatusToSource.duration,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: status?.sourceUsername || null,
                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                    metadata: onOwnerDeathApplyStatusToSource.metadata || {},
                    fresh: false,
                });
            }
        }

        if (hasDealDamageToEnemyTeam) {
            const enemies = getAliveEnemyRecipients({ match, username });
            enemies.forEach((enemy) => {
                if (!enemy?.unit) return;
                applyDamageToUnit(enemy.unit, Math.max(0, Number(onOwnerDeathDealDamageToEnemyTeam.amount) || 0), {
                    match,
                    sourceUsername: status?.sourceUsername || username,
                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : slot,
                    sourceSkillId: resolveTriggeredEffectSourceSkillId({
                        status,
                        config: onOwnerDeathDealDamageToEnemyTeam,
                    }),
                    targetUsername: enemy.username,
                    targetSlot: enemy.slot,
                    afflictionDamage: Boolean(onOwnerDeathDealDamageToEnemyTeam.afflictionDamage),
                    ignoreDamageReduction: Boolean(onOwnerDeathDealDamageToEnemyTeam.ignoreDamageReduction),
                    ignoreDestructibleDefense: Boolean(onOwnerDeathDealDamageToEnemyTeam.ignoreDestructibleDefense),
                    ignoreDamageImmunity: Boolean(onOwnerDeathDealDamageToEnemyTeam.ignoreDamageImmunity),
                    ignoreAfflictionDamageImmunity: Boolean(
                        onOwnerDeathDealDamageToEnemyTeam.ignoreAfflictionDamageImmunity
                    ),
                });
            });
        }

        changed = true;
    });
    if (changed) {
        refreshDerivedStatusTooltips(targetState);
    }
};

const triggerSourceKillHooks = ({
    match,
    sourceUsername,
    sourceSlot = null,
    targetUsername = null,
    sourceSkillId = null,
    sourceSkillClasses = [],
}) => {
    if (!match || !sourceUsername || !Number.isInteger(sourceSlot)) return;
    const sourceUnit = match.board?.[sourceUsername]?.[Number(sourceSlot)] || null;
    if (!sourceUnit || sourceUnit.alive === false) return;
    const sourceState = ensureUnitStateShape(sourceUnit);
    (Array.isArray(sourceState.statuses) ? sourceState.statuses : []).forEach((status) => {
        if (!isStatusActiveForMetadata(status, sourceUnit)) return;
        const metadata = status?.metadata || {};
        const targetRelation =
            typeof metadata.onOwnerKillTargetRelation === 'string'
                ? metadata.onOwnerKillTargetRelation.trim().toLowerCase()
                : 'any';
        if (targetRelation === 'enemy' && sourceUsername === targetUsername) return;
        if (targetRelation === 'ally' && sourceUsername !== targetUsername) return;
        const skillIdFilter = Array.isArray(metadata.onOwnerKillSourceSkillIdsAny)
            ? metadata.onOwnerKillSourceSkillIdsAny.filter((entry) => typeof entry === 'string' && entry)
            : [];
        if (skillIdFilter.length > 0 && !skillIdFilter.includes(sourceSkillId || '')) {
            return;
        }
        const classFilter = Array.isArray(metadata.onOwnerKillSourceSkillClassesAny)
            ? metadata.onOwnerKillSourceSkillClassesAny
                  .map((entry) => normalizeSkillClassName(entry))
                  .filter(Boolean)
            : [];
        if (
            classFilter.length > 0 &&
            !classFilter.some((entry) => hasSkillClass(sourceSkillClasses, entry))
        ) {
            return;
        }
        const healAmount = Math.max(0, Number(metadata.onOwnerKillHealSelfAmount) || 0);
        if (healAmount > 0) {
            applyHealToUnit(sourceUnit, healAmount);
        }
        const gainChakraConfig =
            metadata?.onOwnerKillGainChakra && typeof metadata.onOwnerKillGainChakra === 'object'
                ? metadata.onOwnerKillGainChakra
                : null;
        if (gainChakraConfig?.chakraType) {
            const chakraAmount = Math.max(0, Number(gainChakraConfig.amount) || 0);
            if (chakraAmount > 0) {
                const chakraType = String(gainChakraConfig.chakraType).trim().toLowerCase();
                if (chakraType === 'random') {
                    for (let i = 0; i < chakraAmount; i += 1) {
                        const pick = chakraTypes[Math.floor(battleRandom() * chakraTypes.length)];
                        applyChakraGainToMatch({
                            match,
                            username: sourceUsername,
                            chakraType: pick,
                            amount: 1,
                        });
                    }
                } else {
                    applyChakraGainToMatch({
                        match,
                        username: sourceUsername,
                        chakraType,
                        amount: chakraAmount,
                    });
                }
            }
        }
        const applyStatusToSelf = metadata.onOwnerKillApplyStatusToSelf;
        if (applyStatusToSelf?.statusId) {
            applyStatus({
                targetState: sourceState,
                targetUnit: sourceUnit,
                statusId: applyStatusToSelf.statusId,
                duration: applyStatusToSelf.duration,
                sourceSkillId: resolveTriggeredEffectSourceSkillId({
                    status,
                    config: applyStatusToSelf,
                    fallbackSkillId: sourceSkillId,
                }),
                sourceUsername,
                sourceSlot,
                metadata: applyStatusToSelf.metadata || {},
                fresh: false,
            });
        }
    });
};

const triggerOnEnemySkillTargetedBonuses = ({
    match,
    actingUsername,
    actorUnit,
    actorSlot = null,
    recipient,
    skill,
}) => {
    if (!match || !actingUsername || !actorUnit || !recipient?.unit) return;
    if (!recipient.username || recipient.username === actingUsername) return;
    const targetUnit = recipient.unit;
    const targetState = ensureUnitStateShape(targetUnit);
    (Array.isArray(targetState.statuses) ? targetState.statuses : []).forEach((status) => {
        if (!isStatusActiveForMetadata(status, targetUnit)) return;
        const metadata = status?.metadata || {};
        const missingStatusId =
            typeof metadata.onEnemySkillTargetedMissingStatusId === 'string'
                ? metadata.onEnemySkillTargetedMissingStatusId.trim()
                : '';
        if (missingStatusId && hasStatus(targetState, missingStatusId)) {
            return;
        }
        if (Boolean(metadata.onEnemySkillTargetedHarmfulOnly) && !skillHasHarmfulEffects(skill)) {
            return;
        }
        const classFilter = Array.isArray(metadata.onEnemySkillTargetedSkillClassesAny)
            ? metadata.onEnemySkillTargetedSkillClassesAny
                  .map((entry) => normalizeSkillClassName(entry))
                  .filter(Boolean)
            : [];
        if (classFilter.length > 0 && !classFilter.some((entry) => hasSkillClass(skill?.classes || [], entry))) {
            return;
        }
        const chancePercent = Number(metadata.onEnemySkillTargetedChancePercent);
        if (
            Number.isFinite(chancePercent) &&
            chancePercent >= 0 &&
            chancePercent < 100 &&
            !rollPercentSuccess(chancePercent)
        ) {
            return;
        }
        if (Boolean(metadata.onEnemySkillTargetedOncePerTurn)) {
            const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[actingUsername] || 0));
            const triggerKey = `${actingUsername}:${turnCount}`;
            if (metadata._lastOnEnemySkillTargetedTurnKey === triggerKey) return;
            metadata._lastOnEnemySkillTargetedTurnKey = triggerKey;
            status.metadata = metadata;
        }
        // Cyndaquil's Warming-Up: an enemy attacking Cyndaquil takes the passive's stored damage
        // (5 per skill Cyndaquil has used) as affliction damage.
        if (Boolean(metadata.cyndaquilWarmingUp) && skillHasHarmfulEffects(skill)) {
            const warmUpDamage = Math.max(0, Number(metadata.skillDamageBonuses?.['cyndaquil-warming-up']) || 0);
            if (warmUpDamage > 0) {
                applyDamageToUnit(actorUnit, warmUpDamage, {
                    match,
                    sourceUsername: recipient.username,
                    sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
                    sourceSkillId: 'cyndaquil-warming-up',
                    targetUsername: actingUsername,
                    targetSlot: Number.isInteger(actorSlot) ? actorSlot : null,
                    damageDebugReason: 'Warming-Up',
                    ignoreDamageReduction: true,
                    ignoreDestructibleDefense: true,
                    skillClasses: ['Fire', 'Special', 'Affliction'],
                });
            }
            return;
        }
        const retaliateDamage = Math.max(0, Number(metadata.onEnemySkillTargetedDamageToSourceAmount) || 0);
        if (retaliateDamage > 0) {
            applyDamageToUnit(actorUnit, retaliateDamage, {
                match,
                sourceUsername: recipient.username,
                sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
                sourceSkillId: status?.sourceSkillId || null,
                targetUsername: actingUsername,
                targetSlot: Number.isInteger(actorSlot) ? actorSlot : null,
                damageDebugReason: 'targeted trigger',
                ignoreDamageReduction: Boolean(metadata.onEnemySkillTargetedDamageToSourceIgnoreDamageReduction),
                ignoreDestructibleDefense: Boolean(
                    metadata.onEnemySkillTargetedDamageToSourceIgnoreDestructibleDefense
                ),
                skillClasses: Array.isArray(metadata.onEnemySkillTargetedDamageToSourceSkillClasses)
                    ? metadata.onEnemySkillTargetedDamageToSourceSkillClasses
                    : [],
            });
        }
        const applyStatusToSource = metadata.onEnemySkillTargetedApplyStatusToSource;
        if (applyStatusToSource?.statusId) {
            applyStatus({
                targetState: ensureUnitStateShape(actorUnit),
                statusId: applyStatusToSource.statusId,
                duration: applyStatusToSource.duration,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: recipient.username,
                sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
                metadata: applyStatusToSource.metadata || {},
                fresh: Boolean(applyStatusToSource.fresh),
            });
        }
        const applyStatusToOwner = metadata.onEnemySkillTargetedApplyStatusToOwner;
        if (applyStatusToOwner?.statusId) {
            applyStatus({
                targetState,
                statusId: applyStatusToOwner.statusId,
                duration: applyStatusToOwner.duration,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: recipient.username,
                sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
                metadata: applyStatusToOwner.metadata || {},
                fresh: Boolean(applyStatusToOwner.fresh),
            });
        }
        if (Boolean(metadata.onEnemySkillTargetedApplyRandomParasitePositiveStateToOwner)) {
            applyParasiteAbsorptionState({
                targetState,
                kind: 'positive',
                variant: metadata.onEnemySkillTargetedApplyParasitePositiveStateToOwnerVariant || 'random',
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: recipient.username,
                sourceSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
                fresh: true,
            });
        }
    });
};

const reviveUnitToHp = (unit, rawAmount) => {
    if (!unit) return 0;
    const before = Math.max(0, Number(unit.hp) || 0);
    const cap = Math.max(1, Number(unit?.hpCap) || DEFAULT_HP);
    const amount = Math.max(1, Math.min(DEFAULT_HP, Number(rawAmount) || 0));
    unit.alive = true;
    unit.hp = Math.min(DEFAULT_HP, cap, amount);
    return Math.max(0, unit.hp - before);
};

const getTurnStartChoiceTargetOptions = ({ match, actingUsername, choice = {} }) => {
    if (!match || !actingUsername || !choice || typeof choice !== 'object') return [];
    const teamUnits = Array.isArray(match.board?.[actingUsername]) ? match.board[actingUsername] : [];
    if (!teamUnits.length) return [];
    const targetStrategy =
        typeof choice?.targetStrategy === 'string' ? choice.targetStrategy.trim().toLowerCase() : '';
    const isAliveTarget = (unit) => unit && unit.alive !== false && !isUnitBanished(unit);
    const allies = teamUnits
        .map((unit, slot) => ({ unit, slot, username: actingUsername }))
        .filter((entry) => entry?.unit);

    const aliveAllies = allies.filter((entry) => isAliveTarget(entry.unit));
    const deadAllies = allies.filter((entry) => entry.unit && entry.unit.alive === false);
    const aliveEnemies = getAliveEnemyRecipients({ match, username: actingUsername }).filter((entry) =>
        isAliveTarget(entry.unit)
    );

    if (targetStrategy === 'dead-ally-first' || targetStrategy === 'dead-ally-lowest-slot') {
        return deadAllies;
    }
    if (
        targetStrategy === 'alive-enemy-first' ||
        targetStrategy === 'single-enemy' ||
        targetStrategy === 'enemy'
    ) {
        return aliveEnemies;
    }
    if (
        targetStrategy === 'alive-ally-most-harmful' ||
        targetStrategy === 'alive-ally-lowest-hp' ||
        targetStrategy === 'alive-ally-first' ||
        targetStrategy === 'single-ally' ||
        targetStrategy === 'ally'
    ) {
        return aliveAllies;
    }
    return [...aliveAllies, ...deadAllies];
};

const selectTurnStartChoiceTarget = ({ match, actingUsername, choice = {}, manualTarget = null }) => {
    if (!match || !actingUsername || !choice || typeof choice !== 'object') return null;

    const availableTargets = getTurnStartChoiceTargetOptions({ match, actingUsername, choice });

    if (manualTarget && typeof manualTarget === 'object') {
        const { username, slot } = manualTarget;
        if (typeof username === 'string' && Number.isInteger(slot)) {
            return (
                availableTargets.find(
                    (entry) => entry?.username === username && Number(entry?.slot) === slot && entry?.unit
                ) || null
            );
        }
    }

    const targetStrategy =
        typeof choice?.targetStrategy === 'string' ? choice.targetStrategy.trim().toLowerCase() : '';
    const harmfulCountForUnit = (unit) => {
        const state = ensureUnitStateShape(unit);
        return (Array.isArray(state.statuses) ? state.statuses : []).reduce((sum, status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return sum;
            return sum + (Boolean(status?.metadata?.harmful) ? 1 : 0);
        }, 0);
    };

    if (targetStrategy === 'dead-ally-first' || targetStrategy === 'dead-ally-lowest-slot') {
        return availableTargets[0] || null;
    }
    if (targetStrategy === 'alive-ally-most-harmful') {
        const sorted = availableTargets
            .slice()
            .sort((a, b) => {
                const harmA = harmfulCountForUnit(a.unit);
                const harmB = harmfulCountForUnit(b.unit);
                if (harmA !== harmB) return harmB - harmA;
                const hpA = Math.max(0, Number(a.unit?.hp) || 0);
                const hpB = Math.max(0, Number(b.unit?.hp) || 0);
                if (hpA !== hpB) return hpA - hpB;
                return a.slot - b.slot;
            });
        return sorted[0] || null;
    }
    if (targetStrategy === 'alive-ally-lowest-hp') {
        const sorted = availableTargets
            .slice()
            .sort((a, b) => {
                const hpA = Math.max(0, Number(a.unit?.hp) || 0);
                const hpB = Math.max(0, Number(b.unit?.hp) || 0);
                if (hpA !== hpB) return hpA - hpB;
                return a.slot - b.slot;
            });
        return sorted[0] || null;
    }
    if (targetStrategy === 'alive-ally-first' || targetStrategy === 'single-ally') {
        return availableTargets[0] || null;
    }
    if (targetStrategy === 'alive-enemy-first' || targetStrategy === 'single-enemy') {
        return availableTargets[0] || null;
    }
    return availableTargets[0] || null;
};

const processTurnStartStatusEffects = ({ match, startingUsername }) => {
    if (!match || !startingUsername) return;
    sweepOngoingClassStatuses(match);
    const sweetScentClasses = ['physical', 'special', 'affliction'];
    const turnSequence = Object.values(match?.economy?.turnCounts || {}).reduce(
        (sum, value) => sum + Math.max(0, Number(value) || 0),
        0
    );
    Object.entries(match.board || {}).forEach(([ownerUsername, ownerUnits]) => {
        (Array.isArray(ownerUnits) ? ownerUnits : []).forEach((ownerUnit, ownerSlot) => {
            if (!ownerUnit || ownerUnit.alive === false || isUnitBanished(ownerUnit)) return;
            const character = Number.isInteger(ownerUnit.rosterIndex)
                ? defaultCharacters[ownerUnit.rosterIndex]
                : null;
            if ((character?.characterId || character?.id) !== 'chikorita') return;
            const ownerState = ensureUnitStateShape(ownerUnit);
            const tracker = ownerState.statuses.find(
                (status) => status?.id === 'chikorita_sweet_scent_tracker' && (Number(status?.remainingTurns) || 0) > 0
            );
            if (!tracker?.metadata) return;
            const classIndex = Math.max(0, turnSequence - 2) % sweetScentClasses.length;
            const activeClass = sweetScentClasses[classIndex];
            tracker.metadata.sweetScentClassIndex = classIndex;
            Object.entries(match.board || {}).forEach(([enemyUsername, enemyUnits]) => {
                if (enemyUsername === ownerUsername) return;
                (Array.isArray(enemyUnits) ? enemyUnits : []).forEach((enemyUnit) => {
                    if (!enemyUnit || enemyUnit.alive === false || isUnitBanished(enemyUnit)) return;
                    applyStatus({
                        targetState: ensureUnitStateShape(enemyUnit),
                        targetUnit: enemyUnit,
                        statusId: `chikorita_sweet_scent_aura_${ownerUsername}_${ownerSlot}`,
                        duration: 2,
                        sourceSkillId: 'chikorita-sweet-scent',
                        sourceUsername: ownerUsername,
                        sourceSlot: ownerSlot,
                        metadata: {
                            harmful: true,
                            damageDebuffBySkillClass: { [activeClass]: 5 },
                            tooltipText: `Sweet Scent lowers ${activeClass} damage by 5.`,
                        },
                        fresh: false,
                    });
                });
            });
        });
    });
    const units = Array.isArray(match.board?.[startingUsername]) ? match.board[startingUsername] : [];
    const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[startingUsername]) || 0);
    units.forEach((unit, unitSlot) => {
        if (!unit || unit.alive === false || isUnitBanished(unit)) return;
        const state = ensureUnitStateShape(unit);
        const statuses = Array.isArray(state.statuses) ? state.statuses : [];
        const turnStartStatusesToRemove = new Set();
        const turnStartDefenseGrants = [];
        statuses.forEach((status) => {
            if (!isStatusActiveForMetadata(status, unit)) return;
            // Destructible defense for this turn only, scaled by a stack this status keeps
            // (the Hulk's Anger Management: 10 for every 25 rage). Granted after the loop.
            const perStackDefense = status?.metadata?.turnStartDestructibleDefensePerStatusMetadata;
            if (
                perStackDefense &&
                typeof perStackDefense === 'object' &&
                typeof perStackDefense.metadataKey === 'string' &&
                typeof perStackDefense.statusId === 'string' &&
                perStackDefense.statusId
            ) {
                const stacks = Math.max(0, Number(status.metadata[perStackDefense.metadataKey]) || 0);
                const step = Math.max(1, Number(perStackDefense.step) || 1);
                const amount = Math.max(0, Number(perStackDefense.amount) || 0);
                turnStartDefenseGrants.push({
                    config: perStackDefense,
                    points: Math.floor(stacks / step) * amount,
                    sourceSkillId: status?.sourceSkillId || null,
                });
            }
            if (status?.id === 'totodile_water_rings_tracker') {
                const waterRings = Math.max(0, Number(status?.metadata?.waterRings) || 0);
                if (waterRings > 0) applyHealToUnit(unit, waterRings * 5);
            }
            const turnStartHeal = Math.max(0, Number(status?.metadata?.turnStartHeal) || 0);
            if (turnStartHeal > 0) {
                applyHealToUnit(unit, turnStartHeal);
            }
            // Heal at turn start only if no enemy damage landed since the owner's previous turn
            // start. Each consecutive heal is smaller by the step, down to the minimum; taking
            // enemy damage resets the streak. (Deadpool's Cancer Factor: 12, 9, 6, 4, 4, ...)
            const noDamageHealStart = Math.max(0, Number(status?.metadata?.turnStartHealIfNoEnemyDamage) || 0);
            if (noDamageHealStart > 0 && status.metadata) {
                const tookEnemyDamage = Math.max(0, Number(state._enemyDamageSinceOwnTurnStart) || 0) > 0;
                const firstOwnTurn = !Boolean(status.metadata._noDamageHealPrimed);
                status.metadata._noDamageHealPrimed = true;
                if (tookEnemyDamage || firstOwnTurn) {
                    status.metadata.noDamageHealStreak = 0;
                } else {
                    const step = Math.max(0, Number(status.metadata.turnStartHealIfNoEnemyDamageStep) || 0);
                    const minimum = Math.max(0, Number(status.metadata.turnStartHealIfNoEnemyDamageMin) || 0);
                    const streak = Math.max(0, Number(status.metadata.noDamageHealStreak) || 0);
                    const amount = Math.max(minimum, noDamageHealStart - step * streak);
                    applyHealToUnit(unit, amount);
                    status.metadata.noDamageHealLastAmount = amount;
                    status.metadata.noDamageHealStreak = streak + 1;
                }
                state._enemyDamageSinceOwnTurnStart = 0;
            }
            const turnStartGainHeat = Math.max(0, Number(status?.metadata?.turnStartGainHeat) || 0);
            if (turnStartGainHeat > 0) {
                const heat = state.statuses.find((entry) => entry?.id === 'moltres_heat');
                if (heat?.metadata) {
                    heat.metadata.heat = Math.min(3, Math.max(0, Number(heat.metadata.heat) || 0) + turnStartGainHeat);
                }
            }
            const increaseGenjutsuReduction = Math.max(
                0,
                Number(status?.metadata?.increaseGenjutsuReductionEachTurn) || 0
            );
            if (increaseGenjutsuReduction > 0) {
                status.metadata.genjutsuCostReduction = Math.max(
                    0,
                    Number(status.metadata.genjutsuCostReduction) || 0
                ) + increaseGenjutsuReduction;
            }
            const turnStartStatus = status?.metadata?.turnStartApplyStatusToOwner;
            if (turnStartStatus?.statusId) {
                const minimumTurnCount = Math.max(0, Number(turnStartStatus.minimumOwnerTurnCount) || 0);
                const allowExistingStatusStacking =
                    Boolean(turnStartStatus.allowExistingStatusStacking) ||
                    Boolean(turnStartStatus?.metadata?.stackDelta) ||
                    (Array.isArray(turnStartStatus?.metadata?.mergeNumericAddKeys) &&
                        turnStartStatus.metadata.mergeNumericAddKeys.length > 0) ||
                    Boolean(turnStartStatus?.metadata?.applyStatusAtStack);
                const alreadyAppliedStatus = state.statuses.some(
                    (entry) =>
                        entry?.id === turnStartStatus.statusId &&
                        (Number(entry?.remainingTurns) || 0) > 0
                );
                const lastAppliedStatusTurnCount = Number(status?.metadata?._lastTurnStartApplyStatusTurnCount);
                if (
                    turnCount >= minimumTurnCount &&
                    (!alreadyAppliedStatus || allowExistingStatusStacking) &&
                    (!Number.isFinite(lastAppliedStatusTurnCount) || lastAppliedStatusTurnCount !== turnCount)
                ) {
                    status.metadata = {
                        ...(status.metadata || {}),
                        _lastTurnStartApplyStatusTurnCount: turnCount,
                    };
                    applyStatus({
                        targetState: state,
                        targetUnit: unit,
                        statusId: turnStartStatus.statusId,
                        duration: turnStartStatus.duration,
                        sourceSkillId: turnStartStatus.sourceSkillId || status?.sourceSkillId || null,
                        sourceUsername: startingUsername,
                        sourceSlot: unitSlot,
                        metadata: turnStartStatus.metadata || {},
                        fresh: false,
                    });
                    if (status?.id && Boolean(turnStartStatus.removeSelfAfterApply)) {
                        turnStartStatusesToRemove.add(status.id);
                    }
                }
            }
            const randomSkillReplacementConfig = status?.metadata?.turnStartApplyRandomSkillReplacementToOwner;
            if (randomSkillReplacementConfig && typeof randomSkillReplacementConfig === 'object') {
                const lastAppliedRandomSkillReplacementTurnCount = Number(
                    status?.metadata?._lastTurnStartRandomSkillReplacementTurnCount
                );
                if (
                    !Number.isFinite(lastAppliedRandomSkillReplacementTurnCount) ||
                    lastAppliedRandomSkillReplacementTurnCount !== turnCount
                ) {
                    const options = Array.isArray(randomSkillReplacementConfig.options)
                        ? randomSkillReplacementConfig.options.filter(
                              (entry) => entry && typeof entry === 'object' && entry.fromSkillId && entry.toSkillId
                          )
                        : [];
                    if (options.length > 0) {
                        const weightedOptions = [];
                        options.forEach((option) => {
                            const weight = Math.max(1, Number(option?.weight) || 1);
                            for (let repeat = 0; repeat < weight; repeat += 1) {
                                weightedOptions.push(option);
                            }
                        });
                        const pool = weightedOptions.length > 0 ? weightedOptions : options;
                        const picked = pool[Math.floor(battleRandom() * pool.length)];
                        const blockedSkillIndices = Array.isArray(picked.blockedSkillIndices)
                            ? picked.blockedSkillIndices
                                  .map((entry) => Number.parseInt(entry, 10))
                                  .filter((entry) => Number.isInteger(entry) && entry >= 0)
                            : [];
                        const replacementStatusId =
                            typeof randomSkillReplacementConfig.statusId === 'string' &&
                            randomSkillReplacementConfig.statusId
                                ? randomSkillReplacementConfig.statusId
                                : `random_skill_replacement_${status.id || 'status'}`;
                        applyStatus({
                            targetState: state,
                            statusId: replacementStatusId,
                            duration: Math.max(
                                1,
                                Number(randomSkillReplacementConfig.duration) || Number(picked.duration) || 1
                            ),
                            sourceSkillId: randomSkillReplacementConfig.sourceSkillId || status?.sourceSkillId || null,
                            sourceUsername: startingUsername,
                            sourceSlot: unitSlot,
                            metadata: {
                                ...(randomSkillReplacementConfig.metadata || {}),
                                skillReplacements: {
                                    [picked.fromSkillId]: picked.toSkillId,
                                },
                                cannotUseSkillIndices: blockedSkillIndices,
                                bypassTargetNonDamageIgnores: true,
                                unremovable: Boolean(randomSkillReplacementConfig.unremovable),
                                tooltipText:
                                    randomSkillReplacementConfig.tooltipText ||
                                    `Astral Form empowers ${picked.fromSkillId.replace(/-/g, ' ')}.`,
                            },
                            fresh: false,
                        });
                        status.metadata = {
                            ...(status.metadata || {}),
                            _lastTurnStartRandomSkillReplacementTurnCount: turnCount,
                        };
                    }
                }
            }
            // Tauros's Earthquake: escalating 20/30/40 hit to everyone else on the
            // battlefield (both teams) at the start of each of Tauros's own next
            // three turns. Cancelled early like any other channeled status if Tauros
            // casts a new skill (see cancelChanneledStatusesForActor).
            if (status?.id === 'tauros_earthquake_channel') {
                const lastTickTurnCount = Number(status?.metadata?._lastEarthquakeTickTurnCount);
                if (!Number.isFinite(lastTickTurnCount) || lastTickTurnCount !== turnCount) {
                    const tickAmount = Math.max(0, Number(status?.metadata?.earthquakeTickAmount) || 0);
                    if (tickAmount > 0) {
                        Object.keys(match.board || {}).forEach((boardUsername) => {
                            const boardUnits = Array.isArray(match.board[boardUsername])
                                ? match.board[boardUsername]
                                : [];
                            boardUnits.forEach((boardUnit, boardSlot) => {
                                if (!boardUnit || boardUnit.alive === false) return;
                                if (boardUsername === startingUsername && boardSlot === unitSlot) return;
                                applyDamageToUnit(boardUnit, tickAmount, {
                                    match,
                                    sourceSkillId: status?.sourceSkillId || null,
                                    sourceUsername: status?.sourceUsername || startingUsername,
                                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                                    targetUsername: boardUsername,
                                    targetSlot: boardSlot,
                                    damageDebugReason: 'earthquake channel tick',
                                    ignoreDamageImmunity: true,
                                });
                            });
                        });
                    }
                    status.metadata = {
                        ...(status.metadata || {}),
                        _lastEarthquakeTickTurnCount: turnCount,
                        earthquakeTickAmount: tickAmount + 10,
                    };
                }
                return;
            }
            // Tauros's STAMPEDE!: the second 20-damage + full-stun wave, re-resolving
            // the enemy team fresh at the start of Tauros's next turn.
            if (status?.id === 'tauros_stampede_channel') {
                getAliveEnemyRecipients({ match, username: startingUsername }).forEach((recipient) => {
                    if (!recipient?.unit) return;
                    applyDamageToUnit(recipient.unit, 20, {
                        match,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || startingUsername,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                        targetUsername: recipient.username,
                        targetSlot: recipient.slot,
                        damageDebugReason: 'stampede second wave',
                    });
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: 'stunned',
                        duration: 1,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || startingUsername,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                        metadata: { harmful: true, cannotUseSkills: true, tooltipText: 'This character is stunned.' },
                        fresh: false,
                    });
                });
                return;
            }
            if (status?.id === 'lance_rock_slide_channel') {
                getAliveEnemyRecipients({ match, username: startingUsername }).forEach((recipient) => {
                    if (!recipient?.unit) return;
                    applyDamageToUnit(recipient.unit, 15, {
                        match,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || startingUsername,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                        targetUsername: recipient.username,
                        targetSlot: recipient.slot,
                        damageDebugReason: 'rock slide second wave',
                    });
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: 'stunned',
                        duration: 1,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || startingUsername,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                        metadata: { harmful: true, cannotUseSkills: true, tooltipText: 'This character is stunned.' },
                        fresh: false,
                    });
                });
                return;
            }
            const turnStartDamage = Math.max(0, Number(status?.metadata?.turnStartDamage) || 0);
            const turnStartBonusDamageIfTargetHasStatusId =
                status?.metadata?.turnStartBonusDamageIfTargetHasStatusId &&
                typeof status.metadata.turnStartBonusDamageIfTargetHasStatusId === 'object'
                    ? status.metadata.turnStartBonusDamageIfTargetHasStatusId
                    : null;
            if (
                Boolean(status?.metadata?.skipFirstTurnStartTick) &&
                !Boolean(status?.metadata?._skipFirstTurnStartTickConsumed)
            ) {
                status.metadata = {
                    ...(status.metadata || {}),
                    _skipFirstTurnStartTickConsumed: true,
                };
                return;
            }
            const bonusDamageFromStatus =
                turnStartBonusDamageIfTargetHasStatusId?.statusId &&
                hasStatus(state, turnStartBonusDamageIfTargetHasStatusId.statusId)
                    ? Math.max(0, Number(turnStartBonusDamageIfTargetHasStatusId.amount) || 0)
                    : 0;
            const totalTurnStartDamage = turnStartDamage + bonusDamageFromStatus;
            if (totalTurnStartDamage <= 0) return;
            const lastApplied = Number(status?.metadata?._lastTurnStartDamageTurnCount);
            if (Number.isFinite(lastApplied) && lastApplied === turnCount) return;
            status.metadata = {
                ...(status.metadata || {}),
                _lastTurnStartDamageTurnCount: turnCount,
            };
            const affliction = Boolean(status?.metadata?.afflictionDamage);
            const dealt = applyDamageToUnit(unit, totalTurnStartDamage, {
                match,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || startingUsername,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                targetUsername: startingUsername,
                targetSlot: unitSlot,
                afflictionDamage: affliction,
                damageDebugReason: 'turn start',
                fixedDamage: Boolean(status?.metadata?.fixedTurnStartDamage),
                ignoreDamageImmunity: Boolean(status?.metadata?.ignoreDamageImmunity),
                ignoreAfflictionDamageImmunity: Boolean(status?.metadata?.ignoreAfflictionDamageImmunity),
                ignoreDamageReduction: affliction || Boolean(status?.metadata?.ignoreTargetDamageReduction),
                ignoreDestructibleDefense:
                    affliction || Boolean(status?.metadata?.ignoreTargetDestructibleDefense),
            });
            if (dealt > 0) {
                const sourceUnit =
                    status?.sourceUsername && Number.isInteger(status?.sourceSlot)
                        ? match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null
                        : null;
                const sourceState = sourceUnit ? ensureUnitStateShape(sourceUnit) : null;
                const healSourceAmount = Math.max(0, Number(status?.metadata?.turnStartHealSourceAmount) || 0);
                if (healSourceAmount > 0 && sourceUnit && sourceUnit.alive !== false) {
                    applyHealToUnit(sourceUnit, healSourceAmount);
                }
                const applyStatusToSourceOwner = status?.metadata?.turnStartApplyStatusToSourceOwner;
                if (sourceState && applyStatusToSourceOwner?.statusId && sourceUnit?.alive !== false) {
                    applyStatus({
                        targetState: sourceState,
                        targetUnit: sourceUnit,
                        statusId: applyStatusToSourceOwner.statusId,
                        duration: applyStatusToSourceOwner.duration,
                        sourceSkillId: applyStatusToSourceOwner.sourceSkillId || status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        metadata: applyStatusToSourceOwner.metadata || {},
                        fresh: false,
                    });
                }
                // Mirrors turnStartApplyStatusToSourceOwner above, but targets the unit
                // taking this turn-start damage instead of the status's source -- e.g.
                // Marowak's Bonemerang stunning a repeat target when its delayed hit lands.
                const applyStatusToTarget = status?.metadata?.turnStartApplyStatusToTarget;
                if (applyStatusToTarget?.statusId) {
                    applyStatus({
                        targetState: state,
                        targetUnit: unit,
                        statusId: applyStatusToTarget.statusId,
                        duration: applyStatusToTarget.duration,
                        sourceSkillId: applyStatusToTarget.sourceSkillId || status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        metadata: applyStatusToTarget.metadata || {},
                        fresh: false,
                    });
                }
            }
        });
        if (turnStartStatusesToRemove.size > 0) {
            state.statuses = state.statuses.filter((status) => !turnStartStatusesToRemove.has(status?.id));
            refreshDerivedStatusTooltips(state);
        }
        turnStartDefenseGrants.forEach(({ config, points, sourceSkillId }) => {
            // Last turn's defense is gone; this turn's is worked out from the stacks held now.
            state.statuses = state.statuses.filter((entry) => entry?.id !== config.statusId);
            if (points > 0) {
                applyStatus({
                    targetState: state,
                    targetUnit: unit,
                    statusId: config.statusId,
                    duration: Math.max(1, Number(config.duration) || 1),
                    sourceSkillId: config.sourceSkillId || sourceSkillId,
                    sourceUsername: startingUsername,
                    sourceSlot: unitSlot,
                    metadata: {
                        ...(config.metadata && typeof config.metadata === 'object' ? config.metadata : {}),
                        destructibleDefensePoints: points,
                    },
                    // Fresh: it survives the end of this turn and covers the enemy's next turn.
                    fresh: true,
                });
            }
            refreshDerivedStatusTooltips(state);
        });
    });
};

const queueTurnStartChoicePrompts = ({ match, startingUsername }) => {
    if (!match || !startingUsername) return null;
    processTurnStartStatusEffects({ match, startingUsername });
    if (!match.pendingTurns || typeof match.pendingTurns !== 'object') {
        match.pendingTurns = {};
    }
    const pending = match.pendingTurns[startingUsername];
    if (pending?.turnStartChoice?.options?.length > 0) {
        return pending.turnStartChoice;
    }

    const teamUnits = Array.isArray(match.board?.[startingUsername]) ? match.board[startingUsername] : [];
    for (let slot = 0; slot < teamUnits.length; slot += 1) {
        const unit = teamUnits[slot];
        if (!unit) continue;
        const state = ensureUnitStateShape(unit);
        const statuses = Array.isArray(state.statuses) ? state.statuses : [];
        for (const status of statuses) {
            if (!isStatusActiveForMetadata(status, unit)) continue;
            const metadata = status?.metadata || {};
            const maxUses = Math.max(0, Number(metadata.turnStartChoiceMaxUses) || 0);
            const usesUsed = Math.max(0, Number(metadata.turnStartChoiceUsesUsed) || 0);
            if (maxUses > 0 && usesUsed >= maxUses) continue;
            if (!Boolean(metadata.turnStartChoiceQueued)) continue;
            const options = Array.isArray(metadata.turnStartChoiceOptions)
                ? metadata.turnStartChoiceOptions
                      .map((choice) => {
                          if (!choice || typeof choice !== 'object') return null;
                          const key =
                              typeof choice.key === 'string' && choice.key.trim()
                                  ? choice.key.trim().toLowerCase()
                                  : '';
                          const label =
                              typeof choice.label === 'string' && choice.label.trim()
                                  ? choice.label.trim()
                                  : '';
                          if (!key || !label) return null;
                          return {
                              key,
                              label,
                              targetStrategy:
                                  typeof choice.targetStrategy === 'string'
                                      ? choice.targetStrategy.trim().toLowerCase()
                                      : '',
                              effect:
                                  choice.effect && typeof choice.effect === 'object'
                                      ? { ...choice.effect }
                                      : null,
                              effects: Array.isArray(choice.effects)
                                  ? choice.effects
                                        .filter((effect) => effect && typeof effect === 'object')
                                        .map((effect) => ({ ...effect }))
                                  : null,
                          };
                      })
                      .filter(Boolean)
                : [];
            if (!options.length) continue;
            const nextPending = pending && typeof pending === 'object' ? { ...pending } : {};
            nextPending.turnStartChoice = {
                actorSlot: slot,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || startingUsername,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : slot,
                sourceStatusId: status?.id || null,
                promptText:
                    typeof metadata.turnStartChoicePromptText === 'string' &&
                    metadata.turnStartChoicePromptText.trim()
                        ? metadata.turnStartChoicePromptText.trim()
                        : 'Choose an effect.',
                options,
                maxUses: Math.max(0, Number(metadata.turnStartChoiceMaxUses) || 0),
                usesUsed: Math.max(0, Number(metadata.turnStartChoiceUsesUsed) || 0),
            };
            match.pendingTurns[startingUsername] = nextPending;
            return nextPending.turnStartChoice;
        }
    }
    return null;
};

const applyChakraGainToMatch = ({ match, username, chakraType, amount = 1 }) => {
    if (!match || !username) return 0;
    const units = Array.isArray(match.board?.[username]) ? match.board[username] : [];
    const chakraGainBlocked = units.some((unit) => {
        if (!unit || unit.alive === false) return false;
        const state = ensureUnitStateShape(unit);
        return (Array.isArray(state.statuses) ? state.statuses : []).some(
            (status) => (Number(status?.remainingTurns) || 0) > 0 && Boolean(status?.metadata?.noChakraGain)
        );
    });
    if (chakraGainBlocked) return 0;

    const normalizedType =
        typeof chakraType === 'string' ? chakraType.trim().toLowerCase() : '';
    if (!chakraTypes.includes(normalizedType)) return 0;
    const gain = Math.max(0, Number(amount) || 0);
    if (gain <= 0) return 0;
    match.chakraPools = match.chakraPools || {};
    const pool = match.chakraPools[username] || createEmptyChakraCost();
    pool[normalizedType] = (Number(pool[normalizedType]) || 0) + gain;
    match.chakraPools[username] = pool;
    match.economy = match.economy || {};
    match.economy.lastChakraGain = match.economy.lastChakraGain || {};
    const prev = Array.isArray(match.economy.lastChakraGain[username])
        ? match.economy.lastChakraGain[username]
        : [];
    match.economy.lastChakraGain[username] = [...prev, normalizedType];
    return gain;
};

const advanceJigglypuffPerishSong = ({ match, targetState, sourceUsername, sourceSlot }) => {
    if (!match || !targetState || !sourceUsername || !Number.isInteger(sourceSlot)) return false;
    const mark = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
        (entry) =>
            entry?.id === 'jigglypuff_perish_song' &&
            entry?.sourceUsername === sourceUsername &&
            Number(entry?.sourceSlot) === Number(sourceSlot) &&
            (Number(entry?.remainingTurns) || 0) > 1
    );
    if (!mark) return false;
    const sourceUnit = match.board?.[sourceUsername]?.[sourceSlot] || null;
    if (!sourceUnit || sourceUnit.alive === false) return false;
    const sourceState = ensureUnitStateShape(sourceUnit);
    sourceState.snapshots = sourceState.snapshots || {};
    const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[sourceUsername]) || 0);
    const ledgerKey = `${sourceUsername}:${sourceSlot}:${turnCount}`;
    if (sourceState.snapshots._jigglypuffPerishAccelerationKey === ledgerKey) return false;
    sourceState.snapshots._jigglypuffPerishAccelerationKey = ledgerKey;
    mark.remainingTurns = Math.max(1, (Number(mark.remainingTurns) || 0) - 1);
    return true;
};

const triggerOnOwnerTargetedBySkillBonuses = ({
    match,
    targetState,
    targetUnit,
    targetUsername,
    targetSlot = null,
    actingUsername,
    actorSlot = null,
    skill = null,
}) => {
    if (!match || !targetState || !targetUnit || !targetUsername || !skill) return;
    const statuses = Array.isArray(targetState.statuses) ? targetState.statuses : [];
    const skillClasses = Array.isArray(skill?.classes) ? skill.classes : [];
    const skillIsMental = hasSkillClass(skillClasses, 'mental');
    const sourceTurnCount = Math.max(0, Number(match?.economy?.turnCounts?.[actingUsername || '']) || 0);
    const sourceUnit = match.board?.[actingUsername]?.[Number(actorSlot)] || null;
    const sourceState = sourceUnit ? ensureUnitStateShape(sourceUnit) : null;
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, targetUnit)) return;
        const metadata = status?.metadata || {};
        if (!Boolean(metadata?.onOwnerTargetedBySkillTrigger)) return;
        if (Boolean(metadata?.onOwnerTargetedByEnemyOnly) && targetUsername === actingUsername) return;
        if (Boolean(metadata?.onOwnerTargetedByNonMentalSkillOnly) && skillIsMental) return;
        if (
            Boolean(metadata?.onOwnerTargetedBySkillHarmfulOnly) &&
            !skillHasHarmfulEffects(skill)
        ) {
            return;
        }
        const classesAny = Array.isArray(metadata?.onOwnerTargetedBySkillClassesAny)
            ? metadata.onOwnerTargetedBySkillClassesAny
                  .map((entry) => normalizeSkillClassName(entry))
                  .filter(Boolean)
            : [];
        if (classesAny.length > 0 && !classesAny.some((entry) => hasSkillClass(skillClasses, entry))) return;
        const skillIdsAny = Array.isArray(metadata?.onOwnerTargetedBySkillIdsAny)
            ? metadata.onOwnerTargetedBySkillIdsAny
                  .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
                  .filter(Boolean)
            : [];
        if (skillIdsAny.length > 0 && !skillIdsAny.includes(skill?.id || '')) return;
        if (Boolean(metadata?.onOwnerTargetedBySkillOncePerSourceDuringStatus)) {
            const sourceKey = `${actingUsername || ''}:${Number.isInteger(actorSlot) ? actorSlot : ''}`;
            const triggeredSourceKeys = Array.isArray(metadata._ownerTargetedTriggeredSourceKeys)
                ? metadata._ownerTargetedTriggeredSourceKeys
                : [];
            if (triggeredSourceKeys.includes(sourceKey)) return;
            metadata._ownerTargetedTriggeredSourceKeys = [...triggeredSourceKeys, sourceKey];
            status.metadata = metadata;
        }
        if (Boolean(metadata?.onOwnerTargetedByRequireNewSkill) && sourceState) {
            const skillUseCount = getSkillUseCount(sourceState, skill?.id || '');
            if (skillUseCount > 1) return;
        }
        targetState.snapshots = targetState.snapshots || {};
        const triggerKey = [
            targetUsername,
            Number.isInteger(targetSlot) ? targetSlot : '',
            actingUsername || '',
            Number.isInteger(actorSlot) ? actorSlot : '',
            skill?.id || '',
            sourceTurnCount,
            status?.id || '',
        ].join('|');
        if (targetState.snapshots._ownerTargetedBySkillTriggerKey === triggerKey) return;
        targetState.snapshots._ownerTargetedBySkillTriggerKey = triggerKey;
        if (metadata.chikoritaLightScreen && sourceState && status?.sourceUsername && Number.isInteger(status?.sourceSlot)) {
            const chikoritaUnit = match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null;
            const chikoritaState = chikoritaUnit ? ensureUnitStateShape(chikoritaUnit) : null;
            const tracker = chikoritaState?.statuses?.find(
                (entry) => entry?.id === 'chikorita_sweet_scent_tracker' && (Number(entry?.remainingTurns) || 0) > 0
            );
            const classes = ['physical', 'special', 'affliction'];
            const activeClass = classes[Math.max(0, Number(tracker?.metadata?.sweetScentClassIndex) || 0) % classes.length];
            applyStatus({
                targetState: sourceState,
                targetUnit: sourceUnit,
                statusId: `chikorita_light_screen_debuff_${status.sourceUsername}_${status.sourceSlot}_${sourceTurnCount}_${skill.id}`,
                duration: 999,
                sourceSkillId: 'chikorita-light-screen',
                sourceUsername: status.sourceUsername,
                sourceSlot: status.sourceSlot,
                metadata: {
                    harmful: true,
                    infiniteDuration: true,
                    allowDuplicateStatusInstances: true,
                    damageDebuffBySkillClass: { [activeClass]: 5 },
                },
                fresh: false,
            });
            if (tracker?.metadata) {
                tracker.metadata.solarBeamStacks = Math.max(0, Number(tracker.metadata.solarBeamStacks) || 0) + 1;
            }
        }
        if (
            status?.id === 'totodile_water_rings_tracker' &&
            !hasSkillClass(skillClasses, 'strategic') &&
            status?.metadata
        ) {
            status.metadata.waterRings = Math.max(0, Number(status.metadata.waterRings) || 0) - 1;
        }
        if (
            Boolean(metadata?.wishAdvancePerishOnHarmful) &&
            skillHasHarmfulEffects(skill) &&
            sourceState
        ) {
            advanceJigglypuffPerishSong({
                match,
                targetState: sourceState,
                sourceUsername: status?.sourceUsername,
                sourceSlot: Number(status?.sourceSlot),
            });
        }
        const applyStatusToOwner = metadata?.onOwnerTargetedBySkillApplyStatusToOwner;
        if (applyStatusToOwner?.statusId) {
            applyStatus({
                targetState,
                statusId: applyStatusToOwner.statusId,
                duration: applyStatusToOwner.duration,
                sourceSkillId: resolveTriggeredEffectSourceSkillId({
                    status,
                    config: applyStatusToOwner,
                    fallbackSkillId: skill?.id || null,
                }),
                sourceUsername: status?.sourceUsername || actingUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                metadata: applyStatusToOwner.metadata || {},
                fresh: false,
            });
        }
        const applyStatusToSource = metadata?.onOwnerTargetedBySkillApplyStatusToSource;
        if (sourceState && sourceUnit && applyStatusToSource?.statusId) {
            applyStatus({
                targetState: sourceState,
                targetUnit: sourceUnit,
                statusId: applyStatusToSource.statusId,
                duration: applyStatusToSource.duration,
                sourceSkillId: resolveTriggeredEffectSourceSkillId({
                    status,
                    config: applyStatusToSource,
                    fallbackSkillId: skill?.id || null,
                }),
                sourceUsername: targetUsername,
                sourceSlot: Number.isInteger(targetSlot) ? targetSlot : null,
                metadata: applyStatusToSource.metadata || {},
                fresh: false,
            });
        }
        const sourceOwnerGain = metadata?.onOwnerTargetedBySkillGainChakraToSourceOwner;
        if (
            sourceOwnerGain?.chakraType &&
            status?.sourceUsername &&
            sourceOwnerGain.amount !== 0
        ) {
            applyChakraGainToMatch({
                match,
                username: status.sourceUsername,
                chakraType: sourceOwnerGain.chakraType,
                amount: Math.max(0, Number(sourceOwnerGain.amount) || 0),
            });
        }
        const sourceDamage = Math.max(0, Number(metadata?.onOwnerTargetedBySkillDamageToSourceAmount) || 0);
        if (
            sourceDamage > 0 &&
            actingUsername &&
            targetUsername !== actingUsername
        ) {
            const sourceUnit = match.board?.[actingUsername]?.[Number(actorSlot)] || null;
            if (sourceUnit && sourceUnit.alive !== false) {
                applyDamageToUnit(sourceUnit, sourceDamage, {
                    match,
                    sourceUsername: status?.sourceUsername || targetUsername,
                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : targetSlot,
                    targetUsername: actingUsername,
                    targetSlot: Number.isInteger(actorSlot) ? actorSlot : null,
                    sourceSkillId: status?.sourceSkillId || skill?.id || null,
                    afflictionDamage: Boolean(metadata?.onOwnerTargetedBySkillDamageToSourceAfflictionDamage),
                    ignoreDamageReduction:
                        metadata?.onOwnerTargetedBySkillDamageToSourceIgnoreDamageReduction !== false,
                    ignoreDestructibleDefense:
                        metadata?.onOwnerTargetedBySkillDamageToSourceIgnoreDestructibleDefense !== false,
                    skillClasses: Array.isArray(metadata?.onOwnerTargetedBySkillDamageToSourceSkillClasses)
                        ? metadata.onOwnerTargetedBySkillDamageToSourceSkillClasses
                        : [],
                    damageDebugLabel:
                        typeof metadata?.onOwnerTargetedBySkillDamageToSourceLabel === 'string'
                            ? metadata.onOwnerTargetedBySkillDamageToSourceLabel
                            : 'Targeted Trigger',
                    damageDebugReason:
                        typeof metadata?.onOwnerTargetedBySkillDamageToSourceReason === 'string'
                            ? metadata.onOwnerTargetedBySkillDamageToSourceReason
                            : 'targeted trigger',
                });
            }
        }
    });
};

// A short record of energy taken from a player (destroyed, or stolen by the enemy) so the client can
// show it at the start of that player's next turn. Presentation only: no rule reads it.
const recordEnergyLoss = (match, { username, type, kind = 'destroyed', toUsername = null, sourceSkillId = null, sourceSlot = null } = {}) => {
    if (!match || !username || !type) return;
    match.economy = match.economy && typeof match.economy === 'object' ? match.economy : {};
    const log = Array.isArray(match.economy.energyLosses) ? match.economy.energyLosses : [];
    const seq = (Number(match.economy.energyLossSeq) || 0) + 1;
    match.economy.energyLossSeq = seq;
    log.push({
        id: seq,
        username,
        type,
        kind: kind === 'stolen' ? 'stolen' : 'destroyed',
        toUsername: kind === 'stolen' ? toUsername || null : null,
        sourceSkillId: sourceSkillId || null,
        sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
        turn: Number(match.turnNumber) || 0,
    });
    match.economy.energyLosses = log.slice(-24);
};

const removeRandomChakraFromMatch = ({ match, username, amount = 1, sourceUsername = null, sourceSkillId = null, sourceSlot = null }) => {
    if (!match || !username) return 0;
    const lossAmount = Math.max(0, Number(amount) || 0);
    if (lossAmount <= 0) return 0;
    match.chakraPools = match.chakraPools || {};
    const pool = match.chakraPools[username] || createEmptyChakraCost();
    const pending = match.pendingTurns?.[username];
    const randomAssignments =
        pending && pending.randomAssignments && typeof pending.randomAssignments === 'object'
            ? pending.randomAssignments
            : null;
    let removed = 0;
    for (let i = 0; i < lossAmount; i += 1) {
        const available = chakraTypes.filter((type) => (Number(pool[type]) || 0) > 0);
        if (available.length) {
            const pick = available[Math.floor(battleRandom() * available.length)];
            pool[pick] = Math.max(0, (Number(pool[pick]) || 0) - 1);
            removed += 1;
            recordEnergyLoss(match, { username, type: pick, sourceSkillId, sourceSlot, toUsername: sourceUsername });
            continue;
        }
        const assigned = randomAssignments
            ? chakraTypes.filter((type) => (Number(randomAssignments[type]) || 0) > 0)
            : [];
        if (!assigned.length) break;
        const pick = assigned[Math.floor(battleRandom() * assigned.length)];
        randomAssignments[pick] = Math.max(0, (Number(randomAssignments[pick]) || 0) - 1);
        recordEnergyLoss(match, { username, type: pick, sourceSkillId, sourceSlot, toUsername: sourceUsername });
        if (pending) {
            pending.unresolvedRandom = Math.max(0, (Number(pending.unresolvedRandom) || 0) + 1);
            match.pendingTurns[username] = pending;
        }
        removed += 1;
    }
    match.chakraPools[username] = pool;
    return removed;
};

const cleanseHarmfulStatuses = (unit, count = 1) => {
    if (!unit || unit.alive === false) return 0;
    const targetState = ensureUnitStateShape(unit);
    const numericCount = Number(count);
    const maxCount = Number.isFinite(numericCount) && numericCount > 0 ? Math.floor(numericCount) : Infinity;
    let removed = 0;
    targetState.statuses = targetState.statuses.filter((status) => {
        if (removed >= maxCount) return true;
        const harmful = Boolean(status?.metadata?.harmful);
        if (!harmful || Boolean(status?.metadata?.unremovable)) return true;
        removed += 1;
        return false;
    });
    refreshDerivedStatusTooltips(targetState);
    return removed;
};

const cleanseEnemyAfflictionStatuses = (unit, ownerUsername, count = 0) => {
    if (!unit || unit.alive === false || !ownerUsername) return 0;
    const targetState = ensureUnitStateShape(unit);
    const numericCount = Number(count);
    const maxCount = Number.isFinite(numericCount) && numericCount > 0 ? Math.floor(numericCount) : Infinity;
    let removed = 0;
    targetState.statuses = targetState.statuses.filter((status) => {
        if (removed >= maxCount) return true;
        const sourceUsername = typeof status?.sourceUsername === 'string' ? status.sourceUsername : '';
        if (!sourceUsername || sourceUsername === ownerUsername) return true;
        if (!Boolean(status?.metadata?.afflictionDamage)) return true;
        if (Boolean(status?.metadata?.unremovable)) return true;
        removed += 1;
        return false;
    });
    refreshDerivedStatusTooltips(targetState);
    return removed;
};

const getSkillByIndices = (characters, rosterIndex, skillIndex, actorState = null) =>
    resolveEffectiveSkill({ characters, rosterIndex, skillIndex, actorState });

// Skill class rules (scripts/arena-class-rules.js): whether a lasting effect from an Action, Control or Channeled
// skill should keep working right now. Returns { why, verdict } where why is 'dead', 'stunned' or 'invulnerable'
// and verdict is 'end' (Control/Channeled, and all three when the user dies) or 'pause' (Action), or null.
const isSourceStunnedForSkill = (sourceState, skillClasses, skillIsHarmful) => {
    const statuses = Array.isArray(sourceState?.statuses) ? sourceState.statuses : [];
    const isMental = hasSkillClass(skillClasses, 'mental');
    return statuses.some((entry) => {
        if (!isStatusActiveForMetadata(entry)) return false;
        const metadata = entry?.metadata || {};
        if (metadata.cannotUseSkills) return true;
        if (metadata.cannotUseHarmfulSkills && skillIsHarmful) return true;
        if (metadata.cannotUseHelpfulSkills && !skillIsHarmful) return true;
        if (metadata.cannotUseNonMentalSkills && !isMental) return true;
        const blocked = Array.isArray(metadata.cannotUseSkillClasses) ? metadata.cannotUseSkillClasses : [];
        return blocked.length > 0 && skillClassIsBlocked(skillClasses, blocked);
    });
};

const getOngoingClassHalt = ({ match, status, ownerUnit, ownerUsername }) => {
    const ongoingClass =
        typeof status?.metadata?.ongoingClass === 'string' ? status.metadata.ongoingClass.trim().toLowerCase() : '';
    if (!ongoingClass || ongoingClass === 'instant') return { why: null, verdict: null };
    if (!status?.sourceUsername || !Number.isInteger(Number(status?.sourceSlot)) || status.sourceSlot === null) {
        return { why: null, verdict: null };
    }
    const sourceUnit = match?.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null;
    const userDead = !sourceUnit || sourceUnit.alive === false || (Number(sourceUnit.hp) || 0) <= 0;
    const metadata = status.metadata || {};
    const skillClasses = Array.isArray(metadata._sourceSkillClasses) ? metadata._sourceSkillClasses : [];
    const skillIsHarmful =
        typeof metadata._sourceSkillHarmful === 'boolean' ? metadata._sourceSkillHarmful : Boolean(metadata.harmful);
    const userStunned =
        !userDead && isSourceStunnedForSkill(ensureUnitStateShape(sourceUnit), skillClasses, skillIsHarmful);
    // Only a harmful effect on the other team stops for invulnerability, and never a Bypassing one.
    const targetInvulnerable =
        Boolean(metadata.harmful) &&
        Boolean(ownerUsername) &&
        status.sourceUsername !== ownerUsername &&
        !hasSkillClass(skillClasses, 'bypassing') &&
        Boolean(ownerUnit) &&
        isUnitInvulnerableForSkill(ownerUnit, skillClasses);
    const why = arenaClassRules.haltReason(ongoingClass, { userDead, userStunned, targetInvulnerable });
    return { why, verdict: arenaClassRules.verdict(ongoingClass, why) };
};

// Applies the class rules to every lasting effect on the board: Control and Channeled effects whose user is stunned
// (for that kind of skill), or whose harmful target became invulnerable, end at once; Action effects pause instead
// (status.halted) and resume when it passes; all three end when their user dies. Instant effects are never touched.
// Runs before and after each skill a turn resolves, and at the start and end of each turn's effects.
const sweepOngoingClassStatuses = (match) => {
    if (!match?.board) return;
    for (let pass = 0; pass < 3; pass += 1) {
        let changed = false;
        Object.entries(match.board).forEach(([ownerUsername, units]) => {
            (Array.isArray(units) ? units : []).forEach((unit) => {
                if (!unit || unit.alive === false) return;
                const state = ensureUnitStateShape(unit);
                const before = state.statuses.length;
                state.statuses = state.statuses.filter((status) => {
                    if (!status || !status?.metadata?.ongoingClass) return true;
                    const { verdict } = getOngoingClassHalt({ match, status, ownerUnit: unit, ownerUsername });
                    if (verdict === 'end') return false;
                    const halted = verdict === 'pause';
                    if (Boolean(status.halted) !== halted) {
                        changed = true;
                        if (halted) status.halted = true;
                        else delete status.halted;
                    }
                    return true;
                });
                if (state.statuses.length !== before) {
                    changed = true;
                    refreshDerivedStatusTooltips(state);
                }
            });
        });
        if (!changed) return;
    }
};

const cancelChanneledStatusesForActor = ({ match, sourceUsername, sourceSlot, nextSkillId }) => {
    if (!match || !sourceUsername || !Number.isInteger(sourceSlot)) return;
    const nextId = typeof nextSkillId === 'string' ? nextSkillId : '';
    Object.values(match.board || {}).forEach((team = []) => {
        (Array.isArray(team) ? team : []).forEach((unit) => {
            if (!unit || unit.alive === false) return;
            const state = ensureUnitStateShape(unit);
            state.statuses = (Array.isArray(state.statuses) ? state.statuses : []).filter((status) => {
                const ongoingClass =
                    typeof status?.metadata?.ongoingClass === 'string'
                        ? status.metadata.ongoingClass.trim().toLowerCase()
                        : '';
                if (ongoingClass !== 'channeled') return true;
                if (status?.sourceUsername !== sourceUsername || status?.sourceSlot !== sourceSlot) return true;
                if (nextId && status?.sourceSkillId === nextId) return true;
                return false;
            });
            refreshDerivedStatusTooltips(state);
        });
    });
};

const collectPreChannelCancelChakraGains = ({ match, skill, queued, actorUnit, actorState, actingUsername }) => {
    const matchedEffects = new Set();
    const effects = (Array.isArray(skill?.effects) ? skill.effects : []).filter(
        (effect) =>
            String(effect?.type || '').trim().toLowerCase() === 'gain_chakra' &&
            Boolean(effect?.evaluateBeforeChannelCancel)
    );
    effects.forEach((effect) => {
        const condition = effect?.condition;
        const conditionTargets = condition?.scope === 'target'
            ? (Array.isArray(queued?.targetSelection) ? queued.targetSelection : []).map((target) => ({
                  unit: target?.username && Number.isInteger(target?.slot)
                      ? match.board?.[target.username]?.[target.slot] || null
                      : null,
                  username: target?.username || null,
              }))
            : [{ unit: actorUnit, username: actingUsername }];
        const conditionMatches = conditionTargets.some((target) => {
            if (!target?.unit || target.unit.alive === false) return false;
            return doesEffectConditionMatch({
                condition,
                actorState,
                targetState: ensureUnitStateShape(target.unit),
                actorUnit,
                targetUnit: target.unit,
                actorUsername: actingUsername,
                targetUsername: target.username,
                match,
            });
        });
        if (conditionMatches) matchedEffects.add(effect);
    });
    return matchedEffects;
};

// Chakra for a queued skill is reserved up front, at queue time (server.js
// queueSkillForActorSlot), long before this function decides whether that skill
// actually fires. If a queued action turns out to be unusable by the time its turn
// comes to resolve -- its unit died or was banished, its skill went on cooldown, a
// status now blocks it, etc. -- nothing else in this file ever returns that chakra.
// This refunds the specific-type reservation exactly, and returns as much of the
// random-type reservation as is still traceable via this turn's randomAssignments
// (pendingTurns get wiped right after finalizeTurn regardless, so this only needs to
// keep the running total correct within this same resolution pass, not any state that
// outlives it).
const refundReservedChakraForSkippedAction = ({ match, username, pending, entry }) => {
    if (!match || !username || !entry) return;
    const pool = match.chakraPools?.[username];
    if (!pool) return;
    refundReservedChakra(pool, entry, pending?.randomAssignments);
    match.chakraPools[username] = pool;
};

// "Its next harmful skill deals X additional affliction damage" (Blaziken's Fiery Roar / Blaze Kick).
// A status on the caster with nextHarmfulSkillAfflictionBonus adds one extra affliction hit to the
// next harmful skill(s) the owner uses, aimed like that skill's first damaging effect. Each harmful
// skill uses one charge (nextHarmfulSkillBonusUses, default 1); the status goes when they run out.
// nextHarmfulSkillBonusOnDealtApplyStatusToOwner is given to the owner the first time the bonus
// actually lands, unless the owner already has it (Blaziken's Mega Evolution).
const withNextHarmfulSkillBonus = ({ actorState, skill, effects }) => {
    if (!actorState || !skill || !Array.isArray(effects) || !skillHasHarmfulEffects(skill)) return effects;
    const statuses = Array.isArray(actorState.statuses) ? actorState.statuses : [];
    const bonusStatus = statuses.find(
        (status) =>
            (Number(status?.remainingTurns) || 0) > 0 &&
            Math.max(0, Number(status?.metadata?.nextHarmfulSkillAfflictionBonus) || 0) > 0
    );
    if (!bonusStatus) return effects;
    const metadata = bonusStatus.metadata;
    const amount = Math.max(0, Number(metadata.nextHarmfulSkillAfflictionBonus) || 0);
    const firstDamage = effects.find(
        (effect) =>
            (effect?.type === 'damage' || effect?.type === 'health_steal_damage') &&
            effect?.scope !== 'self' &&
            effect?.scope !== 'all-allies'
    );
    const usesLeft = Math.max(1, Number(metadata.nextHarmfulSkillBonusUses) || 1) - 1;
    if (usesLeft > 0) {
        metadata.nextHarmfulSkillBonusUses = usesLeft;
    } else {
        actorState.statuses = statuses.filter((status) => status !== bonusStatus);
    }
    if (!firstDamage) return effects;
    const onDealt = metadata.nextHarmfulSkillBonusOnDealtApplyStatusToOwner;
    const grantOnDealt = onDealt?.statusId && !hasStatus(actorState, onDealt.statusId) ? onDealt : null;
    return [
        ...effects,
        {
            type: 'damage',
            amount,
            scope: firstDamage.scope || 'target',
            metadata: {
                afflictionDamage: true,
                nextHarmfulSkillBonusDamage: true,
                ...(grantOnDealt ? { onSuccessfulDamageApplyStatusToOwner: grantOnDealt } : {}),
            },
        },
    ];
};

const resolvePendingTurnSkills = ({ match, actingUsername, characters }) => {
    if (!match || !actingUsername) return;
    const pending = match.pendingTurns?.[actingUsername];
    if (!pending || !pending.queuedByActorSlot) return;
    if (!match._manualSkillActorSlotsByUsername || typeof match._manualSkillActorSlotsByUsername !== 'object') {
        match._manualSkillActorSlotsByUsername = {};
    }
    match._manualSkillActorSlotsByUsername[actingUsername] = [];

    const actorBoard = match.board?.[actingUsername] || [];
    const queueOrder = Array.isArray(pending.queueOrder) ? pending.queueOrder : [];
    const queuedActions = queueOrder
        .map((actorSlotRaw) => {
            const actorSlot = Number.parseInt(actorSlotRaw, 10);
            if (!Number.isInteger(actorSlot) || actorSlot < 0) return null;
            const queued = pending.queuedByActorSlot[String(actorSlot)];
            if (!queued) return null;
            return {
                actorSlot,
                skillIndex: queued.skillIndex,
                targetSelection: queued.targetSelection,
                classChoice: queued.classChoice,
                absorptionChoice: queued.absorptionChoice,
                isAutoCast: false,
            };
        })
        .filter(Boolean);
    actorBoard.forEach((actorUnit, actorSlot) => {
        if (!actorUnit || actorUnit.alive === false || isUnitBanished(actorUnit)) return;
        const actorState = ensureUnitStateShape(actorUnit);
        const statuses = Array.isArray(actorState.statuses) ? actorState.statuses : [];
        statuses.forEach((status) => {
            if (!status || (Number(status?.remainingTurns) || 0) <= 0) return;
            const autoCastSkillId =
                typeof status?.metadata?.autoCastSkillId === 'string'
                    ? status.metadata.autoCastSkillId.trim()
                    : '';
            if (!autoCastSkillId) return;
            const actorCharacter = Number.isInteger(actorUnit?.rosterIndex)
                ? characters?.[actorUnit.rosterIndex]
                : null;
            const skillIndex = Array.isArray(actorCharacter?.skills)
                ? actorCharacter.skills.findIndex((entry) => entry?.id === autoCastSkillId)
                : -1;
            if (skillIndex < 0) return;
            const autoCastTarget =
                typeof status?.metadata?.autoCastTarget === 'string'
                    ? status.metadata.autoCastTarget.trim().toLowerCase()
                    : 'all-enemy';
            let targetSelection = [];
            if (autoCastTarget === 'self') {
                targetSelection = [{ username: actingUsername, slot: actorSlot }];
            }
            queuedActions.push({
                actorSlot,
                skillIndex,
                targetSelection,
                isAutoCast: true,
            });
        });
    });
    const turnMarker = `${actingUsername}:${Number(match?.economy?.turnCounts?.[actingUsername]) || 0}`;

    for (const { action: queued, actorSlot } of queuedSkills(queuedActions)) {
        // Each skill sees the class rules as they stand after the one before it (a stun or invulnerability it gave).
        sweepOngoingClassStatuses(match);

        // A manually-queued skill had its chakra reserved back when it was queued
        // (server.js queueSkillForActorSlot). If it turns out to be unusable by the
        // time we get here -- dead/banished unit, expired cooldown, a status that now
        // blocks it -- refund that reservation instead of silently erasing it.
        const refundSkippedQueuedAction = () => {
            if (queued?.isAutoCast) return;
            refundReservedChakraForSkippedAction({
                match,
                username: actingUsername,
                pending,
                entry: pending.queuedByActorSlot?.[String(actorSlot)],
            });
        };

        const actorUnit = actorBoard[actorSlot];
        if (!actorUnit || actorUnit.alive === false || isUnitBanished(actorUnit)) {
            refundSkippedQueuedAction();
            continue;
        }

        const actorState = ensureUnitStateShape(actorUnit);
        if (getStatusMetadataTotals(actorState).cannotUseSkills) {
            refundSkippedQueuedAction();
            continue;
        }

        // Snapshotted before the generic onOwnerUseSkillTrigger cleanup below removes
        // zapdos_charge on any skill cast (including Zap Cannon itself).
        const zapdosChargeStatusForThisCast = actorState.statuses.find(
            (entry) => entry?.id === 'zapdos_charge' && (Number(entry?.remainingTurns) || 0) > 0
        );
        const zapdosChargeReadyForInstantZapCannon =
            Boolean(zapdosChargeStatusForThisCast) &&
            (Number(zapdosChargeStatusForThisCast.remainingTurns) || 0) <= 1;

        const actorCharacter = resolveEffectiveCharacter({
            characters,
            rosterIndex: actorUnit.rosterIndex,
            actorState,
        });
        const baseSkill = Array.isArray(actorCharacter?.skills)
            ? actorCharacter.skills[queued.skillIndex]
            : null;
        const skill = getSkillByIndices(characters, actorUnit.rosterIndex, queued.skillIndex, actorState);
        if (!skill) {
            refundSkippedQueuedAction();
            continue;
        }
        const cooldownSkillId =
            skill?.useBaseSkillCooldown && baseSkill?.id ? baseSkill.id : skill.id || baseSkill?.id || null;
        if (!queued?.isAutoCast && cooldownSkillId && getSkillCooldownRemaining(actorState, cooldownSkillId) > 0) {
            refundSkippedQueuedAction();
            continue;
        }
        if (isSkillIndexBlockedForActor(actorState, queued.skillIndex)) {
            refundSkippedQueuedAction();
            continue;
        }

        const blockedByCannotUseHarmfulSkills =
            hasStatusMetadataFlag(actorState, 'cannotUseHarmfulSkills') && skillHasHarmfulEffects(skill);
        if (blockedByCannotUseHarmfulSkills) {
            refundSkippedQueuedAction();
            continue;
        }
        if (hasStatusMetadataFlag(actorState, 'cannotUseHelpfulSkills') && !skillHasHarmfulEffects(skill)) {
            refundSkippedQueuedAction();
            continue;
        }
        if (hasStatusMetadataFlag(actorState, 'cannotUseAoeSkills') && isAreaSkill(skill)) {
            refundSkippedQueuedAction();
            continue;
        }
        const blockedSkillClasses = new Set(
            (Array.isArray(actorState?.statuses) ? actorState.statuses : []).flatMap((status) => {
                const remaining = Number(status?.remainingTurns) || 0;
                if (remaining <= 0) return [];
                const blocked = status?.metadata?.cannotUseSkillClasses;
                if (!Array.isArray(blocked)) return [];
                return blocked
                    .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                    .filter(Boolean);
            })
        );
        if (blockedSkillClasses.size > 0 &&
            skillClassIsBlocked(Array.isArray(skill?.classes) ? skill.classes : [], blockedSkillClasses)) {
            refundSkippedQueuedAction();
            continue;
        }
        const blockedSkillIds = new Set(
            (Array.isArray(actorState?.statuses) ? actorState.statuses : []).flatMap((status) => {
                const remaining = Number(status?.remainingTurns) || 0;
                if (remaining <= 0) return [];
                const blocked = status?.metadata?.cannotUseSkillIds;
                return Array.isArray(blocked) ? blocked.filter((entry) => typeof entry === 'string' && entry) : [];
            })
        );
        if (blockedSkillIds.size > 0 && skill?.id && blockedSkillIds.has(skill.id)) {
            refundSkippedQueuedAction();
            continue;
        }
        const skillFailChancePercent = Math.max(
            0,
            Math.min(100, Number(getStatusMetadataSum(actorState, 'skillFailChancePercent')) || 0)
        );
        const skillFailDamageAmount = Math.max(
            0,
            Number(getStatusMetadataSum(actorState, 'skillFailDamageAmount')) || 0
        );
        if (
            hasStatusMetadataFlag(actorState, 'cannotUseNonMentalSkills') &&
            !hasSkillClass(skill?.classes || [], 'mental')
        ) {
            refundSkippedQueuedAction();
            continue;
        }
        recordCommittedCast(actorState, { skill });
        const preChannelCancelChakraGains = collectPreChannelCancelChakraGains({
            match,
            skill,
            queued,
            actorUnit,
            actorState,
            actingUsername,
        });
        if (!queued?.isAutoCast) {
            cancelChanneledStatusesForActor({
                match,
                sourceUsername: actingUsername,
                sourceSlot: actorSlot,
                nextSkillId: skill?.id || null,
            });
            if (!match._manualSkillActorSlotsByUsername || typeof match._manualSkillActorSlotsByUsername !== 'object') {
                match._manualSkillActorSlotsByUsername = {};
            }
            if (!Array.isArray(match._manualSkillActorSlotsByUsername[actingUsername])) {
                match._manualSkillActorSlotsByUsername[actingUsername] = [];
            }
            if (!match._manualSkillActorSlotsByUsername[actingUsername].includes(actorSlot)) {
                match._manualSkillActorSlotsByUsername[actingUsername].push(actorSlot);
            }
        }

        const ownerUseSkillTriggeredStatusIds = new Set();
        const skillIsMental = hasSkillClass(skill?.classes || [], 'mental');
        (Array.isArray(actorState?.statuses) ? actorState.statuses : []).forEach((status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return;
            const ownerUseSkillClassesAny = Array.isArray(status?.metadata?.onOwnerUseSkillClassesAny)
                ? status.metadata.onOwnerUseSkillClassesAny
                      .map((entry) => normalizeSkillClassName(entry))
                      .filter(Boolean)
                : [];
            const ownerSkillMatchesClassFilter =
                ownerUseSkillClassesAny.length === 0 ||
                ownerUseSkillClassesAny.some((entry) => hasSkillClass(skill?.classes || [], entry));
            if (!ownerSkillMatchesClassFilter) return;
            const ownerUseSkillSelfDamage = Math.max(
                0,
                Number(status?.metadata?.onOwnerUseSkillSelfDamage) || 0
            );
            if (ownerUseSkillSelfDamage > 0) {
                applyDamageToUnit(actorUnit, ownerUseSkillSelfDamage, {
                    match,
                    sourceUsername: status?.sourceUsername || null,
                    sourceSkillId: status?.sourceSkillId || null,
                    targetUsername: actingUsername,
                    damageDebugReason: 'owner-use self damage',
                    ignoreDamageReduction:
                        status?.metadata?.onOwnerUseSkillSelfDamageIgnoreDamageReduction === undefined
                            ? true
                            : Boolean(status?.metadata?.onOwnerUseSkillSelfDamageIgnoreDamageReduction),
                    ignoreDestructibleDefense:
                        status?.metadata?.onOwnerUseSkillSelfDamageIgnoreDestructibleDefense === undefined
                            ? true
                            : Boolean(status?.metadata?.onOwnerUseSkillSelfDamageIgnoreDestructibleDefense),
                });
                if (status?.id && Boolean(status?.metadata?.consumeOnOwnerUseSkillSelfDamage)) {
                    ownerUseSkillTriggeredStatusIds.add(status.id);
                }
            }
            const nonMentalTriggerDamage = Math.max(
                0,
                Number(status?.metadata?.onOwnerUseNonMentalSkillSelfDamage) || 0
            );
            if (nonMentalTriggerDamage > 0 && !skillIsMental) {
                applyDamageToUnit(actorUnit, nonMentalTriggerDamage, {
                    match,
                    sourceUsername: status?.sourceUsername || null,
                    targetUsername: actingUsername,
                    ignoreDamageReduction:
                        status?.metadata?.onOwnerUseNonMentalSkillSelfDamageIgnoreDamageReduction === undefined
                            ? true
                            : Boolean(
                                  status?.metadata?.onOwnerUseNonMentalSkillSelfDamageIgnoreDamageReduction
                              ),
                    ignoreDestructibleDefense:
                        status?.metadata?.onOwnerUseNonMentalSkillSelfDamageIgnoreDestructibleDefense === undefined
                            ? true
                            : Boolean(
                                  status?.metadata?.onOwnerUseNonMentalSkillSelfDamageIgnoreDestructibleDefense
                              ),
                });
                if (status?.id) ownerUseSkillTriggeredStatusIds.add(status.id);
            }
            if (Boolean(status?.metadata?.cyndaquilWarmingUp) && !hasSkillClass(skill?.classes || [], 'passive')) {
                const bonuses = status.metadata.skillDamageBonuses && typeof status.metadata.skillDamageBonuses === 'object'
                    ? status.metadata.skillDamageBonuses
                    : {};
                const storedBeforeThisSkill = Math.max(0, Number(bonuses['cyndaquil-warming-up']) || 0);
                // Aerial Flamethrower uses what was stored before this cast.
                status.metadata.cyndaquilWarmUpBeforeCast = storedBeforeThisSkill;
                status.metadata.skillDamageBonuses = {
                    ...bonuses,
                    'cyndaquil-warming-up': storedBeforeThisSkill + 5,
                };
            }
            if (!Boolean(status?.metadata?.onOwnerUseSkillTrigger)) return;
            if (
                Boolean(status?.metadata?.onOwnerUseSkillHarmfulOnly) &&
                !skillHasHarmfulEffects(skill)
            ) {
                return;
            }
            const ownerUseSkillTriggerClassesAny = Array.isArray(status?.metadata?.onOwnerUseSkillClassesAny)
                ? status.metadata.onOwnerUseSkillClassesAny
                      .map((entry) => normalizeSkillClassName(entry))
                      .filter(Boolean)
                : [];
            const ownerUseSkillTriggerIdsAny = Array.isArray(status?.metadata?.onOwnerUseSkillIdsAny)
                ? status.metadata.onOwnerUseSkillIdsAny
                      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
                      .filter(Boolean)
                : [];
            if (
                ownerUseSkillTriggerClassesAny.length > 0 &&
                !ownerUseSkillTriggerClassesAny.some((entry) => hasSkillClass(skill?.classes || [], entry))
            ) {
                return;
            }
            if (
                ownerUseSkillTriggerIdsAny.length > 0 &&
                !ownerUseSkillTriggerIdsAny.includes(skill?.id || '')
            ) {
                return;
            }
            if (Boolean(status?.metadata?.onOwnerUseSkillRequireNewSkill)) {
                const skillUseCount = getSkillUseCount(actorState, skill?.id || '');
                if (skillUseCount > 1) {
                    return;
                }
            }
            const removeStatusIdsOnOwnerUseSkill = Array.isArray(status?.metadata?.removeStatusIdsOnOwnerUseSkill)
                ? status.metadata.removeStatusIdsOnOwnerUseSkill.filter((id) => typeof id === 'string' && id)
                : [];
            removeStatusIdsOnOwnerUseSkill.forEach((id) => ownerUseSkillTriggeredStatusIds.add(id));
            if (status?.id && !Boolean(status?.metadata?.persistOnOwnerUseSkillTrigger)) {
                ownerUseSkillTriggeredStatusIds.add(status.id);
            }
            const sourceUnit =
                status?.sourceUsername && Number.isInteger(status?.sourceSlot)
                    ? match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null
                    : null;
            const healAmount = Math.max(0, Number(status?.metadata?.onOwnerUseSkillHealSourceAmount) || 0);
            if (healAmount > 0 && sourceUnit && sourceUnit.alive !== false) {
                applyHealToUnit(sourceUnit, healAmount);
            }
            const applyStatusesToOwner = [
                ...(status?.metadata?.onOwnerUseSkillApplyStatusToOwner?.statusId
                    ? [status.metadata.onOwnerUseSkillApplyStatusToOwner]
                    : []),
                ...(Array.isArray(status?.metadata?.onOwnerUseSkillApplyStatusesToOwner)
                    ? status.metadata.onOwnerUseSkillApplyStatusesToOwner.filter((entry) => entry?.statusId)
                    : []),
            ];
            if (applyStatusesToOwner.length > 0) {
                const applyCondition = status?.metadata?.onOwnerUseSkillApplyStatusToOwnerCondition;
                if (
                    applyCondition &&
                    !doesEffectConditionMatch({
                        condition: applyCondition,
                        actorState,
                        targetState: actorState,
                        actorUnit,
                        targetUnit: actorUnit,
                        actorUsername: actingUsername,
                        targetUsername: actingUsername,
                    })
                ) {
                    return;
                }
                applyStatusesToOwner.forEach((applyStatusToOwner) => {
                    applyStatus({
                        targetState: actorState,
                        targetUnit: actorUnit,
                        statusId: applyStatusToOwner.statusId,
                        duration: applyStatusToOwner.duration,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        metadata: applyStatusToOwner.metadata || {},
                        fresh: Boolean(applyStatusToOwner.fresh),
                    });
                });
            }
            const applyStatusToSourceOwner = status?.metadata?.onOwnerUseSkillApplyStatusToSourceOwner;
            if (
                applyStatusToSourceOwner?.statusId &&
                status?.sourceUsername &&
                Number.isInteger(status?.sourceSlot)
            ) {
                const sourceUnit = match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null;
                if (sourceUnit && sourceUnit.alive !== false) {
                    const sourceState = ensureUnitStateShape(sourceUnit);
                    let sourceMetadata = applyStatusToSourceOwner.metadata || {};
                    if (
                        sourceMetadata?.inheritMinimumHpFromSourceKey &&
                        typeof status?.metadata?.minimumHpFromSourceKey === 'string'
                    ) {
                        sourceMetadata = {
                            ...sourceMetadata,
                            minimumHpFromSourceKey: status.metadata.minimumHpFromSourceKey,
                        };
                    }
                    const copyOwnerKeyToKeys = Array.isArray(sourceMetadata?.copyOwnerKeyToKeys)
                        ? sourceMetadata.copyOwnerKeyToKeys
                        : [];
                    if (copyOwnerKeyToKeys.length > 0) {
                        const ownerKey = `${actingUsername}:${actorSlot}`;
                        sourceMetadata = copyOwnerKeyToKeys.reduce(
                            (nextMetadata, key) => {
                                if (typeof key !== 'string' || !key) return nextMetadata;
                                return {
                                    ...nextMetadata,
                                    [key]: ownerKey,
                                };
                            },
                            {
                                ...sourceMetadata,
                            }
                        );
                    }
                    applyStatus({
                        targetState: sourceState,
                        statusId: applyStatusToSourceOwner.statusId,
                        duration: applyStatusToSourceOwner.duration,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        metadata: sourceMetadata,
                        fresh: Boolean(applyStatusToSourceOwner.fresh),
                    });
                }
            }
            const applyStatusToEnemies = status?.metadata?.onOwnerUseSkillApplyStatusToEnemies;
            if (applyStatusToEnemies?.statusId) {
                const aliveEnemies = getAliveEnemyRecipients({
                    match,
                    username: actingUsername,
                });
                aliveEnemies.forEach((enemy) => {
                    if (!enemy?.unit) return;
                    applyStatus({
                        targetState: ensureUnitStateShape(enemy.unit),
                        statusId: applyStatusToEnemies.statusId,
                        duration: applyStatusToEnemies.duration,
                        sourceSkillId: resolveTriggeredEffectSourceSkillId({
                            status,
                            config: applyStatusToEnemies,
                        }),
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: applyStatusToEnemies.metadata || {},
                        fresh: Boolean(applyStatusToEnemies.fresh),
                    });
                });
            }
            const applyStatusToRandomEnemy = status?.metadata?.onOwnerUseSkillApplyStatusToRandomEnemy;
            if (applyStatusToRandomEnemy?.statusId) {
                const chancePercent = Number(applyStatusToRandomEnemy.chancePercent);
                if (
                    Number.isFinite(chancePercent) &&
                    chancePercent >= 0 &&
                    chancePercent < 100 &&
                    !rollPercentSuccess(chancePercent)
                ) {
                    return;
                }
                const aliveEnemies = getAliveEnemyRecipients({
                    match,
                    username: actingUsername,
                });
                if (!aliveEnemies.length) return;
                const picked = pickRandomEntry(aliveEnemies);
                if (!picked?.unit) return;
                applyStatus({
                    targetState: ensureUnitStateShape(picked.unit),
                    statusId: applyStatusToRandomEnemy.statusId,
                    duration: applyStatusToRandomEnemy.duration,
                    sourceSkillId: resolveTriggeredEffectSourceSkillId({
                        status,
                        config: applyStatusToRandomEnemy,
                    }),
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: applyStatusToRandomEnemy.metadata || {},
                    fresh: false,
                });
                const onSuccessApplyStatusToOwner =
                    applyStatusToRandomEnemy.onSuccessApplyStatusToOwner ||
                    status?.metadata?.onSuccessApplyStatusToOwner;
                if (onSuccessApplyStatusToOwner?.statusId) {
                    applyStatus({
                        targetState: actorState,
                        statusId: onSuccessApplyStatusToOwner.statusId,
                        duration: onSuccessApplyStatusToOwner.duration,
                        sourceSkillId: resolveTriggeredEffectSourceSkillId({
                            status,
                            config: onSuccessApplyStatusToOwner,
                        }),
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: onSuccessApplyStatusToOwner.metadata || {},
                        fresh: false,
                    });
                }
            }
            const effectsToOwner = Array.isArray(status?.metadata?.onOwnerUseSkillEffectsToOwner)
                ? status.metadata.onOwnerUseSkillEffectsToOwner.filter(
                      (entry) => entry && typeof entry === 'object'
                  )
                : [];
            if (effectsToOwner.length > 0) {
                const materializedEffects = effectsToOwner.map((effect) => {
                    if (
                        effect?.type === 'modify_cooldowns' &&
                        Boolean(effect?.metadata?.targetTriggeredSkillOnly) &&
                        typeof skill?.id === 'string' &&
                        skill.id
                    ) {
                        return {
                            ...effect,
                            skillIds: [skill.id],
                        };
                    }
                    return effect;
                });
                applyTriggeredEffectsFromStatus({
                    effects: materializedEffects,
                    match,
                    status,
                    targetUnit: actorUnit,
                    targetState: actorState,
                    targetUsername: actingUsername,
                    targetSlot: Number.isInteger(actorSlot) ? actorSlot : null,
                });
            }
            if (Boolean(status?.metadata?.perishAcceleration)) {
                const advanced = advanceJigglypuffPerishSong({
                    match,
                    targetState: actorState,
                    sourceUsername: status?.sourceUsername,
                    sourceSlot: Number(status?.sourceSlot),
                });
                if (advanced && Boolean(status?.metadata?.gainRandomChakraForSource)) {
                    applyChakraGainToMatch({
                        match,
                        username: status?.sourceUsername,
                        chakraType: chakraTypes[Math.floor(battleRandom() * chakraTypes.length)],
                        amount: 1,
                    });
                }
            }
        });
        if (ownerUseSkillTriggeredStatusIds.size > 0) {
            actorState.statuses = (Array.isArray(actorState.statuses) ? actorState.statuses : []).filter(
                (status) =>
                    !ownerUseSkillTriggeredStatusIds.has(status?.id) ||
                    Boolean(status?.metadata?.preserveOnOwnerUseSkillTrigger)
            );
        }

        if (skillHasHarmfulEffects(skill)) {
            (match.players || [])
                .filter((player) => player?.username && player.username !== actingUsername)
                .forEach((player) => {
                    const trapUsername = player.username;
                    const targetedTrapTeam = (Array.isArray(queued?.targetSelection) ? queued.targetSelection : [])
                        .some((entry) => entry?.username === trapUsername);
                    if (!targetedTrapTeam) return;
                    (match.board?.[trapUsername] || []).forEach((trapUnit, trapSlot) => {
                        if (!trapUnit || trapUnit.alive === false) return;
                        const trapState = ensureUnitStateShape(trapUnit);
                        (trapState.statuses || []).forEach((trapStatus) => {
                            if (!isStatusActiveForMetadata(trapStatus, trapUnit)) return;
                            const baseDamage = Math.max(0, Number(trapStatus?.metadata?.teamTrapEnemyHarmfulDamage) || 0);
                            if (baseDamage <= 0) return;
                            const flight = trapState.statuses.find(
                                (entry) => entry?.id === 'zapdos_flight' && (Number(entry?.remainingTurns) || 0) > 0
                            );
                            const triggerDamage = Boolean(trapStatus?.metadata?.thunderboltTrigger)
                                ? Math.max(baseDamage, Number(flight?.metadata?.zapdosThunderboltDamage) || 0)
                                : baseDamage;
                            applyDamageToUnit(actorUnit, triggerDamage, {
                                match,
                                sourceSkillId: trapStatus?.sourceSkillId || null,
                                sourceUsername: trapUsername,
                                sourceSlot: trapSlot,
                                targetUsername: actingUsername,
                                targetSlot: actorSlot,
                                afflictionDamage: Boolean(trapStatus?.metadata?.afflictionDamage),
                                ignoreDamageReduction: Boolean(trapStatus?.metadata?.thunderboltTrigger),
                                ignoreDestructibleDefense: Boolean(trapStatus?.metadata?.thunderboltTrigger),
                            });
                            if (Boolean(trapStatus?.metadata?.thunderboltTrigger)) {
                                applyStatus({
                                    targetState: actorState,
                                    statusId: 'zapdos_thunderbolt_cooldown_pressure',
                                    duration: 1,
                                    sourceSkillId: trapStatus?.sourceSkillId || null,
                                    sourceUsername: trapUsername,
                                    sourceSlot: trapSlot,
                                    metadata: { harmful: true, newSkillCooldownIncrease: 1 },
                                    fresh: false,
                                });
                                const cannon = actorState.statuses.find(
                                    (entry) =>
                                        entry?.id === 'zapdos_zap_cannon' &&
                                        entry?.sourceUsername === trapUsername &&
                                        Number(entry?.sourceSlot) === Number(trapSlot) &&
                                        (Number(entry?.remainingTurns) || 0) > 0
                                );
                                if (cannon) {
                                    cannon.metadata = { ...(cannon.metadata || {}), zapCannonBonus: Math.max(0, Number(cannon?.metadata?.zapCannonBonus) || 0) + 10 };
                                    cannon.remainingTurns = Math.max(0, (Number(cannon.remainingTurns) || 0) - 1);
                                    cannon.metadata.onExpireDamage = 30 + cannon.metadata.zapCannonBonus;
                                    if (cannon.remainingTurns <= 0) {
                                        triggerStoredStatusEffects({
                                            match,
                                            status: cannon,
                                            targetUnit: actorUnit,
                                            targetState: actorState,
                                            targetUsername: actingUsername,
                                            targetSlot: actorSlot,
                                        });
                                        actorState.statuses = actorState.statuses.filter((entry) => entry !== cannon);
                                    }
                                }
                            }
                        });
                    });
                });
        }

        applyOnTeamMemberUseSkillBonuses({
            match,
            actorState,
            actingUsername,
            skill,
            skillIsMental,
        });
        applyOnEnemyTeamMemberUseSkillBonuses({
            match,
            actorState,
            actingUsername,
            actorUnit,
            skill,
            skillIsMental,
        });

        const baseEffects = Array.isArray(skill.effects) ? skill.effects : [];
        if (!baseEffects.length) continue;
        if (
            !doesActorSatisfySkillCondition(actorUnit, actorState, skill, {
                characters,
                ignoreMaxUses: true,
            })
        ) continue;
        // A status can add effects to every skill its owner uses (Mega Aerodactyl's Rock Blast).
        const onOwnerSkillUseEffects = queued?.isAutoCast
            ? []
            : (Array.isArray(actorState?.statuses) ? actorState.statuses : []).flatMap((status) =>
                isStatusActiveForMetadata(status, actorUnit) && Array.isArray(status?.metadata?.onOwnerSkillUseExtraEffects)
                    ? status.metadata.onOwnerSkillUseExtraEffects
                    : []
            );
        const effects = withNextHarmfulSkillBonus({
            actorState,
            skill,
            effects: onOwnerSkillUseEffects.length ? [...baseEffects, ...onOwnerSkillUseEffects] : baseEffects,
        });
        const { counterable, reflectable } = skillInterruptionRules(skill);
        const skillCannotBeCountered = !counterable;
        const actingCharacterId = normalizeBattleCharacterId(actorCharacter) || null;
        actorState.snapshots = actorState.snapshots || {};
        actorState.snapshots._lastUsedSkillIdThisTurn = skill.id || '';
        // Persists across turns (unlike the ThisTurn field above, never reset) so
        // Drowzee/Hypno's Disable can target whatever skill an enemy most recently
        // used, from any prior turn.
        if (skill.id) actorState.snapshots._lastUsedSkillIdPersistent = skill.id;
        const castStartStatuses = (Array.isArray(actorState.statuses) ? actorState.statuses : [])
            .filter((status) => (status?.remainingTurns || 0) > 0)
            .map((status) => ({
                id: status?.id,
                remainingTurns: status?.remainingTurns,
                metadata: status?.metadata && typeof status.metadata === 'object' ? { ...status.metadata } : {},
            }));
        const castStartStatusIds = new Set(
            castStartStatuses.filter((status) => status?.id).map((status) => status.id)
        );
        const selection = normalizeTargetSelection(queued.targetSelection);
        const bypassEnemyInvulnerability =
            canActorIgnoreEnemyInvulnerability(actorUnit) ||
            Boolean(skill?.ignoreInvulnerability) ||
            hasSkillClass(skill?.classes || [], 'bypassing');
        const opponentEntry = (match.players || []).find((p) => p.username !== actingUsername);
        const opponentUsername = opponentEntry?.username;
        const actorAllies = (match.board?.[actingUsername] || [])
            .map((unit, slot) => ({ username: actingUsername, slot, unit }))
            .filter((entry) => entry.unit && entry.unit.alive !== false && !isUnitBanished(entry.unit));
        const opponentUnits = (match.board?.[opponentUsername] || [])
            .map((unit, slot) => ({ username: opponentUsername, slot, unit }))
            .filter((entry) => {
                if (!entry.unit || entry.unit.alive === false || isUnitBanished(entry.unit)) return false;
                if (
                    !canActorTargetUnit({
                        actorState,
                        targetUsername: entry.username,
                        targetSlot: entry.slot,
                    })
                ) {
                    return false;
                }
                if (!doesUnitSatisfySkillTargetCondition(entry.unit, skill)) return false;
                return (
                    bypassEnemyInvulnerability ||
                    canActorIgnoreTargetInvulnerabilityBySourceMark({
                        actorCharacterId: actingCharacterId,
                        actorSkillId: skill?.id || null,
                        targetUnit: entry.unit,
                    }) ||
                    !isUnitInvulnerableForSkill(entry.unit, skill.classes || [])
                );
            });
        const allAliveUnits = [...actorAllies, ...opponentUnits];
        const actorHasHarmfulBlind = hasStatusMetadataFlag(actorState, 'harmfulBlind');
        const actorHasHelpfulBlind = hasStatusMetadataFlag(actorState, 'helpfulBlind');
        const actorHasFullBlind = hasStatusMetadataFlag(actorState, 'fullBlind');
        const shouldRetargetToRandomAny = actorHasFullBlind && skillHasHarmfulEffects(skill);
        const shouldRetargetToRandomEnemy = actorHasHarmfulBlind && skillHasHarmfulEffects(skill);
        const shouldRetargetToRandomAlly = actorHasHelpfulBlind && !skillHasHarmfulEffects(skill);
        const skillTargetType =
            typeof skill?.target === 'string' ? skill.target.trim().toLowerCase() : '';
        const allowsDefeatedTarget =
            ['single-ally-or-dead-ally', 'dead-ally-first', 'dead-ally-lowest-slot'].includes(
                skillTargetType
            ) &&
            (Array.isArray(skill?.effects) ? skill.effects : []).some(
                (effect) =>
                    typeof effect?.type === 'string' &&
                    effect.type.trim().toLowerCase() === 'revive'
            );
        const selectedTargets = selection
            .map((target) => {
                let entry = {
                    username: target.username,
                    slot: target.slot,
                    unit: match.board?.[target.username]?.[target.slot] || null,
                };
                if (
                    !entry.unit ||
                    (entry.unit.alive === false && !allowsDefeatedTarget) ||
                    isUnitBanished(entry.unit)
                ) {
                    return null;
                }

                if (shouldRetargetToRandomAny) {
                    const blindPick = pickRandomEntry(allAliveUnits);
                    if (blindPick?.unit && blindPick.unit.alive !== false) {
                        entry = blindPick;
                    }
                } else if (shouldRetargetToRandomEnemy) {
                    const harmfulPick = pickRandomEntry(opponentUnits);
                    if (harmfulPick?.unit && harmfulPick.unit.alive !== false) {
                        entry = harmfulPick;
                    }
                } else if (shouldRetargetToRandomAlly) {
                    const helpfulPool = actorAllies.filter((ally) => ally?.unit && ally.unit.alive !== false);
                    const helpfulPick = pickRandomEntry(helpfulPool);
                    if (helpfulPick?.unit && helpfulPick.unit.alive !== false) {
                        entry = helpfulPick;
                    }
                }

                return entry;
            })
            .filter((entry) => {
                if (!entry?.unit || (entry.unit.alive === false && !allowsDefeatedTarget)) return false;
                const isEnemyTarget = entry.username !== actingUsername;
                if (!isEnemyTarget) return true;
                if (
                    !canActorTargetUnit({
                        actorState,
                        targetUsername: entry.username,
                        targetSlot: entry.slot,
                    })
                ) {
                    return false;
                }
                if (!doesUnitSatisfySkillTargetCondition(entry.unit, skill)) return false;
                return (
                    bypassEnemyInvulnerability ||
                    canActorIgnoreTargetInvulnerabilityBySourceMark({
                        actorCharacterId: actingCharacterId,
                        targetUnit: entry.unit,
                    }) ||
                    !isUnitInvulnerableForSkill(entry.unit, skill.classes || [])
                );
            });
        const skillIsHarmful = skillHasHarmfulEffects(skill);
        const personalReflectStatus = (Array.isArray(actorState.statuses) ? actorState.statuses : []).find(
            (status) => {
                const remaining = Number(status?.remainingTurns) || 0;
                if (remaining <= 0) return false;
                if (!Boolean(status?.metadata?.reflectNextIncomingSkill)) return false;
                return skillMatchesReflectRule({
                    statusMetadata: status?.metadata || {},
                    skillClasses: skill.classes || [],
                    skillIsHarmful,
                });
            }
        );
        const canReflectByPersonalStatus = Boolean(personalReflectStatus);
        const ownerReflectStatus = (Array.isArray(actorState.statuses) ? actorState.statuses : []).find(
            (status) => {
                const remaining = Number(status?.remainingTurns) || 0;
                if (remaining <= 0) return false;
                if (!Boolean(status?.metadata?.reflectNextOwnerUseSkill)) return false;
                return skillMatchesReflectRule({
                    statusMetadata: status?.metadata || {},
                    skillClasses: skill.classes || [],
                    skillIsHarmful,
                });
            }
        );
        const canReflectByOwnerStatus = Boolean(ownerReflectStatus);
        const enemyTargetUsernames = new Set(
            selectedTargets
                .filter((entry) => entry?.username && entry.username !== actingUsername)
                .map((entry) => entry.username)
        );
        let mentalGuardReflectHolder = null;
        if (skillIsHarmful && enemyTargetUsernames.size > 0) {
            for (const username of enemyTargetUsernames) {
                const team = Array.isArray(match.board?.[username]) ? match.board[username] : [];
                for (let slot = 0; slot < team.length; slot += 1) {
                    const unit = team[slot];
                    if (!unit || unit.alive === false) continue;
                    const state = ensureUnitStateShape(unit);
                    const reflectStatus = (Array.isArray(state.statuses) ? state.statuses : []).find((status) => {
                        const remaining = Number(status?.remainingTurns) || 0;
                        if (remaining <= 0) return false;
                        if (!Boolean(status?.metadata?.teamReflectNextIncomingSkill)) return false;
                        return skillMatchesReflectRule({
                            statusMetadata: status?.metadata || {},
                            skillClasses: skill.classes || [],
                            skillIsHarmful,
                        });
                    });
                    if (!reflectStatus) continue;
                    mentalGuardReflectHolder = { username, slot, unit, state, reflectStatusId: reflectStatus.id };
                    break;
                }
                if (mentalGuardReflectHolder) break;
            }
        }
        const skillCannotBeReflected = !reflectable;
        const shouldReflectTargetsByPersonalStatus = !skillCannotBeReflected && canReflectByPersonalStatus;
        const shouldReflectTargetsByOwnerStatus = !skillCannotBeReflected && canReflectByOwnerStatus;
        const shouldReflectTargetsByMentalGuard = !skillCannotBeReflected && Boolean(mentalGuardReflectHolder);
        const targetReflectStatusByKey = new Map();
        const getTargetReflectStatus = (recipient) => {
            if (!recipient?.unit || recipient.unit.alive === false) return null;
            if (recipient.username === actingUsername) return null;
            const key = `${recipient.username}:${recipient.slot}`;
            if (targetReflectStatusByKey.has(key)) {
                return targetReflectStatusByKey.get(key);
            }
            const state = ensureUnitStateShape(recipient.unit);
            const reflectStatus = (Array.isArray(state.statuses) ? state.statuses : []).find((status) => {
                const remaining = Number(status?.remainingTurns) || 0;
                if (remaining <= 0) return false;
                if (!Boolean(status?.metadata?.reflectNextIncomingSkill)) return false;
                return skillMatchesReflectRule({
                    statusMetadata: status?.metadata || {},
                    skillClasses: skill.classes || [],
                    skillIsHarmful,
                });
            });
            targetReflectStatusByKey.set(key, reflectStatus || null);
            return reflectStatus || null;
        };
        if (shouldReflectTargetsByPersonalStatus && personalReflectStatus?.id) {
            consumeStatus(actorState, personalReflectStatus.id);
        }
        if (shouldReflectTargetsByOwnerStatus && ownerReflectStatus?.id) {
            consumeStatus(actorState, ownerReflectStatus.id);
        }
        if (
            shouldReflectTargetsByMentalGuard &&
            mentalGuardReflectHolder?.state &&
            mentalGuardReflectHolder?.reflectStatusId
        ) {
            consumeStatus(mentalGuardReflectHolder.state, mentalGuardReflectHolder.reflectStatusId);
        }
        const randomScopeGroupPicks = new Map();
        const reflectedRecipientByOriginalKey = new Map();
        const wonderGuardDecisionByRecipientKey = new Map();
        const counteredRecipientKeys = new Set();
        const skillCanTriggerWonderGuard =
            effects.some((effect) => {
                const type =
                    typeof effect?.type === 'string' ? effect.type.trim().toLowerCase() : '';
                return ['damage', 'health_steal_damage', 'healthloss', 'healthcaploss'].includes(type);
            }) ||
            (skillIsHarmful && hasSkillClass(skill?.classes || [], 'strategic'));
        const shouldWonderGuardIgnoreRecipient = (recipient) => {
            if (
                !skillCanTriggerWonderGuard ||
                !recipient?.unit ||
                recipient.unit.alive === false ||
                recipient.username === actingUsername
            ) {
                return false;
            }
            const recipientKey = `${recipient.username}:${recipient.slot}`;
            if (wonderGuardDecisionByRecipientKey.has(recipientKey)) {
                return wonderGuardDecisionByRecipientKey.get(recipientKey);
            }
            const targetState = ensureUnitStateShape(recipient.unit);
            const guard = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
                (status) =>
                    status?.id === 'shedinja_wonder_guard' &&
                    (Number(status?.remainingTurns) || 0) > 0
            );
            if (!guard) {
                wonderGuardDecisionByRecipientKey.set(recipientKey, false);
                return false;
            }
            const metadata = guard.metadata || {};
            const usesRemaining = Math.max(0, Number(metadata.wonderGuardUsesRemaining) || 0);
            if (
                usesRemaining <= 0 ||
                metadata._wonderGuardLastActivationTurnMarker === turnMarker
            ) {
                wonderGuardDecisionByRecipientKey.set(recipientKey, false);
                return false;
            }
            guard.metadata = {
                ...metadata,
                wonderGuardUsesRemaining: usesRemaining - 1,
                _wonderGuardLastActivationTurnMarker: turnMarker,
                tooltipText: renderTooltipTemplate(
                    metadata.tooltipTextTemplate ||
                        'Wonder Guard can ignore {wonderGuardUsesRemaining} more eligible skill(s), at most once per turn.',
                    {
                        ...metadata,
                        wonderGuardUsesRemaining: usesRemaining - 1,
                    }
                ),
            };
            wonderGuardDecisionByRecipientKey.set(recipientKey, true);
            return true;
        };
        const reflectRecipients = (recipients) => resolveCastRecipients(recipients, {
            eligible: recipient => !shouldWonderGuardIgnoreRecipient(recipient),
            accepts: recipient => !counteredRecipientKeys.has(`${recipient?.username || ''}:${recipient?.slot ?? ''}`),
            redirect: recipient => {
                if (!recipient?.unit || recipient.unit.alive === false) return recipient;
                if (recipient.username === actingUsername) return recipient;
                if (shouldReflectTargetsByOwnerStatus) {
                    return { username: actingUsername, slot: actorSlot, unit: actorUnit };
                }
                const targetReflectStatus = getTargetReflectStatus(recipient);
                if (targetReflectStatus?.id) {
                    const targetState = ensureUnitStateShape(recipient.unit);
                    consumeStatus(targetState, targetReflectStatus.id);
                    const metadata = targetReflectStatus?.metadata || {};
                    if (Boolean(metadata?.reflectBackToCaster)) {
                        return { username: actingUsername, slot: actorSlot, unit: actorUnit };
                    }
                    const reflectToRandomCasterAlly =
                        Boolean(metadata?.reflectToRandomCasterAlly) ||
                        Boolean(metadata?.reflectToRandomEnemyTarget);
                    if (!reflectToRandomCasterAlly) {
                        return { username: actingUsername, slot: actorSlot, unit: actorUnit };
                    }
                    const alternatives = actorAllies.filter(
                        (entry) =>
                            entry?.unit &&
                            entry.unit.alive !== false &&
                            Number(entry.slot) !== Number(actorSlot)
                    );
                    return selectReflectedTarget(
                        alternatives, { username: actingUsername, slot: actorSlot, unit: actorUnit }, battleRandom
                    );
                }
                if (shouldReflectTargetsByMentalGuard) {
                    return { username: actingUsername, slot: actorSlot, unit: actorUnit };
                }
                if (!shouldReflectTargetsByPersonalStatus) return recipient;
                const personalReflectMetadata = personalReflectStatus?.metadata || {};
                if (Boolean(personalReflectMetadata?.reflectBackToCaster)) {
                    return { username: actingUsername, slot: actorSlot, unit: actorUnit };
                }
                const reflectToRandomCasterAlly =
                    Boolean(personalReflectMetadata?.reflectToRandomCasterAlly) ||
                    Boolean(personalReflectMetadata?.reflectToRandomEnemyTarget);
                if (!reflectToRandomCasterAlly) {
                    return recipient;
                }
                const originalKey = `${recipient.username}:${recipient.slot}`;
                const existingRedirect = reflectedRecipientByOriginalKey.get(originalKey);
                if (existingRedirect?.unit && existingRedirect.unit.alive !== false) {
                    return existingRedirect;
                }
                const alternatives = actorAllies.filter(
                    (entry) =>
                        entry?.unit &&
                        entry.unit.alive !== false &&
                        Number(entry.slot) !== Number(actorSlot)
                );
                const redirect = selectReflectedTarget(
                    alternatives, { username: actingUsername, slot: actorSlot, unit: actorUnit }, battleRandom
                );
                reflectedRecipientByOriginalKey.set(originalKey, redirect);
                return redirect;
            },
        });
        const resolveRecipients = (effect) => {
            const scope = effect?.scope;
            if (scope === 'self') {
                return filterHelpfulImmuneRecipients({
                    effect,
                    recipients: [{ username: actingUsername, slot: actorSlot, unit: actorUnit }],
                    actingUsername,
                });
            }
            if (scope === 'all-units') {
                return filterHelpfulImmuneRecipients({
                    effect,
                    recipients: [...actorAllies, ...opponentUnits].filter(
                        (recipient) => !shouldWonderGuardIgnoreRecipient(recipient)
                    ),
                    actingUsername,
                });
            }
            if (scope === 'all-allies') {
                return filterHelpfulImmuneRecipients({ effect, recipients: actorAllies, actingUsername });
            }
            if (scope === 'all-allies-except-target') {
                const primaryTarget = selectedTargets[0];
                return filterHelpfulImmuneRecipients({
                    effect,
                    recipients: actorAllies.filter((entry) => {
                        if (!primaryTarget?.unit) return true;
                        return !(entry?.username === primaryTarget.username && entry?.slot === primaryTarget.slot);
                    }),
                    actingUsername,
                });
            }
            if (scope === 'target') {
                return filterHelpfulImmuneRecipients({
                    effect,
                    recipients: reflectRecipients(selectedTargets),
                    actingUsername,
                });
            }
            if (scope === 'all-enemy') {
                return filterHelpfulImmuneRecipients({
                    effect,
                    recipients: reflectRecipients(opponentUnits),
                    actingUsername,
                });
            }
            if (scope === 'random-enemy') {
                if (!opponentUnits.length) return [];
                const randomGroupKey = effect?.metadata?.randomScopeGroupKey;
                if (randomGroupKey) {
                    const savedPick = randomScopeGroupPicks.get(randomGroupKey);
                    if (savedPick?.unit && savedPick.unit.alive !== false) {
                        return filterHelpfulImmuneRecipients({
                            effect,
                            recipients: reflectRecipients([savedPick]),
                            actingUsername,
                        });
                    }
                    const groupedPick = opponentUnits[Math.floor(battleRandom() * opponentUnits.length)];
                    if (groupedPick) {
                        randomScopeGroupPicks.set(randomGroupKey, groupedPick);
                        return filterHelpfulImmuneRecipients({
                            effect,
                            recipients: reflectRecipients([groupedPick]),
                            actingUsername,
                        });
                    }
                    return [];
                }
                const pick = opponentUnits[Math.floor(battleRandom() * opponentUnits.length)];
                return pick
                    ? filterHelpfulImmuneRecipients({
                          effect,
                          recipients: reflectRecipients([pick]),
                          actingUsername,
                      })
                    : [];
            }
            if (scope === 'random-other-enemy') {
                const selectedKeys = new Set(
                    selectedTargets
                        .filter((entry) => entry?.username && Number.isInteger(entry?.slot))
                        .map((entry) => `${entry.username}:${entry.slot}`)
                );
                const excludedRandomScopeGroupKeys = Array.isArray(effect?.metadata?.excludeRandomScopeGroupKeys)
                    ? effect.metadata.excludeRandomScopeGroupKeys.filter((entry) => typeof entry === 'string' && entry)
                    : [];
                const excludedRecipientKeys = new Set(selectedKeys);
                excludedRandomScopeGroupKeys.forEach((groupKey) => {
                    const picked = randomScopeGroupPicks.get(groupKey);
                    if (picked?.username && Number.isInteger(picked?.slot)) {
                        excludedRecipientKeys.add(`${picked.username}:${picked.slot}`);
                    }
                });
                const pool = opponentUnits.filter(
                    (entry) => !excludedRecipientKeys.has(`${entry.username}:${entry.slot}`)
                );
                if (!pool.length) return [];
                const randomGroupKey = effect?.metadata?.randomScopeGroupKey;
                if (randomGroupKey) {
                    const savedPick = randomScopeGroupPicks.get(randomGroupKey);
                    if (
                        savedPick?.unit &&
                        savedPick.unit.alive !== false &&
                        !excludedRecipientKeys.has(`${savedPick.username}:${savedPick.slot}`)
                    ) {
                        return filterHelpfulImmuneRecipients({
                            effect,
                            recipients: reflectRecipients([savedPick]),
                            actingUsername,
                        });
                    }
                    const groupedPick = pool[Math.floor(battleRandom() * pool.length)];
                    if (groupedPick) {
                        randomScopeGroupPicks.set(randomGroupKey, groupedPick);
                        return filterHelpfulImmuneRecipients({
                            effect,
                            recipients: reflectRecipients([groupedPick]),
                            actingUsername,
                        });
                    }
                    return [];
                }
                const pick = pool[Math.floor(battleRandom() * pool.length)];
                return pick
                    ? filterHelpfulImmuneRecipients({
                          effect,
                          recipients: reflectRecipients([pick]),
                          actingUsername,
                      })
                    : [];
            }
            // 'all-other-enemies' is the same thing as 'other-enemies': every enemy except the ones the
            // skill targeted (Flareon's Fire Blast splash, Gyarados's Hydro Pump, Mr. Mime's Dazzling
            // Gleam). It used to fall through to the targeted enemy instead.
            if (scope === 'other-enemies' || scope === 'all-other-enemies') {
                const selectedKeys = new Set(
                    selectedTargets
                        .filter((entry) => entry?.username && Number.isInteger(entry?.slot))
                        .map((entry) => `${entry.username}:${entry.slot}`)
                );
                return filterHelpfulImmuneRecipients({
                    effect,
                    recipients: reflectRecipients(
                        opponentUnits.filter((entry) => !selectedKeys.has(`${entry.username}:${entry.slot}`))
                    ),
                    actingUsername,
                });
            }
            return filterHelpfulImmuneRecipients({
                effect,
                recipients: reflectRecipients(selectedTargets),
                actingUsername,
            });
        };

        const pendingDamage = new Map();
        const evadedRecipients = new Set();
        const evadeDecisionByRecipient = new Map();
        let skillInterrupted = false;
        let guillotineHit = false;
        if (skillFailChancePercent > 0 && rollPercentSuccess(skillFailChancePercent)) {
            skillInterrupted = true;
            const failDamage = Math.max(0, skillFailDamageAmount || 15);
            if (failDamage > 0) {
                applyDamageToUnit(actorUnit, failDamage, {
                    match,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    targetUsername: actingUsername,
                    sourceSkillId: skill?.id || null,
                });
            }
        }
        const cancelEntireSkill = () => {
            skillInterrupted = true;
            pendingDamage.clear();
        };
        const seismicMark = actorState.statuses.find((status) => {
            if (status.id !== 'pinsir_seismic_toss_mark' || !(status.remainingTurns > 0)) return false;
            const source = match.board?.[status.sourceUsername]?.[status.sourceSlot];
            return source && source.alive !== false;
        });
        if (!skillInterrupted && !skillCannotBeCountered && !queued.isAutoCast && seismicMark) {
            cancelEntireSkill();
            actorState.statuses = actorState.statuses.filter((status) => status !== seismicMark);
            const source = {
                sourceUsername: seismicMark.sourceUsername,
                sourceSlot: seismicMark.sourceSlot,
                sourceSkillId: seismicMark.sourceSkillId,
            };
            applyDamageToUnit(actorUnit, 30, {
                ...source, match, targetUsername: actingUsername, targetSlot: actorSlot, damageDebugReason: 'counter',
            });
            applyStatus({
                ...source,
                targetState: actorState,
                targetUnit: actorUnit,
                statusId: `pinsir_seismic_toss_bonus_${seismicMark.sourceSlot}`,
                duration: 999,
                metadata: {
                    harmful: true,
                    infiniteDuration: true,
                    unremovable: true,
                    bypassTargetNonDamageIgnores: true,
                    pinsirGuillotineBonus: 15,
                    mergeNumericAddKeys: ['pinsirGuillotineBonus'],
                    tooltipTextTemplate: 'Guillotine has a {pinsirGuillotineBonus} percentage point higher hit chance against this character.',
                },
            });
            applyOnSkillCounteredOrIgnoredBonuses({
                match,
                actorState,
                ownerUsername: actingUsername,
                ownerSlot: actorSlot,
                sourceUsername: seismicMark.sourceUsername,
                sourceSlot: seismicMark.sourceSlot,
                sourceSkillId: skill.id || null,
            });
        }
        const ownerCounterStatus = (Array.isArray(actorState.statuses) ? actorState.statuses : []).find(
            (status) =>
                (Number(status?.remainingTurns) || 0) > 0 &&
                Boolean(status?.metadata?.counterOwnerNextNewDamagingSkill)
        );
        const isNewDamagingSkill =
            Boolean(skill?.id) &&
            getSkillUseCount(actorState, skill.id) === 1 &&
            effects.some(
                (effect) =>
                    ['damage', 'health_steal_damage'].includes(
                        typeof effect?.type === 'string' ? effect.type.trim().toLowerCase() : ''
                    ) && Math.max(0, Number(effect?.amount) || 0) > 0
            );
        if (!skillInterrupted && ownerCounterStatus && isNewDamagingSkill) {
            const counterSourceUsername = ownerCounterStatus?.sourceUsername || null;
            const counterSourceSlot = Number.isInteger(ownerCounterStatus?.sourceSlot)
                ? ownerCounterStatus.sourceSlot
                : null;
            const counterSourceUnit =
                counterSourceUsername && counterSourceSlot !== null
                    ? match.board?.[counterSourceUsername]?.[counterSourceSlot] || null
                    : null;
            if (counterSourceUnit && counterSourceUnit.alive !== false) {
                const intendedTarget = selectedTargets.find((entry) => entry?.unit) || {
                    unit: counterSourceUnit,
                    username: counterSourceUsername,
                    slot: counterSourceSlot,
                };
                const intendedTargetState = ensureUnitStateShape(intendedTarget.unit);
                const counteredDamage = effects.reduce((sum, effect) => {
                    const effectType =
                        typeof effect?.type === 'string' ? effect.type.trim().toLowerCase() : '';
                    if (!['damage', 'health_steal_damage'].includes(effectType)) return sum;
                    if (
                        effect?.condition &&
                        !doesEffectConditionMatch({
                            condition: effect.condition,
                            actorState,
                            targetState: intendedTargetState,
                            actorUnit,
                            actorUsername: actingUsername,
                            targetUnit: intendedTarget.unit,
                            targetUsername: intendedTarget.username,
                            match,
                        })
                    ) {
                        return sum;
                    }
                    return (
                        sum +
                        resolveEffectDamageAmount({
                            effect,
                            actorState,
                            actorUnit,
                            targetState: intendedTargetState,
                            targetUnit: intendedTarget.unit,
                            skillClasses: skill.classes || [],
                            match,
                            actorUsername: actingUsername,
                            actorSlot,
                            targetUsername: intendedTarget.username,
                        })
                    );
                }, 0);
                const multiplier = Math.max(
                    1,
                    Number(ownerCounterStatus?.metadata?.counterDamageMultiplier) || 1
                );
                cancelEntireSkill();
                actorState.statuses = actorState.statuses.filter(
                    (status) => status !== ownerCounterStatus
                );
                applyDamageToUnit(actorUnit, counteredDamage * multiplier, {
                    match,
                    sourceUsername: counterSourceUsername,
                    sourceSlot: counterSourceSlot,
                    targetUsername: actingUsername,
                    targetSlot: actorSlot,
                    sourceSkillId: ownerCounterStatus?.sourceSkillId || null,
                    skillClasses: ['Physical'],
                    damageDebugLabel: 'Counter',
                    damageDebugReason: 'countered new damaging skill',
                });
                applyOnSkillCounteredOrIgnoredBonuses({
                    match,
                    actorState,
                    ownerUsername: actingUsername,
                    ownerSlot: actorSlot,
                    sourceUsername: counterSourceUsername,
                    sourceSlot: counterSourceSlot,
                    sourceSkillId: skill.id || null,
                });
            }
        }
        const skillCannotBeEvaded =
            skillIsHarmful &&
            effects.length > 0 &&
            effects.every((effect) => !isHarmfulEffect(effect) || Boolean(effect?.metadata?.cannotBeEvaded));
        const didEvadeRecipient = (recipient) =>
            evadedRecipients.has(`${recipient?.username || ''}:${recipient?.slot ?? ''}`);
        const queueDamage = (recipient, amount, effect) => {
            if (!recipient?.unit || recipient.unit.alive === false) return;
            const numericAmount = Math.max(0, Number(amount) || 0);
            if (numericAmount <= 0) return;
            const fixedDamage = Boolean(effect?.metadata?.fixedDamage);
            const ignoreDamageReduction =
                Boolean(effect?.metadata?.ignoreDamageReduction) ||
                hasSkillSpecificStatusFlag(actorState, skill.id || null, 'ignoreDamageReductionForSkillIds');
            const ignoreDestructibleDefense = Boolean(effect?.metadata?.ignoreDestructibleDefense);
            const ignoreDamageImmunity = Boolean(effect?.metadata?.ignoreDamageImmunity);
            const ignoreAfflictionDamageImmunity = Boolean(effect?.metadata?.ignoreAfflictionDamageImmunity);
            const describedAsCritical = /critical(?:ly)?(?: hit| strike)?/i.test(
                `${skill?.skilldescription || ''} ${skill?.description || ''}`
            );
            const criticalHit =
                Boolean(effect?.metadata?.criticalHit) ||
                (
                    effect?.metadata?.criticalHit !== false &&
                    describedAsCritical &&
                    !Boolean(effect?.metadata?.afflictionDamage) &&
                    (
                        (Number.isFinite(Number(effect?.chance)) && Number(effect.chance) > 0) ||
                        (Boolean(effect?.condition) && Boolean(effect?.metadata?.ignoreDamageReduction))
                    )
                );
            const effectSkillClasses = Array.isArray(effect?.metadata?.skillClasses)
                ? effect.metadata.skillClasses
                      .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                      .filter(Boolean)
                : Array.isArray(skill?.classes)
                ? skill.classes
                      .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                      .filter(Boolean)
                : [];
            if (
                Boolean(effect?.metadata?.afflictionDamage) &&
                !effectSkillClasses.includes('affliction')
            ) {
                effectSkillClasses.push('affliction');
            }
            const bypassingDamage = hasSkillClass(effectSkillClasses, 'bypassing');
            const key = [
                recipient.username || '',
                Number.isInteger(recipient.slot) ? recipient.slot : '',
                fixedDamage ? 1 : 0,
                ignoreDamageReduction ? 1 : 0,
                ignoreDestructibleDefense ? 1 : 0,
                ignoreDamageImmunity || bypassingDamage ? 1 : 0,
                ignoreAfflictionDamageImmunity ? 1 : 0,
                criticalHit ? 1 : 0,
                effect?.type === 'health_steal_damage' || Boolean(effect?.metadata?.healthStealDamage) ? 1 : 0,
                effectSkillClasses.slice().sort().join(','),
                effect?.metadata?.onSuccessfulDamageApplyStatusToTarget?.statusId || '',
                effect?.metadata?.onSuccessfulDamageApplyStatusToOwner?.statusId || '',
                effect?.metadata?.onLandedDamageApplyStatusToOwner?.statusId || '',
                effect?.metadata?.onOwnerKillApplyStatusToSelf?.statusId || '',
            ].join('|');
            const existing = pendingDamage.get(key);
            if (existing) {
                existing.amount += numericAmount;
                return;
            }
            pendingDamage.set(key, {
                recipient,
                amount: numericAmount,
                sourceCharacterId: actingCharacterId,
                sourceBaseDamage: Math.max(0, Number(effect?.amount) || 0),
                fixedDamage,
                ignoreDamageReduction,
                ignoreDestructibleDefense,
                ignoreDamageImmunity: ignoreDamageImmunity || bypassingDamage,
                ignoreAfflictionDamageImmunity,
                criticalHit,
                afflictionDamage: Boolean(effect?.metadata?.afflictionDamage),
                skillClasses: effectSkillClasses,
                sourceSkillId: skill?.id || null,
                onSuccessfulDamageApplyStatusToTarget:
                    effect?.metadata?.onSuccessfulDamageApplyStatusToTarget || null,
                onSuccessfulDamageApplyStatusToOwner:
                    effect?.metadata?.onSuccessfulDamageApplyStatusToOwner || null,
                onLandedDamageApplyStatusToOwner:
                    effect?.metadata?.onLandedDamageApplyStatusToOwner || null,
                onKillApplyStatusToOwner:
                    effect?.metadata?.onOwnerKillApplyStatusToSelf || null,
                onSuccessfulDamageApplyStatusesToOwner: Array.isArray(
                    effect?.metadata?.onSuccessfulDamageApplyStatusesToOwner
                )
                    ? effect.metadata.onSuccessfulDamageApplyStatusesToOwner.filter((entry) => entry?.statusId)
                    : [],
                healthStealDamage:
                    effect?.type === 'health_steal_damage' ||
                    Boolean(effect?.metadata?.healthStealDamage),
            });
        };
        const shouldEvadeForRecipient = (recipient) => {
            if (!recipient?.unit || recipient.unit.alive === false) return false;
            const isEnemySkill = recipient.username !== actingUsername;
            if (!isEnemySkill) return false;
            if (hasStatusMetadataFlag(actorState, 'cannotBeEvadedSkills')) {
                return false;
            }
            const recipientKey = `${recipient.username}:${recipient.slot}`;
            if (evadeDecisionByRecipient.has(recipientKey)) {
                return Boolean(evadeDecisionByRecipient.get(recipientKey));
            }
            const targetState = ensureUnitStateShape(recipient.unit);
            const struggleBugEvasion = targetState.statuses.some((status) =>
                status.id === 'pinsir_struggle_bug_evasion' && status.remainingTurns > 0 &&
                status.metadata?.evadeChancePercent > 0);
            if (targetState._lastEvadeTurnMarker === turnMarker && !struggleBugEvasion) {
                evadeDecisionByRecipient.set(recipientKey, false);
                return false;
            }
            const evadeDisabledBySource = Array.isArray(targetState?.statuses)
                ? targetState.statuses.some((status) => {
                      const remaining = Number(status?.remainingTurns) || 0;
                      if (remaining <= 0) return false;
                      return (
                          status?.metadata?.cannotEvadeFromSourceCharacterId &&
                          status.metadata.cannotEvadeFromSourceCharacterId === actingCharacterId
                      );
                  })
                : false;
            if (evadeDisabledBySource) {
                evadeDecisionByRecipient.set(recipientKey, false);
                return false;
            }
            const evadeChance = getEvadeChanceAgainstSkill({
                targetState,
                skillClasses: skill.classes || [],
                isEnemySkill,
            }) + weatherEvasionBonusForActiveTypes(
                match,
                getActivePokemonTypes({
                    character: resolveEffectiveCharacter({
                        characters,
                        rosterIndex: recipient.unit.rosterIndex,
                        actorState: targetState,
                    }),
                    unit: recipient.unit,
                })
            );
            const evasionBlockedByWeather = weatherEvasionImmune(match, {
                moveType: weatherEffectiveMoveType(match, getPokemonMoveType(skill.classes || [])),
            });
            if (evasionBlockedByWeather || !rollPercentSuccess(evadeChance)) {
                evadeDecisionByRecipient.set(recipientKey, false);
                return false;
            }
            evadeDecisionByRecipient.set(recipientKey, true);
            evadedRecipients.add(`${recipient.username}:${recipient.slot}`);
            targetState._lastEvadeTurnMarker = turnMarker;
            applyOnEvadeBonuses({
                targetState,
                sourceUsername: actingUsername,
                sourceSlot: actorSlot,
                sourceSkillId: skill.id || null,
                skillClasses: skill.classes || [],
            });
            applyStatus({
                targetState,
                statusId: 'skill_evaded_notification',
                duration: 1,
                sourceSkillId: skill.id || null,
                sourceUsername: actingUsername,
                sourceSlot: actorSlot,
                metadata: {
                    evadedSkillName: skill?.name || 'a skill',
                    evadedSourceName: characters?.[actorUnit?.rosterIndex]?.name || 'Enemy',
                    tooltipText: 'This character evaded an enemy skill.',
                },
                fresh: true,
            });
            applyOnSkillEvadedBonuses({
                actorState: targetState,
                ownerUsername: recipient.username,
                ownerSlot: recipient.slot,
                sourceUsername: actingUsername,
                sourceSlot: actorSlot,
                sourceSkillId: skill.id || null,
            });
            return true;
        };
        const shouldCancelByEvade = (recipient) => {
            if (!recipient?.unit || recipient.unit.alive === false) return false;
            if (recipient.username === actingUsername) return false;
            if (!skillIsHarmful) return false;
            if (skillCannotBeEvaded) return false;
            return didEvadeRecipient(recipient) || shouldEvadeForRecipient(recipient);
        };
        const preflightRecipientsByTargetType = (() => {
            const targetType = String(skill?.target || '').trim().toLowerCase();
            if (targetType === 'single-enemy' || targetType === 'single-character') {
                return reflectRecipients(selectedTargets.filter((entry) => entry?.username !== actingUsername));
            }
            if (targetType === 'all-enemy' || targetType === 'other-enemies') {
                return reflectRecipients(opponentUnits);
            }
            return [];
        })();
        if (
            skillIsHarmful &&
            !skillCannotBeCountered &&
            maybeTriggerReactiveDefenses({
                match,
                turnMarker,
                actingUsername,
                recipient: { username: actingUsername, slot: actorSlot, unit: actorUnit },
                actorUnit,
                skillClasses: skill.classes || [],
                skillIsHarmful,
                sourceSkillId: skill.id || null,
                allowSelfTrapTrigger: true,
            })
        ) {
            cancelEntireSkill();
        }
        for (const recipient of preflightRecipientsByTargetType) {
            if (!recipient?.unit || recipient.unit.alive === false) continue;
            const targetState = ensureUnitStateShape(recipient.unit);
            if (
                doesTargetIgnoreSkillByClass({
                    targetState,
                    skillClasses: skill.classes || [],
                    isEnemySkill: recipient.username !== actingUsername,
                })
            ) {
                continue;
            }
            triggerOnEnemySkillTargetedBonuses({
                match,
                actingUsername,
                actorUnit,
                actorSlot,
                recipient,
                skill,
            });
            if (
                skillIsHarmful &&
                !skillCannotBeCountered &&
                maybeTriggerReactiveDefenses({
                    match,
                    turnMarker,
                    actingUsername,
                    recipient,
                    actorUnit,
                    skillClasses: skill.classes || [],
                    skillIsHarmful: skillHasHarmfulEffects(skill),
                    sourceSkillId: skill.id || null,
                })
            ) {
                counteredRecipientKeys.add(`${recipient.username}:${recipient.slot}`);
                continue;
            }
            if (!shouldCancelByEvade(recipient)) continue;
            continue;
        }

        const actorSilencedToNonDamage = hasStatusMetadataFlag(actorState, 'silenceNonDamageEffects');
        const chosenSkillClass = resolveSkillClassChoiceForCast({ skill, queued });
        const applySkillEffect = (effect, rawEffect) => {
            const effectType = effect.type;
            if (
                actorSilencedToNonDamage &&
                effectType !== 'damage' &&
                effectType !== 'health_steal_damage'
            ) return;
            const rollPerRecipient = Boolean(effect?.rollPerRecipient);
            const chance = resolveEffectChancePercent({ effect, actorState, actorUnit, match });
            if (!rollPerRecipient && Number.isFinite(chance) && chance >= 0 && chance < 100) {
                if (!rollPercentSuccess(chance)) return;
            }
            const activationChance = Number(effect?.activationChancePercent);
            if (!rollPerRecipient && Number.isFinite(activationChance) && !rollPercentSuccess(activationChance)) {
                return;
            }
            if (effectType === 'nincada_evolve') {
                const nincadaCharacter = (Array.isArray(characters) ? characters : []).find(
                    (character) =>
                        character?.id === 'nincada' ||
                        character?.characterId === 'nincada'
                );
                const battleForms = Array.isArray(nincadaCharacter?.battleForms)
                    ? nincadaCharacter.battleForms
                    : [];
                const ninjask = battleForms.find(
                    (form) => form?.id === 'ninjask' || form?.characterId === 'ninjask'
                );
                const shedinja = battleForms.find(
                    (form) => form?.id === 'shedinja' || form?.characterId === 'shedinja'
                );
                if (ninjask && Math.max(0, Number(actorUnit?.hp) || 0) >= 50) {
                    const actorBaseCharacter =
                        Number.isInteger(actorUnit?.rosterIndex) && Array.isArray(characters)
                            ? characters[actorUnit.rosterIndex]
                            : null;
                    const actorIsDitto =
                        normalizeBattleCharacterId(actorBaseCharacter) === 'ditto';
                    const evolvedFacePicture = actorIsDitto
                        ? resolveDittoTransformationFacePicture({
                              characterId: 'ninjask',
                              characterFacePicture: ninjask.facePicture,
                          })
                        : ninjask.facePicture;
                    applyStatus({
                        targetState: actorState,
                        targetUnit: actorUnit,
                        statusId: 'nincada_ninjask_evolution',
                        duration: 999,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            infiniteDuration: true,
                            unremovable: true,
                            effectiveCharacterId: 'ninjask',
                            facePictureOverride: evolvedFacePicture,
                            pokemonTypeOverride: Array.isArray(ninjask.pokemonTypes)
                                ? ninjask.pokemonTypes
                                : ['Bug', 'Flying'],
                            removeStatusIdsOnApply: ['nincada_evolution_tracker'],
                            statusIconUrl: ninjask.facePicture,
                            tooltipText: 'Nincada evolved into Ninjask.',
                        },
                        fresh: false,
                    });
                    applyCopiedCharacterStartStatuses({
                        targetUnit: actorUnit,
                        entries: ninjask.startStatuses,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                    });
                }
                if (shedinja) {
                    const alliedUnits = Array.isArray(match.board?.[actingUsername])
                        ? match.board[actingUsername]
                        : [];
                    const faintedAllyEntry = alliedUnits
                        .map((unit, slot) => ({ unit, slot }))
                        .find(
                            (entry) =>
                                entry.unit &&
                                entry.unit !== actorUnit &&
                                entry.unit.alive === false &&
                                !isUnitBanished(entry.unit)
                        );
                    if (faintedAllyEntry?.unit) {
                        const revivedUnit = faintedAllyEntry.unit;
                        const revivedState = ensureUnitStateShape(revivedUnit);
                        revivedState.statuses = [];
                        revivedState.cooldowns = {};
                        revivedState.skillUses = {};
                        revivedUnit.hpCap = 1;
                        revivedUnit.maxHp = 1;
                        reviveUnitToHp(revivedUnit, 1);
                        applyStatus({
                            targetState: revivedState,
                            targetUnit: revivedUnit,
                            statusId: 'nincada_shedinja_evolution',
                            duration: 999,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                infiniteDuration: true,
                                unremovable: true,
                                effectiveCharacterId: 'shedinja',
                                facePictureOverride: shedinja.facePicture,
                                pokemonTypeOverride: Array.isArray(shedinja.pokemonTypes)
                                    ? shedinja.pokemonTypes
                                    : ['Bug', 'Ghost'],
                                statusIconUrl: shedinja.facePicture,
                                tooltipText: 'A fainted ally evolved into Shedinja with 1 maximum HP.',
                            },
                            fresh: false,
                        });
                        applyCopiedCharacterStartStatuses({
                            targetUnit: revivedUnit,
                            entries: shedinja.startStatuses,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                        });
                    }
                }
                return;
            }
            if (effectType === 'nincada_rare_candy_evolve') {
                const nincadaCharacter = (Array.isArray(characters) ? characters : []).find(
                    (character) => normalizeBattleCharacterId(character) === 'nincada'
                );
                const ninjask = (Array.isArray(nincadaCharacter?.battleForms)
                    ? nincadaCharacter.battleForms
                    : []
                ).find((form) => normalizeBattleCharacterId(form) === 'ninjask');
                if (!ninjask) return;
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const effectiveTarget = resolveEffectiveCharacter({
                        characters,
                        rosterIndex: recipient.unit.rosterIndex,
                        actorState: targetState,
                    });
                    if (normalizeBattleCharacterId(effectiveTarget) !== 'nincada') return;
                    const baseTarget =
                        Number.isInteger(recipient.unit.rosterIndex) && Array.isArray(characters)
                            ? characters[recipient.unit.rosterIndex]
                            : null;
                    const targetIsDitto = normalizeBattleCharacterId(baseTarget) === 'ditto';
                    const evolvedFacePicture = targetIsDitto
                        ? resolveDittoTransformationFacePicture({
                              characterId: 'ninjask',
                              characterFacePicture: ninjask.facePicture,
                          })
                        : ninjask.facePicture;
                    applyStatus({
                        targetState,
                        targetUnit: recipient.unit,
                        statusId: 'nincada_ninjask_evolution',
                        duration: 999,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            infiniteDuration: true,
                            unremovable: true,
                            effectiveCharacterId: 'ninjask',
                            facePictureOverride: evolvedFacePicture,
                            pokemonTypeOverride: Array.isArray(ninjask.pokemonTypes)
                                ? ninjask.pokemonTypes
                                : ['Bug', 'Flying'],
                            removeStatusIdsOnApply: ['nincada_evolution_tracker'],
                            statusIconUrl: ninjask.facePicture,
                            tooltipText: targetIsDitto
                                ? 'Ditto evolved its copied Nincada form into Ninjask from Rare Candy.'
                                : 'Nincada evolved into Ninjask from Rare Candy.',
                            healOnApplyFlat: 10,
                        },
                        fresh: false,
                    });
                    applyCopiedCharacterStartStatuses({
                        targetUnit: recipient.unit,
                        entries: ninjask.startStatuses,
                        sourceUsername: recipient.username,
                        sourceSlot: recipient.slot,
                    });
                    applyStatus({
                        targetState,
                        targetUnit: recipient.unit,
                        statusId: 'nincada_ninjask_rare_candy_defense',
                        duration: 999,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            infiniteDuration: true,
                            unremovable: true,
                            destructibleDefensePoints: 25,
                            mergeNumericAddKeys: ['destructibleDefensePoints'],
                            statusIconUrl: skill.skillimage,
                            tooltipTextTemplate:
                                'This character has {destructibleDefensePoints} destructible defense from Rare Candy.',
                        },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'remove_source_control_statuses') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    Object.values(match.board || {}).forEach((team = []) => {
                        (Array.isArray(team) ? team : []).forEach((unit) => {
                            if (!unit) return;
                            const state = ensureUnitStateShape(unit);
                            state.statuses = (Array.isArray(state.statuses) ? state.statuses : []).filter((status) => {
                                if (status?.sourceUsername !== recipient.username || Number(status?.sourceSlot) !== Number(recipient.slot)) return true;
                                const metadata = status?.metadata || {};
                                const isControl = Boolean(
                                    metadata.cannotUseSkills || metadata.cannotUseHarmfulSkills ||
                                    metadata.cannotUseHelpfulSkills || metadata.cannotUseNonMentalSkills ||
                                    metadata.fullyBlind || metadata.harmfulBlind || metadata.paralyzeCooldowns ||
                                    metadata.taunt || (Array.isArray(metadata.cannotUseSkillClasses) && metadata.cannotUseSkillClasses.length)
                                );
                                const ongoingClass =
                                    typeof metadata.ongoingClass === 'string'
                                        ? metadata.ongoingClass.trim().toLowerCase()
                                        : '';
                                const isChanneled = ongoingClass === 'channeled';
                                return (!isControl && !isChanneled) || Boolean(metadata.unremovable);
                            });
                        });
                    });
                });
                return;
            }
            if (effectType === 'cyndaquil_flamethrower') {
                // 5 base, plus everything Cyndaquil's Warming-Up passive has stored.
                const warmingUp = (actorState?.statuses || []).find((status) => Boolean(status?.metadata?.cyndaquilWarmingUp));
                const warmUpBonus = Math.max(0, Number(
                    warmingUp?.metadata?.cyndaquilWarmUpBeforeCast ?? warmingUp?.metadata?.skillDamageBonuses?.['cyndaquil-warming-up']
                ) || 0);
                const flamethrowerDamage = 5 + warmUpBonus;
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    queueDamage(recipient, flamethrowerDamage, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), afflictionDamage: true },
                    });
                    if (targetState.statuses.some((status) => status?.id === 'cyndaquil_smokescreen' && (Number(status?.remainingTurns) || 0) > 0)) {
                        applyStatus({
                            targetState,
                            targetUnit: recipient.unit,
                            statusId: 'cyndaquil_flamethrower_afterburn',
                            duration: 1,
                            sourceSkillId: skill.id,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: { harmful: true, afflictionDamage: true, turnStartDamage: 5 },
                            fresh: false,
                        });
                    }
                });
                return;
            }
            if (effectType === 'cyndaquil_quilava_flame_wheel' || effectType === 'cyndaquil_typhlosion_flame_wheel') {
                const isTyphlosion = effectType === 'cyndaquil_typhlosion_flame_wheel';
                const primaryDamage = isTyphlosion ? 25 : 20;
                const splashDamage = isTyphlosion ? 10 : 5;
                const shieldAmount = isTyphlosion ? 15 : 10;
                const selected = resolveRecipients(effect);
                const selectedKeys = new Set(selected.map((entry) => `${entry.username}:${entry.slot}`));
                const recipients = [...selected, ...getAliveEnemyRecipients({ match, username: actingUsername }).filter(
                    (entry) => !selectedKeys.has(`${entry.username}:${entry.slot}`)
                )];
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const isPrimary = selectedKeys.has(`${recipient.username}:${recipient.slot}`);
                    const targetState = ensureUnitStateShape(recipient.unit);
                    queueDamage(recipient, isPrimary ? primaryDamage : splashDamage, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), afflictionDamage: true },
                    });
                    if (targetState.statuses.some((status) => status?.id === 'cyndaquil_smokescreen' && (Number(status?.remainingTurns) || 0) > 0)) {
                        applyStatus({
                            targetState,
                            targetUnit: recipient.unit,
                            statusId: 'cyndaquil_flamethrower_afterburn',
                            duration: 1,
                            sourceSkillId: skill.id,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: { harmful: true, afflictionDamage: true, turnStartDamage: 5 },
                            fresh: false,
                        });
                    }
                });
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'cyndaquil_flame_wheel_active',
                    duration: 1,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        harmful: false,
                        unremovable: true,
                        unpierceableDamageReductionFlat: shieldAmount,
                        cannotBeStunned: true,
                        allowDuplicateStatusInstances: true,
                        tooltipText: `This character has ${shieldAmount} unpierceable damage reduction and ignores stun effects.`,
                    },
                    fresh: false,
                });
                return;
            }
            if (effectType === 'marowak_bone_rush') {
                // Cast-time cost: Bone Club loses 5 damage reduction, separate from the
                // passive per-hit-taken decay handled in applyDamageToUnit.
                const boneClub = actorState.statuses.find(
                    (status) =>
                        status?.id === 'marowak_bone_club_active' && (Number(status?.remainingTurns) || 0) > 0
                );
                if (boneClub) {
                    const nextReduction = Math.max(
                        0,
                        (Math.max(0, Number(boneClub.metadata?.unpierceableDamageReductionFlat) || 0)) - 5
                    );
                    if (nextReduction <= 0) {
                        actorState.statuses = actorState.statuses.filter((entry) => entry !== boneClub);
                    } else {
                        boneClub.metadata = { ...(boneClub.metadata || {}), unpierceableDamageReductionFlat: nextReduction };
                    }
                }
                const stacksStatus = actorState.statuses.find((status) => status?.id === 'marowak_bone_club_stacks');
                const stacks = Math.max(0, Number(stacksStatus?.metadata?.marowakBoneClubStacks) || 0);
                const recipients = resolveRecipients(effect);
                // Draft interpretation: "casts an additional time" at 2 stacks re-runs the
                // whole 2-4 hit sequence a second, independent time (rather than just +1 hit).
                const castCount = stacks >= 2 ? 2 : 1;
                for (let cast = 0; cast < castCount; cast += 1) {
                    const hitCount = 2 + Math.floor(battleRandom() * 3); // 2, 3, or 4
                    for (let hitIndex = 0; hitIndex < hitCount; hitIndex += 1) {
                        const amount = hitIndex < 2 ? 10 : 5;
                        recipients.forEach((recipient) => {
                            queueDamage(recipient, amount, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                        });
                    }
                }
                return;
            }
            if (effectType === 'marowak_bonemerang') {
                const recipients = resolveRecipients(effect);
                const primaryRecipient = recipients[0] || null;
                if (primaryRecipient) {
                    queueDamage(primaryRecipient, 30, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                }
                // Requires Bone Club: temporarily remove it (and its current reduction)
                // from Marowak, restoring it at the start of Marowak's own next turn via
                // the existing turnStartApplyStatusToOwner + removeSelfAfterApply hooks.
                const boneClub = actorState.statuses.find(
                    (status) =>
                        status?.id === 'marowak_bone_club_active' && (Number(status?.remainingTurns) || 0) > 0
                );
                const savedReduction = Math.max(0, Number(boneClub?.metadata?.unpierceableDamageReductionFlat) || 0);
                if (boneClub) {
                    actorState.statuses = actorState.statuses.filter((entry) => entry !== boneClub);
                }
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'marowak_bonemerang_active',
                    duration: 1,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        harmful: false,
                        unremovable: true,
                        hidden: true,
                        tooltipText: 'Bone Club is on loan to Bonemerang and will return next turn.',
                        ...(savedReduction > 0
                            ? {
                                  turnStartApplyStatusToOwner: {
                                      statusId: 'marowak_bone_club_active',
                                      duration: 99,
                                      metadata: {
                                          infiniteDuration: true,
                                          unpierceableDamageReductionFlat: savedReduction,
                                          statusIconUrl: 'assets/images/PokemonArena/marowak/boneclub.png',
                                          tooltipTextTemplate:
                                              'Marowak has {unpierceableDamageReductionFlat} non-affliction damage reduction from Bone Club.',
                                      },
                                      removeSelfAfterApply: true,
                                  },
                              }
                            : {}),
                    },
                    fresh: false,
                });
                // 25 damage to a random enemy at the start of their next turn. If that
                // enemy is the same as the immediate target, they're fully stunned when
                // the delayed hit lands.
                const enemyRecipients = getAliveEnemyRecipients({ match, username: actingUsername });
                if (enemyRecipients.length > 0) {
                    const delayedRecipient = enemyRecipients[Math.floor(battleRandom() * enemyRecipients.length)];
                    const isSameTarget = Boolean(
                        primaryRecipient &&
                            delayedRecipient.username === primaryRecipient.username &&
                            delayedRecipient.slot === primaryRecipient.slot
                    );
                    applyStatus({
                        targetState: ensureUnitStateShape(delayedRecipient.unit),
                        targetUnit: delayedRecipient.unit,
                        statusId: 'marowak_bonemerang_delayed_hit',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            hidden: true,
                            // No skipFirstTurnStartTick here: unlike the generic
                            // apply_status effect path (which fires an immediate
                            // manual tick on cast and uses this flag to avoid a
                            // duplicate), this status is created via a custom
                            // effect handler with no such immediate tick, on the
                            // enemy's own unit. Its only opportunity to fire is
                            // the very next time *their* turn starts (duration 1),
                            // so skipping that first occurrence meant this delayed
                            // hit -- and the same-target stun riding on it --
                            // never landed at all.
                            turnStartDamage: 25,
                            ...(isSameTarget
                                ? {
                                      turnStartApplyStatusToTarget: {
                                          statusId: 'stunned',
                                          duration: 1,
                                          metadata: {
                                              harmful: true,
                                              cannotUseSkills: true,
                                              tooltipText: 'This character is stunned.',
                                          },
                                      },
                                  }
                                : {}),
                            tooltipText: "Bonemerang will deal 25 damage at the start of this character's next turn.",
                        },
                        fresh: false,
                    });
                }
                return;
            }
            if (effectType === 'pinsir_guillotine') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const key = `${recipient.username}:${recipient.slot}`;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        counteredRecipientKeys.has(key) ||
                        isUnitInvulnerableForSkill(recipient.unit, skill.classes || []) ||
                        doesTargetIgnoreSkillByClass({
                            targetState, skillClasses: skill.classes || [], isEnemySkill: recipient.username !== actingUsername,
                        }) ||
                        shouldCancelByEvade(recipient)
                    ) return;
                    const marks = targetState.statuses.filter((status) =>
                        status.sourceUsername === actingUsername && status.sourceSlot === actorSlot &&
                        (Number(status.remainingTurns) || 0) > 0);
                    const nextTurnMark = (id) => marks.some((status) => status.id === id && status.remainingTurns === 1);
                    const guaranteed = hasStatus(actorState, 'pinsir_struggle_bug_evasion') &&
                        nextTurnMark('pinsir_struggle_bug_guillotine_mark');
                    const viceGripBonus = nextTurnMark('pinsir_vice_grip_guillotine_mark') ? 25 : 0;
                    const seismicBonus = marks.find((status) => status.id === `pinsir_seismic_toss_bonus_${actorSlot}`)
                        ?.metadata?.pinsirGuillotineBonus || 0;
                    const chance = guaranteed ? 100 : Math.min(100, 30 + viceGripBonus + seismicBonus);
                    if (!rollPercentSuccess(chance)) return;
                    guillotineHit = true;
                    queueDamage(recipient, effect.amount, {
                        ...effect,
                        metadata: {
                            ignoreDamageReduction: true,
                            ignoreDestructibleDefense: true,
                            onLandedDamageApplyStatusToOwner: hasStatus(actorState, 'pinsir_mega_evolved') ? null : {
                                statusId: 'pinsir_mega_evolved',
                                duration: 999,
                                metadata: {
                                    infiniteDuration: true,
                                    unremovable: true,
                                    hidden: true,
                                    bypassTargetNonDamageIgnores: true,
                                    healOnApplyFlat: 25,
                                    unpierceableDamageReductionFlat: 10,
                                    skillReplacements: { 'pinsir-vice-grip': 'pinsir-struggle-bug' },
                                    tooltipText: 'Mega Pinsir: Vice Grip has permanently become Struggle Bug, and Pinsir has 10 unpierceable damage reduction.',
                                },
                            },
                        },
                    });
                });
                return;
            }
            if (effectType === 'tauros_horn_attack') {
                // "Destroys" the target's shield and damage reduction: strip any of
                // their active (non-unremovable) statuses that are currently granting
                // destructible defense or a flat/percent damage reduction, using the
                // same metadata keys those buffs are declared with everywhere else in
                // this file, then stun their Physical skills for 1 turn and hit them.
                const shieldOrReductionKeys = [
                    'destructibleDefensePoints',
                    'damageReductionFlat',
                    'damageReductionPercent',
                    'unpierceableDamageReductionFlat',
                    'unpierceableDamageReductionPercent',
                ];
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                        (status) => {
                            const remaining = Number(status?.remainingTurns) || 0;
                            if (remaining <= 0) return true;
                            const metadata = status?.metadata || {};
                            if (metadata.unremovable) return true;
                            return !shieldOrReductionKeys.some((key) => Number(metadata[key]) > 0);
                        }
                    );
                    applyStatus({
                        targetState,
                        targetUnit: recipient.unit,
                        statusId: 'tauros_horn_attack_physical_lock',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            cannotUseSkillClasses: ['physical'],
                            tooltipText: 'This character cannot use Physical skills.',
                        },
                        fresh: false,
                    });
                    queueDamage(recipient, 40, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                });
                // Take-Down: Tauros loses 15 health if Horn Attack is used while its
                // damage-reduction window is still active.
                const takeDownActive = actorState.statuses.some(
                    (status) => status?.id === 'tauros_take_down_active' && (Number(status?.remainingTurns) || 0) > 0
                );
                if (takeDownActive) {
                    applyDamageToUnit(actorUnit, 15, {
                        match,
                        sourceUsername: actingUsername,
                        sourceSkillId: skill.id,
                        targetUsername: actingUsername,
                        damageDebugReason: 'take-down horn attack recoil',
                        ignoreDamageReduction: true,
                        ignoreDestructibleDefense: true,
                    });
                }
                return;
            }
            if (effectType === 'tauros_earthquake') {
                // Deals this turn's burst immediately to everyone else on the
                // battlefield (both teams), then hands off to the
                // tauros_earthquake_channel turn-start hook below for the escalating
                // 20/30/40 hits on Tauros's next three turns. "Bypassing" is already
                // in this skill's classes, so queueDamage's bypassingDamage check
                // ignores invulnerability automatically.
                Object.keys(match.board || {}).forEach((boardUsername) => {
                    const boardUnits = Array.isArray(match.board[boardUsername]) ? match.board[boardUsername] : [];
                    boardUnits.forEach((boardUnit, boardSlot) => {
                        if (!boardUnit || boardUnit.alive === false) return;
                        if (boardUsername === actingUsername && boardSlot === actorSlot) return;
                        queueDamage(
                            { username: boardUsername, slot: boardSlot, unit: boardUnit },
                            10,
                            { ...effect, metadata: { ...(effect?.metadata || {}) } }
                        );
                    });
                });
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'tauros_earthquake_channel',
                    // One more than the three follow-up hits: the caster's own statuses lose a turn at the
                    // end of the casting turn, and with 3 the final 40-damage hit never came.
                    duration: 4,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        harmful: false,
                        hidden: true,
                        ongoingClass: 'channeled',
                        earthquakeTickAmount: 20,
                        tooltipText: 'Earthquake continues, striking everyone else again next turn.',
                    },
                    fresh: false,
                });
                return;
            }
            if (effectType === 'tauros_stampede') {
                // First wave lands now on whoever resolveRecipients (all-enemy) finds;
                // the second wave re-resolves the enemy team fresh at the start of
                // Tauros's next turn via the tauros_stampede_channel hook below, so a
                // revive or a new arrival is still caught.
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 20, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: 'stunned',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { harmful: true, cannotUseSkills: true, tooltipText: 'This character is stunned.' },
                        fresh: false,
                    });
                });
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'tauros_stampede_channel',
                    // Statuses on the caster lose a turn at the end of the turn they are cast, so it
                    // takes 2 for the second wave to still be there when Tauros's next turn starts.
                    duration: 2,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        harmful: false,
                        hidden: true,
                        tooltipText: 'Stampede will strike the enemy team once more next turn.',
                    },
                    fresh: false,
                });
                return;
            }
            if (effectType === 'darkrai_shadow_sneak') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const hasNightmare = (targetState.statuses || []).some(
                        (status) =>
                            status?.id === 'darkrai_nightmare_active' && (Number(status?.remainingTurns) || 0) > 0
                    );
                    const amount = hasNightmare ? 40 : 25;
                    queueDamage(recipient, amount, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                });
                return;
            }
            if (effectType === 'darkrai_dark_portal') {
                // Duration is snapshotted from the target's current Nightmare
                // remaining-turns at cast time; if Nightmare falls off early via its
                // own escalating chance, the tickStatusesForTurnEnd hook above cuts
                // this window short (and stuns Darkrai) rather than letting it run
                // past its now-stale snapshot.
                const recipients = resolveRecipients(effect);
                const recipient = recipients[0] || null;
                if (!recipient?.unit || recipient.unit.alive === false) return;
                const targetState = ensureUnitStateShape(recipient.unit);
                const nightmareStatus = targetState.statuses.find(
                    (status) =>
                        status?.id === 'darkrai_nightmare_active' && (Number(status?.remainingTurns) || 0) > 0
                );
                const portalDuration = Math.max(0, Number(nightmareStatus?.remainingTurns) || 0);
                if (portalDuration <= 0) return;
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'darkrai_dark_portal_active',
                    duration: portalDuration,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        harmful: false,
                        invulnerable: true,
                        darkraiDarkPortalTargetUsername: recipient.username,
                        darkraiDarkPortalTargetSlot: recipient.slot,
                        tooltipText: 'Darkrai ignores all damage while this target remains affected by Nightmare.',
                        onExpireEffects: [
                            {
                                type: 'apply_status',
                                statusId: 'stunned',
                                scope: 'target',
                                metadata: {
                                    harmful: true,
                                    cannotUseSkills: true,
                                    tooltipText: 'This character is stunned.',
                                },
                            },
                        ],
                    },
                    fresh: false,
                });
                return;
            }
            if (effectType === 'lance_cleave_damage') {
                // Hits the chosen target for the full amount and splashes every other
                // enemy for the lesser amount - Gyarados's Aqua Tail/Waterfall and
                // Dragonite's Draco Meteor all follow this exact shape.
                const primaryAmount = Math.max(0, Number(effect?.amount) || 0);
                const splashAmount = Math.max(0, Number(effect?.splashAmount) || 0);
                const recipients = resolveRecipients(effect);
                const primaryRecipient = recipients[0] || null;
                if (primaryRecipient && primaryAmount > 0) {
                    queueDamage(primaryRecipient, primaryAmount, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}) },
                    });
                }
                if (splashAmount > 0) {
                    getAliveEnemyRecipients({ match, username: actingUsername }).forEach((recipient) => {
                        if (
                            primaryRecipient &&
                            recipient.username === primaryRecipient.username &&
                            recipient.slot === primaryRecipient.slot
                        ) {
                            return;
                        }
                        queueDamage(recipient, splashAmount, {
                            ...effect,
                            metadata: { ...(effect?.metadata || {}) },
                        });
                    });
                }
                return;
            }
            if (effectType === 'lance_dragon_pulse_negative_status_bonus') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const hasNegativeStatus = (Array.isArray(targetState.statuses) ? targetState.statuses : []).some(
                        (status) => isStatusActiveForMetadata(status, recipient.unit) && Boolean(status?.metadata?.harmful)
                    );
                    const amount =
                        Math.max(0, Number(effect?.amount) || 0) +
                        (hasNegativeStatus ? Math.max(0, Number(effect?.bonusAmount) || 0) : 0);
                    queueDamage(recipient, amount, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), ignoreDamageReduction: true, ignoreDestructibleDefense: true },
                    });
                });
                return;
            }
            if (effectType === 'lance_remove_shield') {
                const amount = Math.max(0, Number(effect?.amount) || 0);
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    let remaining = amount;
                    (Array.isArray(targetState.statuses) ? targetState.statuses : []).forEach((status) => {
                        if (remaining <= 0) return;
                        const points = Math.max(0, Number(status?.metadata?.destructibleDefensePoints) || 0);
                        if (points <= 0) return;
                        const removed = Math.min(points, remaining);
                        status.metadata.destructibleDefensePoints = points - removed;
                        remaining -= removed;
                    });
                });
                return;
            }
            if (effectType === 'lance_rock_slide') {
                // Deals 15 to the enemy team now, then again at the start of
                // Aerodactyl's next turn, when everyone still targetable also gets
                // stunned - mirrors Tauros's STAMPEDE! two-wave pattern.
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 15, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                });
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'lance_rock_slide_channel',
                    // Like STAMPEDE!: 2, so the second wave is still there when Aerodactyl's next turn starts.
                    duration: 2,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        harmful: false,
                        hidden: true,
                        tooltipText: 'Rock Slide will strike the enemy team once more and stun them next turn.',
                    },
                    fresh: false,
                });
                return;
            }
            if (effectType === 'lance_aerial_ace') {
                const recipients = resolveRecipients(effect);
                const recipient = recipients[0] || null;
                if (!recipient?.unit || recipient.unit.alive === false) return;
                const targetState = ensureUnitStateShape(recipient.unit);
                const isStunned = Boolean(getStatusMetadataTotals(targetState).cannotUseSkills);
                const wouldBeExecutable = isStunned && Number(recipient.unit.hp) > 0 && Number(recipient.unit.hp) <= 15;
                queueDamage(recipient, wouldBeExecutable ? 99999 : 35, {
                    ...effect,
                    metadata: {
                        ...(effect?.metadata || {}),
                        ignoreDamageReduction: true,
                        ignoreDestructibleDefense: true,
                        ...(wouldBeExecutable ? { fixedDamage: true } : {}),
                    },
                });
                return;
            }
            if (effectType === 'lance_taunt') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: 'lance_taunt_locked',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            taunt: true,
                            cannotTargetAlliesOfUsername: actingUsername,
                            allowedTargetSlot: actorSlot,
                            tooltipText: 'This character can only target Aerodactyl.',
                        },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'lance_dragon_rush') {
                const recipients = resolveRecipients(effect);
                const recipient = recipients[0] || null;
                if (!recipient?.unit || recipient.unit.alive === false) return;
                queueDamage(recipient, 45, { ...effect, metadata: { ...(effect?.metadata || {}) } });
                if (Number(recipient.unit.hp) > 0 && Number(recipient.unit.hp) <= 25) {
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: 'stunned',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { harmful: true, cannotUseSkills: true, tooltipText: 'This character is stunned.' },
                        fresh: false,
                    });
                }
                return;
            }
            const markDrowzeeEvolutionFlag = (flagKey) => {
                const tracker = actorState.statuses.find((status) => status?.id === 'drowzee_evolution_tracker');
                if (!tracker) return;
                tracker.metadata = tracker.metadata || {};
                tracker.metadata[flagKey] = true;
                const alreadyEvolved = actorState.statuses.some(
                    (status) => status?.id === 'hypno_evolution' && (Number(status?.remainingTurns) || 0) > 0
                );
                if (alreadyEvolved || !tracker.metadata.usedNightmare || !tracker.metadata.usedDreamEater) return;
                applyStatus({
                    targetState: actorState,
                    targetUnit: actorUnit,
                    statusId: 'hypno_evolution',
                    duration: 999,
                    sourceSkillId: skill.id,
                    sourceUsername: actingUsername,
                    sourceSlot: actorSlot,
                    metadata: {
                        infiniteDuration: true,
                        unremovable: true,
                        facePictureOverride: 'assets/images/PokemonArena/Drowzee/hypnofp.webp',
                        skillReplacements: {
                            'drowzee-hypnosis': 'hypno-hypnosis',
                            'drowzee-nightmare': 'hypno-nightmare',
                            'drowzee-dream-eater': 'hypno-dream-eater',
                            'drowzee-disable': 'hypno-disable',
                        },
                        tooltipText: 'Drowzee has evolved into Hypno from using Nightmare and Dream Eater. Its skills are improved.',
                        healOnApplyFlat: 10,
                    },
                    fresh: false,
                });
            };
            if (effectType === 'drowzee_nightmare' || effectType === 'hypno_nightmare') {
                markDrowzeeEvolutionFlag('usedNightmare');
                const isHypno = effectType === 'hypno_nightmare';
                const tickDamage = isHypno ? 30 : 10;
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const hypnosisStatus = targetState.statuses.find(
                        (status) => status?.id === 'drowzee_hypnosis_active' && (Number(status?.remainingTurns) || 0) > 0
                    );
                    if (!hypnosisStatus) return;
                    hypnosisStatus.remainingTurns = Math.max(0, Number(hypnosisStatus.remainingTurns) || 0) + 1;
                    applyStatus({
                        targetState,
                        targetUnit: recipient.unit,
                        statusId: 'drowzee_nightmare_dot',
                        duration: 2,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            turnEndDamage: tickDamage,
                            afflictionDamage: true,
                            onSuccessfulTurnEndDamageDrainRandomChakraFromSelf: 1,
                            tooltipTextTemplate:
                                'Nightmare: This character takes {turnEndDamage} affliction damage and loses 1 random energy each turn.',
                        },
                        fresh: false,
                    });
                    // Applied via a custom effect handler rather than the generic
                    // apply_status effect path, so it doesn't get that path's
                    // automatic immediate tick on cast -- without this, "deals
                    // damage each turn" only ever fired on the target's own next
                    // 2 turns and never on the turn Nightmare was actually cast.
                    const immediateDealt = applyDamageToUnit(recipient.unit, tickDamage, {
                        match,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        targetUsername: recipient.username,
                        targetSlot: recipient.slot,
                        afflictionDamage: true,
                        damageDebugReason: 'nightmare damage over time on cast',
                    });
                    if (immediateDealt > 0) {
                        moveRandomChakra({ match, fromUsername: recipient.username, count: 1 });
                        // Mirrors the generic apply_status effect path: without this,
                        // the very next natural turn-end tick would double up with
                        // the immediate one just dealt above, for 3 total hits
                        // across Nightmare's 2-turn duration instead of 2.
                        const createdStatus = (targetState.statuses || []).find(
                            (entry) => entry?.id === 'drowzee_nightmare_dot'
                        );
                        if (createdStatus) {
                            createdStatus.metadata = {
                                ...(createdStatus.metadata || {}),
                                _skipNextTurnEndDamageAfterCast: true,
                            };
                        }
                    }
                });
                return;
            }
            if (effectType === 'drowzee_dream_eater' || effectType === 'hypno_dream_eater') {
                markDrowzeeEvolutionFlag('usedDreamEater');
                const isHypno = effectType === 'hypno_dream_eater';
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 30, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), afflictionDamage: true },
                    });
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const hypnosisStatus = targetState.statuses.find(
                        (status) => status?.id === 'drowzee_hypnosis_active' && (Number(status?.remainingTurns) || 0) > 0
                    );
                    if (isHypno || hypnosisStatus) {
                        moveRandomChakra({
                            match,
                            fromUsername: recipient.username,
                            toUsername: actingUsername,
                            count: 1,
                        });
                    }
                });
                return;
            }
            if (effectType === 'drowzee_disable' || effectType === 'hypno_disable') {
                const isHypno = effectType === 'hypno_disable';
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    queueDamage(recipient, 10, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), afflictionDamage: true },
                    });
                    const disabledSkillId = targetState.snapshots?._lastUsedSkillIdPersistent || '';
                    if (!disabledSkillId) return;
                    applyStatus({
                        targetState,
                        targetUnit: recipient.unit,
                        statusId: 'drowzee_disable_active',
                        duration: isHypno ? 3 : 2,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            cannotUseSkillIds: [disabledSkillId],
                            tooltipText: 'This character\'s most recently used skill is disabled by Disable.',
                        },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'chikorita_razor_leaf') {
                const classes = ['physical', 'special', 'affliction'];
                const tracker = actorState.statuses.find((status) => status?.id === 'chikorita_sweet_scent_tracker');
                const activeClass = classes[Math.max(0, Number(tracker?.metadata?.sweetScentClassIndex) || 0) % classes.length];
                const selected = resolveRecipients(effect);
                const selectedKeys = new Set(selected.map((entry) => `${entry.username}:${entry.slot}`));
                const recipients = [...selected, ...getAliveEnemyRecipients({ match, username: actingUsername }).filter(
                    (entry) => !selectedKeys.has(`${entry.username}:${entry.slot}`)
                )];
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const isPrimary = selectedKeys.has(`${recipient.username}:${recipient.slot}`);
                    queueDamage(recipient, isPrimary ? 20 : 15, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), ignoreDamageReduction: isPrimary },
                    });
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: `chikorita_razor_leaf_debuff_${actingUsername}_${actorSlot}_${battleNow()}_${recipient.slot}`,
                        duration: 999,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            infiniteDuration: true,
                            allowDuplicateStatusInstances: true,
                            damageDebuffBySkillClass: { [activeClass]: isPrimary ? 10 : 5 },
                        },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'chikorita_solar_beam') {
                const classes = ['physical', 'special', 'affliction'];
                const tracker = actorState.statuses.find((status) => status?.id === 'chikorita_sweet_scent_tracker');
                const stacks = Math.max(0, Number(tracker?.metadata?.solarBeamStacks) || 0);
                const activeClass = classes[Math.max(0, Number(tracker?.metadata?.sweetScentClassIndex) || 0) % classes.length];
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 35 + stacks * 5, effect);
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: 'chikorita_solar_beam_stun',
                        duration: 3,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { harmful: true, cannotUseSkillClasses: [activeClass] },
                        fresh: false,
                    });
                });
                if (tracker?.metadata) tracker.metadata.solarBeamStacks = 0;
                return;
            }
            if (effectType === 'totodile_water_gun') {
                const tracker = actorState.statuses.find((status) => status?.id === 'totodile_water_rings_tracker');
                if (tracker?.metadata) {
                    tracker.metadata.waterRings = Math.max(0, Number(tracker.metadata.waterRings) || 0) + 1;
                }
                // Damage still hits the whole enemy team (effect.scope: 'all-enemy'), but the
                // skill-delay only applies to the specifically clicked target (selectedTargets),
                // not every recipient of the damage.
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 15, effect);
                });
                const primaryRecipient = selectedTargets.find(
                    (entry) => entry?.unit && entry.unit.alive !== false
                );
                if (primaryRecipient) {
                    const targetState = ensureUnitStateShape(primaryRecipient.unit);
                    const scaryFace = targetState.statuses.some(
                        (status) => status?.id === 'totodile_scary_face' && (Number(status?.remainingTurns) || 0) > 0
                    );
                    const delay = scaryFace ? 2 : 1;
                    const character = Number.isInteger(primaryRecipient.unit.rosterIndex)
                        ? characters?.[primaryRecipient.unit.rosterIndex]
                        : null;
                    (Array.isArray(character?.skills) ? character.skills : []).forEach((targetSkill) => {
                        if (!targetSkill?.id || !skillHasHarmfulEffects(targetSkill)) return;
                        targetState.cooldowns[targetSkill.id] = Math.max(0, Number(targetState.cooldowns[targetSkill.id]) || 0) + delay;
                    });
                }
                return;
            }
            if (effectType === 'totodile_aqua_tail') {
                const tracker = actorState.statuses.find((status) => status?.id === 'totodile_water_rings_tracker');
                const rings = Math.max(0, Number(tracker?.metadata?.waterRings) || 0);
                const penalty = Math.max(0, Number(tracker?.metadata?.aquaTailPermanentPenalty) || 0);
                const empowered = Boolean(tracker?.metadata?.aquaTailEmpowered);
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, Math.max(0, 45 + (empowered ? 10 : 0) - penalty), {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), ignoreDamageReduction: true },
                    });
                    if (rings > 0) {
                        applyStatus({
                            targetState: ensureUnitStateShape(recipient.unit),
                            targetUnit: recipient.unit,
                            statusId: 'totodile_aqua_tail_stun',
                            duration: rings,
                            sourceSkillId: skill.id,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: { harmful: true, cannotUseSkills: true },
                            fresh: false,
                        });
                    }
                });
                if (tracker?.metadata) {
                    tracker.metadata.waterRings = 0;
                    if (empowered) {
                        tracker.metadata.aquaTailEmpowered = false;
                        tracker.metadata.aquaTailPermanentPenalty = penalty + 5;
                    }
                }
                return;
            }
            if (effectType === 'totodile_superpower') {
                const tracker = actorState.statuses.find((status) => status?.id === 'totodile_water_rings_tracker');
                if (tracker?.metadata) tracker.metadata.aquaTailEmpowered = true;
                return;
            }
            if (effectType === 'accelerate_perish') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    advanceJigglypuffPerishSong({
                        match,
                        targetState: ensureUnitStateShape(recipient.unit),
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                    });
                });
                return;
            }
            if (effectType === 'poison_sting_burst') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const poison = targetState.statuses.find(
                        (entry) => entry?.id === 'beedrill_poison_sting' && (Number(entry?.remainingTurns) || 0) > 0
                    );
                    if (!poison) return;
                    const stacks = Math.max(1, Number(poison?.metadata?.poisonStingStacks) || 1);
                    queueDamage(
                        recipient,
                        Math.max(0, Number(effect?.baseAmount) || 0) +
                            stacks * Math.max(0, Number(effect?.amountPerStack) || 0),
                        { ...effect, metadata: { ...(effect?.metadata || {}), afflictionDamage: true } }
                    );
                });
                return;
            }
            if (effectType === 'gain_heat') {
                const heatStatus = actorState.statuses.find((entry) => entry?.id === 'moltres_heat');
                if (heatStatus?.metadata) {
                    const weatherBonus = Math.max(
                        0,
                        weatherStatusFieldBonus(match, {
                            effect,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                        })
                    );
                    heatStatus.metadata.heat = Math.min(
                        3,
                        Math.max(0, Number(heatStatus.metadata.heat) || 0) +
                            Math.max(0, Number(effect?.amount) || 0) +
                            weatherBonus
                    );
                }
                return;
            }
            if (effectType === 'moltres_overheat') {
                const heatStatus = actorState.statuses.find((entry) => entry?.id === 'moltres_heat');
                const heat = Math.max(0, Math.min(3, Number(heatStatus?.metadata?.heat) || 0));
                const penalty = Math.max(0, Number(heatStatus?.metadata?.overheatPenalty) || 0);
                const perHeat = Math.max(0, 15 - penalty);
                resolveRecipients(effect).forEach((recipient) =>
                    queueDamage(recipient, heat * perHeat, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), afflictionDamage: true },
                    })
                );
                if (heatStatus?.metadata) {
                    heatStatus.metadata.heat = 0;
                    heatStatus.metadata.overheatPenalty = penalty + 5;
                    const overheatUses = Math.max(0, Number(heatStatus.metadata.overheatUses) || 0) + 1;
                    heatStatus.metadata.overheatUses = overheatUses;
                    heatStatus.metadata.skillCostOverridesBySkillId = {
                        ...(heatStatus.metadata.skillCostOverridesBySkillId || {}),
                        'moltres-overheat': {
                            energy: overheatUses >= 2 ? ['Bloodline'] : ['Bloodline', 'Bloodline'],
                        },
                    };
                }
                return;
            }
            if (effectType === 'set_weather') {
                const weatherConfig = effect?.weather && typeof effect.weather === 'object' ? effect.weather : null;
                if (weatherConfig && weatherConfig.key) {
                    setWeather(match, {
                        ...weatherConfig,
                        sourcePlayer: actingUsername,
                        sourceSlot: actorSlot,
                        sourceSkillId: skill.id,
                        excludeSkillId: weatherConfig.excludeSkillId || skill.id,
                    });
                }
                return;
            }
            if (effectType === 'clear_weather') {
                clearWeather(match);
                return;
            }
            if (effectType === 'articuno_blizzard') {
                // Was directly force-incrementing every harmful skill's cooldown by 1,
                // which locks the target out of casting ANY harmful skill that turn --
                // not what "delays their harmful skills by 1 turn" describes, and
                // inconsistent with Sheer Cold's own version of this exact effect just
                // below, which correctly applies the articuno_blizzard status
                // (paralyzeCooldowns: true). That status only pauses the recovery of
                // cooldowns the target actually starts this turn -- i.e. a skill they
                // cast is delayed in coming back off cooldown -- rather than blocking
                // them from casting anything at all. Match that behavior here instead.
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 15, effect);
                    const targetState = ensureUnitStateShape(recipient.unit);
                    applyStatus({
                        targetState,
                        statusId: 'articuno_blizzard',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { harmful: true, paralyzeCooldowns: true },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'articuno_sheer_cold') {
                const tracker = actorState.statuses.find((entry) => entry?.id === 'articuno_sheer_cold_tracker');
                const bonus = Math.max(0, Number(tracker?.metadata?.bonusDamage) || 0);
                const stunIsCertain = isChanceCertainDuringWeather(match, {
                    chanceCertainDuringWeatherKey: 'snowstorm',
                });
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    queueDamage(recipient, 30 + bonus, {
                        ...effect,
                        metadata: { ...(effect?.metadata || {}), afflictionDamage: true },
                    });
                    const targetState = ensureUnitStateShape(recipient.unit);
                    applyStatus({
                        targetState,
                        statusId: 'articuno_blizzard',
                        duration: 1,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { harmful: true, paralyzeCooldowns: true },
                        fresh: false,
                    });
                    if (stunIsCertain || rollPercentSuccess(50)) {
                        applyStatus({
                            targetState,
                            statusId: 'articuno_ice_beam_stun',
                            duration: 1,
                            sourceSkillId: skill.id,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: { harmful: true, cannotUseNonMentalSkills: true },
                            fresh: false,
                        });
                    }
                });
                if (tracker?.metadata) tracker.metadata.bonusDamage = bonus + 5;
                setWeather(match, {
                    key: 'snowstorm',
                    name: 'Snowstorm',
                    description: 'Ice and Water Pokemon take no damage; everyone else takes 3 each turn. Water skills become Ice-typed and deal piercing damage. Ice skills deal +5 damage (Blizzard excluded) and cannot be evaded. Fire skills deal -5 damage. Grass and Bug skills cost 1 more Random energy.',
                    rounds: 4,
                    blockRefreshIfActive: true,
                    sourcePlayer: actingUsername,
                    sourceSlot: actorSlot,
                    sourceSkillId: skill.id,
                    excludeSkillId: 'articuno-blizzard',
                    damageTypeModifiers: { Ice: 5, Fire: -5 },
                    costTypeModifiers: { Grass: 1, Bug: 1 },
                    evasionImmuneTypes: ['Ice'],
                    periodicNonTypeDamage: { immuneTypes: ['Ice', 'Water'], amount: 3 },
                    transformMoveType: { Water: 'Ice' },
                });
                return;
            }
            if (effectType === 'zapdos_thunderbolt') {
                const active = actorState.statuses.find(
                    (entry) => entry?.id === 'zapdos_thunderbolt_active' && (Number(entry?.remainingTurns) || 0) > 0
                );
                if (active) {
                    actorState.statuses = actorState.statuses.filter((entry) => entry !== active);
                    getAliveEnemyRecipients({ match, username: actingUsername }).forEach((recipient) => {
                        queueDamage(recipient, 15, {
                            ...effect,
                            metadata: { ignoreDamageReduction: true, ignoreDestructibleDefense: true },
                        });
                        applyStatus({
                            targetState: ensureUnitStateShape(recipient.unit),
                            statusId: 'zapdos_thunderbolt_paralysis',
                            duration: 1,
                            sourceSkillId: skill.id,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: { harmful: true, paralyzeCooldowns: true },
                            fresh: false,
                        });
                    });
                    if (
                        match.weather &&
                        match.weather.key === 'thunderstorm' &&
                        match.weather.sourcePlayer === actingUsername
                    ) {
                        clearWeather(match);
                    }
                } else {
                    applyStatus({
                        targetState: actorState,
                        statusId: 'zapdos_thunderbolt_active',
                        duration: 3,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { teamTrapEnemyHarmfulDamage: 5, thunderboltTrigger: true },
                        fresh: false,
                    });
                    setWeather(match, {
                        key: 'thunderstorm',
                        name: 'Thunderstorm',
                        description: "Electric skills deal +5 damage (Thunderstorm's own damage excluded). Each turn, 10 piercing damage strikes one random non-Electric, non-Ground Pokemon from either team and paralyzes its cooldowns for 1 turn.",
                        rounds: 4,
                        sourcePlayer: actingUsername,
                        sourceSlot: actorSlot,
                        sourceSkillId: skill.id,
                        excludeSkillId: skill.id,
                        damageTypeModifiers: { Electric: 5 },
                        periodicRandomTargetDamage: {
                            amount: 10,
                            immuneTypes: ['Electric', 'Ground'],
                            piercing: true,
                            paralyzeCooldowns: true,
                        },
                    });
                }
                return;
            }
            if (effectType === 'zapdos_zap_cannon_cast') {
                const chargeReady = zapdosChargeReadyForInstantZapCannon;
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (chargeReady) {
                        queueDamage(recipient, 30, {
                            ...effect,
                            metadata: { ignoreDamageReduction: true, ignoreDestructibleDefense: true },
                        });
                        if (recipient.unit.alive !== false) {
                            applyStatus({
                                targetState,
                                statusId: 'zapdos_zap_cannon_expire_stun',
                                duration: 1,
                                sourceSkillId: skill.id,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                metadata: { harmful: true, cannotUseSkills: true },
                                fresh: false,
                            });
                        }
                    } else {
                        applyStatus({
                            targetState,
                            statusId: 'zapdos_zap_cannon',
                            duration: 3,
                            sourceSkillId: skill.id,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                harmful: true,
                                zapCannonBonus: 0,
                                onExpireDamage: 30,
                                onExpirePiercing: true,
                                onExpireStun: 1,
                                endIfSourceDies: true,
                            },
                            fresh: false,
                        });
                    }
                });
                return;
            }
            if (effectType === 'primeape_rock_smash') {
                const barrierPoints = (Array.isArray(actorState?.statuses) ? actorState.statuses : [])
                    .reduce(
                        (sum, status) =>
                            sum + Math.max(0, Number(status?.metadata?.barrierPoints) || 0),
                        0
                    );
                if (barrierPoints > 0) {
                    const barrierResult = consumeOutgoingBarrierOnSource({
                        match,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        amount: barrierPoints,
                    });
                    if (Math.max(0, Number(barrierResult?.consumed) || 0) > 0) {
                        applyStatus({
                            targetState: actorState,
                            targetUnit: actorUnit,
                            statusId: 'primeape_rock_smash_rage_fist_bonus',
                            duration: 1,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                skillDamageBonuses: { 'primeape-rage-fist': 10 },
                                turnDurationAnchor: 'source_turn',
                                statusIconUrl: 'assets/images/PokemonArena/Primeape/Rock-Smash.jpg',
                                tooltipText: 'Primeape\'s next-turn Rage Fist deals 10 additional damage.',
                            },
                            fresh: false,
                        });
                    }
                }
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    destroyAllDestructibleDefenseOnUnit(recipient.unit);
                });
                return;
            }
            if (effectType === 'primeape_knock_off') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        }) ||
                        hasStatusMetadataFlag(targetState, 'ignoreHarmfulNonDamageEffects')
                    ) {
                        return;
                    }
                    let removedHelpfulEffects = 0;
                    targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : [])
                        .filter((status) => {
                            if (!status || (Number(status?.remainingTurns) || 0) <= 0) return true;
                            const statusMetadata = status.metadata || {};
                            if (Boolean(statusMetadata.harmful)) return true;
                            if (
                                Boolean(statusMetadata.unremovable) ||
                                Boolean(statusMetadata.infiniteDuration) ||
                                Boolean(statusMetadata.passive)
                            ) {
                                return true;
                            }
                            removedHelpfulEffects += 1;
                            return false;
                        });
                    applyStatus({
                        targetState,
                        targetUnit: recipient.unit,
                        statusId: 'primeape_knock_off_shield_block',
                        duration: 2,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            preventDestructibleDefenseGain: true,
                            statusIconUrl: 'assets/images/PokemonArena/Primeape/Knock-Off.jpg',
                            tooltipText: 'This character cannot gain Shield.',
                        },
                        fresh: false,
                    });
                    if (removedHelpfulEffects > 0) {
                        applyStatus({
                            targetState,
                            targetUnit: recipient.unit,
                            statusId: 'primeape_knock_off_exposure',
                            duration: 2,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                harmful: true,
                                bonusDamageFromSourceCharacterId: 'primeape',
                                bonusDamageAppliesToSkillIds: [
                                    'primeape-rock-smash',
                                    'primeape-close-combat',
                                ],
                                bonusDamageFromSourceSkillsFlat: 10,
                                statusIconUrl: 'assets/images/PokemonArena/Primeape/Knock-Off.jpg',
                                tooltipText: 'Primeape\'s Rock Smash and Close Combat deal 10 additional damage to this character.',
                            },
                            fresh: false,
                        });
                    }
                    refreshDerivedStatusTooltips(targetState);
                });
                return;
            }
            if (effectType === 'grant_barrier' || effectType === 'grant_shield') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const isBarrier = effectType === 'grant_barrier';
                    const actorHasDestructibleDefense = (
                        Array.isArray(actorState?.statuses) ? actorState.statuses : []
                    ).some(
                        (status) =>
                            isStatusActiveForMetadata(status, actorUnit) &&
                            Math.max(
                                0,
                                Number(status?.metadata?.destructibleDefensePoints) || 0
                            ) > 0
                    );
                    const grantedAmount =
                        Math.max(0, Number(effect?.amount) || 0) +
                        (actorHasDestructibleDefense
                            ? Math.max(
                                  0,
                                  Number(
                                      effect?.metadata
                                          ?.bonusAmountIfActorHasDestructibleDefense
                                  ) || 0
                              )
                            : 0);
                    applyStatus({
                        targetState: ensureUnitStateShape(recipient.unit),
                        targetUnit: recipient.unit,
                        statusId: effect?.statusId,
                        duration: 999,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            ...(effect?.metadata || {}),
                            infiniteDuration: true,
                            harmful: isBarrier,
                            ...(isBarrier
                                ? {
                                      barrierPoints: grantedAmount,
                                      randomCostIncrease: 1,
                                      mergeNumericAddKeys: ['barrierPoints'],
                                  }
                                : {
                                      destructibleDefensePoints: grantedAmount,
                                      ...(!Boolean(effect?.metadata?.omitRandomCostReduction)
                                          ? { randomCostReduction: 1 }
                                          : {}),
                                      mergeNumericAddKeys: ['destructibleDefensePoints'],
                                  }),
                        },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'mew_life_dew') {
                const recipients = [
                    ...resolveRecipients(effect),
                    ...(Boolean(effect?.includeSelf)
                        ? [{ username: actingUsername, slot: actorSlot, unit: actorUnit }]
                        : []),
                ];
                const unique = new Map(recipients.map((entry) => [`${entry.username}:${entry.slot}`, entry]));
                unique.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const state = ensureUnitStateShape(recipient.unit);
                    const pink = state.statuses.find(
                        (entry) => entry?.id === 'mew_pink_bubble' && (Number(entry?.remainingTurns) || 0) > 0
                    );
                    const shield = Math.max(0, Number(pink?.metadata?.destructibleDefensePoints) || 0);
                    if (pink) state.statuses = state.statuses.filter((entry) => entry !== pink);
                    recipient.unit.maxHp = Math.max(DEFAULT_HP, Number(recipient.unit.maxHp) || DEFAULT_HP) + shield;
                    applyHealToUnit(recipient.unit, Math.floor(recipient.unit.maxHp * 0.25));
                });
                return;
            }
            if (effectType === 'steal_helpful_status') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const picked = targetState.statuses.find(
                        (entry) =>
                            (Number(entry?.remainingTurns) || 0) > 0 &&
                            !Boolean(entry?.metadata?.harmful) &&
                            !Boolean(entry?.metadata?.unremovable) &&
                            !Boolean(entry?.metadata?.infiniteDuration)
                    );
                    if (!picked) return;
                    targetState.statuses = targetState.statuses.filter((entry) => entry !== picked);
                    applyStatus({
                        targetState: actorState,
                        targetUnit: actorUnit,
                        statusId: `mewtwo_stolen_${picked.id}`,
                        duration: Math.min(Math.max(1, Number(effect?.maxDuration) || 2), Number(picked.remainingTurns) || 1),
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { ...(picked.metadata || {}), harmful: false, unremovable: false, infiniteDuration: false },
                        fresh: false,
                    });
                });
                return;
            }
            if (effectType === 'moonlight') {
                const sequence = [60, 40, 20, 0];
                const previousSkill = actorState.snapshots?._clefairyLastSkillId;
                const step = previousSkill === skill.id ? Math.min(3, Number(actorState.snapshots?._clefairyMoonlightStep) + 1 || 1) : 0;
                actorState.snapshots = actorState.snapshots || {};
                actorState.snapshots._clefairyMoonlightStep = step;
                actorState.snapshots._clefairyLastSkillId = skill.id;
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const state = ensureUnitStateShape(recipient.unit);
                    const before = Math.max(0, Number(recipient.unit.hp) || 0);
                    applyHealToUnit(recipient.unit, Math.floor(before * sequence[step] / 100));
                    const healed = Math.max(0, (Number(recipient.unit.hp) || 0) - before);
                    state.statuses = state.statuses.filter((entry) => !Boolean(entry?.metadata?.afflictionDamage));
                    const tracker = actorState.statuses.find((entry) => entry?.id === 'clefairy_evolution_tracker');
                    if (tracker?.metadata) tracker.metadata.healingProgress = Math.max(0, Number(tracker.metadata.healingProgress) || 0) + healed;
                });
                return;
            }
            if (effectType === 'mewtwo_recover') {
                const previousSkill = actorState.snapshots?._mewtwoLastSkillId;
                const step = previousSkill === skill.id
                    ? Math.max(0, Number(actorState.snapshots?._mewtwoRecoverStep) || 0) + 1
                    : 0;
                actorState.snapshots = actorState.snapshots || {};
                actorState.snapshots._mewtwoRecoverStep = step;
                actorState.snapshots._mewtwoLastSkillId = skill.id;
                applyHealToUnit(actorUnit, Math.max(0, 20 - step * 2));
                return;
            }
            if (effectType === 'cleanse_accuracy_and_evasion') {
                const allyUnits = Array.isArray(match.board?.[actingUsername]) ? match.board[actingUsername] : [];
                allyUnits.forEach((unit) => {
                    if (!unit) return;
                    const state = ensureUnitStateShape(unit);
                    state.statuses = state.statuses.filter((entry) =>
                        !Boolean(entry?.metadata?.fullyBlind) &&
                        !Boolean(entry?.metadata?.accuracyReduction) &&
                        !Boolean(entry?.metadata?.reducedAccuracy)
                    );
                });
                getAliveEnemyRecipients({ match, username: actingUsername }).forEach((recipient) => {
                    const state = ensureUnitStateShape(recipient.unit);
                    state.statuses = state.statuses.filter((entry) =>
                        !Boolean(entry?.metadata?.evasionChance) && !Boolean(entry?.metadata?.evadeChance)
                    );
                });
                return;
            }
            if (effectType === 'metronome') {
                resolveRecipients(effect).forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    if (recipient.username !== actingUsername) {
                        const pool = characters.flatMap((entry) => entry.skills || []).flatMap((entry) => entry.effects || [])
                            .filter((entry) => entry?.type === 'damage' && Number(entry.amount) > 0 && entry.scope === 'target');
                        const copied = pool[Math.floor(battleRandom() * pool.length)] || { amount: 20 };
                        queueDamage(recipient, Math.max(1, Number(copied.amount) || 20), copied);
                    } else {
                        const pool = characters.flatMap((entry) => entry.skills || []).flatMap((entry) => entry.effects || [])
                            .filter((entry) => entry?.type === 'heal' && Number(entry.amount) > 0);
                        const copied = pool[Math.floor(battleRandom() * pool.length)] || { amount: 20 };
                        const before = Number(recipient.unit.hp) || 0;
                        applyHealToUnit(recipient.unit, Math.max(1, Number(copied.amount) || 20));
                        const healed = Math.max(0, (Number(recipient.unit.hp) || 0) - before);
                        const tracker = actorState.statuses.find((entry) => entry?.id === 'clefairy_evolution_tracker');
                        if (tracker?.metadata) tracker.metadata.healingProgress = Math.max(0, Number(tracker.metadata.healingProgress) || 0) + healed;
                    }
                });
                return;
            }
            if (effectType === 'damage' || effectType === 'health_steal_damage') {
                const isHealthStealDamage = effectType === 'health_steal_damage';
                const recipients = resolveRecipients(effect);
                const splitEvenlyAcrossRecipients = Boolean(effect?.metadata?.splitDamageEvenlyAcrossRecipients);
                const recipientCount = Math.max(0, recipients.length);
                recipients.forEach((recipient, recipientIndex) => {
                    if (skillInterrupted) return;
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    triggerOnOwnerTargetedBySkillBonuses({
                        match,
                        targetState,
                        targetUnit: recipient.unit,
                        targetUsername: recipient.username,
                        targetSlot: Number.isInteger(recipient?.slot) ? recipient.slot : null,
                        actingUsername,
                        actorSlot,
                        skill,
                    });
                    const recipientChance = resolveEffectChancePercent({
                        effect,
                        actorState,
                        actorUnit,
                        targetState,
                        targetUnit: recipient.unit,
                        match,
                    });
                    if (rollPerRecipient && Number.isFinite(recipientChance) && recipientChance >= 0 && recipientChance < 100) {
                        if (!rollPercentSuccess(recipientChance)) return;
                    }
                    if (rollPerRecipient && Number.isFinite(activationChance)) {
                        if (!rollPercentSuccess(activationChance)) return;
                    }
                    if (hasStatusMetadataFlag(targetState, 'invulnerableToHarmfulEffects')) {
                        return;
                    }
                    if (
                        doesEffectTargetHelpfulRecipient({ effect, recipient, actingUsername }) &&
                        !doesEffectIgnoreHelpfulInvulnerability(effect) &&
                        isUnitInvulnerableToHelpfulSkills(recipient.unit)
                    ) {
                        return;
                    }
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        applyOnSkillCounteredOrIgnoredBonuses({
                            match,
                            actorState,
                            ownerUsername: actingUsername,
                            ownerSlot: actorSlot,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceSkillId: skill.id || null,
                        });
                        return;
                    }
                    if (!Boolean(effect?.metadata?.cannotBeEvaded) && shouldCancelByEvade(recipient)) {
                        return;
                    }
                    if (isHarmfulEffect(effect)) {
                        if (skillCannotBeCountered) {
                            // This skill bypasses reactive counter mechanics.
                        } else {
                        const counterCancelled = maybeTriggerReactiveDefenses({
                            match,
                            turnMarker,
                            actingUsername,
                            recipient,
                            actorUnit,
                            skillClasses: skill.classes || [],
                            sourceSkillId: skill.id || null,
                        });
                        if (counterCancelled) {
                            applyOnSkillCounteredOrIgnoredBonuses({
                                match,
                                actorState,
                                ownerUsername: actingUsername,
                                ownerSlot: actorSlot,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                sourceSkillId: skill.id || null,
                            });
                            return;
                        }
                        }
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        const conditionMatches = doesEffectConditionMatch({
                            condition,
                            actorState,
                            targetState,
                            actorUnit,
                            actorUsername: actingUsername,
                            targetUnit: recipient.unit,
                            targetUsername: recipient.username,
                        });
                        if (!conditionMatches && !isConditionalDamageOverrideOnly(condition)) return;
                        if (conditionMatches && condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    const amount = resolveEffectDamageAmount({
                        effect,
                        actorState,
                        actorUnit,
                        targetState,
                        targetUnit: recipient.unit,
                        skillClasses: skill.classes || [],
                        match,
                        actorUsername: actingUsername,
                        actorSlot,
                        targetUsername: recipient.username,
                    });
                    const skillSpecificBonus = getSkillSpecificDamageBonus(actorState, skill.id || null);
                    const targetSourceBonus = getTargetBonusDamageFromSource({
                        targetState,
                        sourceCharacterId: actingCharacterId,
                        sourceSkillId: skill.id || null,
                        sourceSkillClasses: skill.classes || [],
                        sourceUsername: actingUsername,
                        targetUsername: recipient.username,
                    });
                    const totalAmount = Boolean(effect?.metadata?.fixedDamage)
                        ? Math.max(0, amount)
                        : Math.max(0, amount + skillSpecificBonus + targetSourceBonus);
                    const splitAmount = splitEvenlyAcrossRecipients
                        ? (() => {
                              if (recipientCount <= 0) return totalAmount;
                              const baseSplit = Math.floor(totalAmount / recipientCount);
                              const remainder = totalAmount - baseSplit * recipientCount;
                              return baseSplit + (recipientIndex < remainder ? 1 : 0);
                          })()
                        : totalAmount;
                    queueDamage(recipient, splitAmount, effect);
                    const repeatCast = effect?.metadata?.repeatCastOnSuccessfulChance;
                    if (
                        repeatCast &&
                        typeof repeatCast === 'object' &&
                        (!repeatCast.actorStatusId || hasStatus(actorState, repeatCast.actorStatusId)) &&
                        (repeatCast.targetCurrentHpAtMost === undefined ||
                            Math.max(0, Number(recipient.unit?.hp) || 0) <=
                                Math.max(0, Number(repeatCast.targetCurrentHpAtMost) || 0))
                    ) {
                        const repeatedBaseEffect = {
                            type: 'damage',
                            amount: Math.max(0, Number(repeatCast.baseDamageAmount) || 0),
                            scope: effect.scope || 'target',
                            metadata: {
                                ...(effect.metadata || {}),
                            },
                        };
                        delete repeatedBaseEffect.metadata.repeatCastOnSuccessfulChance;
                        delete repeatedBaseEffect.metadata.chanceBonusIfActorStatus;
                        delete repeatedBaseEffect.metadata.chanceBonusIfTargetCurrentHpAtMost;
                        const repeatedBaseAmount = resolveEffectDamageAmount({
                            effect: repeatedBaseEffect,
                            actorState,
                            actorUnit,
                            targetState,
                            targetUnit: recipient.unit,
                            skillClasses: skill.classes || [],
                            match,
                            actorUsername: actingUsername,
                            actorSlot,
                            targetUsername: recipient.username,
                        });
                        const repeatedTotal =
                            Math.max(0, repeatedBaseAmount + skillSpecificBonus + targetSourceBonus) +
                            (repeatCast.includeTriggeringDamage !== false ? splitAmount : 0);
                        queueDamage(recipient, repeatedTotal, repeatedBaseEffect);
                    }

                    if (
                        actingCharacterId === 'ghost-rider' &&
                        skill.id !== 'ghost-rider-penance-stare' &&
                        !Boolean(effect?.metadata?.fixedDamage)
                    ) {
                        const sinStatus = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
                            (s) => s.id === 'ghost_rider_sin_tracker'
                        );
                        const sins = Number(sinStatus?.metadata?.sins) || 0;
                        if (sins > 0) {
                            queueDamage(recipient, sins, {
                                type: 'damage',
                                metadata: {
                                    afflictionDamage: true,
                                    ignoreInvulnerability: true,
                                    ignoreDamageReduction: true,
                                    damageDebugReason: 'sin scaling',
                                },
                            });
                        }
                    }
                });
                return;
            }

            if (effectType === 'parasite_absorption_state') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const condition = effect?.condition;
                    if (
                        condition &&
                        !doesEffectConditionMatch({
                            condition,
                            actorState,
                            targetState,
                            actorUnit,
                            actorUsername: actingUsername,
                            targetUnit: recipient.unit,
                            targetUsername: recipient.username,
                        })
                    ) {
                        return;
                    }
                    applyParasiteAbsorptionState({
                        targetState,
                        kind: effect.kind === 'positive' ? 'positive' : 'negative',
                        variant: resolveParasiteAbsorptionVariant({
                            kind: effect.kind === 'positive' ? 'positive' : 'negative',
                            configuredVariant: effect.variant || 'random',
                            queued,
                        }),
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        fresh: true,
                    });
                });
                return;
            }

            if (effectType === 'parasite_metabolic_collapse') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    applyParasiteAbsorptionState({
                        targetState,
                        kind: 'negative',
                        variant: 'complete',
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        fresh: true,
                    });
                    const trackerId = 'parasite_metabolic_collapse_tracker';
                    const tracker = (Array.isArray(targetState.statuses) ? targetState.statuses : []).find(
                        (status) =>
                            status?.id === trackerId &&
                            status?.sourceUsername === actingUsername &&
                            Number(status?.sourceSlot) === actorSlot
                    );
                    const nextStack = Math.min(3, Math.max(0, Number(tracker?.metadata?.stacks) || 0) + 1);
                    applyStatus({
                        targetState,
                        statusId: trackerId,
                        duration: 99,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            harmful: true,
                            infiniteDuration: true,
                            stacks: nextStack,
                            statusIconUrl: PARASITE_ICONS.negativeComplete,
                            tooltipTextTemplate:
                                'Metabolic Collapse has escalated {stacks}/3 times on this character.',
                        },
                        fresh: false,
                    });
                    if (nextStack === 1) {
                        applyStatus({
                            targetState,
                            statusId: 'parasite_metabolic_cooldown_chain',
                            duration: 99,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                harmful: true,
                                infiniteDuration: true,
                                newSkillCooldownIncrease: 1,
                                statusIconUrl: PARASITE_ICONS.debuffCooldown,
                                specialStatusVisual: 'parasite-metabolic-cooldown',
                                tooltipText:
                                    "Metabolic Collapse: this character's new skills gain +1 cooldown.",
                            },
                            fresh: true,
                        });
                    } else if (nextStack === 2) {
                        applyStatus({
                            targetState,
                            statusId: 'parasite_metabolic_healing_reduction',
                            duration: 99,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                harmful: true,
                                infiniteDuration: true,
                                healReceivedMultiplier: 0.5,
                                statusIconUrl: PARASITE_ICONS.debuffHeal,
                                specialStatusVisual: 'parasite-metabolic-heal',
                                tooltipText:
                                    'Metabolic Collapse: this character receives 50% less healing.',
                            },
                            fresh: true,
                        });
                    } else if (nextStack === 3) {
                        applyStatus({
                            targetState,
                            statusId: 'parasite_metabolic_anti_defense',
                            duration: 99,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                harmful: true,
                                infiniteDuration: true,
                                cannotReduceDamage: true,
                                cannotBecomeInvulnerable: true,
                                statusIconUrl: PARASITE_ICONS.debuffDefense,
                                specialStatusVisual: 'parasite-metabolic-defense',
                                tooltipText:
                                    'Metabolic Collapse: this character cannot reduce damage or become invulnerable.',
                            },
                            fresh: true,
                        });
                    }
                });
                return;
            }

            if (effectType === 'apply_status') {
                const statusTargets =
                    effect?.scope === 'self' && effect?.condition?.scope === 'target'
                        ? filterHelpfulImmuneRecipients({
                              effect,
                              recipients: reflectRecipients(selectedTargets),
                              actingUsername,
                          })
                        : resolveRecipients(effect);
                const recipients = statusTargets;
                recipients.forEach((recipient) => {
                    if (skillInterrupted) return;
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    if (rollPerRecipient && Number.isFinite(chance) && chance >= 0 && chance < 100) {
                        if (!rollPercentSuccess(chance)) return;
                    }
                    if (rollPerRecipient && Number.isFinite(activationChance)) {
                        if (!rollPercentSuccess(activationChance)) return;
                    }
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const appliesToSelf = effect?.scope === 'self';
                    const destinationState = appliesToSelf ? actorState : targetState;
                    triggerOnOwnerTargetedBySkillBonuses({
                        match,
                        targetState,
                        targetUnit: recipient.unit,
                        targetUsername: recipient.username,
                        targetSlot: Number.isInteger(recipient?.slot) ? recipient.slot : null,
                        actingUsername,
                        actorSlot,
                        skill,
                    });
                    if (
                        doesEffectTargetHelpfulRecipient({ effect, recipient, actingUsername }) &&
                        !doesEffectIgnoreHelpfulInvulnerability(effect) &&
                        isUnitInvulnerableToHelpfulSkills(recipient.unit)
                    ) {
                        return;
                    }
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState: destinationState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: appliesToSelf ? false : recipient.username !== actingUsername,
                        })
                    ) {
                        applyOnSkillCounteredOrIgnoredBonuses({
                            match,
                            actorState,
                            ownerUsername: actingUsername,
                            ownerSlot: actorSlot,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceSkillId: skill.id || null,
                        });
                        return;
                    }
                    if (
                        !appliesToSelf &&
                        !Boolean(effect?.metadata?.cannotBeEvaded) &&
                        shouldCancelByEvade(recipient)
                    ) {
                        return;
                    }
                    const targetHasHarmfulEffectImmunity = hasStatusMetadataFlag(
                        destinationState,
                        'invulnerableToHarmfulEffects'
                    );
                    const targetIgnoresHarmfulNonDamageEffects = hasStatusMetadataFlag(
                        destinationState,
                        'ignoreHarmfulNonDamageEffects'
                    );
                    if (!appliesToSelf && isHarmfulEffect(effect)) {
                        if (targetHasHarmfulEffectImmunity || targetIgnoresHarmfulNonDamageEffects) {
                            if (!hasSkillClass(skill?.classes || [], 'bypassing')) return;
                        }
                        if (skillCannotBeCountered) {
                            // This skill bypasses reactive counter mechanics.
                        } else {
                        const counterCancelled = maybeTriggerReactiveDefenses({
                            match,
                            turnMarker,
                            actingUsername,
                            recipient,
                            actorUnit,
                            skillClasses: skill.classes || [],
                            skillIsHarmful: skillHasHarmfulEffects(skill),
                            sourceSkillId: skill.id || null,
                        });
                        if (counterCancelled) {
                            applyOnSkillCounteredOrIgnoredBonuses({
                                match,
                                actorState,
                                ownerUsername: actingUsername,
                                ownerSlot: actorSlot,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                sourceSkillId: skill.id || null,
                            });
                            return;
                        }
                        }
                    }
                    if (
                        effect.applyPolicy === 'if_missing_at_cast_start' &&
                        effect.scope === 'self' &&
                        castStartStatusIds.has(effect.statusId)
                    ) {
                        return;
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    if (
                        targetHasHarmfulEffectImmunity &&
                        isHarmfulEffect(effect) &&
                        !hasSkillClass(skill?.classes || [], 'bypassing')
                    ) {
                        return;
                    }
                    if (
                        effectType !== 'damage' &&
                        effectType !== 'health_steal_damage' &&
                        recipient.username !== actingUsername &&
                        !Boolean(effect?.metadata?.bypassTargetNonDamageIgnores) &&
                        hasStatusMetadataFlag(targetState, 'ignoreEnemyNonDamageEffects')
                    ) {
                        return;
                    }
                    let runtimeStatusId = effect.statusId;
                    let runtimeDuration = effect.duration;
                    let runtimeMetadata =
                        effect?.metadata && typeof effect.metadata === 'object' ? { ...effect.metadata } : {};
                    let copiedStartStatuses = [];
                    if (runtimeMetadata?.useQueuedAbsorptionChoiceForParasitePositiveTrigger) {
                        const selectedPositiveState = resolveParasiteAbsorptionVariant({
                            kind: 'positive',
                            configuredVariant: 'choice',
                            queued,
                        });
                        const selectedPositiveLabel = {
                            damage: '+5 non-affliction damage',
                            defense: '+5% unpierceable damage reduction',
                            regen: '5 HP healing each turn',
                        }[selectedPositiveState];
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            onEnemySkillTargetedApplyParasitePositiveStateToOwnerVariant:
                                selectedPositiveState === 'random' ? 'random' : selectedPositiveState,
                            ...(selectedPositiveLabel && typeof runtimeMetadata?.tooltipText === 'string'
                                ? {
                                      tooltipText: `${runtimeMetadata.tooltipText} Chosen absorption: ${selectedPositiveLabel}.`,
                                  }
                                : {}),
                        };
                        delete runtimeMetadata.useQueuedAbsorptionChoiceForParasitePositiveTrigger;
                    }
                    const statusMetadataDuration = resolveDurationFromStatusMetadata({
                        effect,
                        actorState,
                        targetState,
                    });
                    if (runtimeMetadata?.copyEffectiveCharacterFromTarget) {
                        const targetBaseCharacter =
                            Number.isInteger(recipient?.unit?.rosterIndex) && Array.isArray(characters)
                                ? characters[recipient.unit.rosterIndex]
                                : null;
                        const copyBaseCharacter =
                            typeof runtimeMetadata?.copyBaseCharacterFromTargetIfId === 'string' &&
                            normalizeBattleCharacterId(targetBaseCharacter) ===
                                runtimeMetadata.copyBaseCharacterFromTargetIfId.trim().toLowerCase();
                        const copiedMetadata = buildCopiedCharacterMetadata({
                            players: match?.players || [],
                            characters,
                            targetUsername: recipient.username,
                            targetUnit: recipient.unit,
                            copyBaseCharacter,
                            applyDittoModifiers: Boolean(runtimeMetadata?.applyDittoCopyModifiers),
                            tooltipTextTemplate:
                                typeof runtimeMetadata?.tooltipTextTemplate === 'string'
                                    ? runtimeMetadata.tooltipTextTemplate
                                    : '',
                        });
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            ...copiedMetadata,
                        };
                        copiedStartStatuses = Array.isArray(runtimeMetadata?._copiedStartStatuses)
                            ? runtimeMetadata._copiedStartStatuses
                            : [];
                        delete runtimeMetadata._copiedStartStatuses;
                        delete runtimeMetadata.copyEffectiveCharacterFromTarget;
                        delete runtimeMetadata.copyBaseCharacterFromTargetIfId;
                        delete runtimeMetadata.applyDittoCopyModifiers;
                        delete runtimeMetadata.tooltipTextTemplate;
                    }
                    const copyStatusMetadataToMetadataKeys = Array.isArray(
                        runtimeMetadata?.copyStatusMetadataToMetadataKeys
                    )
                        ? runtimeMetadata.copyStatusMetadataToMetadataKeys
                        : [];
                    if (copyStatusMetadataToMetadataKeys.length > 0) {
                        const resolvedMetadata = { ...(runtimeMetadata || {}) };
                        copyStatusMetadataToMetadataKeys.forEach((entry) => {
                            if (!entry || typeof entry !== 'object') return;
                            const scope = entry.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            const scopedStatuses = Array.isArray(scopedState?.statuses) ? scopedState.statuses : [];
                            const statusId =
                                typeof entry.statusId === 'string' && entry.statusId ? entry.statusId : '';
                            const metadataKey =
                                typeof entry.metadataKey === 'string' && entry.metadataKey ? entry.metadataKey : '';
                            const targetKey =
                                typeof entry.targetKey === 'string' && entry.targetKey ? entry.targetKey : '';
                            if (!statusId || !metadataKey || !targetKey) return;
                            const status = scopedStatuses.find(
                                (candidate) =>
                                    candidate?.id === statusId &&
                                    isStatusActiveForMetadata(
                                        candidate,
                                        scope === 'target' ? recipient.unit : actorUnit
                                    )
                            );
                            resolvedMetadata[targetKey] = Number(status?.metadata?.[metadataKey]) || 0;
                        });
                        runtimeMetadata = resolvedMetadata;
                        delete runtimeMetadata.copyStatusMetadataToMetadataKeys;
                    }
                    if (statusMetadataDuration !== null) {
                        runtimeDuration = statusMetadataDuration;
                    }
                    if (runtimeMetadata?.repeatTargetControl && typeof runtimeMetadata.repeatTargetControl === 'object') {
                        const control = runtimeMetadata.repeatTargetControl;
                        const trackerStatusId =
                            typeof control?.trackerStatusId === 'string' && control.trackerStatusId
                                ? control.trackerStatusId
                                : 'repeat_target_tracker';
                        const trackerDuration = Math.max(1, Number(control?.trackerDuration) || 99);
                        const lockStatusId =
                            typeof control?.lockStatusId === 'string' && control.lockStatusId
                                ? control.lockStatusId
                                : 'random_skill_lock';
                        const silenceStatusId =
                            typeof control?.silenceStatusId === 'string' && control.silenceStatusId
                                ? control.silenceStatusId
                                : 'silence_non_damage';
                        const lastTargetStatus = (Array.isArray(actorState.statuses) ? actorState.statuses : []).find(
                            (status) =>
                                status?.id === trackerStatusId &&
                                (Number(status?.remainingTurns) || 0) > 0
                        );
                        const sameTargetAsLastCast =
                            lastTargetStatus?.metadata?.lastTargetUsername === recipient.username &&
                            Number(lastTargetStatus?.metadata?.lastTargetSlot) === Number(recipient.slot);
                        if (sameTargetAsLastCast) {
                            runtimeStatusId = silenceStatusId;
                            runtimeMetadata = {
                                silenceNonDamageEffects: true,
                                harmful: true,
                                tooltipText:
                                    (typeof control?.silenceTooltipText === 'string' && control.silenceTooltipText) ||
                                    'Silenced: only damage effects from this character\'s skills will work.',
                            };
                            consumeStatus(actorState, trackerStatusId);
                        } else {
                            const targetCharacter =
                                Number.isInteger(recipient?.unit?.rosterIndex) &&
                                Array.isArray(characters)
                                    ? characters[recipient.unit.rosterIndex]
                                    : null;
                            const activeIndices = getCharacterActiveSkillIndices(targetCharacter);
                            const chosenIndex = activeIndices.length
                                ? activeIndices[Math.floor(battleRandom() * activeIndices.length)]
                                : null;
                            runtimeStatusId = lockStatusId;
                            const lockTooltipTemplate =
                                typeof control?.lockTooltipTextTemplate === 'string' &&
                                control.lockTooltipTextTemplate
                                    ? control.lockTooltipTextTemplate
                                    : 'Skill slot {slot} is unusable this turn.';
                            runtimeMetadata = {
                                harmful: true,
                                cannotUseSkillIndices: Number.isInteger(chosenIndex) ? [chosenIndex] : [],
                                tooltipText: Number.isInteger(chosenIndex)
                                    ? lockTooltipTemplate.replace(/\{slot\}/g, String(chosenIndex + 1))
                                    : 'A random skill is unusable this turn.',
                            };
                        }
                        if (!sameTargetAsLastCast) {
                            const trackerTooltipText =
                                typeof control?.trackerTooltipText === 'string' && control.trackerTooltipText
                                    ? control.trackerTooltipText
                                    : null;
                            applyStatus({
                                targetState: actorState,
                                statusId: trackerStatusId,
                                duration: trackerDuration,
                                sourceSkillId: skill.id || null,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                metadata: {
                                    lastTargetUsername: recipient.username,
                                    lastTargetSlot: recipient.slot,
                                    ...(trackerTooltipText ? { tooltipText: trackerTooltipText } : {}),
                                },
                                fresh: false,
                            });
                        }
                    }
                    const extraDuration = getAdditionalIncomingStatusDuration({
                        targetState: destinationState,
                        incomingStatusId: runtimeStatusId,
                        incomingMetadata: runtimeMetadata,
                    });
                    if (extraDuration > 0) {
                        runtimeDuration = Math.max(0, Number(runtimeDuration) || 0) + extraDuration;
                    }
                    runtimeDuration += resolveStatusMetadataThresholdAdjustment({
                        actorState,
                        targetState,
                        config: runtimeMetadata?.durationBonusFromStatusMetadataThresholds,
                        valueKey: 'bonus',
                    });
                    if (
                        runtimeMetadata?.cannotBecomeInvulnerable &&
                        runtimeMetadata?.turnDurationAnchor !== 'source_turn'
                    ) {
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            turnDurationAnchor: 'source_turn',
                            triggerOnApply:
                                runtimeMetadata?.triggerOnApply === undefined
                                    ? false
                                    : runtimeMetadata.triggerOnApply,
                        };
                    }
                    const applyingStun =
                        runtimeStatusId === 'stunned' ||
                        Boolean(runtimeMetadata?.cannotUseSkills) ||
                        Boolean(runtimeMetadata?.cannotUseHarmfulSkills) ||
                        Boolean(runtimeMetadata?.cannotUseNonMentalSkills) ||
                        Boolean(runtimeMetadata?.useChosenSkillClassForCannotUseSkillClasses) ||
                        (Array.isArray(runtimeMetadata?.cannotUseSkillIndices) &&
                            runtimeMetadata.cannotUseSkillIndices.length > 0) ||
                        (Array.isArray(runtimeMetadata?.cannotUseSkillClasses) &&
                            runtimeMetadata.cannotUseSkillClasses.length > 0);
                    const durationReduction = getIncomingStatusDurationReduction({
                        targetState: destinationState,
                        incomingStatusId: runtimeStatusId,
                        incomingMetadata: {
                            ...(runtimeMetadata || {}),
                            ...(applyingStun ? { stunLikeEffect: true } : {}),
                        },
                    });
                    if (durationReduction > 0) {
                        runtimeDuration = Math.max(0, Number(runtimeDuration) || 0) - durationReduction;
                    }
                    if (applyingStun && hasStatusMetadataFlag(destinationState, 'cannotBeStunned')) {
                        // Keep stun feedback visible, but strip all functional stun locks.
                        applyStatus({
                            targetState: destinationState,
                            statusId: 'stun_ignored_notification',
                            duration: Math.max(0, Number(runtimeDuration) || 0),
                            sourceSkillId: effect?.sourceSkillId || skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                harmful: Boolean(runtimeMetadata?.harmful),
                                tooltipText:
                                    (typeof runtimeMetadata?.tooltipText === 'string' &&
                                        runtimeMetadata.tooltipText) ||
                                    'This character is stunned.',
                            },
                            fresh: false,
                        });
                        return;
                    }
                    if (
                        applyingStun &&
                        recipient.username !== actingUsername &&
                        (destinationState.statuses || []).some(
                            (entry) =>
                                entry?.id === 'beedrill_hive_swarm' &&
                                (Number(entry?.remainingTurns) || 0) > 0 &&
                                Boolean(entry?.metadata?.ignoreEnemyStuns)
                        )
                    ) {
                        return;
                    }
                    if (runtimeStatusId === 'mind_body_switch_lock' || Boolean(runtimeMetadata?.taunt)) {
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            cannotTargetAlliesOfUsername: actingUsername,
                            allowedTargetSlot: actorSlot,
                        };
                    }
                    const additionalShieldPoints =
                        Number(runtimeMetadata?.destructibleDefensePoints) > 0
                            ? getAdditionalIncomingProtectionPoints({
                                  targetState: destinationState,
                                  incomingMetadata: runtimeMetadata,
                                  metadataKey: 'additionalIncomingShieldPoints',
                                  allowMetadataKey: 'allowShieldBonus',
                              })
                            : 0;
                    if (additionalShieldPoints > 0) {
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            destructibleDefensePoints:
                                Math.max(0, Number(runtimeMetadata?.destructibleDefensePoints) || 0) +
                                additionalShieldPoints,
                        };
                    }
                    const sourceSkillClassesSnapshot = (Array.isArray(skill?.classes) ? skill.classes : [])
                        .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                        .filter(Boolean);
                    if (sourceSkillClassesSnapshot.length > 0) {
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            _sourceSkillClasses: sourceSkillClassesSnapshot,
                            _sourceSkillHarmful: skillHasHarmfulEffects(skill),
                        };
                    }
                    // Invisible class: the effects this cast puts on anyone are hidden from the user's enemies
                    // (server.js shouldHideStatusFromViewer).
                    if (hasSkillClass(skill?.classes || [], 'invisible')) {
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            _invisible: true,
                        };
                    }
                    if (hasSkillClass(skill?.classes || [], 'unremovable')) {
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            unremovable: true,
                        };
                    }
                    if (runtimeStatusId === 'pinsir_struggle_bug_evasion') {
                        const maxHp = Math.max(1, Number(actorUnit.hpCap || actorUnit.maxHp) || DEFAULT_HP);
                        runtimeMetadata.evadeChancePercent = Math.max(0, maxHp - actorUnit.hp);
                    }
                    const copySourceCurrentHpToKeys = Array.isArray(runtimeMetadata?.copySourceCurrentHpToKeys)
                        ? runtimeMetadata.copySourceCurrentHpToKeys.filter(
                              (key) => typeof key === 'string' && key
                          )
                        : [];
                    if (copySourceCurrentHpToKeys.length > 0) {
                        const sourceCurrentHp = Math.max(0, Number(actorUnit?.hp) || 0);
                        const nextMetadata = {
                            ...(runtimeMetadata || {}),
                        };
                        copySourceCurrentHpToKeys.forEach((key) => {
                            nextMetadata[key] = sourceCurrentHp;
                        });
                        runtimeMetadata = nextMetadata;
                    }
                    const copyTargetSlotToKeys = Array.isArray(runtimeMetadata?.copyTargetSlotToKeys)
                        ? runtimeMetadata.copyTargetSlotToKeys.filter((key) => typeof key === 'string' && key)
                        : [];
                    if (copyTargetSlotToKeys.length > 0) {
                        const nextMetadata = {
                            ...(runtimeMetadata || {}),
                        };
                        copyTargetSlotToKeys.forEach((key) => {
                            nextMetadata[key] = recipient.slot;
                        });
                        runtimeMetadata = nextMetadata;
                    }
                    const copyTargetUsernameToKeys = Array.isArray(runtimeMetadata?.copyTargetUsernameToKeys)
                        ? runtimeMetadata.copyTargetUsernameToKeys.filter((key) => typeof key === 'string' && key)
                        : [];
                    if (copyTargetUsernameToKeys.length > 0) {
                        const nextMetadata = {
                            ...(runtimeMetadata || {}),
                        };
                        copyTargetUsernameToKeys.forEach((key) => {
                            nextMetadata[key] = recipient.username;
                        });
                        runtimeMetadata = nextMetadata;
                    }
                    const copyTargetKeyToKeys = Array.isArray(runtimeMetadata?.copyTargetKeyToKeys)
                        ? runtimeMetadata.copyTargetKeyToKeys.filter((key) => typeof key === 'string' && key)
                        : [];
                    if (copyTargetKeyToKeys.length > 0) {
                        const targetKey = `${recipient.username}:${recipient.slot}`;
                        const nextMetadata = {
                            ...(runtimeMetadata || {}),
                        };
                        copyTargetKeyToKeys.forEach((key) => {
                            nextMetadata[key] = targetKey;
                        });
                        runtimeMetadata = nextMetadata;
                    }
                    const copySelectedTargetKeyToKeys = Array.isArray(runtimeMetadata?.copySelectedTargetKeyToKeys)
                        ? runtimeMetadata.copySelectedTargetKeyToKeys.filter((key) => typeof key === 'string' && key)
                        : [];
                    if (copySelectedTargetKeyToKeys.length > 0) {
                        const selectedTarget = selectedTargets.find(
                            (entry) => entry?.username && Number.isInteger(entry?.slot)
                        );
                        if (selectedTarget) {
                            const selectedTargetKey = `${selectedTarget.username}:${selectedTarget.slot}`;
                            const nextMetadata = {
                                ...(runtimeMetadata || {}),
                            };
                            copySelectedTargetKeyToKeys.forEach((key) => {
                                nextMetadata[key] = selectedTargetKey;
                            });
                            runtimeMetadata = nextMetadata;
                        }
                    }
                    const scaleFromSourceStatusMetadata =
                        runtimeMetadata?.scaleFromSourceStatusMetadata &&
                        typeof runtimeMetadata.scaleFromSourceStatusMetadata === 'object'
                            ? runtimeMetadata.scaleFromSourceStatusMetadata
                            : null;
                    if (scaleFromSourceStatusMetadata?.statusId && scaleFromSourceStatusMetadata?.metadataKey) {
                        const sourceStatus = (Array.isArray(actorState?.statuses) ? actorState.statuses : []).find(
                            (entry) =>
                                entry?.id === scaleFromSourceStatusMetadata.statusId &&
                                (Number(entry?.remainingTurns) || 0) > 0
                        );
                        const sourceValue = Math.max(
                            0,
                            Number(sourceStatus?.metadata?.[scaleFromSourceStatusMetadata.metadataKey]) || 0
                        );
                        const multiplier = Number(scaleFromSourceStatusMetadata.multiplier) || 0;
                        const targetKeys = Array.isArray(scaleFromSourceStatusMetadata.targetKeys)
                            ? scaleFromSourceStatusMetadata.targetKeys.filter((key) => typeof key === 'string' && key)
                            : [];
                        if (targetKeys.length > 0) {
                            const nextMetadata = {
                                ...(runtimeMetadata || {}),
                            };
                            targetKeys.forEach((key) => {
                                nextMetadata[key] = sourceValue * multiplier;
                            });
                            runtimeMetadata = nextMetadata;
                        }
                    }
                    // Skill class rules: the skill's own classes (as shown on it, and as the character editor sets
                    // them) decide how its lasting effects behave, over any class written into the effect itself.
                    if (Array.isArray(skill?.classes) && skill.classes.length > 0) {
                        const classOngoing = arenaClassRules.actionClassOf(match?.arena, skill.classes);
                        const nextMetadata = {
                            ...(runtimeMetadata && typeof runtimeMetadata === 'object' ? runtimeMetadata : {}),
                        };
                        if (classOngoing === 'instant') delete nextMetadata.ongoingClass;
                        else nextMetadata.ongoingClass = classOngoing;
                        runtimeMetadata = nextMetadata;
                    }
                    if (runtimeMetadata?.uniqueEnemyMarkFromSource && recipient.username !== actingUsername) {
                        const enemyUnits = Array.isArray(match.board?.[recipient.username])
                            ? match.board[recipient.username]
                            : [];
                        enemyUnits.forEach((enemyUnit, enemySlot) => {
                            if (!enemyUnit || enemyUnit.alive === false) return;
                            if (enemySlot === recipient.slot) return;
                            const enemyState = ensureUnitStateShape(enemyUnit);
                            enemyState.statuses = (Array.isArray(enemyState.statuses) ? enemyState.statuses : []).filter(
                                (entry) =>
                                    !(
                                        entry?.id === runtimeStatusId &&
                                        entry?.sourceUsername === actingUsername &&
                                        Number(entry?.sourceSlot) === actorSlot
                                    )
                            );
                        });
                    }
                    const maxEnemyMarkStacksFromSource = Math.max(
                        0,
                        Math.floor(Number(runtimeMetadata?.maxEnemyMarkStacksFromSource) || 0)
                    );
                    if (maxEnemyMarkStacksFromSource > 0 && recipient.username !== actingUsername) {
                        const stackMetadataKey =
                            typeof runtimeMetadata?.stackMetadataKey === 'string'
                                ? runtimeMetadata.stackMetadataKey
                                : '';
                        const existingMarks = (match.players || [])
                            .filter((player) => player?.username && player.username !== actingUsername)
                            .flatMap((player) => {
                                const markedUsername = player.username;
                                return (Array.isArray(match.board?.[markedUsername])
                                    ? match.board[markedUsername]
                                    : []
                                ).flatMap((markedUnit, markedSlot) => {
                                    if (!markedUnit) return [];
                                    const markedState = ensureUnitStateShape(markedUnit);
                                    return (Array.isArray(markedState.statuses) ? markedState.statuses : [])
                                        .filter(
                                            (entry) =>
                                                entry?.id === runtimeStatusId &&
                                                entry?.sourceUsername === actingUsername &&
                                                Number(entry?.sourceSlot) === actorSlot
                                        )
                                        .flatMap((entry) => {
                                            const stackCount = stackMetadataKey
                                                ? Math.max(1, Number(entry?.metadata?.[stackMetadataKey]) || 1)
                                                : 1;
                                            const sequences = Array.isArray(entry?.metadata?._sourceMarkStackSequences)
                                                ? entry.metadata._sourceMarkStackSequences
                                                : [];
                                            return Array.from({ length: stackCount }, (_, stackIndex) => ({
                                                entry,
                                                state: markedState,
                                                username: markedUsername,
                                                slot: markedSlot,
                                                sequence: Number(sequences[stackIndex]) || 0,
                                            }));
                                        });
                                });
                            })
                            .sort((left, right) => {
                                if (left.sequence !== right.sequence) return left.sequence - right.sequence;
                                if (left.username !== right.username) {
                                    return String(left.username).localeCompare(String(right.username));
                                }
                                return Number(left.slot) - Number(right.slot);
                            });
                        const removeCount = Math.max(
                            0,
                            existingMarks.length - maxEnemyMarkStacksFromSource + 1
                        );
                        existingMarks.slice(0, removeCount).forEach((marked) => {
                            const sequences = Array.isArray(marked.entry?.metadata?._sourceMarkStackSequences)
                                ? marked.entry.metadata._sourceMarkStackSequences.slice()
                                : [];
                            const sequenceIndex = sequences.findIndex(
                                (sequence) => Number(sequence) === marked.sequence
                            );
                            if (sequenceIndex >= 0) sequences.splice(sequenceIndex, 1);
                            const previousStacks = stackMetadataKey
                                ? Math.max(1, Number(marked.entry?.metadata?.[stackMetadataKey]) || 1)
                                : 1;
                            const nextStacks = Math.max(0, previousStacks - 1);
                            if (nextStacks <= 0) {
                                marked.state.statuses = marked.state.statuses.filter(
                                    (entry) => entry !== marked.entry
                                );
                            } else {
                                marked.entry.metadata = {
                                    ...(marked.entry.metadata || {}),
                                    [stackMetadataKey]: nextStacks,
                                    _sourceMarkStackSequences: sequences,
                                };
                            }
                            refreshDerivedStatusTooltips(marked.state);
                        });
                        match.statusApplicationSequence =
                            Math.max(0, Number(match.statusApplicationSequence) || 0) + 1;
                        const destinationMark = (Array.isArray(destinationState?.statuses)
                            ? destinationState.statuses
                            : []
                        ).find(
                            (entry) =>
                                entry?.id === runtimeStatusId &&
                                entry?.sourceUsername === actingUsername &&
                                Number(entry?.sourceSlot) === actorSlot
                        );
                        const destinationSequences = Array.isArray(
                            destinationMark?.metadata?._sourceMarkStackSequences
                        )
                            ? destinationMark.metadata._sourceMarkStackSequences.slice()
                            : [];
                        runtimeMetadata = {
                            ...(runtimeMetadata || {}),
                            _sourceMarkStackSequences: [
                                ...destinationSequences,
                                match.statusApplicationSequence,
                            ],
                        };
                    }
                    const appliedStatus = applyStatus({
                        targetState: destinationState,
                        targetUnit: recipient.unit,
                        statusId: runtimeStatusId,
                        duration: runtimeDuration,
                        sourceSkillId: effect?.sourceSkillId || skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: runtimeMetadata,
                        fresh:
                            typeof effect?.fresh === 'boolean'
                                ? effect.fresh
                                : recipient.username === actingUsername ||
                                Boolean(runtimeMetadata?.freezeCooldowns) ||
                                  (runtimeMetadata?.turnDurationAnchor === 'source_turn' &&
                                      !runtimeMetadata?.triggerOnApply),
                    });
                    if (appliedStatus) {
                        applyCopiedCharacterStartStatuses({
                            targetUnit: appliesToSelf ? actorUnit : recipient.unit,
                            entries: copiedStartStatuses,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                        });
                        const appliedStatusEntry = (Array.isArray(destinationState?.statuses)
                            ? destinationState.statuses
                            : []
                        ).find((entry) => entry?.id === runtimeStatusId);
                        const appliedMetadata = appliedStatusEntry?.metadata || {};
                        const immediateTurnStartDamage =
                            appliedMetadata?.damageImmediatelyOnApply !== false &&
                            (
                                !Boolean(appliedMetadata?.skipFirstTurnStartTick) ||
                                Boolean(appliedMetadata?.damageImmediatelyOnApply)
                            )
                                ? Math.max(0, Number(appliedMetadata?.turnStartDamage) || 0)
                                : 0;
                        // skipFirstTurnStartTick only exists to stop a doubled hit when the status also
                        // strikes the moment it lands (damageImmediatelyOnApply). Without that immediate
                        // hit there is nothing to skip: a one-turn mark (Water Gun, Wartortle's Hydro Pump,
                        // Scraggy's Focus Blast) would otherwise never deal its damage at all.
                        if (
                            appliedStatusEntry &&
                            Boolean(appliedMetadata?.skipFirstTurnStartTick) &&
                            !Boolean(appliedMetadata?.damageImmediatelyOnApply)
                        ) {
                            appliedStatusEntry.metadata = {
                                ...appliedMetadata,
                                _skipFirstTurnStartTickConsumed: true,
                            };
                        }
                        const immediateTurnEndDamage = Boolean(appliedMetadata?.triggerOnApply)
                            ? Math.max(0, Number(appliedMetadata?.turnEndDamage) || 0)
                            : 0;
                        const immediateDamageEntries = [
                            {
                                amount: immediateTurnStartDamage,
                                fixed: Boolean(appliedMetadata?.fixedTurnStartDamage),
                                kind: 'turn start',
                            },
                            {
                                amount: immediateTurnEndDamage,
                                fixed: Boolean(appliedMetadata?.fixedTurnEndDamage),
                                kind: 'turn end',
                            },
                        ];
                        if (immediateTurnEndDamage > 0) {
                            appliedStatusEntry.metadata = {
                                ...(appliedStatusEntry.metadata || appliedMetadata),
                                _skipNextTurnEndDamageAfterCast: true,
                            };
                        }
                        immediateDamageEntries.forEach((entry) => {
                            if (entry.amount <= 0 || recipient.unit.alive === false) return;
                            const affliction = Boolean(appliedMetadata?.afflictionDamage);
                            const periodicSourceSkillId = effect?.sourceSkillId || skill.id || null;
                            const dealt = applyDamageToUnit(recipient.unit, entry.amount, {
                                match,
                                sourceSkillId: periodicSourceSkillId,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                targetUsername: recipient.username,
                                targetSlot: recipient.slot,
                                afflictionDamage: affliction,
                                damageDebugReason: `${entry.kind} damage over time on cast`,
                                fixedDamage: entry.fixed,
                                ignoreDamageImmunity: Boolean(appliedMetadata?.ignoreDamageImmunity),
                                ignoreAfflictionDamageImmunity: Boolean(
                                    appliedMetadata?.ignoreAfflictionDamageImmunity
                                ),
                                ignoreDamageReduction:
                                    affliction || Boolean(appliedMetadata?.ignoreTargetDamageReduction),
                                ignoreDestructibleDefense:
                                    affliction || Boolean(appliedMetadata?.ignoreTargetDestructibleDefense),
                            });
                            if (
                                dealt > 0 &&
                                ['koffing-smog', 'koffing-weezing-smog'].includes(
                                    periodicSourceSkillId
                                )
                            ) {
                                applyOnTeamMemberSuccessfulDamageBonuses({
                                    match,
                                    actingUsername,
                                    targetUnit: recipient.unit,
                                    targetUsername: recipient.username,
                                    targetSlot: recipient.slot,
                                    sourceSkillId: periodicSourceSkillId,
                                    sourceSkillClasses: skill.classes || [],
                                    sourceSlot: actorSlot,
                                });
                            }
                        });
                        const onSuccessApplyStatusesToOwner = Array.isArray(
                            effect?.metadata?.onSuccessApplyStatusesToOwner
                        )
                            ? effect.metadata.onSuccessApplyStatusesToOwner.filter((entry) => entry?.statusId)
                            : [];
                        const onSuccessApplyStatusToOwner =
                            effect?.metadata?.onSuccessApplyStatusToOwner ||
                            (!onSuccessApplyStatusesToOwner.length &&
                            (skill.id === 'charmander-ember' || skill.id === 'charmander-flamethrower') &&
                            effect?.statusId === 'charmander_burn'
                                ? {
                                      statusId: 'charmander_evolution_tracker',
                                      duration: 99,
                                      metadata: {
                                          infiniteDuration: true,
                                          charmanderEvolutionProgress: 1,
                                          stackMetadataKey: 'charmanderEvolutionProgress',
                                          stackDelta: 1,
                                          stackMax: 2,
                                      },
                                  }
                                : null);
                        const ownerSuccessStatuses = [
                            ...(onSuccessApplyStatusToOwner?.statusId ? [onSuccessApplyStatusToOwner] : []),
                            ...onSuccessApplyStatusesToOwner,
                        ];
                        ownerSuccessStatuses.forEach((applyStatusToOwner) => {
                            if (
                                applyStatusToOwner.condition &&
                                !doesEffectConditionMatch({
                                    condition: applyStatusToOwner.condition,
                                    actorState,
                                    targetState: destinationState,
                                    actorUnit,
                                    targetUnit: recipient.unit,
                                    actorUsername: actingUsername,
                                    targetUsername: recipient.username,
                                })
                            ) {
                                return;
                            }
                            applyStatus({
                                targetState: actorState,
                                targetUnit: actorUnit,
                                statusId: applyStatusToOwner.statusId,
                                duration: applyStatusToOwner.duration,
                                sourceSkillId: effect?.sourceSkillId || skill.id || null,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                metadata: applyStatusToOwner.metadata || {},
                                fresh: false,
                            });
                        });
                    }
                    if (Boolean(runtimeMetadata?.removeEnemyAfflictionStatusesOnApply)) {
                        cleanseEnemyAfflictionStatuses(
                            recipient.unit,
                            recipient.username,
                            runtimeMetadata?.removeEnemyAfflictionStatusesOnApplyCount
                        );
                    }
                    if (
                        runtimeMetadata?.refreshSameStatusOnEnemyTeam &&
                        recipient.username &&
                        recipient.username !== actingUsername &&
                        runtimeStatusId
                    ) {
                        refreshStatusOnTeam({
                            match,
                            username: recipient.username,
                            statusId: runtimeStatusId,
                            duration: runtimeDuration,
                        });
                    }
                });
                return;
            }

            if (effectType === 'execute_below_hp') {
                const recipients = resolveRecipients(effect);
                const threshold = Math.max(0, Number(effect?.threshold) || 0);
                recipients.forEach((recipient) => {
                    if (skillInterrupted) return;
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    if (!Boolean(effect?.metadata?.cannotBeEvaded) && shouldCancelByEvade(recipient)) {
                        return;
                    }
                    const hp = Math.max(0, Number(recipient.unit.hp) || 0);
                    if (hp > threshold) return;
                    if (hasStatusMetadataFlag(targetState, 'ignoreExecutionEffects')) return;
                    recipient.unit.hp = 0;
                    recipient.unit.alive = false;
                    targetState.killedByCharacterId = actingCharacterId || null;
                    targetState.killedBySkillId = skill?.id || null;
                    triggerTeamMemberDeathHooks({
                        match,
                        deadUsername: recipient.username,
                        deadSlot: recipient.slot,
                    });
                    triggerOwnerDeathHooks({
                        unit: recipient.unit,
                        match,
                        username: recipient.username,
                        slot: recipient.slot,
                    });
                });
                return;
            }

            if (effectType === 'extend_status') {
                const recipients = resolveRecipients(effect);
                const targetStatusId = effect?.targetStatusId;
                const amount = Math.max(0, Number(effect?.amount) || 0);
                if (!targetStatusId || amount <= 0) return;
                const condition = effect?.condition;
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    if (condition?.statusId) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    const status = Array.isArray(targetState.statuses)
                        ? targetState.statuses.find(
                              (entry) =>
                                  entry?.id === targetStatusId && (Number(entry?.remainingTurns) || 0) > 0
                          )
                        : null;
                    if (!status) return;
                    status.remainingTurns = (Number(status.remainingTurns) || 0) + amount;
                });
                return;
            }

            if (effectType === 'heal') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    triggerOnOwnerTargetedBySkillBonuses({
                        match,
                        targetState,
                        targetUnit: recipient.unit,
                        targetUsername: recipient.username,
                        targetSlot: Number.isInteger(recipient?.slot) ? recipient.slot : null,
                        actingUsername,
                        actorSlot,
                        skill,
                    });
                    if (doesTargetIgnoreHelpfulNonDamageEffects(targetState)) {
                        return;
                    }
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        applyOnSkillCounteredOrIgnoredBonuses({
                            match,
                            actorState,
                            ownerUsername: actingUsername,
                            ownerSlot: actorSlot,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceSkillId: skill.id || null,
                        });
                        return;
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        const conditionMatches = doesEffectConditionMatch({
                            condition,
                            actorState,
                            targetState,
                            actorUnit,
                            actorUsername: actingUsername,
                            targetUnit: recipient.unit,
                            targetUsername: recipient.username,
                        });
                        if (!conditionMatches) return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    const sourceHealingBonus = Math.max(
                        0,
                        Number(getStatusMetadataTotals(actorState, actorUnit).healingBonusFlat) || 0
                    );
                    applyHealToUnit(
                        recipient.unit,
                        resolveScalarEffectAmount({
                            effect,
                            actorUnit,
                            targetUnit: recipient.unit,
                        }) + sourceHealingBonus,
                        {
                            sourceState: actorState,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceSkillId: skill.id || null,
                            onSuccessfulHealApplyStatusToOwner:
                                effect?.metadata?.onSuccessfulHealApplyStatusToOwner || null,
                        }
                    );
                });
                return;
            }

            if (effectType === 'revive') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive !== false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    triggerOnOwnerTargetedBySkillBonuses({
                        match,
                        targetState,
                        targetUnit: recipient.unit,
                        targetUsername: recipient.username,
                        targetSlot: Number.isInteger(recipient?.slot) ? recipient.slot : null,
                        actingUsername,
                        actorSlot,
                        skill,
                    });
                    if (doesTargetIgnoreHelpfulNonDamageEffects(targetState)) {
                        return;
                    }
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        applyOnSkillCounteredOrIgnoredBonuses({
                            match,
                            actorState,
                            ownerUsername: actingUsername,
                            ownerSlot: actorSlot,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceSkillId: skill.id || null,
                        });
                        return;
                    }
                    const reviveAmount = resolveScalarEffectAmount({
                        effect,
                        actorUnit,
                        targetUnit: recipient.unit,
                    });
                    const revived = reviveUnitToHp(recipient.unit, reviveAmount);
                    if (
                        revived > 0 &&
                        actorState &&
                        effect?.metadata?.onSuccessfulHealApplyStatusToOwner?.statusId
                    ) {
                        const nextMetadata =
                            effect?.metadata?.onSuccessfulHealApplyStatusToOwner?.metadata &&
                            typeof effect.metadata.onSuccessfulHealApplyStatusToOwner.metadata === 'object'
                                ? { ...effect.metadata.onSuccessfulHealApplyStatusToOwner.metadata }
                                : null;
                        if (nextMetadata && Boolean(nextMetadata.stackDeltaFromHealingDone)) {
                            nextMetadata.stackDelta = revived;
                        }
                        applyStatus({
                            targetState: actorState,
                            statusId: effect.metadata.onSuccessfulHealApplyStatusToOwner.statusId,
                            duration: effect.metadata.onSuccessfulHealApplyStatusToOwner.duration,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: nextMetadata || effect.metadata.onSuccessfulHealApplyStatusToOwner.metadata || {},
                            fresh: false,
                        });
                    }
                });
                return;
            }

            if (effectType === 'set_hp_from_snapshot') {
                const recipients = resolveRecipients(effect);
                const snapshotKey =
                    typeof effect?.snapshotKey === 'string' ? effect.snapshotKey.trim() : '';
                if (!snapshotKey) return;
                recipients.forEach((recipient) => {
                    if (!recipient?.unit) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    setUnitHpFromSnapshot(recipient.unit, snapshotKey);
                });
                return;
            }

            if (effectType === 'HealthLoss') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    applyHealthLossToUnit(
                        recipient.unit,
                        resolveScalarEffectAmount({
                            effect,
                            actorUnit,
                            targetUnit: recipient.unit,
                        }),
                        {
                            match,
                            sourceSkillId: skill?.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            targetUsername: recipient.username,
                            targetSlot: recipient.slot,
                        }
                    );
                });
                return;
            }

            if (effectType === 'SetHealthCapToCurrentHpIfLower') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    if (!Boolean(effect?.metadata?.cannotBeEvaded) && shouldCancelByEvade(recipient)) {
                        return;
                    }
                    applyHealthCapSetToUnit(recipient.unit, Math.max(0, Number(recipient.unit?.hp) || 0), {
                        match,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        sourceCharacterId: actingCharacterId,
                        targetUsername: recipient.username,
                        targetSlot: recipient.slot,
                        skillClasses: skill.classes || [],
                    });
                });
                return;
            }

            if (effectType === 'destroy_destructible_defense') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    const removedDefense = destroyAllDestructibleDefenseOnUnit(recipient.unit);
                    const applyStatusToOwner = effect?.metadata?.onDestroyedApplyStatusToOwner;
                    if (removedDefense > 0 && applyStatusToOwner?.statusId) {
                        applyStatus({
                            targetState: actorState,
                            targetUnit: actorUnit,
                            statusId: applyStatusToOwner.statusId,
                            duration: applyStatusToOwner.duration,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: applyStatusToOwner.metadata || {},
                            fresh: false,
                        });
                    }
                });
                return;
            }

            if (effectType === 'reduce_destructible_defense') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    const condition = effect?.condition;
                    if (
                        condition &&
                        !doesEffectConditionMatch({
                            condition,
                            actorState,
                            targetState,
                            actorUnit,
                            actorUsername: actingUsername,
                            targetUnit: recipient.unit,
                            targetUsername: recipient.username,
                        })
                    ) {
                        return;
                    }
                    reduceDestructibleDefenseOnUnit(recipient.unit, effect.amount);
                });
                return;
            }

            if (effectType === 'cleanse_harmful') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    cleanseHarmfulStatuses(recipient.unit, effect.count);
                });
                return;
            }

            if (effectType === 'cleanse_statuses') {
                const cleanseTargets =
                    effect?.scope === 'self' && effect?.condition?.scope === 'target'
                        ? reflectRecipients(selectedTargets)
                        : resolveRecipients(effect);
                const recipients = cleanseTargets;
                const maxCountRaw = Number(effect?.count);
                const maxCount = Number.isFinite(maxCountRaw) && maxCountRaw >= 0 ? Math.floor(maxCountRaw) : 0;
                const removeAll = maxCount <= 0;
                const sourceRelation =
                    typeof effect?.sourceRelation === 'string' ? effect.sourceRelation.trim().toLowerCase() : 'any';
                const exactStatusIds = [
                    ...(typeof effect?.statusId === 'string' && effect.statusId ? [effect.statusId] : []),
                    ...(Array.isArray(effect?.statusIdsAny)
                        ? effect.statusIdsAny.filter((entry) => typeof entry === 'string' && entry)
                        : []),
                ];
                const metadataAny = Array.isArray(effect?.metadataAny)
                    ? effect.metadataAny.filter((entry) => typeof entry === 'string' && entry)
                    : [];
                const helpfulOnly = Boolean(effect?.helpfulOnly);
                const sourceSkillClassesAny = Array.isArray(effect?.sourceSkillClassesAny)
                    ? effect.sourceSkillClassesAny
                          .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                          .filter(Boolean)
                    : [];

                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const appliesToSelf = effect?.scope === 'self';
                    const destinationUnit = appliesToSelf ? actorUnit : recipient.unit;
                    if (!destinationUnit || destinationUnit.alive === false) return;
                    const targetState = ensureUnitStateShape(destinationUnit);
                    const conditionTargetState = ensureUnitStateShape(recipient.unit);
                    if (doesTargetIgnoreHelpfulNonDamageEffects(targetState)) {
                        return;
                    }
                    if (hasStatusMetadataFlag(targetState, 'ignoreHarmfulNonDamageEffects')) {
                        return;
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState: conditionTargetState,
                                actorUnit,
                                targetUnit: recipient.unit,
                                actorUsername: actingUsername,
                                targetUsername: recipient.username,
                            })
                        ) {
                            return;
                        }
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? conditionTargetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    let removed = 0;
                    const targetUsername = appliesToSelf ? actingUsername : recipient.username || '';
                    targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                        (status) => {
                            if (!status || (Number(status?.remainingTurns) || 0) <= 0) return true;
                            if (!removeAll && removed >= maxCount) return true;

                            const sourceUsername = status?.sourceUsername || '';
                            const fromEnemy =
                                Boolean(sourceUsername) && Boolean(targetUsername) && sourceUsername !== targetUsername;
                            const fromAlly =
                                Boolean(sourceUsername) && Boolean(targetUsername) && sourceUsername === targetUsername;
                            if (sourceRelation === 'enemy' && !fromEnemy) return true;
                            if (sourceRelation === 'ally' && !fromAlly) return true;
                            if (exactStatusIds.length > 0 && !exactStatusIds.includes(status?.id)) return true;
                            if (Boolean(effect?.harmfulOnly) && !Boolean(status?.metadata?.harmful)) return true;
                            if (metadataAny.length > 0) {
                                const metadata = status?.metadata || {};
                                const hasAny = metadataAny.some((key) => Boolean(metadata?.[key]));
                                if (!hasAny) return true;
                            }
                            if (sourceSkillClassesAny.length > 0) {
                                const stamped = Array.isArray(status?.metadata?._sourceSkillClasses)
                                    ? status.metadata._sourceSkillClasses
                                          .map((entry) =>
                                              typeof entry === 'string' ? entry.trim().toLowerCase() : ''
                                          )
                                          .filter(Boolean)
                                    : [];
                                if (stamped.length > 0) {
                                    const stampedMatch = sourceSkillClassesAny.some((entry) => stamped.includes(entry));
                                    if (!stampedMatch) return true;
                                } else {
                                const sourceSkillId =
                                    typeof status?.sourceSkillId === 'string' ? status.sourceSkillId : '';
                                const sourceUser = typeof status?.sourceUsername === 'string' ? status.sourceUsername : '';
                                const sourceSlot = Number.isInteger(status?.sourceSlot)
                                    ? Number(status.sourceSlot)
                                    : null;
                                if (!sourceSkillId || !sourceUser || !Number.isInteger(sourceSlot)) return true;
                                const sourceUnit = match?.board?.[sourceUser]?.[sourceSlot] || null;
                                if (!sourceUnit || sourceUnit.alive === false) return true;
                                const rosterIndex = Number.isInteger(sourceUnit?.rosterIndex)
                                    ? Number(sourceUnit.rosterIndex)
                                    : null;
                                const sourceCharacter =
                                    Number.isInteger(rosterIndex) && Array.isArray(characters)
                                        ? characters[rosterIndex]
                                        : null;
                                const sourceSkill = Array.isArray(sourceCharacter?.skills)
                                    ? sourceCharacter.skills.find((entry) => entry?.id === sourceSkillId)
                                    : null;
                                const classSet = getSkillClassSet(sourceSkill?.classes || []);
                                const matchesClass = sourceSkillClassesAny.some((entry) => classSet.has(entry));
                                if (!matchesClass) return true;
                                }
                            }

                            removed += 1;
                            return false;
                        }
                    );
                    if (removed > 0) {
                        effect._removedAnyCount = Math.max(0, Number(effect._removedAnyCount) || 0) + removed;
                    }
                });
                const cleanseApplyStatusToOwner = effect?.metadata?.onCleanseApplyStatusToOwner;
                const cleanseApplyStatusToOwnerCondition = effect?.metadata?.onCleanseApplyStatusToOwnerCondition;
                if (
                    Math.max(0, Number(effect?._removedAnyCount) || 0) > 0 &&
                    cleanseApplyStatusToOwner?.statusId &&
                    (
                        !cleanseApplyStatusToOwnerCondition ||
                        doesEffectConditionMatch({
                            condition: cleanseApplyStatusToOwnerCondition,
                            actorState,
                            targetState: actorState,
                            actorUnit,
                            targetUnit: actorUnit,
                            actorUsername: actingUsername,
                            targetUsername: actingUsername,
                        })
                    )
                ) {
                    applyStatus({
                        targetState: actorState,
                        statusId: cleanseApplyStatusToOwner.statusId,
                        duration: cleanseApplyStatusToOwner.duration,
                        sourceSkillId: skill?.id || null,
                        sourceUsername: actingUsername || null,
                        sourceSlot: Number.isInteger(actorSlot) ? actorSlot : null,
                        metadata: cleanseApplyStatusToOwner.metadata || {},
                        fresh: Boolean(cleanseApplyStatusToOwner.fresh),
                    });
                }
                return;
            }

            if (effectType === 'remove_random_chakra') {
                const recipients = resolveRecipients(effect);
                const amount = Math.max(0, Number(effect?.amount) || 0);
                if (amount <= 0) return;
                recipients.forEach((recipient) => {
                    if (!recipient?.username) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    removeRandomChakraFromMatch({
                        match,
                        username: recipient.username,
                        amount,
                        sourceUsername: actingUsername,
                        sourceSkillId: skill?.id || null,
                        sourceSlot: Number.isInteger(actorSlot) ? actorSlot : null,
                    });
                });
                return;
            }

            if (effectType === 'modify_cooldowns') {
                const recipients = resolveRecipients(effect);
                const amount = Number(effect?.amount) || 0;
                const operation =
                    typeof effect?.operation === 'string' ? effect.operation.trim().toLowerCase() : 'add';
                if (!Number.isFinite(amount)) return;
                if (operation !== 'set' && amount === 0) return;
                const includeAllCharacterSkills =
                    Boolean(effect?.includeAllCharacterSkills) ||
                    Boolean(effect?.metadata?.includeAllCharacterSkills);
                const explicitSkillIds = Array.isArray(effect?.skillIds)
                    ? effect.skillIds.filter((entry) => typeof entry === 'string' && entry)
                    : [];
                recipients.forEach((recipient) => {
                    if (skillInterrupted) return;
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    if (rollPerRecipient && Number.isFinite(chance) && chance >= 0 && chance < 100) {
                        if (!rollPercentSuccess(chance)) return;
                    }
                    if (rollPerRecipient && Number.isFinite(activationChance)) {
                        if (!rollPercentSuccess(activationChance)) return;
                    }
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const appliesToSelf = effect?.scope === 'self';
                    const destinationState = appliesToSelf ? actorState : targetState;
                    triggerOnOwnerTargetedBySkillBonuses({
                        match,
                        targetState,
                        targetUnit: recipient.unit,
                        targetUsername: recipient.username,
                        targetSlot: Number.isInteger(recipient?.slot) ? recipient.slot : null,
                        actingUsername,
                        actorSlot,
                        skill,
                    });
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState: destinationState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: appliesToSelf ? false : recipient.username !== actingUsername,
                        })
                    ) {
                        applyOnSkillCounteredOrIgnoredBonuses({
                            match,
                            actorState,
                            ownerUsername: actingUsername,
                            ownerSlot: actorSlot,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceSkillId: skill.id || null,
                        });
                        return;
                    }
                    if (
                        !appliesToSelf &&
                        !Boolean(effect?.metadata?.cannotBeEvaded) &&
                        shouldCancelByEvade(recipient)
                    ) {
                        return;
                    }
                    if (!appliesToSelf && isHarmfulEffect(effect)) {
                        if (skillCannotBeCountered) {
                            // This skill bypasses reactive counter mechanics.
                        } else {
                        const counterCancelled = maybeTriggerReactiveDefenses({
                            match,
                            turnMarker,
                            actingUsername,
                            recipient,
                            actorUnit,
                            skillClasses: skill.classes || [],
                            skillIsHarmful: skillHasHarmfulEffects(skill),
                            sourceSkillId: skill.id || null,
                        });
                        if (counterCancelled) {
                            applyOnSkillCounteredOrIgnoredBonuses({
                                match,
                                actorState,
                                ownerUsername: actingUsername,
                                ownerSlot: actorSlot,
                                sourceUsername: actingUsername,
                                sourceSlot: actorSlot,
                                sourceSkillId: skill.id || null,
                            });
                            return;
                        }
                        }
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    const destinationUnit = appliesToSelf ? actorUnit : recipient.unit;
                    const cooldowns =
                        destinationState.cooldowns && typeof destinationState.cooldowns === 'object'
                            ? destinationState.cooldowns
                            : {};
                    const skillIds = new Set(explicitSkillIds);
                    if (!explicitSkillIds.length) {
                        Object.keys(cooldowns).forEach((skillId) => {
                            if (skillId) {
                                skillIds.add(skillId);
                            }
                        });
                        if (includeAllCharacterSkills) {
                            getCharacterCooldownSkillIds({ characters, unit: destinationUnit }).forEach((skillId) => {
                                skillIds.add(skillId);
                            });
                        }
                    }
                    skillIds.forEach((skillId) => {
                        const current = Math.max(0, Number(cooldowns[skillId]) || 0);
                        let next = current;
                        if (operation === 'set') {
                            next = Math.max(0, amount);
                        } else if (operation === 'max') {
                            next = Math.max(current, Math.max(0, amount));
                        } else if (operation === 'min') {
                            next = Math.max(0, Math.min(current, amount));
                        } else {
                            next = Math.max(0, current + amount);
                        }
                        if (next <= 0) {
                            delete cooldowns[skillId];
                        } else {
                            cooldowns[skillId] = next;
                        }
                    });
                    destinationState.cooldowns = cooldowns;
                });
                return;
            }

            if (effectType === 'trigger_status_effects') {
                const triggerStatusEffectConfig =
                    effect && typeof effect === 'object'
                        ? effect
                        : rawEffect && typeof rawEffect === 'object'
                        ? rawEffect
                        : {};
                const recipients = resolveRecipients(triggerStatusEffectConfig);
                const requestedStatusIds = [
                    ...(typeof triggerStatusEffectConfig?.statusId === 'string' && triggerStatusEffectConfig.statusId
                        ? [triggerStatusEffectConfig.statusId]
                        : []),
                    ...(Array.isArray(triggerStatusEffectConfig?.statusIdsAny)
                        ? triggerStatusEffectConfig.statusIdsAny.filter(
                              (entry) => typeof entry === 'string' && entry
                          )
                        : []),
                ];
                if (!requestedStatusIds.length) return;
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const matchedStatuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                        (status) =>
                            requestedStatusIds.includes(status?.id) && (Number(status?.remainingTurns) || 0) > 0
                    );
                    if (!matchedStatuses.length) return;
                    matchedStatuses.forEach((matchedStatus) => {
                        triggerStoredStatusEffects({
                            match,
                            status: matchedStatus,
                            targetUnit: recipient.unit,
                            targetState,
                            targetUsername: recipient.username,
                            targetSlot: recipient.slot,
                        });
                        if (Boolean(triggerStatusEffectConfig?.consumeMatchedStatus ?? true) && matchedStatus?.id) {
                            consumeStatus(targetState, matchedStatus.id);
                        }
                    });
                });
                return;
            }

            if (effectType === 'extend_status_duration') {
                const recipients = resolveRecipients(effect);
                const requestedStatusIds = [
                    ...(typeof effect?.statusId === 'string' && effect.statusId ? [effect.statusId] : []),
                    ...(Array.isArray(effect?.statusIds)
                        ? effect.statusIds.filter((entry) => typeof entry === 'string' && entry)
                        : []),
                ];
                const additionalTurns = Math.max(0, Number(effect?.additionalTurns) || 0);
                if (!requestedStatusIds.length || additionalTurns <= 0) return;
                let extendedAny = false;
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    const matchingStatuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter(
                        (status) =>
                            requestedStatusIds.includes(status?.id) &&
                            (Number(status?.remainingTurns) || 0) > 0 &&
                            (!Boolean(effect?.sourceMustBeActor) ||
                                (status?.sourceUsername === actingUsername &&
                                    Number(status?.sourceSlot) === Number(actorSlot)))
                    );
                    if (!matchingStatuses.length) return;
                    matchingStatuses.forEach((status) => {
                        status.remainingTurns = Math.max(0, Number(status.remainingTurns) || 0) + additionalTurns;
                    });
                    extendedAny = true;
                    refreshDerivedStatusTooltips(targetState);
                });
                const ownerStatus = effect?.onSuccessfulExtensionApplyStatusToOwner;
                if (extendedAny && ownerStatus?.statusId) {
                    applyStatus({
                        targetState: actorState,
                        targetUnit: actorUnit,
                        statusId: ownerStatus.statusId,
                        duration: ownerStatus.duration,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: ownerStatus.metadata || {},
                        fresh: false,
                    });
                }
                return;
            }

            if (effectType === 'swap_positions') {
                const recipients = resolveRecipients(effect);
                recipients.forEach((recipient) => {
                    if (!recipient?.unit || recipient.unit.alive === false) return;
                    swapBoardPositions({
                        match,
                        unitA: actorUnit,
                        unitB: recipient.unit,
                    });
                });
                return;
            }

            if (effectType === 'gain_chakra_by_last_skill') {
                const gainChakraByLastSkillEffectConfig =
                    effect && typeof effect === 'object'
                        ? effect
                        : rawEffect && typeof rawEffect === 'object'
                        ? rawEffect
                        : {};
                const targetState = ensureUnitStateShape(actorUnit);
                const lastSkillStatus = Array.isArray(targetState.statuses)
                    ? targetState.statuses.find(
                          (status) =>
                              status?.id === gainChakraByLastSkillEffectConfig?.statusId &&
                              (Number(status?.remainingTurns) || 0) > 0
                      )
                    : null;
                const lastSkillId =
                    typeof lastSkillStatus?.metadata?.lastSkillId === 'string'
                        ? lastSkillStatus.metadata.lastSkillId
                        : '';
                const map =
                    gainChakraByLastSkillEffectConfig?.map &&
                    typeof gainChakraByLastSkillEffectConfig.map === 'object'
                        ? gainChakraByLastSkillEffectConfig.map
                        : {};
                const chakraType = typeof map[lastSkillId] === 'string' ? map[lastSkillId] : '';
                if (!chakraType) return;
                applyChakraGainToMatch({
                    match,
                    username: actingUsername,
                    chakraType,
                    amount: gainChakraByLastSkillEffectConfig?.amount || 1,
                });
                return;
            }

            if (effectType === 'gain_chakra') {
                const gainChakraEffectConfig =
                    effect && typeof effect === 'object'
                        ? effect
                        : rawEffect && typeof rawEffect === 'object'
                        ? rawEffect
                        : {};
                if (
                    gainChakraEffectConfig?.evaluateBeforeChannelCancel &&
                    !preChannelCancelChakraGains.has(rawEffect)
                ) {
                    return;
                }
                const amount = Math.max(0, Number(gainChakraEffectConfig?.amount) || 0);
                if (amount <= 0) return;
                if (
                    gainChakraEffectConfig?.condition &&
                    !gainChakraEffectConfig?.evaluateBeforeChannelCancel
                ) {
                    const conditionScope = gainChakraEffectConfig.condition.scope === 'target' ? 'target' : 'self';
                    const conditionRecipients = resolveRecipients({ scope: conditionScope });
                    const conditionMatches = conditionRecipients.some((recipient) => {
                        if (!recipient?.unit || recipient.unit.alive === false) return false;
                        return doesEffectConditionMatch({
                            condition: gainChakraEffectConfig.condition,
                            actorState,
                            targetState: ensureUnitStateShape(recipient.unit),
                            actorUnit,
                            targetUnit: recipient.unit,
                            actorUsername: actingUsername,
                            targetUsername: recipient.username,
                            match,
                        });
                    });
                    if (!conditionMatches) return;
                }
                const rawType =
                    typeof gainChakraEffectConfig?.chakraType === 'string'
                        ? gainChakraEffectConfig.chakraType.trim().toLowerCase()
                        : '';
                const chakraRecipients =
                    gainChakraEffectConfig?.scope && gainChakraEffectConfig.scope !== 'self'
                        ? resolveRecipients(gainChakraEffectConfig).filter((recipient) => recipient?.username)
                        : [{ username: actingUsername }];
                const grantChakra = (username, chakraType) => {
                    applyChakraGainToMatch({
                        match,
                        username,
                        chakraType,
                        amount: 1,
                    });
                };
                if (rawType === 'random') {
                    chakraRecipients.forEach((recipient) => {
                        for (let i = 0; i < amount; i += 1) {
                            const pick = chakraTypes[Math.floor(battleRandom() * chakraTypes.length)];
                            grantChakra(recipient.username, pick);
                        }
                    });
                    return;
                }
                chakraRecipients.forEach((recipient) => {
                    applyChakraGainToMatch({
                        match,
                        username: recipient.username,
                        chakraType: rawType,
                        amount,
                    });
                });
                return;
            }

            if (effectType === 'spend_all_chakra') {
                if (!match || !actingUsername) return;
                match.chakraPools = match.chakraPools || {};
                match.chakraPools[actingUsername] = createEmptyChakraCost();
                return;
            }

            if (effectType === 'drain_chakra') {
                const recipients = resolveRecipients(effect);
                const maxAmount = Math.max(0, Number(effect?.amount) || 0);
                const requestedType =
                    typeof effect?.chakraType === 'string' ? effect.chakraType.trim().toLowerCase() : 'random';
                if (maxAmount <= 0) return;
                recipients.forEach((recipient) => {
                    if (!recipient?.username || recipient.username === actingUsername) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    match.chakraPools = match.chakraPools || {};
                    const targetPool = match.chakraPools[recipient.username] || createEmptyChakraCost();
                    const sourcePool = match.chakraPools[actingUsername] || createEmptyChakraCost();
                    const drainedTypes = [];
                    for (let i = 0; i < maxAmount; i += 1) {
                        const available =
                            requestedType === 'random'
                                ? chakraTypes.filter((type) => (Number(targetPool[type]) || 0) > 0)
                                : chakraTypes.includes(requestedType) && (Number(targetPool[requestedType]) || 0) > 0
                                  ? [requestedType]
                                  : [];
                        if (!available.length) break;
                        const picked = available[Math.floor(battleRandom() * available.length)];
                        targetPool[picked] = Math.max(0, (Number(targetPool[picked]) || 0) - 1);
                        sourcePool[picked] = (Number(sourcePool[picked]) || 0) + 1;
                        drainedTypes.push(picked);
                        recordEnergyLoss(match, { username: recipient.username, type: picked, kind: 'stolen', toUsername: actingUsername, sourceSkillId: skill?.id, sourceSlot: actorSlot });
                    }
                    match.chakraPools[recipient.username] = targetPool;
                    match.chakraPools[actingUsername] = sourcePool;
                    const costOverride = effect?.metadata?.onSuccessfulDrainApplySkillCostOverrideToOwner;
                    if (drainedTypes.length > 0 && costOverride?.statusId) {
                        const storedType = drainedTypes[0];
                        const skillIds = Array.isArray(costOverride.skillIds)
                            ? costOverride.skillIds.filter((entry) => typeof entry === 'string' && entry)
                            : typeof costOverride.skillId === 'string' && costOverride.skillId
                            ? [costOverride.skillId]
                            : [];
                        const randomCostSkillIds = new Set(
                            Array.isArray(costOverride.preserveRandomForSkillIds)
                                ? costOverride.preserveRandomForSkillIds.filter(
                                      (entry) => typeof entry === 'string' && entry
                                  )
                                : []
                        );
                        const overrides = {};
                        skillIds.forEach((skillId) => {
                            overrides[skillId] = {
                                energy: [storedType, ...(randomCostSkillIds.has(skillId) ? ['Random'] : [])],
                            };
                        });
                        applyStatus({
                            targetState: actorState,
                            targetUnit: actorUnit,
                            statusId: costOverride.statusId,
                            duration: costOverride.duration || 99,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: {
                                hidden: true,
                                infiniteDuration: true,
                                storedChakraType: storedType,
                                skillCostOverridesBySkillId: overrides,
                                onOwnerUseSkillTrigger: true,
                                onOwnerUseSkillIdsAny: skillIds,
                                tooltipText:
                                    costOverride.tooltipText ||
                                    `The next matching skill uses ${storedType} energy instead.`,
                            },
                            fresh: false,
                        });
                    }
                });
                return;
            }

            if (effectType === 'drain_chakra_non_bloodline_from_target_to_self') {
                const recipients = resolveRecipients(effect);
                const maxAmount = Math.max(0, Number(effect?.amount) || 0);
                if (maxAmount <= 0) return;
                recipients.forEach((recipient) => {
                    if (!recipient?.username || recipient.username === actingUsername) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    match.chakraPools = match.chakraPools || {};
                    const targetPool = match.chakraPools[recipient.username] || createEmptyChakraCost();
                    const sourcePool = match.chakraPools[actingUsername] || createEmptyChakraCost();
                    const nonBloodlineTypes = ['taijutsu', 'ninjutsu', 'genjutsu'].filter(
                        (type) => (Number(targetPool[type]) || 0) > 0
                    );
                    if (!nonBloodlineTypes.length) return;
                    for (let i = 0; i < maxAmount; i += 1) {
                        const available = ['taijutsu', 'ninjutsu', 'genjutsu'].filter(
                            (type) => (Number(targetPool[type]) || 0) > 0
                        );
                        if (!available.length) break;
                        const picked = available[Math.floor(battleRandom() * available.length)];
                        targetPool[picked] = Math.max(0, (Number(targetPool[picked]) || 0) - 1);
                        sourcePool[picked] = (Number(sourcePool[picked]) || 0) + 1;
                        recordEnergyLoss(match, { username: recipient.username, type: picked, kind: 'stolen', toUsername: actingUsername, sourceSkillId: skill?.id, sourceSlot: actorSlot });
                    }
                    match.chakraPools[recipient.username] = targetPool;
                    match.chakraPools[actingUsername] = sourcePool;
                });
            }

            if (effectType === 'drain_chakra_specific_from_target_to_self') {
                const recipients = resolveRecipients(effect);
                const maxAmount = Math.max(0, Number(effect?.amount) || 0);
                const drainType =
                    typeof effect?.chakraType === 'string' ? effect.chakraType.trim().toLowerCase() : '';
                if (maxAmount <= 0 || !chakraTypes.includes(drainType)) return;
                recipients.forEach((recipient) => {
                    if (!recipient?.username || recipient.username === actingUsername) return;
                    const targetState = ensureUnitStateShape(recipient.unit);
                    if (
                        doesTargetIgnoreSkillByClass({
                            targetState,
                            skillClasses: skill.classes || [],
                            isEnemySkill: recipient.username !== actingUsername,
                        })
                    ) {
                        return;
                    }
                    const condition = effect?.condition;
                    if (condition) {
                        if (
                            !doesEffectConditionMatch({
                                condition,
                                actorState,
                                targetState,
                                actorUnit,
                                actorUsername: actingUsername,
                                targetUnit: recipient.unit,
                                targetUsername: recipient.username,
                            })
                        )
                            return;
                        if (condition.consumeOnMatch && condition.statusId) {
                            const scope = condition.scope === 'target' ? 'target' : 'self';
                            const scopedState = scope === 'target' ? targetState : actorState;
                            consumeStatus(scopedState, condition.statusId);
                        }
                    }
                    match.chakraPools = match.chakraPools || {};
                    const targetPool = match.chakraPools[recipient.username] || createEmptyChakraCost();
                    const sourcePool = match.chakraPools[actingUsername] || createEmptyChakraCost();
                    const available = Math.max(0, Number(targetPool[drainType]) || 0);
                    if (available <= 0) return;
                    const drainAmount = Math.min(maxAmount, available);
                    targetPool[drainType] = available - drainAmount;
                    sourcePool[drainType] = (Number(sourcePool[drainType]) || 0) + drainAmount;
                    for (let i = 0; i < drainAmount; i += 1) {
                        recordEnergyLoss(match, { username: recipient.username, type: drainType, kind: 'stolen', toUsername: actingUsername, sourceSkillId: skill?.id, sourceSlot: actorSlot });
                    }
                    match.chakraPools[recipient.username] = targetPool;
                    match.chakraPools[actingUsername] = sourcePool;
                });
            }
        };
        function applyPendingDamage() {
            const unpierceableBudgetByRecipient = new Map();
            const standardMitigationBudgetByRecipient = new Map();
            const percentMitigationStateByRecipient = new Map();
            const pokemonTypeEffectivenessAppliedRecipients = new Set();
            pendingDamage.forEach((entry) => {
                if (!entry?.recipient?.unit || entry.recipient.unit.alive === false) return;
                const landedOwnerStatus = entry?.onLandedDamageApplyStatusToOwner;
                if (
                    landedOwnerStatus?.statusId &&
                    entry.recipient.username !== actingUsername
                ) {
                    applyStatus({
                        targetState: actorState,
                        targetUnit: actorUnit,
                        statusId: landedOwnerStatus.statusId,
                        duration: landedOwnerStatus.duration,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: landedOwnerStatus.metadata || {},
                        fresh: false,
                    });
                }
                const mitigationBudgetKey = `${entry.recipient.username || ''}:${
                    Number.isInteger(entry.recipient.slot) ? entry.recipient.slot : ''
                }`;
                const recipientKey = `${entry.recipient.username || ''}:${entry.recipient.slot ?? ''}`;
                let adjustedAmount = Math.max(0, Number(entry.amount) || 0);
                let wasSuperEffective = false;
                const targetState = ensureUnitStateShape(entry.recipient.unit);
                const targetCharacter = resolveEffectiveCharacter({
                    characters,
                    rosterIndex: entry.recipient.unit.rosterIndex,
                    actorState: targetState,
                });
                const isPokemonMatchup =
                    String(actorCharacter?.arena || actorCharacter?.universe || '').trim().toLowerCase() === 'pokemon' &&
                    String(targetCharacter?.arena || targetCharacter?.universe || '').trim().toLowerCase() === 'pokemon';
                if (
                    isPokemonMatchup &&
                    entry.recipient.username !== actingUsername &&
                    !entry.fixedDamage &&
                    !pokemonTypeEffectivenessAppliedRecipients.has(recipientKey)
                ) {
                    const moveType = weatherEffectiveMoveType(match, getPokemonMoveType(skill?.classes || []));
                    const defendingTypes = getActivePokemonTypes({
                        character: targetCharacter,
                        unit: entry.recipient.unit,
                    });
                    const effectiveness = getPokemonTypeEffectiveness(moveType, defendingTypes);
                    pokemonTypeEffectivenessAppliedRecipients.add(recipientKey);
                    if (effectiveness.modifier !== 0) {
                        wasSuperEffective = effectiveness.modifier > 0;
                        adjustedAmount = effectiveness.modifier < 0
                            ? Math.max(5, adjustedAmount + effectiveness.modifier)
                            : adjustedAmount + effectiveness.modifier;
                        match._pokemonTypeEffectivenessSequence =
                            Math.max(0, Number(match._pokemonTypeEffectivenessSequence) || 0) + 1;
                        targetState.pokemonTypeEffectivenessEvent = {
                            label: effectiveness.label,
                            modifier: effectiveness.modifier,
                            sourceSkillId: entry.sourceSkillId || skill.id || null,
                            sequence: match._pokemonTypeEffectivenessSequence,
                        };
                    }
                }
                const recipientWasAlive = entry.recipient.unit.alive !== false;
                const dealt = applyDamageToUnit(entry.recipient.unit, adjustedAmount, {
                            match,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            sourceCharacterId: entry.sourceCharacterId,
                            sourceSkillId: entry.sourceSkillId || skill.id || null,
                            targetUsername: entry.recipient.username,
                            targetSlot: entry.recipient.slot,
                            sourceBaseDamage: entry.sourceBaseDamage,
                            skillClasses: entry.skillClasses || skill.classes || [],
                            fixedDamage: Boolean(entry.fixedDamage),
                            ignoreDamageImmunity: Boolean(entry.ignoreDamageImmunity),
                            ignoreAfflictionDamageImmunity: Boolean(entry.ignoreAfflictionDamageImmunity),
                            ignoreDamageReduction:
                                Boolean(entry.ignoreDamageReduction) || Boolean(entry.healthStealDamage),
                            ignoreDestructibleDefense: entry.ignoreDestructibleDefense,
                            unpierceableBudgetMap: unpierceableBudgetByRecipient,
                            unpierceableBudgetKey: mitigationBudgetKey,
                            standardMitigationBudgetMap: standardMitigationBudgetByRecipient,
                            standardMitigationBudgetKey: mitigationBudgetKey,
                            percentMitigationStateMap: percentMitigationStateByRecipient,
                            percentMitigationStateKey: mitigationBudgetKey,
                        });
                // Trainer Red counter-strategy memory: tally how much damage the
                // human player's Pokemon deal to Red's units across the match,
                // so it can be folded into his cross-match "most dangerous
                // opponent" memory once the match ends (see
                // recordTrainerRedBotMemory in server.js). Bot-vs-bot damage and
                // self-inflicted damage are irrelevant here.
                if (
                    dealt > 0 &&
                    match?.specialPveMissionId === 'trainer-red' &&
                    entry.recipient.username !== actingUsername &&
                    !String(actingUsername || '').startsWith('__game_bot__:') &&
                    entry.sourceCharacterId
                ) {
                    if (!match.trainerRedDamageByCharacterId || typeof match.trainerRedDamageByCharacterId !== 'object') {
                        match.trainerRedDamageByCharacterId = {};
                    }
                    match.trainerRedDamageByCharacterId[entry.sourceCharacterId] =
                        (Number(match.trainerRedDamageByCharacterId[entry.sourceCharacterId]) || 0) + dealt;
                }
                if (dealt > 0 && (wasSuperEffective || Boolean(entry.criticalHit))) {
                    const reactiveStatuses = (Array.isArray(targetState.statuses) ? targetState.statuses : [])
                        .filter((status) => {
                            if (!isStatusActiveForMetadata(status, entry.recipient.unit)) return false;
                            return Boolean(status?.metadata?.onOwnerHitBySuperEffectiveOrCritical?.statusId);
                        });
                    reactiveStatuses.forEach((status) => {
                        const reaction = status.metadata.onOwnerHitBySuperEffectiveOrCritical;
                        applyStatus({
                            targetState,
                            targetUnit: entry.recipient.unit,
                            statusId: reaction.statusId,
                            duration: reaction.duration,
                            sourceSkillId: status?.sourceSkillId || null,
                            sourceUsername: entry.recipient.username || null,
                            sourceSlot: Number.isInteger(entry.recipient.slot)
                                ? entry.recipient.slot
                                : null,
                            metadata: reaction.metadata || {},
                            fresh: false,
                        });
                    });
                }
                if (dealt > 0 && entry.healthStealDamage) {
                    applyDirectHpGainToUnit(actorUnit, dealt);
                }
                const onKillApplyStatusToOwner = entry?.onKillApplyStatusToOwner;
                if (
                    recipientWasAlive &&
                    entry.recipient.unit.alive === false &&
                    onKillApplyStatusToOwner?.statusId
                ) {
                    applyStatus({
                        targetState: actorState,
                        targetUnit: actorUnit,
                        statusId: onKillApplyStatusToOwner.statusId,
                        duration: onKillApplyStatusToOwner.duration,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: onKillApplyStatusToOwner.metadata || {},
                        fresh: false,
                    });
                }
                const onSuccess = entry?.onSuccessfulDamageApplyStatusToTarget;
                if (dealt > 0 && onSuccess?.statusId) {
                            applyStatus({
                                targetState: ensureUnitStateShape(entry.recipient.unit),
                        statusId: onSuccess.statusId,
                        duration: onSuccess.duration,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: onSuccess.metadata || {},
                        fresh: false,
                    });
                }
                const ownerSuccessStatuses = [
                    ...(entry?.onSuccessfulDamageApplyStatusToOwner?.statusId
                        ? [entry.onSuccessfulDamageApplyStatusToOwner]
                        : []),
                    ...(Array.isArray(entry?.onSuccessfulDamageApplyStatusesToOwner)
                        ? entry.onSuccessfulDamageApplyStatusesToOwner
                        : []),
                ];
                if (dealt > 0 && ownerSuccessStatuses.length > 0) {
                    ownerSuccessStatuses.forEach((applyStatusToOwner) => {
                        if (
                            applyStatusToOwner.condition &&
                            !doesEffectConditionMatch({
                                condition: applyStatusToOwner.condition,
                                actorState,
                                targetState: ensureUnitStateShape(entry.recipient.unit),
                                actorUnit,
                                targetUnit: entry.recipient.unit,
                                actorUsername: actingUsername,
                                targetUsername: entry.recipient.username,
                            })
                        ) {
                            return;
                        }
                        const nextMetadata =
                            applyStatusToOwner?.metadata && typeof applyStatusToOwner.metadata === 'object'
                                ? { ...applyStatusToOwner.metadata }
                                : {};
                        if (Boolean(nextMetadata.stackDeltaFromDamageDealt)) {
                            nextMetadata.stackDelta = dealt;
                        }
                        applyStatus({
                            targetState: actorState,
                            targetUnit: actorUnit,
                            statusId: applyStatusToOwner.statusId,
                            duration: applyStatusToOwner.duration,
                            sourceSkillId: skill.id || null,
                            sourceUsername: actingUsername,
                            sourceSlot: actorSlot,
                            metadata: nextMetadata,
                            fresh: false,
                        });
                    });
                }
                if (
                    dealt > 0 &&
                    skill.id === 'charmander-scratch' &&
                    Number(entry?.effect?.chance) === 10 &&
                    Number(entry?.effect?.amount) === 10 &&
                    !Boolean(entry?.onSuccessfulDamageApplyStatusToOwner?.statusId) &&
                    !(
                        Array.isArray(entry?.onSuccessfulDamageApplyStatusesToOwner) &&
                        entry.onSuccessfulDamageApplyStatusesToOwner.length > 0
                    )
                ) {
                    applyStatus({
                        targetState: actorState,
                        statusId: 'charmander_evolution_tracker',
                        duration: 99,
                        sourceSkillId: skill.id || null,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: {
                            infiniteDuration: true,
                            charmanderEvolutionProgress: 1,
                            stackMetadataKey: 'charmanderEvolutionProgress',
                            stackDelta: 1,
                            stackMax: 2,
                        },
                        fresh: false,
                    });
                }
                if (dealt > 0) {
                    applyOnTeamMemberSuccessfulDamageBonuses({
                        match,
                        actingUsername,
                        targetUnit: entry.recipient.unit,
                        targetUsername: entry.recipient.username,
                        sourceSkillId: skill.id || null,
                        sourceSkillClasses: entry.skillClasses || skill.classes || [],
                        sourceSlot: actorSlot,
                    });
                }
            });
        }
        resolveCastEffects({
            effects,
            materialize: effect => materializeEffectWithSkillClassChoice(effect, chosenSkillClass),
            canApply: () => !skillInterrupted,
            apply: applySkillEffect,
            afterEffects: applyPendingDamage,
        });


        const applyWaveEvolution = ({ statusId, facePicture, replacements = null, heal = 0 }) => {
            if (hasStatus(actorState, statusId)) return;
            applyStatus({
                targetState: actorState,
                targetUnit: actorUnit,
                statusId,
                duration: 999,
                sourceSkillId: skill.id || null,
                sourceUsername: actingUsername,
                sourceSlot: actorSlot,
                metadata: {
                    infiniteDuration: true,
                    unremovable: true,
                    useEvolvedSkills: true,
                    ...(facePicture ? { facePictureOverride: facePicture } : {}),
                    ...(replacements ? { skillReplacements: replacements } : {}),
                },
                fresh: false,
            });
            if (heal > 0) applyHealToUnit(actorUnit, heal);
        };
        const clefairyTracker = actorState.statuses.find((entry) => entry?.id === 'clefairy_evolution_tracker');
        if (Math.max(0, Number(clefairyTracker?.metadata?.healingProgress) || 0) >= 75) {
            applyWaveEvolution({
                statusId: 'clefairy_clefable_evolution',
                facePicture: clefairyTracker?.metadata?.evolvedFacePicture || null,
            });
        }
        if (skill.id === 'beedrill-envenom') {
            const tracker = actorState.statuses.find((entry) => entry?.id === 'beedrill_evolution_tracker');
            if (tracker?.metadata) {
                tracker.metadata.envenomUses = Math.max(0, Number(tracker.metadata.envenomUses) || 0) + 1;
                if (tracker.metadata.envenomUses >= 2) {
                    applyWaveEvolution({
                        statusId: 'beedrill_mega_evolution',
                        facePicture: tracker.metadata.evolvedFacePicture || null,
                        heal: 25,
                    });
                    applyStatus({
                        targetState: actorState,
                        statusId: 'beedrill_mega_reduction',
                        duration: 999,
                        sourceSkillId: skill.id,
                        sourceUsername: actingUsername,
                        sourceSlot: actorSlot,
                        metadata: { infiniteDuration: true, unremovable: true, unpierceableDamageReductionFlat: 10 },
                        fresh: false,
                    });
                }
            }
        }
        actorState.snapshots = actorState.snapshots || {};
        if (skill.id !== 'clefairy-moonlight' && skill.id !== 'clefable-moonlight') {
            actorState.snapshots._clefairyMoonlightStep = -1;
        }
        actorState.snapshots._clefairyLastSkillId = skill.id || '';
        actorState.snapshots._mewtwoLastSkillId = skill.id || '';

        if (skillHasHarmfulEffects(skill)) {
            actorState.statuses.forEach((status) => {
                if (
                    Boolean(status?.metadata?.taunt) &&
                    Boolean(status?.metadata?.refreshIfIgnoredOnce) &&
                    (Number(status?.remainingTurns) || 0) > 0
                ) {
                    status.metadata = {
                        ...(status.metadata || {}),
                        _attackedWhileTaunted: true,
                    };
                }
            });
        }

        const cooldownTurns = Math.max(0, Number(skill.cooldown) || 0);
        const cooldownReduction = resolveStatusMetadataThresholdAdjustment({
            actorState,
            targetState: actorState,
            config: skill?.metadata?.cooldownReductionFromStatusMetadataThresholds,
            valueKey: 'amount',
        });
        const useScalingCooldownIncrease = Boolean(skill?.metadata?.cooldownIncreaseAfterEachUse);
        const useScalingCooldownBonus =
            useScalingCooldownIncrease && skill?.id ? Math.max(0, getSkillUseCount(actorState, skill.id)) : 0;
        const selfStatusCooldownIncrease = getStatusMetadataSum(actorState, 'newSkillCooldownIncrease');
        const adjustedCooldownTurns = Math.max(
            0,
            cooldownTurns -
                (skill.id === 'pinsir-guillotine' && !guillotineHit ? 2 : 0) -
                Math.max(0, Number(cooldownReduction) || 0) +
                useScalingCooldownBonus +
                selfStatusCooldownIncrease
        );
        if (cooldownSkillId && adjustedCooldownTurns > 0) {
            commitCastCooldown(actorState.cooldowns, cooldownSkillId, adjustedCooldownTurns, { extend: true });
            actorState._cooldownsStartedThisTurn = actorState._cooldownsStartedThisTurn || {};
            actorState._cooldownsStartedThisTurn[cooldownSkillId] = true;
        }
        const cooldownAfterUses = skill?.metadata?.cooldownAfterEveryUses;
        if (cooldownSkillId && cooldownAfterUses && typeof cooldownAfterUses === 'object') {
            const interval = Math.max(0, Number(cooldownAfterUses.interval) || 0);
            const turns = Math.max(0, Number(cooldownAfterUses.turns) || 0);
            const useCount = getSkillUseCount(actorState, skill.id);
            if (interval > 0 && turns > 0 && useCount > 0 && useCount % interval === 0) {
                commitCastCooldown(actorState.cooldowns, cooldownSkillId, turns, { extend: true });
                actorState._cooldownsStartedThisTurn = actorState._cooldownsStartedThisTurn || {};
                actorState._cooldownsStartedThisTurn[cooldownSkillId] = true;
            }
        }
        const usedSkillPenalty = getTeamStatusMetadataMax({
            match,
            username: opponentUsername,
            metadataKey: 'usedSkillCooldownPenalty',
        });
        if (usedSkillPenalty > 0 && cooldownSkillId) {
            actorState.cooldowns = actorState.cooldowns || {};
            actorState.cooldowns[cooldownSkillId] =
                Math.max(0, Number(actorState.cooldowns[cooldownSkillId]) || 0) + usedSkillPenalty;
            actorState._cooldownsStartedThisTurn = actorState._cooldownsStartedThisTurn || {};
            actorState._cooldownsStartedThisTurn[cooldownSkillId] = true;
        }
        const harmfulSkillPenalty = getTeamStatusMetadataMax({
            match,
            username: opponentUsername,
            metadataKey: 'harmfulSkillCooldownPenalty',
        });
        if (harmfulSkillPenalty > 0 && skillHasHarmfulEffects(skill)) {
            const cooldowns = actorState.cooldowns || {};
            Object.keys(cooldowns).forEach((skillId) => {
                cooldowns[skillId] = Math.max(0, Number(cooldowns[skillId]) || 0) + harmfulSkillPenalty;
            });
            actorState.cooldowns = cooldowns;
        }
        if (cooldownSkillId) {
            const nextSkillCooldownAdjustment = getCastStartNextUsedSkillCooldownAdjustment(castStartStatuses);
            if (nextSkillCooldownAdjustment.amount !== 0) {
                actorState.cooldowns = actorState.cooldowns || {};
                const adjustedCooldown = Math.max(
                    0,
                    (Number(actorState.cooldowns[cooldownSkillId]) || 0) + nextSkillCooldownAdjustment.amount
                );
                if (adjustedCooldown <= 0) {
                    delete actorState.cooldowns[cooldownSkillId];
                } else {
                    actorState.cooldowns[cooldownSkillId] = adjustedCooldown;
                }
                nextSkillCooldownAdjustment.statusIdsToConsume.forEach((statusId) => {
                    consumeStatus(actorState, statusId);
                });
            }
        }
        const autoCastCharacter = resolveEffectiveCharacter({
            characters,
            rosterIndex: actorUnit.rosterIndex,
            actorState,
        });
        const activeStatuses = Array.isArray(actorState.statuses) ? actorState.statuses : [];
        activeStatuses.forEach((status) => {
            if (!status || (Number(status?.remainingTurns) || 0) <= 0) return;
            const metadata = status?.metadata || {};
            const autoCastSkillId =
                typeof metadata?.autoCastSkillId === 'string' ? metadata.autoCastSkillId.trim() : '';
            if (!autoCastSkillId) return;
            if (!Boolean(metadata?.autoCastOnApply)) return;
            if (metadata?._autoCastOnApplyTriggeredTurnMarker === turnMarker) return;
            const autoSkillIndex = Array.isArray(autoCastCharacter?.skills)
                ? autoCastCharacter.skills.findIndex((entry) => entry?.id === autoCastSkillId)
                : -1;
            if (autoSkillIndex < 0) return;
            metadata._autoCastOnApplyTriggeredTurnMarker = turnMarker;
            status.metadata = metadata;
            const autoCastTarget =
                typeof metadata?.autoCastTarget === 'string'
                    ? metadata.autoCastTarget.trim().toLowerCase()
                    : 'all-enemy';
            let targetSelection = [];
            if (autoCastTarget === 'self') {
                targetSelection = [{ username: actingUsername, slot: actorSlot }];
            }
            queuedActions.push({
                actorSlot,
                skillIndex: autoSkillIndex,
                targetSelection,
                isAutoCast: true,
            });
        });
    }
    sweepOngoingClassStatuses(match);

    (match.players || []).forEach((player) => {
        const units = match.board?.[player.username] || [];
        player.aliveCount = units.reduce(
            (sum, unit) => sum + (!unit || unit.alive === false || isUnitBanished(unit) ? 0 : 1),
            0
        );
    });
};

const tickStatusesForTurnEnd = ({ match, endingUsername }) => {
    sweepOngoingClassStatuses(match);
    if (!match || !endingUsername) return;
    const players = Array.isArray(match.players) ? match.players : [];
    const turnEndUnpierceableBudgetByRecipient = new Map();
    const turnEndStandardMitigationBudgetByRecipient = new Map();
    const turnEndPercentMitigationStateByRecipient = new Map();
    const triggerSuperMultiSizeBurst = ({ status, actorState, sourceUsername, sourceSlot }) => {
        const burstStatusId =
            typeof status?.metadata?.superMultiSizeBurstStatusId === 'string'
                ? status.metadata.superMultiSizeBurstStatusId
                : '';
        if (!burstStatusId) return;
        const stunDuration = Math.max(0, Number(status?.metadata?.superMultiSizeBurstStunDuration) || 1);
        const defenseStatus = (Array.isArray(actorState?.statuses) ? actorState.statuses : []).find(
            (entry) => entry?.id === burstStatusId && (Number(entry?.remainingTurns) || 0) > 0
        );
        const burstDamage = Math.max(0, Number(defenseStatus?.metadata?.destructibleDefensePoints) || 0);
        if (burstDamage <= 0) return;

        const opponent = players.find((p) => p?.username && p.username !== sourceUsername);
        const opponentUsername = opponent?.username;
        const enemyUnits = Array.isArray(match.board?.[opponentUsername]) ? match.board[opponentUsername] : [];
        enemyUnits.forEach((enemyUnit, enemySlot) => {
            if (!enemyUnit || enemyUnit.alive === false) return;
            const mitigationBudgetKey = `${opponentUsername || ''}:${
                Number.isInteger(enemySlot) ? enemySlot : ''
            }`;
            applyDamageToUnit(enemyUnit, burstDamage, {
                match,
                sourceUsername,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                targetUsername: opponentUsername,
                unpierceableBudgetMap: turnEndUnpierceableBudgetByRecipient,
                unpierceableBudgetKey: mitigationBudgetKey,
                standardMitigationBudgetMap: turnEndStandardMitigationBudgetByRecipient,
                standardMitigationBudgetKey: mitigationBudgetKey,
                percentMitigationStateMap: turnEndPercentMitigationStateByRecipient,
                percentMitigationStateKey: mitigationBudgetKey,
            });
            applyStatus({
                targetState: ensureUnitStateShape(enemyUnit),
                statusId: 'stunned',
                duration: stunDuration,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: sourceUsername || null,
                sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
                metadata: {
                    harmful: true,
                    cannotUseSkills: true,
                    tooltipText: 'This character is stunned.',
                },
                fresh: false,
            });
        });
    };
    players.forEach((player) => {
        const username = player?.username;
        if (!username) return;
        const units = match.board?.[username] || [];
    units.forEach((unit, unitSlot) => {
        const actorState = ensureUnitStateShape(unit);
        const endedOngoingStatuses = new Set();
        const pendingExpireStatuses = [];
        actorState.statuses.forEach((status) => {
                if (!status || (status.remainingTurns || 0) <= 0) return;
                if (status.fresh && !Boolean(status?.metadata?.triggerOnApply)) return;
                const ongoingClass =
                    typeof status?.metadata?.ongoingClass === 'string'
                        ? status.metadata.ongoingClass.trim().toLowerCase()
                        : '';
                const sourceUnit =
                    status?.sourceUsername && Number.isInteger(status?.sourceSlot)
                        ? match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null
                        : null;
                const sourceState = sourceUnit ? ensureUnitStateShape(sourceUnit) : null;
                const sourceDead =
                    Boolean(status?.sourceUsername) &&
                    Number.isInteger(status?.sourceSlot) &&
                    (!sourceUnit || sourceUnit.alive === false);
                const sourceDamageBonusFlat = sourceState
                    ? Number(getStatusMetadataTotals(sourceState).damageBonusFlat) || 0
                    : 0;
                const sourceDamageDebuffFlat = sourceState
                    ? Number(getStatusMetadataTotals(sourceState).damageDebuffFlat) || 0
                    : 0;
                const sourceNonAfflictionDamageBonusFlat = sourceState
                    ? Number(getStatusMetadataTotals(sourceState).nonAfflictionDamageBonusFlat) || 0
                    : 0;
                const sourceNonAfflictionDamageDebuffFlat = sourceState
                    ? Number(getStatusMetadataTotals(sourceState).nonAfflictionDamageDebuffFlat) || 0
                    : 0;
                // Skill class rules (scripts/arena-class-rules.js): Control/Channeled end, Action pauses, and all
                // three end when their user dies. A paused Action effect skips its turn-end effects below.
                const ongoingHalt = getOngoingClassHalt({ match, status, ownerUnit: unit, ownerUsername: username });
                if (ongoingHalt.verdict === 'end' && status?.id) {
                    endedOngoingStatuses.add(status.id);
                    return;
                }
                if (Boolean(status?.metadata?.endIfSourceDies) && sourceDead && status?.id) {
                    endedOngoingStatuses.add(status.id);
                    return;
                }

                const triggerAnchor =
                    status?.metadata?.turnEndTrigger === 'source_turn' ? 'source_turn' : 'owner_turn';
                const shouldTrigger =
                    triggerAnchor === 'source_turn'
                        ? status?.sourceUsername === endingUsername
                        : username === endingUsername;
                if (!shouldTrigger) return;
                // Darkrai's Nightmare: lasts up to 5 turns, with an escalating chance
                // to wear off early at the end of the affected character's own turn
                // (owner_turn is the default anchor above, so this only rolls on
                // their turn, not Darkrai's) - 0% turn 1, 20% turn 2, 40% turn 3,
                // 60% turn 4, 80% turn 5, then the 5-turn cap guarantees it ends.
                if (status?.id === 'darkrai_nightmare_active') {
                    const remainingTurns = Math.max(0, Number(status?.remainingTurns) || 0);
                    const removalChance = Math.max(0, 5 - remainingTurns) * 20;
                    if (battleRandom() * 100 < removalChance) {
                        endedOngoingStatuses.add(status.id);
                        // Early removal also cuts short any of Darkrai's Dark Portal
                        // windows keyed to this exact unit, since Dark Portal's
                        // duration is snapshotted from Nightmare's remaining turns.
                        Object.keys(match.board || {}).forEach((portalUsername) => {
                            const portalUnits = Array.isArray(match.board[portalUsername])
                                ? match.board[portalUsername]
                                : [];
                            portalUnits.forEach((portalUnit) => {
                                if (!portalUnit || portalUnit.alive === false) return;
                                const portalState = ensureUnitStateShape(portalUnit);
                                portalState.statuses = (portalState.statuses || []).filter((entry) => {
                                    if (entry?.id !== 'darkrai_dark_portal_active') return true;
                                    const matchesTarget =
                                        entry?.metadata?.darkraiDarkPortalTargetUsername === username &&
                                        entry?.metadata?.darkraiDarkPortalTargetSlot === unitSlot;
                                    if (!matchesTarget) return true;
                                    applyStatus({
                                        targetState: portalState,
                                        targetUnit: portalUnit,
                                        statusId: 'stunned',
                                        duration: 1,
                                        sourceSkillId: entry?.sourceSkillId || null,
                                        sourceUsername: entry?.sourceUsername || null,
                                        sourceSlot: Number.isInteger(entry?.sourceSlot) ? entry.sourceSlot : null,
                                        metadata: {
                                            harmful: true,
                                            cannotUseSkills: true,
                                            tooltipText: 'This character is stunned.',
                                        },
                                        fresh: false,
                                    });
                                    return false;
                                });
                            });
                        });
                        return;
                    }
                }
                // Darkrai's Bad Dreams: while active, every enemy currently affected
                // by Nightmare takes 20 damage each turn (any player's turn ending,
                // not just Darkrai's or the target's - this check isn't gated behind
                // the owner/source turn anchor above). Pauses automatically whenever
                // an enemy's Nightmare isn't active, and resumes the moment they're
                // nightmared again, since it's a live check every tick, not a snapshot.
                if (status?.id === 'darkrai_bad_dreams_active') {
                    players
                        .filter((entry) => entry?.username && entry.username !== username)
                        .forEach((opponent) => {
                            const enemyUnits = Array.isArray(match.board?.[opponent.username])
                                ? match.board[opponent.username]
                                : [];
                            enemyUnits.forEach((enemyUnit, enemySlot) => {
                                if (!enemyUnit || enemyUnit.alive === false) return;
                                const enemyState = ensureUnitStateShape(enemyUnit);
                                const hasNightmare = (enemyState.statuses || []).some(
                                    (entry) =>
                                        entry?.id === 'darkrai_nightmare_active' &&
                                        (Number(entry?.remainingTurns) || 0) > 0
                                );
                                if (!hasNightmare) return;
                                applyDamageToUnit(enemyUnit, 20, {
                                    match,
                                    sourceSkillId: status?.sourceSkillId || null,
                                    sourceUsername: status?.sourceUsername || username,
                                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : unitSlot,
                                    targetUsername: opponent.username,
                                    targetSlot: enemySlot,
                                    damageDebugReason: 'bad dreams tick',
                                });
                            });
                        });
                    return;
                }
                // Darkrai's Dark Void: if any of the 20 Barrier it granted is still
                // unspent (the affected character never dealt enough outgoing damage
                // to burn through it) by the end of their own turn, Nightmare's
                // passive kicks in - this is the only source of Nightmare.
                if (status?.id === 'darkrai_dark_void_nullify') {
                    const remainingBarrier = Math.max(0, Number(status?.metadata?.barrierPoints) || 0);
                    if (remainingBarrier > 0) {
                        applyStatus({
                            targetState: actorState,
                            targetUnit: unit,
                            statusId: 'darkrai_nightmare_active',
                            duration: 5,
                            sourceSkillId: status?.sourceSkillId || null,
                            sourceUsername: status?.sourceUsername || null,
                            sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                            metadata: {
                                harmful: true,
                                cannotUseHarmfulSkills: true,
                                tooltipText:
                                    'This character cannot use harmful skills due to Nightmare. It has an escalating chance to be removed at the end of their turn.',
                            },
                            fresh: false,
                        });
                    }
                    return;
                }
                if (Boolean(status?.metadata?.advanceAllEnemyPerishEachTurn)) {
                    players
                        .filter((entry) => entry?.username && entry.username !== status?.sourceUsername)
                        .forEach((opponent) => {
                            const enemyUnits = Array.isArray(match.board?.[opponent.username])
                                ? match.board[opponent.username]
                                : [];
                            enemyUnits.forEach((enemyUnit) => {
                                if (!enemyUnit || enemyUnit.alive === false) return;
                                advanceJigglypuffPerishSong({
                                    match,
                                    targetState: ensureUnitStateShape(enemyUnit),
                                    sourceUsername: status?.sourceUsername,
                                    sourceSlot: Number(status?.sourceSlot),
                                });
                            });
                        });
                }
                const turnEndApplyStatusToSelf = status?.metadata?.turnEndApplyStatusToSelf;
                if (turnEndApplyStatusToSelf && typeof turnEndApplyStatusToSelf === 'object') {
                    const skippedSkillId =
                        typeof turnEndApplyStatusToSelf.skipIfOwnerUsedSkillIdThisTurn === 'string'
                            ? turnEndApplyStatusToSelf.skipIfOwnerUsedSkillIdThisTurn
                            : '';
                    if (
                        skippedSkillId &&
                        actorState?.snapshots?._lastUsedSkillIdThisTurn === skippedSkillId
                    ) {
                        return;
                    }
                    applyStatus({
                        targetState: actorState,
                        statusId: turnEndApplyStatusToSelf.statusId,
                        duration: turnEndApplyStatusToSelf.duration,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        metadata: resolveMetadataScaledFromSourceStatus(turnEndApplyStatusToSelf.metadata || {}, status),
                        fresh: Boolean(turnEndApplyStatusToSelf.fresh),
                    });
                }
                const turnEndApplyStatusToAllies = Array.isArray(status?.metadata?.turnEndApplyStatusToAllies)
                    ? status.metadata.turnEndApplyStatusToAllies
                    : [];
                if (turnEndApplyStatusToAllies.length > 0) {
                    const allyUnits = Array.isArray(match.board?.[username]) ? match.board[username] : [];
                    allyUnits.forEach((allyUnit) => {
                        if (!allyUnit || allyUnit.alive === false) return;
                        const allyState = ensureUnitStateShape(allyUnit);
                        turnEndApplyStatusToAllies.forEach((entry) => {
                            if (!entry || !entry.statusId) return;
                            if (
                                entry.condition &&
                                !doesEffectConditionMatch({
                                    actorState: actorState,
                                    targetState: allyState,
                                    actorUnit: unit,
                                    targetUnit: allyUnit,
                                    actorUsername: username,
                                    targetUsername: username,
                                    condition: entry.condition,
                                })
                            ) {
                                return;
                            }
                            applyStatus({
                                targetState: allyState,
                                statusId: entry.statusId,
                                duration: entry.duration,
                                sourceSkillId: status?.sourceSkillId || null,
                                sourceUsername: status?.sourceUsername || null,
                                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                                metadata: resolveMetadataScaledFromSourceStatus(entry.metadata || {}, status),
                                fresh: Boolean(entry.fresh),
                            });
                        });
                    });
                }
                const turnEndApplyStatusToEnemies = Array.isArray(status?.metadata?.turnEndApplyStatusToEnemies)
                    ? status.metadata.turnEndApplyStatusToEnemies
                    : [];
                if (turnEndApplyStatusToEnemies.length > 0) {
                    const opponent = players.find((p) => p?.username && p.username !== username);
                    const opponentUsername = opponent?.username;
                    const enemyUnits = Array.isArray(match.board?.[opponentUsername])
                        ? match.board[opponentUsername]
                        : [];
                    enemyUnits.forEach((enemyUnit, enemySlot) => {
                        if (!enemyUnit || enemyUnit.alive === false) return;
                        const enemyState = ensureUnitStateShape(enemyUnit);
                        turnEndApplyStatusToEnemies.forEach((entry) => {
                            if (!entry || !entry.statusId) return;
                            if (
                                entry.condition &&
                                !doesEffectConditionMatch({
                                    actorState: actorState,
                                    targetState: enemyState,
                                    actorUnit: unit,
                                    targetUnit: enemyUnit,
                                    actorUsername: username,
                                    targetUsername: opponentUsername,
                                    condition: entry.condition,
                                })
                            ) {
                                return;
                            }
                            applyStatus({
                                targetState: enemyState,
                                statusId: entry.statusId,
                                duration: entry.duration,
                                sourceSkillId: status?.sourceSkillId || null,
                                sourceUsername: status?.sourceUsername || null,
                                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                                metadata: resolveMetadataScaledFromSourceStatus(entry.metadata || {}, status),
                                fresh: Boolean(entry.fresh),
                            });
                        });
                    });
                }
                const turnEndApplyStatusesToRandomEnemy = Array.isArray(
                    status?.metadata?.turnEndApplyStatusesToRandomEnemy
                )
                    ? status.metadata.turnEndApplyStatusesToRandomEnemy.filter(
                          (entry) => entry && typeof entry === 'object' && entry.statusId
                      )
                    : [];
                const turnEndApplyStatusToRandomEnemy =
                    turnEndApplyStatusesToRandomEnemy.length > 0
                        ? null
                        : status?.metadata?.turnEndApplyStatusToRandomEnemy;
                if (turnEndApplyStatusesToRandomEnemy.length > 0 || turnEndApplyStatusToRandomEnemy?.statusId) {
                    const opponent = players.find((p) => p?.username && p.username !== username);
                    const opponentUsername = opponent?.username;
                    const enemyUnits = Array.isArray(match.board?.[opponentUsername])
                        ? match.board[opponentUsername]
                        : [];
                    const aliveEnemyEntries = enemyUnits
                        .map((enemyUnit, enemySlot) => ({ enemyUnit, enemySlot }))
                        .filter((entry) => entry?.enemyUnit && entry.enemyUnit.alive !== false);
                    if (aliveEnemyEntries.length > 0) {
                        const trackingMetadataKey =
                            typeof turnEndApplyStatusToRandomEnemy?.trackingMetadataKey === 'string' &&
                            turnEndApplyStatusToRandomEnemy.trackingMetadataKey
                                ? turnEndApplyStatusToRandomEnemy.trackingMetadataKey
                                : turnEndApplyStatusesToRandomEnemy.find(
                                      (entry) =>
                                          typeof entry?.trackingMetadataKey === 'string' &&
                                          entry.trackingMetadataKey
                                  )?.trackingMetadataKey || '_lastRandomStatusEnemyKey';
                        const lastKey =
                            typeof status?.metadata?.[trackingMetadataKey] === 'string'
                                ? status.metadata[trackingMetadataKey]
                                : '';
                        const targetStrategy =
                            typeof turnEndApplyStatusToRandomEnemy?.targetStrategy === 'string' &&
                            turnEndApplyStatusToRandomEnemy.targetStrategy
                                ? turnEndApplyStatusToRandomEnemy.targetStrategy
                                : turnEndApplyStatusesToRandomEnemy.find(
                                      (entry) => typeof entry?.targetStrategy === 'string' && entry.targetStrategy
                                  )?.targetStrategy || '';
                        const mustChangeTarget =
                            Boolean(turnEndApplyStatusToRandomEnemy?.mustChangeTarget) ||
                            turnEndApplyStatusesToRandomEnemy.some((entry) => Boolean(entry?.mustChangeTarget));
                        const picked = pickTrackedEnemyEntry({
                            aliveEnemyEntries,
                            opponentUsername,
                            strategy: targetStrategy,
                            previousKey: lastKey,
                            mustChangeTarget,
                        });
                        if (picked?.enemyUnit) {
                            if (status?.metadata && typeof status.metadata === 'object') {
                                status.metadata[trackingMetadataKey] =
                                    `${opponentUsername}:${picked.enemySlot}`;
                            }
                            const pickedState = ensureUnitStateShape(picked.enemyUnit);
                            const entries =
                                turnEndApplyStatusesToRandomEnemy.length > 0
                                    ? turnEndApplyStatusesToRandomEnemy
                                    : [turnEndApplyStatusToRandomEnemy];
                            entries.forEach((entry) => {
                                if (
                                    !doesEffectConditionMatch({
                                        condition: entry?.condition,
                                        actorState,
                                        targetState: pickedState,
                                        actorUnit: unit,
                                        targetUnit: picked.enemyUnit,
                                        actorUsername: username,
                                        targetUsername: opponentUsername,
                                    })
                                ) {
                                    return;
                                }
                                applyStatus({
                                    targetState: pickedState,
                                    statusId: entry.statusId,
                                    duration: entry.duration,
                                    sourceSkillId: status?.sourceSkillId || null,
                                    sourceUsername: status?.sourceUsername || null,
                                    sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                                    metadata: entry.metadata || {},
                                    fresh: Boolean(entry.fresh),
                                });
                            });
                        }
                    }
                }
                const turnEndEffectsToRandomEnemy = Array.isArray(status?.metadata?.turnEndEffectsToRandomEnemy)
                    ? status.metadata.turnEndEffectsToRandomEnemy.filter(
                          (entry) =>
                              entry &&
                              typeof entry === 'object' &&
                              Array.isArray(entry.effects) &&
                              entry.effects.length > 0
                      )
                    : [];
                const turnEndEffectToRandomEnemy =
                    turnEndEffectsToRandomEnemy.length > 0
                        ? null
                        : status?.metadata?.turnEndEffectToRandomEnemy;
                if (turnEndEffectsToRandomEnemy.length > 0 || Array.isArray(turnEndEffectToRandomEnemy?.effects)) {
                    const opponent = players.find((p) => p?.username && p.username !== username);
                    const opponentUsername = opponent?.username;
                    const enemyUnits = Array.isArray(match.board?.[opponentUsername])
                        ? match.board[opponentUsername]
                        : [];
                    const aliveEnemyEntries = enemyUnits
                        .map((enemyUnit, enemySlot) => ({ enemyUnit, enemySlot }))
                        .filter((entry) => entry?.enemyUnit && entry.enemyUnit.alive !== false);
                    if (aliveEnemyEntries.length > 0) {
                        const trackingMetadataKey =
                            typeof turnEndEffectToRandomEnemy?.trackingMetadataKey === 'string' &&
                            turnEndEffectToRandomEnemy.trackingMetadataKey
                                ? turnEndEffectToRandomEnemy.trackingMetadataKey
                                : turnEndEffectsToRandomEnemy.find(
                                      (entry) =>
                                          typeof entry?.trackingMetadataKey === 'string' &&
                                          entry.trackingMetadataKey
                                  )?.trackingMetadataKey || '_lastRandomStatusEnemyKey';
                        const lastKey =
                            typeof status?.metadata?.[trackingMetadataKey] === 'string'
                                ? status.metadata[trackingMetadataKey]
                                : '';
                        const targetStrategy =
                            typeof turnEndEffectToRandomEnemy?.targetStrategy === 'string' &&
                            turnEndEffectToRandomEnemy.targetStrategy
                                ? turnEndEffectToRandomEnemy.targetStrategy
                                : turnEndEffectsToRandomEnemy.find(
                                      (entry) => typeof entry?.targetStrategy === 'string' && entry.targetStrategy
                                  )?.targetStrategy || '';
                        const mustChangeTarget =
                            Boolean(turnEndEffectToRandomEnemy?.mustChangeTarget) ||
                            turnEndEffectsToRandomEnemy.some((entry) => Boolean(entry?.mustChangeTarget));
                        const picked = pickTrackedEnemyEntry({
                            aliveEnemyEntries,
                            opponentUsername,
                            strategy: targetStrategy,
                            previousKey: lastKey,
                            mustChangeTarget,
                        });
                        if (picked?.enemyUnit) {
                            if (status?.metadata && typeof status.metadata === 'object') {
                                status.metadata[trackingMetadataKey] =
                                    `${opponentUsername}:${picked.enemySlot}`;
                            }
                            const entries =
                                turnEndEffectsToRandomEnemy.length > 0
                                    ? turnEndEffectsToRandomEnemy
                                    : [turnEndEffectToRandomEnemy];
                            entries.forEach((entry) => {
                                const pickedState = ensureUnitStateShape(picked.enemyUnit);
                                if (
                                    !doesEffectConditionMatch({
                                        condition: entry?.condition,
                                        actorState,
                                        targetState: pickedState,
                                        actorUnit: unit,
                                        targetUnit: picked.enemyUnit,
                                        actorUsername: username,
                                        targetUsername: opponentUsername,
                                    })
                                ) {
                                    return;
                                }
                                applyTriggeredEffectsToRecipients({
                                    effects: entry.effects,
                                    match,
                                    status,
                                    recipients: [
                                        {
                                            unit: picked.enemyUnit,
                                            slot: picked.enemySlot,
                                            username: opponentUsername,
                                        },
                                    ],
                                });
                            });
                        }
                    }
                }
                if (Boolean(status?.metadata?.removeEnemyAfflictionStatusesOnTurnEnd)) {
                    cleanseEnemyAfflictionStatuses(
                        unit,
                        username,
                        status?.metadata?.removeEnemyAfflictionStatusesOnTurnEndCount
                    );
                }
                // Paused by the sweep at the start of this turn end, or now: a stun that covered this turn wears
                // off during the turn end, but the effect still skips this turn.
                if (ongoingHalt.verdict === 'pause' || status.halted) return;
                const skipTurnEndDamageAfterCast = Boolean(
                    status?.metadata?._skipNextTurnEndDamageAfterCast
                );
                if (skipTurnEndDamageAfterCast) {
                    status.metadata = {
                        ...(status.metadata || {}),
                        _skipNextTurnEndDamageAfterCast: false,
                    };
                }
                const baseTurnEndDamage = skipTurnEndDamageAfterCast
                    ? 0
                    : Math.max(0, Number(status?.metadata?.turnEndDamage) || 0);
                let turnEndDamage = baseTurnEndDamage;

                if (baseTurnEndDamage > 0) {
                    actorState.statuses.forEach((s) => {
                        if (
                            s &&
                            (Number(s.remainingTurns) || 0) > 0 &&
                            s.metadata?.statusTurnEndDamageBonus &&
                            typeof s.metadata.statusTurnEndDamageBonus === 'object'
                        ) {
                            const bonusConfig = s.metadata.statusTurnEndDamageBonus[status.id];
                            if (bonusConfig) {
                                if (Number.isFinite(bonusConfig.flat)) {
                                    turnEndDamage += bonusConfig.flat;
                                }
                                if (Number.isFinite(bonusConfig.multiplier)) {
                                    turnEndDamage *= bonusConfig.multiplier;
                                }
                                if (
                                    Number.isFinite(bonusConfig.flatPerStack) &&
                                    Number.isFinite(bonusConfig.stackValue)
                                ) {
                                    const stacks = baseTurnEndDamage / bonusConfig.stackValue;
                                    turnEndDamage += stacks * bonusConfig.flatPerStack;
                                }
                            }
                        }
                    });
                }

                const turnEndIsAffliction = Boolean(status?.metadata?.afflictionDamage);
                const fixedTurnEndDamage = Boolean(status?.metadata?.fixedTurnEndDamage);
                const ignoreSourceNonAfflictionDamageBonus = Boolean(
                    status?.metadata?.ignoreSourceNonAfflictionDamageBonus
                );
                if (baseTurnEndDamage > 0 && !fixedTurnEndDamage) {
                    turnEndDamage = Math.max(
                        0,
                        baseTurnEndDamage +
                            sourceDamageBonusFlat -
                            sourceDamageDebuffFlat +
                            (turnEndIsAffliction || ignoreSourceNonAfflictionDamageBonus
                                ? 0
                                : sourceNonAfflictionDamageBonusFlat - sourceNonAfflictionDamageDebuffFlat)
                    );
                }
                if (
                    turnEndDamage > 0 &&
                    Boolean(status?.metadata?.doubleTurnEndDamageIfTargetStunned) &&
                    hasActiveStunLikeEffect(actorState)
                ) {
                    turnEndDamage *= 2;
                }
                const sourceOutgoingCap = sourceState ? getOutgoingDamageCap(sourceState, sourceUnit) : null;
                if (sourceOutgoingCap !== null && !fixedTurnEndDamage) {
                    turnEndDamage = Math.min(turnEndDamage, sourceOutgoingCap);
                }
                if (turnEndDamage > 0) {
                    const affliction = turnEndIsAffliction;
                    const mitigationBudgetKey = `${username || ''}:${Number.isInteger(unitSlot) ? unitSlot : ''}`;
                    const dealt = applyDamageToUnit(unit, turnEndDamage, {
                        match,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        targetUsername: username,
                        afflictionDamage: affliction,
                        damageDebugReason: 'turn end',
                        fixedDamage: fixedTurnEndDamage,
                        ignoreDamageImmunity: Boolean(status?.metadata?.ignoreDamageImmunity),
                        ignoreAfflictionDamageImmunity: Boolean(
                            status?.metadata?.ignoreAfflictionDamageImmunity
                        ),
                        ignoreDamageReduction:
                            affliction || Boolean(status?.metadata?.ignoreTargetDamageReduction),
                        ignoreDestructibleDefense:
                            affliction || Boolean(status?.metadata?.ignoreTargetDestructibleDefense),
                        unpierceableBudgetMap: turnEndUnpierceableBudgetByRecipient,
                        unpierceableBudgetKey: mitigationBudgetKey,
                        standardMitigationBudgetMap: turnEndStandardMitigationBudgetByRecipient,
                        standardMitigationBudgetKey: mitigationBudgetKey,
                        percentMitigationStateMap: turnEndPercentMitigationStateByRecipient,
                        percentMitigationStateKey: mitigationBudgetKey,
                    });
                    const periodicSourceSkillId = status?.sourceSkillId || null;
                    if (
                        dealt > 0 &&
                        status?.sourceUsername &&
                        Number.isInteger(status?.sourceSlot) &&
                        ['koffing-smog', 'koffing-weezing-smog'].includes(
                            periodicSourceSkillId
                        )
                    ) {
                        applyOnTeamMemberSuccessfulDamageBonuses({
                            match,
                            actingUsername: status.sourceUsername,
                            targetUnit: unit,
                            targetUsername: username,
                            targetSlot: unitSlot,
                            sourceSkillId: periodicSourceSkillId,
                            sourceSkillClasses: ['Poison', 'Special', 'Affliction', 'Ranged', 'Instant'],
                            sourceSlot: status.sourceSlot,
                        });
                    }
                    const drainRandomChakraFromSelfCount = Math.max(
                        0,
                        Number(status?.metadata?.onSuccessfulTurnEndDamageDrainRandomChakraFromSelf) || 0
                    );
                    if (dealt > 0 && drainRandomChakraFromSelfCount > 0 && username) {
                        moveRandomChakra({
                            match,
                            fromUsername: username,
                            count: drainRandomChakraFromSelfCount,
                        });
                    }
                    const onSuccessTurnEndApplyStatusToSelf =
                        status?.metadata?.onSuccessfulTurnEndDamageApplyStatusToSelf;
                    if (dealt > 0 && onSuccessTurnEndApplyStatusToSelf?.statusId) {
                        applyStatus({
                            targetState: actorState,
                            statusId: onSuccessTurnEndApplyStatusToSelf.statusId,
                            duration: onSuccessTurnEndApplyStatusToSelf.duration,
                            sourceSkillId: status?.sourceSkillId || null,
                            sourceUsername: status?.sourceUsername || null,
                            sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                            metadata: onSuccessTurnEndApplyStatusToSelf.metadata || {},
                            fresh: false,
                        });
                    }

                    const transformationChance = Number(status?.metadata?.transformationChance) || 0;
                    if (transformationChance > 0 && battleRandom() < transformationChance) {
                        const transformationId = status?.metadata?.transformationCharacterId;
                        const transformationFace = status?.metadata?.transformationFacePicture;
                        if (transformationId) {
                            applyStatus({
                                targetState: actorState,
                                statusId: `transformation_into_${transformationId}_permanent`,
                                duration: 999,
                                metadata: {
                                    infiniteDuration: true,
                                    effectiveCharacterId: transformationId,
                                    facePictureOverride: transformationFace,
                                    unremovable: true,
                                    tooltipText: `This character has been turned into ${transformationId.replace(/-/g, ' ')}.`,
                                },
                            });
                        }
                    }
                }
                if (Boolean(status?.metadata?.turnEndDestroyDestructibleDefense)) {
                    destroyAllDestructibleDefenseOnUnit(unit);
                }

                const baseTurnEndRandomEnemyDamage = Math.max(
                    0,
                    Number(status?.metadata?.turnEndRandomEnemyDamage) || 0
                );
                const randomEnemyIsAffliction = hasSkillClass(
                    status?.metadata?.turnEndRandomEnemySkillClasses || [],
                    'affliction'
                );
                const adjustedRandomEnemyDamage =
                    baseTurnEndRandomEnemyDamage > 0
                        ? Math.max(
                              0,
                              baseTurnEndRandomEnemyDamage +
                                  sourceDamageBonusFlat -
                                  sourceDamageDebuffFlat +
                                  (randomEnemyIsAffliction ||
                                  Boolean(status?.metadata?.ignoreSourceNonAfflictionDamageBonus)
                                      ? 0
                                      : sourceNonAfflictionDamageBonusFlat - sourceNonAfflictionDamageDebuffFlat)
                          )
                        : 0;
                const cappedRandomEnemyDamage =
                    sourceState && getOutgoingDamageCap(sourceState, sourceUnit) !== null
                        ? Math.min(adjustedRandomEnemyDamage, getOutgoingDamageCap(sourceState, sourceUnit))
                        : adjustedRandomEnemyDamage;
                if (cappedRandomEnemyDamage > 0) {
                    const opponent = players.find((p) => p?.username && p.username !== username);
                    const opponentUsername = opponent?.username;
                    const enemyUnits = Array.isArray(match.board?.[opponentUsername])
                        ? match.board[opponentUsername]
                        : [];
                    const aliveEnemyEntries = enemyUnits
                        .map((enemyUnit, enemySlot) => ({ enemyUnit, enemySlot }))
                        .filter((entry) => entry?.enemyUnit && entry.enemyUnit.alive !== false);
                    if (aliveEnemyEntries.length > 0) {
                        const preferredStatusId =
                            typeof status?.metadata?.preferEnemyWithStatusId === 'string'
                                ? status.metadata.preferEnemyWithStatusId
                                : '';
                        const preferredEntries = preferredStatusId
                            ? aliveEnemyEntries.filter((entry) =>
                                  hasStatus(ensureUnitStateShape(entry.enemyUnit), preferredStatusId)
                              )
                            : [];
                        let pool = preferredEntries.length > 0 ? preferredEntries : aliveEnemyEntries;
                        if (Boolean(status?.metadata?.turnEndRandomEnemyMustChangeTarget)) {
                            const lastKey =
                                typeof status?.metadata?._lastRandomEnemyKey === 'string'
                                    ? status.metadata._lastRandomEnemyKey
                                    : '';
                            if (lastKey && pool.length > 1) {
                                const filtered = pool.filter(
                                    (entry) => `${opponentUsername}:${entry.enemySlot}` !== lastKey
                                );
                                if (filtered.length > 0) {
                                    pool = filtered;
                                }
                            }
                        }
                        const picked = pool[Math.floor(battleRandom() * pool.length)];
                        if (picked?.enemyUnit) {
                            if (status?.metadata && typeof status.metadata === 'object') {
                                status.metadata._lastRandomEnemyKey = `${opponentUsername}:${picked.enemySlot}`;
                            }
                            const pickedState = ensureUnitStateShape(picked.enemyUnit);
                            const pickedHasPreferredStatus =
                                preferredStatusId && hasStatus(pickedState, preferredStatusId);
                            const mitigationBudgetKey = `${opponentUsername || ''}:${
                                Number.isInteger(picked?.enemySlot) ? picked.enemySlot : ''
                            }`;
                            applyDamageToUnit(picked.enemyUnit, cappedRandomEnemyDamage, {
                                match,
                                sourceSkillId: status?.sourceSkillId || null,
                                sourceUsername: username,
                                sourceSlot: unitSlot,
                                targetUsername: opponentUsername,
                                afflictionDamage: randomEnemyIsAffliction,
                                skillClasses: status?.metadata?.turnEndRandomEnemySkillClasses || [],
                                damageDebugReason: 'turn end random',
                                ignoreDamageImmunity:
                                    Boolean(status?.metadata?.turnEndRandomEnemyIgnoreDamageImmunity) ||
                                    (Boolean(status?.metadata?.turnEndRandomEnemyIgnoreDamageImmunityIfPreferredStatus) &&
                                        pickedHasPreferredStatus),
                                ignoreDamageReduction: Boolean(status?.metadata?.turnEndRandomEnemyIgnoreDamageReduction),
                                ignoreDestructibleDefense: Boolean(
                                    status?.metadata?.turnEndRandomEnemyIgnoreDestructibleDefense
                                ),
                                unpierceableBudgetMap: turnEndUnpierceableBudgetByRecipient,
                                unpierceableBudgetKey: mitigationBudgetKey,
                                standardMitigationBudgetMap: turnEndStandardMitigationBudgetByRecipient,
                                standardMitigationBudgetKey: mitigationBudgetKey,
                                percentMitigationStateMap: turnEndPercentMitigationStateByRecipient,
                                percentMitigationStateKey: mitigationBudgetKey,
                            });
                            const executeThreshold = Number(
                                status?.metadata?.turnEndRandomEnemyExecuteBelowHpThreshold
                            );
                            if (
                                Number.isFinite(executeThreshold) &&
                                executeThreshold >= 0 &&
                                picked.enemyUnit.alive !== false &&
                                Math.max(0, Number(picked.enemyUnit.hp) || 0) <= executeThreshold
                            ) {
                                picked.enemyUnit.hp = 0;
                                picked.enemyUnit.alive = false;
                                triggerTeamMemberDeathHooks({
                                    match,
                                    deadUsername: opponentUsername,
                                    deadSlot: picked.enemySlot,
                                });
                                triggerOwnerDeathHooks({
                                    unit: picked.enemyUnit,
                                    match,
                                    username: opponentUsername,
                                    slot: picked.enemySlot,
                                });
                                triggerSourceKillHooks({
                                    match,
                                    sourceUsername: username,
                                    sourceSlot: unitSlot,
                                    targetUsername: opponentUsername,
                                    sourceSkillId: status?.sourceSkillId || null,
                                    sourceSkillClasses: status?.metadata?.turnEndRandomEnemySkillClasses || [],
                                });
                            }
                        }
                    }
                }

                const turnEndDrainNonBloodlineToSource = Math.max(
                    0,
                    Number(status?.metadata?.turnEndDrainNonBloodlineToSource) || 0
                );
                if (
                    turnEndDrainNonBloodlineToSource > 0 &&
                    status?.sourceUsername &&
                    status.sourceUsername !== username
                ) {
                    match.chakraPools = match.chakraPools || {};
                    const ownerPool = match.chakraPools[username] || createEmptyChakraCost();
                    const sourcePool = match.chakraPools[status.sourceUsername] || createEmptyChakraCost();
                    for (let i = 0; i < turnEndDrainNonBloodlineToSource; i += 1) {
                        const available = ['taijutsu', 'ninjutsu', 'genjutsu'].filter(
                            (type) => (Number(ownerPool[type]) || 0) > 0
                        );
                        if (!available.length) break;
                        const picked = available[Math.floor(battleRandom() * available.length)];
                        ownerPool[picked] = Math.max(0, (Number(ownerPool[picked]) || 0) - 1);
                        sourcePool[picked] = (Number(sourcePool[picked]) || 0) + 1;
                    }
                    match.chakraPools[username] = ownerPool;
                    match.chakraPools[status.sourceUsername] = sourcePool;
                }

                const sourceUnitForHeal =
                    status?.sourceUsername && Number.isInteger(status?.sourceSlot)
                        ? match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null
                        : null;
                const turnEndHealPercentCurrent = Number(status?.metadata?.turnEndHealPercentCurrent) || 0;
                if (turnEndHealPercentCurrent > 0) {
                    const currentHp = Math.max(0, Number(unit?.hp) || 0);
                    const healAmount = (currentHp * turnEndHealPercentCurrent) / 100;
                    applyHealToUnit(unit, healAmount, {
                        sourceState: sourceUnitForHeal ? ensureUnitStateShape(sourceUnitForHeal) : null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        sourceSkillId: status?.sourceSkillId || null,
                        onSuccessfulHealApplyStatusToOwner:
                            status?.metadata?.onTurnEndHealApplyStatusToOwner || null,
                    });
                }
                const turnEndHealFlat = Math.max(0, Number(status?.metadata?.turnEndHealFlat) || 0);
                if (turnEndHealFlat > 0) {
                    applyHealToUnit(unit, turnEndHealFlat, {
                        sourceState: sourceUnitForHeal ? ensureUnitStateShape(sourceUnitForHeal) : null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        sourceSkillId: status?.sourceSkillId || null,
                        onSuccessfulHealApplyStatusToOwner:
                            status?.metadata?.onTurnEndHealApplyStatusToOwner || null,
                    });
                }
                const turnEndHealthLoss = Math.max(0, Number(status?.metadata?.turnEndHealthLoss) || 0);
                if (turnEndHealthLoss > 0) {
                    applyHealthLossToUnit(unit, turnEndHealthLoss, {
                        match,
                        sourceSkillId: status?.sourceSkillId || null,
                        targetUsername: username,
                        targetSlot: unitSlot,
                        damageDebugReason: 'turn end health loss',
                    });
                }
                const delayedDamage = Math.max(0, Number(status?.metadata?.delayedDamage) || 0);
                if (
                    delayedDamage > 0 &&
                    Boolean(status?.metadata?.delayEnemyDamageUntilExpire) &&
                    Math.max(0, Number(status?.remainingTurns) || 0) <= 1
                ) {
                    applyHealthLossToUnit(unit, delayedDamage, {
                        match,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                        targetUsername: username,
                        targetSlot: unitSlot,
                        damageDebugLabel:
                            typeof status?.metadata?.sourceSkillName === 'string'
                                ? status.metadata.sourceSkillName
                                : 'Delayed Damage',
                        damageDebugReason: 'delayed',
                    });
                    status.metadata = {
                        ...(status.metadata || {}),
                        delayedDamage: 0,
                    };
                }
                const turnEndHealthCapLoss = Math.max(
                    0,
                    Number(status?.metadata?.turnEndHealthCapLoss) || 0
                );
                if (turnEndHealthCapLoss > 0) {
                    applyHealthCapLossToUnit(unit, turnEndHealthCapLoss, {
                        match,
                        targetUsername: username,
                        targetSlot: unitSlot,
                    });
                }
                const turnEndDamageFromSourceCurrentHp = Boolean(
                    status?.metadata?.turnEndDamageFromSourceCurrentHp
                );
                if (
                    turnEndDamageFromSourceCurrentHp &&
                    status?.sourceUsername &&
                    Number.isInteger(status?.sourceSlot)
                ) {
                    const sourceUnit =
                        match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null;
                    const sourceCurrentHp = Math.max(0, Number(sourceUnit?.hp) || 0);
                    if (sourceCurrentHp > 0) {
                        const mitigationBudgetKey = `${username || ''}:${Number.isInteger(unitSlot) ? unitSlot : ''}`;
                        applyDamageToUnit(unit, sourceCurrentHp, {
                            match,
                            sourceUsername: status.sourceUsername,
                            sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                            targetUsername: username,
                            afflictionDamage: Boolean(status?.metadata?.afflictionDamage),
                            ignoreDamageReduction: Boolean(status?.metadata?.ignoreTargetDamageReduction),
                            ignoreDestructibleDefense: Boolean(
                                status?.metadata?.ignoreTargetDestructibleDefense
                            ),
                            unpierceableBudgetMap: turnEndUnpierceableBudgetByRecipient,
                            unpierceableBudgetKey: mitigationBudgetKey,
                            standardMitigationBudgetMap: turnEndStandardMitigationBudgetByRecipient,
                            standardMitigationBudgetKey: mitigationBudgetKey,
                            percentMitigationStateMap: turnEndPercentMitigationStateByRecipient,
                            percentMitigationStateKey: mitigationBudgetKey,
                        });
                    }
                }
                const turnEndGainChakra = status?.metadata?.turnEndGainChakra;
                if (turnEndGainChakra?.chakraType) {
                    applyChakraGainToMatch({
                        match,
                        username,
                        chakraType: turnEndGainChakra.chakraType,
                        amount: Math.max(0, Number(turnEndGainChakra.amount) || 1),
                    });
                }
                const turnEndSetHpToRaw = Number(status?.metadata?.turnEndSetHpTo);
                if (Number.isFinite(turnEndSetHpToRaw)) {
                    const nextHp = Math.max(0, turnEndSetHpToRaw);
                    const wasAlive = unit.alive !== false;
                    unit.hp = nextHp;
                    if (unit.hp <= 0) {
                        unit.alive = false;
                    }
                    if (wasAlive && unit.alive === false) {
                        triggerTeamMemberDeathHooks({
                            match,
                            deadUsername: username,
                            deadSlot: unitSlot,
                        });
                        triggerOwnerDeathHooks({
                            unit,
                            match,
                            username,
                            slot: unitSlot,
                        });
                    }
                }
                const turnEndModifyCooldownsSelf =
                    status?.metadata?.turnEndModifyCooldownsSelf &&
                    typeof status.metadata.turnEndModifyCooldownsSelf === 'object'
                        ? status.metadata.turnEndModifyCooldownsSelf
                        : null;
                if (turnEndModifyCooldownsSelf && username === endingUsername && !isUnitBanished(unit)) {
                    const cooldowns =
                        actorState.cooldowns && typeof actorState.cooldowns === 'object'
                            ? actorState.cooldowns
                            : {};
                    const operation =
                        typeof turnEndModifyCooldownsSelf.operation === 'string'
                            ? turnEndModifyCooldownsSelf.operation.trim().toLowerCase()
                            : 'add';
                    const amount = Number(turnEndModifyCooldownsSelf.amount) || 0;
                    const skillIds = Array.isArray(turnEndModifyCooldownsSelf.skillIds)
                        ? turnEndModifyCooldownsSelf.skillIds.filter((entry) => typeof entry === 'string' && entry)
                        : [];
                    skillIds.forEach((skillId) => {
                        const current = Math.max(0, Number(cooldowns[skillId]) || 0);
                        let next = current;
                        if (operation === 'set') {
                            next = Math.max(0, amount);
                        } else if (operation === 'max') {
                            next = Math.max(current, Math.max(0, amount));
                        } else if (operation === 'min') {
                            next = Math.max(0, Math.min(current, amount));
                        } else {
                            next = Math.max(0, current + amount);
                        }
                        if (next <= 0) {
                            delete cooldowns[skillId];
                        } else {
                            cooldowns[skillId] = next;
                        }
                    });
                    actorState.cooldowns = cooldowns;
                }
                const defenseRestoreConfig =
                    status?.metadata?.destructibleDefenseRestore &&
                    typeof status.metadata.destructibleDefenseRestore === 'object'
                        ? status.metadata.destructibleDefenseRestore
                        : null;
                if (defenseRestoreConfig && username === endingUsername) {
                    const turnsLeft = Math.max(0, Number(status?.metadata?._destructibleDefenseRestoreTurnsLeft) || 0);
                    if (turnsLeft > 0) {
                        const currentPoints = Math.max(
                            0,
                            Number(status?.metadata?.destructibleDefensePoints) || 0
                        );
                        const nextTurnsLeft = Math.max(0, turnsLeft - 1);
                        if (currentPoints > 0) {
                            if (nextTurnsLeft <= 0) {
                                const restoreTo = Math.max(
                                    0,
                                    Number(defenseRestoreConfig?.restoreTo) || currentPoints
                                );
                                status.metadata = {
                                    ...(status.metadata || {}),
                                    destructibleDefensePoints: restoreTo,
                                    _destructibleDefenseRestoreTurnsLeft: 0,
                                };
                            } else {
                                status.metadata = {
                                    ...(status.metadata || {}),
                                    _destructibleDefenseRestoreTurnsLeft: nextTurnsLeft,
                                };
                            }
                        } else {
                            status.metadata = {
                                ...(status.metadata || {}),
                                _destructibleDefenseRestoreTurnsLeft: 0,
                            };
                        }
                    }
                }
            });
            actorState.statuses = actorState.statuses
                .map((status) => {
                    if (!status || (status.remainingTurns || 0) <= 0) return null;
                    if (status?.id && endedOngoingStatuses.has(status.id)) return null;
                    const remaining = Number(status?.remainingTurns) || 0;
                    if (remaining >= 99 || Boolean(status?.metadata?.infiniteDuration)) {
                        if (status.fresh) {
                            return { ...status, fresh: false };
                        }
                        return status;
                    }
                    const durationAnchor =
                        status?.metadata?.turnDurationAnchor === 'source_turn'
                            ? 'source_turn'
                            : 'owner_turn';
                    const shouldTickDuration =
                        durationAnchor === 'source_turn'
                            ? status?.sourceUsername === endingUsername
                            : username === endingUsername;
                    if (!shouldTickDuration) {
                        return status;
                    }
                    if (
                        Boolean(status?.metadata?.skipFirstTurnEndTick) &&
                        !Boolean(status?.metadata?._skipFirstTurnEndTickConsumed)
                    ) {
                        return {
                            ...status,
                            fresh: false,
                            metadata: {
                                ...(status.metadata || {}),
                                _skipFirstTurnEndTickConsumed: true,
                            },
                        };
                    }
                    if (status.fresh && !Boolean(status?.metadata?.triggerOnApply)) {
                        return { ...status, fresh: false };
                    }
                if (status.fresh && Boolean(status?.metadata?.triggerOnApply)) {
                    const nextRemaining = (status.remainingTurns || 0) - 1;
                    if (nextRemaining <= 0) {
                        triggerSuperMultiSizeBurst({
                            status,
                            actorState,
                            sourceUsername: username,
                            sourceSlot: unitSlot,
                        });
                        triggerStoredStatusEffects({
                            match,
                            status,
                            targetUnit: unit,
                            targetState: actorState,
                            targetUsername: username,
                            targetSlot: unitSlot,
                            pendingStatuses: pendingExpireStatuses,
                        });
                    }
                    if (nextRemaining <= 0) {
                        queueExpireReplacementStatuses({
                            pendingExpireStatuses,
                            sourceStatus: status,
                            actorState,
                            targetState: actorState,
                            actorUnit: unit,
                            targetUnit: unit,
                            actorUsername: username,
                            targetUsername: username,
                            replacements:
                                status?.metadata?.onExpireApplyStatusesToSelf ||
                                status?.metadata?.onExpireApplyStatusToSelf,
                        });
                    }
                        return {
                            ...status,
                            fresh: false,
                            remainingTurns: nextRemaining,
                        };
                    }
                    const nextRemaining = (status.remainingTurns || 0) - 1;
                    if (
                        nextRemaining <= 0 &&
                        Boolean(status?.metadata?.refreshIfIgnoredOnce) &&
                        !Boolean(status?.metadata?._refreshIfIgnoredOnceConsumed) &&
                        !Boolean(status?.metadata?._attackedWhileTaunted)
                    ) {
                        return {
                            ...status,
                            fresh: false,
                            remainingTurns: 1,
                            metadata: {
                                ...(status.metadata || {}),
                                _refreshIfIgnoredOnceConsumed: true,
                            },
                        };
                    }
                    const turnEndRandomizeConfig =
                        status?.metadata?.turnEndRandomizeMetadataKeyFromOptions &&
                        typeof status.metadata.turnEndRandomizeMetadataKeyFromOptions === 'object'
                            ? status.metadata.turnEndRandomizeMetadataKeyFromOptions
                            : null;
                    if (nextRemaining <= 0 && turnEndRandomizeConfig) {
                        const metadataKey =
                            typeof turnEndRandomizeConfig.metadataKey === 'string' && turnEndRandomizeConfig.metadataKey
                                ? turnEndRandomizeConfig.metadataKey
                                : '';
                        const options = Array.isArray(turnEndRandomizeConfig.options)
                            ? turnEndRandomizeConfig.options
                            : Array.isArray(turnEndRandomizeConfig.values)
                            ? turnEndRandomizeConfig.values
                            : [];
                        if (metadataKey && options.length > 0) {
                            const currentValue = status?.metadata?.[metadataKey];
                            const chosenValue = chooseRandomOption(
                                options.filter(
                                    (entry) => !Boolean(turnEndRandomizeConfig.excludeCurrentValue) || entry !== currentValue
                                ),
                                currentValue
                            );
                            status.metadata = {
                                ...(status.metadata || {}),
                                [metadataKey]: chosenValue,
                            };
                            if (
                                typeof status?.metadata?.tooltipTextTemplate === 'string' &&
                                status.metadata.tooltipTextTemplate
                            ) {
                                status.metadata.tooltipText = renderTooltipTemplate(
                                    status.metadata.tooltipTextTemplate,
                                    status.metadata
                                );
                            }
                            const resetDuration = Math.max(
                                1,
                                Number(turnEndRandomizeConfig.resetDuration) || 1
                            );
                            return {
                                ...status,
                                fresh: false,
                                remainingTurns: resetDuration,
                            };
                        }
                    }
                    if (nextRemaining <= 0) {
                        triggerSuperMultiSizeBurst({
                            status,
                            actorState,
                            sourceUsername: username,
                            sourceSlot: unitSlot,
                        });
                        triggerStoredStatusEffects({
                            match,
                            status,
                            targetUnit: unit,
                            targetState: actorState,
                            targetUsername: username,
                            targetSlot: unitSlot,
                            pendingStatuses: pendingExpireStatuses,
                        });
                    }
                    if (nextRemaining <= 0) {
                        queueExpireReplacementStatuses({
                            pendingExpireStatuses,
                            sourceStatus: status,
                            actorState,
                            targetState: actorState,
                            actorUnit: unit,
                            targetUnit: unit,
                            actorUsername: username,
                            targetUsername: username,
                            replacements:
                                status?.metadata?.onExpireApplyStatusesToSelf ||
                                status?.metadata?.onExpireApplyStatusToSelf,
                        });
                    }
                    return { ...status, remainingTurns: nextRemaining };
                })
                .filter((status) => status && (status.remainingTurns || 0) > 0);
            if (pendingExpireStatuses.length > 0) {
                actorState.statuses.push(...pendingExpireStatuses);
            }
            refreshDerivedStatusTooltips(actorState);
        });
        if (username === endingUsername) {
            units.forEach((unit) => {
                if (!unit) return;
                const actorState = ensureUnitStateShape(unit);
                actorState.snapshots.ownerTurnEndHp = Math.max(0, Number(unit?.hp) || 0);
                actorState.snapshots._lastUsedSkillIdThisTurn = '';
            });
        }
    });
    // A removed Rock Tomb mark cannot expire, but its shield still ends with the opponent's turn.
    players.forEach((player) => {
        if (!player?.username || player.username === endingUsername) return;
        (match.board?.[player.username] || []).forEach((unit) => {
            const state = unit?.state;
            if (!state || !hasStatus(state, 'pinsir_rock_tomb_defense')) return;
            state.statuses = state.statuses.filter((status) => status.id !== 'pinsir_rock_tomb_defense');
            refreshDerivedStatusTooltips(state);
        });
    });
};

const applyOnTeamMemberUseSkillBonuses = ({ match, actorState, actingUsername, skill, skillIsMental }) => {
    if (!match || !actorState || !actingUsername || !skill) return;
    const teamUnits = Array.isArray(match.board?.[actingUsername]) ? match.board[actingUsername] : [];
    if (!teamUnits.length) return;
    const costCountCache = new Map();

    const getCountForTypes = (energyTypes = []) => {
        const key = Array.isArray(energyTypes)
            ? energyTypes
                  .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
                  .filter(Boolean)
                  .join('|')
            : '';
        if (!key) return 0;
        if (costCountCache.has(key)) return costCountCache.get(key);
        const count = getEffectiveEnergyCostCountForTypes(skill, actorState, energyTypes);
        costCountCache.set(key, count);
        return count;
    };

    teamUnits.forEach((teamUnit, teamSlot) => {
        if (!teamUnit || teamUnit.alive === false) return;
        const teamState = ensureUnitStateShape(teamUnit);
        (Array.isArray(teamState.statuses) ? teamState.statuses : []).forEach((status) => {
            const remaining = Number(status?.remainingTurns) || 0;
            if (remaining <= 0) return;
            const metadata = status?.metadata || {};
            const teamUseSkillClassesAny = Array.isArray(metadata.onTeamMemberUseSkillClassesAny)
                ? metadata.onTeamMemberUseSkillClassesAny
                      .map((entry) => normalizeSkillClassName(entry))
                      .filter(Boolean)
                : [];
            const teamSkillMatchesClassFilter =
                teamUseSkillClassesAny.length === 0 ||
                teamUseSkillClassesAny.some((entry) => hasSkillClass(skill?.classes || [], entry));
            if (!teamSkillMatchesClassFilter) return;

            const onTeamMemberUseSkillApplyStatusToOwner = metadata.onTeamMemberUseSkillApplyStatusToOwner;
            if (onTeamMemberUseSkillApplyStatusToOwner?.statusId) {
                const energyTypes = Array.isArray(onTeamMemberUseSkillApplyStatusToOwner.energyTypes)
                    ? onTeamMemberUseSkillApplyStatusToOwner.energyTypes
                    : chakraTypes;
                const matchCount = getCountForTypes(energyTypes);
                if (matchCount > 0) {
                    const nextMetadata = {
                        ...(onTeamMemberUseSkillApplyStatusToOwner.metadata || {}),
                    };
                    const scaleMetadataKeys = Array.isArray(
                        onTeamMemberUseSkillApplyStatusToOwner.scaleMetadataKeys
                    )
                        ? onTeamMemberUseSkillApplyStatusToOwner.scaleMetadataKeys.filter(
                              (key) => typeof key === 'string' && key
                          )
                        : [];
                    scaleMetadataKeys.forEach((key) => {
                        nextMetadata[key] = (Number(nextMetadata[key]) || 0) * matchCount;
                    });
                    applyStatus({
                        targetState: actorState,
                        statusId: onTeamMemberUseSkillApplyStatusToOwner.statusId,
                        duration: onTeamMemberUseSkillApplyStatusToOwner.duration,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername: actingUsername || status?.sourceUsername || null,
                        sourceSlot: Number.isInteger(teamSlot)
                            ? teamSlot
                            : Number.isInteger(status?.sourceSlot)
                            ? status.sourceSlot
                            : null,
                        metadata: nextMetadata,
                        fresh: false,
                    });
                }
            }
        });
    });
};

const applyOnEnemyTeamMemberUseSkillBonuses = ({
    match,
    actorState,
    actingUsername,
    actorUnit = null,
    skill,
    skillIsMental,
}) => {
    if (!match || !actorState || !actingUsername || !skill) return;
    const opponent = (match.players || []).find((player) => player?.username && player.username !== actingUsername);
    const opponentUsername = opponent?.username;
    const opponentTeamUnits = opponentUsername ? match.board?.[opponentUsername] || [] : [];
    if (!opponentTeamUnits.length) return;
    if (
        actorUnit &&
        actorUnit.alive !== false &&
        hasStatusMetadataFlag(ensureUnitStateShape(actorUnit), 'ignoreEnemyNonDamageEffects')
    ) {
        return;
    }
    opponentTeamUnits.forEach((teamUnit, teamSlot) => {
        if (!teamUnit || teamUnit.alive === false) return;
        const teamState = ensureUnitStateShape(teamUnit);
        (Array.isArray(teamState.statuses) ? teamState.statuses : []).forEach((status) => {
            if (!isStatusActiveForMetadata(status, teamUnit)) return;
            const metadata = status?.metadata || {};
            const applyStatusToTarget = metadata.onEnemyTeamMemberUseSkillApplyStatusToTarget;
            if (!applyStatusToTarget?.statusId) return;
            const classFilter = Array.isArray(metadata.onEnemyTeamMemberUseSkillClassesAny)
                ? metadata.onEnemyTeamMemberUseSkillClassesAny
                      .map((entry) => normalizeSkillClassName(entry))
                      .filter(Boolean)
                : [];
            if (
                classFilter.length > 0 &&
                !classFilter.some((entry) => hasSkillClass(skill?.classes || [], entry))
            ) {
                return;
            }
            applyStatus({
                targetState: actorUnit ? ensureUnitStateShape(actorUnit) : teamState,
                statusId: applyStatusToTarget.statusId,
                duration: applyStatusToTarget.duration,
                sourceSkillId: resolveTriggeredEffectSourceSkillId({
                    status,
                    config: applyStatusToTarget,
                    fallbackSkillId: skill?.id || null,
                }),
                sourceUsername: opponentUsername || status?.sourceUsername || null,
                sourceSlot: Number.isInteger(teamSlot)
                    ? teamSlot
                    : Number.isInteger(status?.sourceSlot)
                    ? status.sourceSlot
                    : null,
                metadata: applyStatusToTarget.metadata || {},
                fresh: false,
            });
        });
    });
};

const applyOnTeamMemberSuccessfulDamageBonuses = ({
    match,
    actingUsername,
    targetUnit,
    targetUsername,
    targetSlot = null,
    sourceSkillId = null,
    sourceSkillClasses = [],
    sourceSlot = null,
}) => {
    if (!match || !actingUsername || !targetUnit || !targetUsername) return;
    const teamUnits = Array.isArray(match.board?.[actingUsername]) ? match.board[actingUsername] : [];
    if (!teamUnits.length) return;
    const targetState = ensureUnitStateShape(targetUnit);
    if (
        targetUsername !== actingUsername &&
        hasStatusMetadataFlag(targetState, 'ignoreEnemyNonDamageEffects')
    ) {
        return;
    }
    teamUnits.forEach((teamUnit, teamSlot) => {
        if (!teamUnit || teamUnit.alive === false) return;
        const teamState = ensureUnitStateShape(teamUnit);
        (Array.isArray(teamState.statuses) ? teamState.statuses : []).forEach((status) => {
            if (!isStatusActiveForMetadata(status, teamUnit)) return;
            const metadata = status?.metadata || {};
            const applyStatusToTarget = metadata.onTeamMemberSuccessfulDamageApplyStatusToTarget;
            const applyRandomStatusToTarget =
                metadata.onTeamMemberSuccessfulDamageApplyRandomStatusToTarget;
            if (
                !applyStatusToTarget?.statusId &&
                !applyRandomStatusToTarget?.statusOptions?.length
            ) {
                return;
            }
            if (
                Boolean(metadata.onTeamMemberSuccessfulDamageOwnerOnly) &&
                Number(teamSlot) !== Number(sourceSlot)
            ) {
                return;
            }
            const classFilter = Array.isArray(metadata.onTeamMemberSuccessfulDamageSkillClassesAny)
                ? metadata.onTeamMemberSuccessfulDamageSkillClassesAny
                      .map((entry) => normalizeSkillClassName(entry))
                      .filter(Boolean)
                : [];
            if (
                classFilter.length > 0 &&
                !classFilter.some((entry) => hasSkillClass(sourceSkillClasses, entry))
            ) {
                return;
            }
            if (
                applyStatusToTarget?.condition &&
                !doesEffectConditionMatch({
                    condition: applyStatusToTarget.condition,
                    actorState: teamState,
                    targetState,
                    actorUnit: teamUnit,
                    targetUnit,
                    actorUsername: actingUsername,
                    targetUsername,
                })
            ) {
                return;
            }
            if (applyStatusToTarget?.statusId) {
                applyStatus({
                    targetState,
                    statusId: applyStatusToTarget.statusId,
                    duration: applyStatusToTarget.duration,
                    sourceSkillId: resolveTriggeredEffectSourceSkillId({
                        status,
                        config: applyStatusToTarget,
                        fallbackSkillId: sourceSkillId,
                    }),
                    sourceUsername: status?.sourceUsername || actingUsername || null,
                    sourceSlot: Number.isInteger(status?.sourceSlot)
                        ? status.sourceSlot
                        : Number.isInteger(teamSlot)
                        ? teamSlot
                        : null,
                    metadata: applyStatusToTarget.metadata || {},
                    fresh: false,
                });
            }
            if (applyRandomStatusToTarget?.statusOptions?.length) {
                const chancePercent = Number(applyRandomStatusToTarget.chancePercent);
                if (
                    Number.isFinite(chancePercent) &&
                    chancePercent >= 0 &&
                    chancePercent < 100 &&
                    !rollPercentSuccess(chancePercent)
                ) {
                    // No gas effect this time.
                } else {
                    const statusOptions = applyRandomStatusToTarget.statusOptions.filter((entry) => entry?.statusId);
                    const pickedStatus = pickRandomEntry(statusOptions);
                    if (pickedStatus?.statusId) {
                        applyStatus({
                            targetState,
                            statusId: pickedStatus.statusId,
                            duration: pickedStatus.duration,
                            sourceSkillId: resolveTriggeredEffectSourceSkillId({
                                status,
                                config: pickedStatus,
                                fallbackSkillId: sourceSkillId,
                            }),
                            sourceUsername: status?.sourceUsername || actingUsername || null,
                            sourceSlot: Number.isInteger(status?.sourceSlot)
                                ? status.sourceSlot
                                : Number.isInteger(teamSlot)
                                ? teamSlot
                                : null,
                            metadata: pickedStatus.metadata || {},
                            fresh: false,
                        });
                    }
                }
            }
            const bonusDamage = Math.max(0, Number(applyStatusToTarget?.damageToTarget) || 0);
            if (bonusDamage > 0) {
                applyDamageToUnit(targetUnit, bonusDamage, {
                    match,
                    sourceUsername: status?.sourceUsername || actingUsername || null,
                    sourceSlot: Number.isInteger(status?.sourceSlot)
                        ? status.sourceSlot
                        : Number.isInteger(teamSlot)
                        ? teamSlot
                        : null,
                    sourceSkillId: resolveTriggeredEffectSourceSkillId({
                        status,
                        config: applyStatusToTarget,
                        fallbackSkillId: sourceSkillId,
                    }),
                    targetUsername,
                    targetSlot,
                    afflictionDamage: Boolean(applyStatusToTarget.afflictionDamage),
                    ignoreDamageReduction: Boolean(applyStatusToTarget.ignoreDamageReduction),
                    ignoreDestructibleDefense: Boolean(applyStatusToTarget.ignoreDestructibleDefense),
                    ignoreDamageImmunity: Boolean(applyStatusToTarget.ignoreDamageImmunity),
                    ignoreAfflictionDamageImmunity: Boolean(applyStatusToTarget.ignoreAfflictionDamageImmunity),
                });
            }
        });
    });
};

const applyOnTeamMemberDamageTakenBonuses = ({
    match,
    actingUsername,
    targetUnit,
    targetUsername,
    targetSlot = null,
    targetHpBefore = null,
    sourceSkillId = null,
    sourceSkillClasses = [],
    sourceSlot = null,
    afflictionDamage = false,
}) => {
    if (!match || !actingUsername || !targetUnit || !targetUsername) return;
    const teamUnits = Array.isArray(match.board?.[targetUsername]) ? match.board[targetUsername] : [];
    if (!teamUnits.length) return;
    if (
        targetUsername !== actingUsername &&
        hasStatusMetadataFlag(ensureUnitStateShape(targetUnit), 'ignoreEnemyNonDamageEffects')
    ) {
        return;
    }
    teamUnits.forEach((teamUnit, teamSlot) => {
        if (!teamUnit || teamUnit.alive === false) return;
        const teamState = ensureUnitStateShape(teamUnit);
        (Array.isArray(teamState.statuses) ? teamState.statuses : []).forEach((status) => {
            if (!isStatusActiveForMetadata(status, teamUnit)) return;
            const metadata = status?.metadata || {};
            const applyStatusToSelf = metadata.onTeamMemberDamageTakenApplyStatusToOwner;
            if (!applyStatusToSelf?.statusId) return;
            if (Boolean(applyStatusToSelf.ownerOnly) && Number(teamSlot) !== Number(targetSlot)) {
                return;
            }
            if (Boolean(applyStatusToSelf.allyOnly) && Number(teamSlot) === Number(targetSlot)) {
                return;
            }
            if (Boolean(applyStatusToSelf.enemyOnly) && actingUsername === targetUsername) return;
            if (afflictionDamage && Boolean(applyStatusToSelf.nonAfflictionOnly)) return;
            const targetCurrentHp = Math.max(0, Number(targetUnit?.hp) || 0);
            const targetHpBeforeDamage = Number.isFinite(Number(targetHpBefore))
                ? Math.max(0, Number(targetHpBefore) || 0)
                : targetCurrentHp;
            const targetHpAtMost = Number(applyStatusToSelf.targetCurrentHpAtMost);
            if (Number.isFinite(targetHpAtMost) && targetCurrentHp > targetHpAtMost) return;
            const targetHpBeforeAtLeast = Number(applyStatusToSelf.targetPreviousHpAtLeast);
            if (Number.isFinite(targetHpBeforeAtLeast) && targetHpBeforeDamage < targetHpBeforeAtLeast) return;
            const classFilter = Array.isArray(metadata.onTeamMemberDamageTakenSkillClassesAny)
                ? metadata.onTeamMemberDamageTakenSkillClassesAny
                      .map((entry) => normalizeSkillClassName(entry))
                      .filter(Boolean)
                : [];
            if (
                classFilter.length > 0 &&
                !classFilter.some((entry) => hasSkillClass(sourceSkillClasses, entry))
            ) {
                return;
            }
            applyStatus({
                targetState: teamState,
                statusId: applyStatusToSelf.statusId,
                duration: applyStatusToSelf.duration,
                sourceSkillId: resolveTriggeredEffectSourceSkillId({
                    status,
                    config: applyStatusToSelf,
                    fallbackSkillId: sourceSkillId,
                }),
                sourceUsername: targetUsername || status?.sourceUsername || actingUsername || null,
                sourceSlot: Number.isInteger(teamSlot)
                    ? teamSlot
                    : Number.isInteger(status?.sourceSlot)
                    ? status.sourceSlot
                    : Number.isInteger(sourceSlot)
                    ? sourceSlot
                    : null,
                metadata: applyStatusToSelf.metadata || {},
                fresh: false,
            });
        });
    });
};

const applyOnOwnerDamagedByBaseDamageBonuses = ({
    match,
    targetState,
    targetUnit,
    sourceUsername,
    targetUsername,
    sourceSkillId = null,
    sourceSlot = null,
    sourceBaseDamage = 0,
}) => {
    if (!targetState || !targetUnit) return;
    const statuses = Array.isArray(targetState.statuses) ? targetState.statuses : [];
    statuses.forEach((status) => {
        if (!isStatusActiveForMetadata(status, targetUnit)) return;
        const metadata = status?.metadata || {};
        const trigger = metadata.onOwnerDamagedByBaseDamageAtLeastApplyStatusToOwner;
        if (!trigger?.statusId) return;
        if (Boolean(trigger.enemyOnly) && sourceUsername === targetUsername) return;
        const threshold = Math.max(0, Number(trigger.threshold) || 0);
        if (Math.max(0, Number(sourceBaseDamage) || 0) < threshold) return;
        if (Boolean(trigger.oncePerOwnerTurn) && targetState?.snapshots) {
            const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[targetUsername || '']) || 0);
            const key = [
                targetUsername || '',
                Number.isInteger(status?.sourceSlot) ? status.sourceSlot : '',
                turnCount,
                status?.id || '',
            ].join('|');
            if (targetState.snapshots._ownerDamageThresholdOwnerTurnTriggerKey === key) return;
            targetState.snapshots._ownerDamageThresholdOwnerTurnTriggerKey = key;
        }
        if (Boolean(trigger.oncePerSourceSkillPerTurn) && sourceSkillId && targetState?.snapshots) {
            const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[sourceUsername || '']) || 0);
            const key = [
                targetUsername || '',
                sourceUsername || '',
                Number.isInteger(sourceSlot) ? sourceSlot : '',
                sourceSkillId,
                turnCount,
                status?.id || '',
            ].join('|');
            if (targetState.snapshots._ownerDamageThresholdTriggerKey === key) return;
            targetState.snapshots._ownerDamageThresholdTriggerKey = key;
        }
        const nextMetadata =
            trigger.metadata && typeof trigger.metadata === 'object' ? { ...trigger.metadata } : {};
        if (Boolean(nextMetadata.stackDeltaFromDamageTaken)) {
            nextMetadata.stackDelta = Math.max(0, Number(sourceBaseDamage) || 0);
        }
        applyStatus({
            targetState,
            statusId: trigger.statusId,
            duration: trigger.duration,
            sourceSkillId: resolveTriggeredEffectSourceSkillId({
                status,
                config: trigger,
                fallbackSkillId: sourceSkillId,
            }),
            sourceUsername: sourceUsername || null,
            sourceSlot: Number.isInteger(sourceSlot) ? sourceSlot : null,
            metadata: nextMetadata,
            fresh: false,
        });
    });
};

const applyTriggeredEffectsFromStatus = ({
    effects,
    match,
    status,
    targetUnit,
    targetState,
    targetUsername,
    targetSlot,
    pendingStatuses = null,
}) => {
    if (!Array.isArray(effects) || !effects.length || !targetUnit || !targetState) return;
    const mitigationBudgetKey = `${targetUsername || ''}:${Number.isInteger(targetSlot) ? targetSlot : ''}`;
    effects.forEach((effect) => {
        if (!effect || typeof effect !== 'object') return;
        const sourceOwnerUnit =
            match &&
            status?.sourceUsername &&
            Number.isInteger(status?.sourceSlot) &&
            Array.isArray(match.board?.[status.sourceUsername])
                ? match.board[status.sourceUsername][Number(status.sourceSlot)] || null
                : null;
        const sourceOwnerState = sourceOwnerUnit ? ensureUnitStateShape(sourceOwnerUnit) : null;
        const condition = effect?.condition;
        if (
            condition &&
            !doesEffectConditionMatch({
                condition,
                actorState: targetState,
                targetState,
                actorUnit: targetUnit,
                targetUnit,
                actorUsername: targetUsername,
                targetUsername,
            })
        ) {
            return;
        }
        if (effect.type === 'damage' || effect.type === 'health_steal_damage') {
            const isHealthStealDamage = effect.type === 'health_steal_damage';
            let amount = Math.max(0, Number(effect?.amount) || 0);
            const currentStatusMetadataBonus =
                effect?.metadata?.currentStatusMetadataBonus &&
                typeof effect.metadata.currentStatusMetadataBonus === 'object'
                    ? effect.metadata.currentStatusMetadataBonus
                    : null;
            if (currentStatusMetadataBonus) {
                const metadataKey =
                    typeof currentStatusMetadataBonus.metadataKey === 'string'
                        ? currentStatusMetadataBonus.metadataKey
                        : '';
                const multiplier = Number(currentStatusMetadataBonus.multiplier) || 0;
                if (metadataKey && multiplier !== 0) {
                    amount += Math.max(0, Number(status?.metadata?.[metadataKey]) || 0) * multiplier;
                }
            }
            if (Boolean(effect?.metadata?.requireSourceOwnerAlive) && (!sourceOwnerUnit || sourceOwnerUnit.alive === false)) {
                amount = 0;
            }
            if (amount <= 0) return;
            const sourceUsername = status?.sourceUsername || null;
            const sourceSlot = Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null;
            const sourceUnit =
                isHealthStealDamage &&
                match &&
                sourceUsername &&
                Number.isInteger(sourceSlot) &&
                Array.isArray(match.board?.[sourceUsername])
                    ? match.board[sourceUsername][sourceSlot]
                    : null;
            let dealtAmount = 0;
            if (isHealthStealDamage && sourceUnit) {
                dealtAmount = applyHealthStealToUnit({
                    targetUnit,
                    sourceUnit,
                    rawAmount: amount,
                    context: {
                        match,
                        sourceSkillId: status?.sourceSkillId || null,
                        sourceUsername,
                        sourceSlot,
                        targetUsername,
                        targetSlot,
                        afflictionDamage: Boolean(effect?.metadata?.afflictionDamage),
                        skillClasses: Array.isArray(effect?.metadata?.skillClasses)
                            ? effect.metadata.skillClasses
                            : [],
                        damageDebugReason: 'status effect',
                        ignoreDestructibleDefense: Boolean(effect?.metadata?.ignoreDestructibleDefense),
                        unpierceableBudgetMap: new Map(),
                        unpierceableBudgetKey: mitigationBudgetKey,
                        standardMitigationBudgetMap: new Map(),
                        standardMitigationBudgetKey: mitigationBudgetKey,
                        percentMitigationStateMap: new Map(),
                        percentMitigationStateKey: mitigationBudgetKey,
                    },
                });
            } else {
                dealtAmount = applyDamageToUnit(targetUnit, amount, {
                    match,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername,
                    sourceSlot,
                    targetUsername,
                    afflictionDamage: Boolean(effect?.metadata?.afflictionDamage),
                    skillClasses: Array.isArray(effect?.metadata?.skillClasses) ? effect.metadata.skillClasses : [],
                    damageDebugReason: 'status effect',
                    ignoreDamageReduction: Boolean(effect?.metadata?.ignoreDamageReduction),
                    ignoreDestructibleDefense: Boolean(effect?.metadata?.ignoreDestructibleDefense),
                    unpierceableBudgetMap: new Map(),
                    unpierceableBudgetKey: mitigationBudgetKey,
                    standardMitigationBudgetMap: new Map(),
                    standardMitigationBudgetKey: mitigationBudgetKey,
                    percentMitigationStateMap: new Map(),
                    percentMitigationStateKey: mitigationBudgetKey,
                });
            }
            const applyStatusToSourceOwner = effect?.metadata?.onSuccessfulDamageApplyStatusToSourceOwner;
            if (
                dealtAmount > 0 &&
                applyStatusToSourceOwner?.statusId &&
                sourceOwnerState &&
                sourceOwnerUnit &&
                sourceOwnerUnit.alive !== false
            ) {
                applyStatus({
                    targetState: sourceOwnerState,
                    statusId: applyStatusToSourceOwner.statusId,
                    duration: applyStatusToSourceOwner.duration,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: sourceUsername || null,
                    sourceSlot,
                    metadata: applyStatusToSourceOwner.metadata || {},
                    fresh: false,
                });
            }
            return;
        }
        if (effect.type === 'HealthLoss') {
            const amount = Math.max(0, Number(effect?.amount) || 0);
            if (amount <= 0) return;
            applyHealthLossToUnit(targetUnit, amount, {
                match,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                targetUsername,
                targetSlot,
                damageDebugReason: 'status effect',
            });
            return;
        }
        if (effect.type === 'HealthCapLoss') {
            const amount = Math.max(0, Number(effect?.amount) || 0);
            if (amount <= 0) return;
            applyHealthCapLossToUnit(targetUnit, amount, {
                match,
                targetUsername,
                targetSlot,
            });
            return;
        }
        if (effect.type === 'SetHealthCapToCurrentHpIfLower') {
            const nextCap = Math.max(0, Number(targetUnit?.hp) || 0);
            applyHealthCapSetToUnit(targetUnit, nextCap, {
                match,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                targetUsername,
                targetSlot,
            });
            return;
        }
        if (effect.type === 'apply_status' && effect.statusId) {
            applyStatus({
                targetState: Array.isArray(pendingStatuses) ? { statuses: pendingStatuses } : targetState,
                statusId: effect.statusId,
                duration: effect.duration,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                metadata: effect.metadata || {},
                fresh: false,
            });
            return;
        }
        if (effect.type === 'cleanse_statuses') {
            const maxCountRaw = Number(effect?.count);
            const maxCount = Number.isFinite(maxCountRaw) && maxCountRaw >= 0 ? Math.floor(maxCountRaw) : 0;
            const removeAll = maxCount <= 0;
            const sourceRelation =
                typeof effect?.sourceRelation === 'string' ? effect.sourceRelation.trim().toLowerCase() : 'any';
            const exactStatusIds = [
                ...(typeof effect?.statusId === 'string' && effect.statusId ? [effect.statusId] : []),
                ...(Array.isArray(effect?.statusIdsAny)
                    ? effect.statusIdsAny.filter((entry) => typeof entry === 'string' && entry)
                    : []),
            ];
            const metadataAny = Array.isArray(effect?.metadataAny)
                ? effect.metadataAny.filter((entry) => typeof entry === 'string' && entry)
                : [];
            const helpfulOnly = Boolean(effect?.helpfulOnly);
            if (
                doesTargetIgnoreHelpfulNonDamageEffects(targetState) ||
                hasStatusMetadataFlag(targetState, 'ignoreHarmfulNonDamageEffects')
            ) {
                return;
            }
            targetState.statuses = (Array.isArray(targetState.statuses) ? targetState.statuses : []).filter((entry) => {
                if (!entry || (Number(entry?.remainingTurns) || 0) <= 0) return true;
                if (!removeAll && maxCount > 0) {
                    // handled by removed counter below
                }
                const sourceUsername = entry?.sourceUsername || '';
                const fromEnemy =
                    Boolean(sourceUsername) && Boolean(targetUsername) && sourceUsername !== targetUsername;
                const fromAlly =
                    Boolean(sourceUsername) && Boolean(targetUsername) && sourceUsername === targetUsername;
                if (sourceRelation === 'enemy' && !fromEnemy) return true;
                if (sourceRelation === 'ally' && !fromAlly) return true;
                if (exactStatusIds.length > 0 && !exactStatusIds.includes(entry?.id)) return true;
                if (Boolean(effect?.harmfulOnly) && !Boolean(entry?.metadata?.harmful)) return true;
                if (helpfulOnly && Boolean(entry?.metadata?.harmful)) return true;
                if (metadataAny.length > 0) {
                    const hasAny = metadataAny.some((key) => Boolean(entry?.metadata?.[key]));
                    if (!hasAny) return true;
                }
                if (!removeAll) {
                    effect._removedCount = Math.max(0, Number(effect._removedCount) || 0);
                    if (effect._removedCount >= maxCount) return true;
                    effect._removedCount += 1;
                }
                return false;
            });
            refreshDerivedStatusTooltips(targetState);
        }
    });
};

const getAliveEnemyRecipients = ({ match, username }) => {
    if (!match || !username) return [];
    return (match.players || [])
        .filter((player) => player?.username && player.username !== username)
        .flatMap((player) => {
            const enemyUsername = player.username;
            const enemyUnits = Array.isArray(match.board?.[enemyUsername]) ? match.board[enemyUsername] : [];
            return enemyUnits
                .map((enemyUnit, enemySlot) => ({
                    unit: enemyUnit,
                    slot: enemySlot,
                    username: enemyUsername,
                }))
                .filter((entry) => entry?.unit && entry.unit.alive !== false && !isUnitBanished(entry.unit));
        });
};

const applyTriggeredEffectsToRecipients = ({
    effects,
    match,
    status,
    recipients,
    pendingStatuses = null,
}) => {
    if (!Array.isArray(effects) || !effects.length || !Array.isArray(recipients) || !recipients.length) return;
    recipients.forEach((recipient) => {
        if (!recipient?.unit || recipient.unit.alive === false) return;
        const targetState = ensureUnitStateShape(recipient.unit);
        applyTriggeredEffectsFromStatus({
            effects,
            match,
            status,
            targetUnit: recipient.unit,
            targetState,
            targetUsername: recipient.username || null,
            targetSlot: Number.isInteger(recipient.slot) ? recipient.slot : null,
            pendingStatuses,
        });
    });
};

const swapBoardPositions = ({ match, unitA, unitB }) => {
    if (!match || !unitA || !unitB || unitA === unitB) return;
    const usernameA = unitA.username || null;
    const usernameB = unitB.username || null;
    const slotA = Number.isInteger(unitA.slot) ? unitA.slot : null;
    const slotB = Number.isInteger(unitB.slot) ? unitB.slot : null;
    if (!usernameA || !usernameB || slotA === null || slotB === null) return;
    const boardA = Array.isArray(match.board?.[usernameA]) ? match.board[usernameA] : null;
    const boardB = Array.isArray(match.board?.[usernameB]) ? match.board[usernameB] : null;
    if (!boardA || !boardB) return;
    const sameBoard = usernameA === usernameB;
    if (sameBoard) {
        const temp = boardA[slotA];
        boardA[slotA] = boardA[slotB];
        boardA[slotB] = temp;
        if (boardA[slotA]) boardA[slotA].slot = slotA;
        if (boardA[slotB]) boardA[slotB].slot = slotB;
    } else {
        const temp = boardA[slotA];
        boardA[slotA] = boardB[slotB];
        boardB[slotB] = temp;
        if (boardA[slotA]) boardA[slotA].slot = slotA;
        if (boardB[slotB]) boardB[slotB].slot = slotB;
    }
    const nextSlotA = slotB;
    const nextSlotB = slotA;
    if (unitA) unitA.slot = nextSlotA;
    if (unitB) unitB.slot = nextSlotB;
};

const triggerStoredStatusEffects = ({
    match,
    status,
    targetUnit,
    targetState,
    targetUsername,
    targetSlot,
    pendingStatuses = null,
}) => {
    if (!status || !match || !targetUnit || !targetState) return;
    if (Boolean(status?.metadata?.instantKillOnExpire)) {
        const sourceUnit = status?.sourceUsername && Number.isInteger(status?.sourceSlot)
            ? match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null
            : null;
        if (targetUnit.alive !== false) {
            targetUnit.hp = 0;
            targetUnit.alive = false;
            triggerTeamMemberDeathHooks({ match, deadUsername: targetUsername, deadSlot: targetSlot });
            triggerOwnerDeathHooks({ unit: targetUnit, match, username: targetUsername, slot: targetSlot });
        }
        if (sourceUnit && sourceUnit.alive !== false) {
            const sourceState = ensureUnitStateShape(sourceUnit);
            const tracker = sourceState.statuses.find((entry) => entry?.id === 'jigglypuff_evolution_tracker');
            if (tracker && !hasStatus(sourceState, 'jigglypuff_wigglytuff_evolution')) {
                applyStatus({
                    targetState: sourceState,
                    targetUnit: sourceUnit,
                    statusId: 'jigglypuff_wigglytuff_evolution',
                    duration: 999,
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: status.sourceUsername,
                    sourceSlot: status.sourceSlot,
                    metadata: {
                        infiniteDuration: true,
                        unremovable: true,
                        useEvolvedSkills: true,
                        facePictureOverride: tracker?.metadata?.evolvedFacePicture || null,
                    },
                    fresh: false,
                });
                applyHealToUnit(sourceUnit, 10);
            }
        }
        return;
    }
    // Aerodactyl's Giga Impact: when the mark ends, if the target can still be hit, it and Aerodactyl
    // both take the damage (Aerodactyl's own share can't kill it) and the target is stunned. A hit that
    // deals damage Mega Evolves Aerodactyl. A target that can't be hit spares both of them.
    const gigaImpact = status?.metadata?.gigaImpact;
    if (gigaImpact && typeof gigaImpact === 'object') {
        const sourceUnit = status?.sourceUsername && Number.isInteger(status?.sourceSlot)
            ? match.board?.[status.sourceUsername]?.[Number(status.sourceSlot)] || null
            : null;
        const sourceAlive = Boolean(sourceUnit && sourceUnit.alive !== false);
        const targetable = targetUnit.alive !== false
            && !isUnitBanished(targetUnit)
            && !isUnitInvulnerableForSkill(targetUnit, Array.isArray(gigaImpact.skillClasses) ? gigaImpact.skillClasses : []);
        if (!sourceAlive || !targetable) return;
        const dealt = applyDamageToUnit(targetUnit, Math.max(0, Number(gigaImpact.damage) || 0), {
            match,
            sourceSkillId: status?.sourceSkillId || null,
            sourceUsername: status.sourceUsername,
            sourceSlot: Number(status.sourceSlot),
            targetUsername,
            targetSlot,
        });
        const selfDamage = Math.max(0, Number(gigaImpact.selfDamage) || 0);
        if (selfDamage > 0) {
            const sourceHp = Math.max(0, Number(sourceUnit.hp) || 0);
            applyHealthLossToUnit(sourceUnit, Math.min(selfDamage, Math.max(0, sourceHp - 1)), {
                match,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status.sourceUsername,
                sourceSlot: Number(status.sourceSlot),
                targetUsername: status.sourceUsername,
                targetSlot: Number(status.sourceSlot),
            });
        }
        const stun = Math.max(0, Number(gigaImpact.stun) || 0);
        if (stun > 0 && targetUnit.alive !== false) {
            // During the end-of-turn tick the target's status list is rebuilt, so new statuses go
            // through pendingStatuses (added after the tick), like other on-expire statuses.
            applyStatus({
                targetState: Array.isArray(pendingStatuses) ? { statuses: pendingStatuses } : targetState,
                targetUnit,
                statusId: `${status.id}_stun`,
                duration: stun,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status.sourceUsername,
                sourceSlot: Number(status.sourceSlot),
                metadata: {
                    harmful: true,
                    cannotUseSkills: true,
                    statusIconUrl: gigaImpact.stunIconUrl || status?.metadata?.statusIconUrl || null,
                    tooltipText: 'This character is stunned.',
                },
                fresh: false,
            });
        }
        const mega = gigaImpact.onHitApplyStatusToSource;
        if (dealt > 0 && mega?.statusId && sourceUnit.alive !== false) {
            const sourceState = ensureUnitStateShape(sourceUnit);
            if (!hasStatus(sourceState, mega.statusId)) {
                applyStatus({
                    targetState: sourceState,
                    targetUnit: sourceUnit,
                    statusId: mega.statusId,
                    duration: Math.max(1, Number(mega.duration) || 999),
                    sourceSkillId: status?.sourceSkillId || null,
                    sourceUsername: status.sourceUsername,
                    sourceSlot: Number(status.sourceSlot),
                    metadata: { ...(mega.metadata || {}) },
                    fresh: false,
                });
            }
        }
        return;
    }
    if (status.id === 'pinsir_rock_tomb_mark') {
        const sourceUnit = match.board?.[status.sourceUsername]?.[status.sourceSlot];
        if (!sourceUnit) return;
        const sourceState = ensureUnitStateShape(sourceUnit);
        const defense = sourceState.statuses.find((entry) => entry.id === 'pinsir_rock_tomb_defense');
        sourceState.statuses = sourceState.statuses.filter((entry) => entry !== defense);
        if (targetUnit.alive === false) return;
        const damage = Math.max(0, Number(defense?.metadata?.destructibleDefensePoints) || 0);
        const skillClasses = status.metadata?._sourceSkillClasses || [];
        if (isUnitInvulnerableForSkill(targetUnit, skillClasses)) return;
        applyDamageToUnit(targetUnit, damage, {
            match, targetUsername, targetSlot, skillClasses,
            sourceUsername: status.sourceUsername,
            sourceSlot: status.sourceSlot,
            sourceSkillId: status.sourceSkillId,
        });
        if (targetUnit.alive !== false && !hasStatusMetadataFlag(targetState, 'ignoreHarmfulNonDamageEffects')) {
            applyStatus({
                targetState: Array.isArray(pendingStatuses) ? { statuses: pendingStatuses } : targetState,
                targetUnit,
                statusId: 'pinsir_rock_tomb_stun',
                duration: 1,
                sourceUsername: status.sourceUsername,
                sourceSlot: status.sourceSlot,
                sourceSkillId: status.sourceSkillId,
                metadata: { harmful: true, cannotUseSkills: true, tooltipText: 'This character is stunned.' },
                fresh: false,
            });
        }
        return;
    }
    const expireDamage = Math.max(0, Number(status?.metadata?.onExpireDamage) || 0);
    if (expireDamage > 0 && targetUnit.alive !== false) {
        applyDamageToUnit(targetUnit, expireDamage, {
            match,
            sourceSkillId: status?.sourceSkillId || null,
            sourceUsername: status?.sourceUsername || null,
            sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
            targetUsername,
            targetSlot,
            ignoreDamageReduction: Boolean(status?.metadata?.onExpirePiercing),
            ignoreDestructibleDefense: Boolean(status?.metadata?.onExpirePiercing),
        });
        const stun = Math.max(0, Number(status?.metadata?.onExpireStun) || 0);
        if (stun > 0 && targetUnit.alive !== false) {
            applyStatus({
                targetState,
                statusId: `${status.id}_expire_stun`,
                duration: stun,
                sourceSkillId: status?.sourceSkillId || null,
                sourceUsername: status?.sourceUsername || null,
                sourceSlot: Number.isInteger(status?.sourceSlot) ? status.sourceSlot : null,
                metadata: { harmful: true, cannotUseSkills: true },
                fresh: false,
            });
        }
    }
    const selfEffects = Array.isArray(status?.metadata?.onExpireEffects) ? status.metadata.onExpireEffects : [];
    if (selfEffects.length > 0) {
        applyTriggeredEffectsFromStatus({
            effects: selfEffects,
            match,
            status,
            targetUnit,
            targetState,
            targetUsername,
            targetSlot,
            pendingStatuses,
        });
    }
    const enemyTeamEffects = Array.isArray(status?.metadata?.onExpireEffectsToEnemiesOfSource)
        ? status.metadata.onExpireEffectsToEnemiesOfSource
        : [];
    if (enemyTeamEffects.length > 0 && status?.sourceUsername) {
        applyTriggeredEffectsToRecipients({
            effects: enemyTeamEffects,
            match,
            status,
            recipients: getAliveEnemyRecipients({
                match,
                username: status.sourceUsername,
            }),
            pendingStatuses,
        });
    }
};

const applyOnOwnerSkillCooldownFinishedBonuses = ({
    match,
    ownerUsername,
    ownerSlot,
    ownerUnit,
    finishedSkillId,
}) => {
    if (!match || !ownerUsername || !ownerUnit || !finishedSkillId) return;
    const ownerState = ensureUnitStateShape(ownerUnit);
    (Array.isArray(ownerState.statuses) ? ownerState.statuses : []).forEach((status) => {
        if (!isStatusActiveForMetadata(status, ownerUnit)) return;
        const config = status?.metadata?.onOwnerSkillCooldownFinishedApplyStatusToRandomEnemy;
        if (!config?.statusId) return;
        const restrictedSkillIds = Array.isArray(config.skillIds)
            ? config.skillIds.filter((entry) => typeof entry === 'string' && entry)
            : [];
        if (restrictedSkillIds.length > 0 && !restrictedSkillIds.includes(finishedSkillId)) return;
        const chancePercent = Number(config.chancePercent);
        if (Number.isFinite(chancePercent) && chancePercent >= 0 && chancePercent < 100) {
            if (!rollPercentSuccess(chancePercent)) return;
        }
        const aliveEnemies = getAliveEnemyRecipients({
            match,
            username: ownerUsername,
        });
        if (!aliveEnemies.length) return;
        const picked = pickRandomEntry(aliveEnemies);
        if (!picked?.unit) return;
        const pickedState = ensureUnitStateShape(picked.unit);
        applyStatus({
            targetState: pickedState,
            statusId: config.statusId,
            duration: config.duration,
            sourceSkillId: resolveTriggeredEffectSourceSkillId({ status, config }),
            sourceUsername: ownerUsername,
            sourceSlot: Number.isInteger(ownerSlot)
                ? ownerSlot
                : Number.isInteger(status?.sourceSlot)
                ? status.sourceSlot
                : null,
            metadata: config.metadata || {},
            fresh: false,
        });
    });
};

const getTurnEndExtraCooldownTicksForSkill = (actorState, skillId) => {
    if (!skillId) return 0;
    const statuses = Array.isArray(actorState?.statuses) ? actorState.statuses : [];
    return statuses.reduce((sum, status) => {
        const remaining = Number(status?.remainingTurns) || 0;
        if (remaining <= 0) return sum;
        const metadata = status?.metadata || {};
        const allSkills = Math.max(0, Number(metadata?.ownerTurnEndExtraCooldownTicksAllSkills) || 0);
        const bySkillId =
            metadata?.ownerTurnEndExtraCooldownTicksBySkillId &&
            typeof metadata.ownerTurnEndExtraCooldownTicksBySkillId === 'object'
                ? Math.max(0, Number(metadata.ownerTurnEndExtraCooldownTicksBySkillId[skillId]) || 0)
                : 0;
        return sum + allSkills + bySkillId;
    }, 0);
};

const tickCooldownsForTurnEnd = ({ match, endingUsername }) => {
    if (!match || !endingUsername) return;
    const units = match.board?.[endingUsername] || [];
    units.forEach((unit, unitSlot) => {
        const actorState = ensureUnitStateShape(unit);
        const startedThisTurn =
            actorState._cooldownsStartedThisTurn && typeof actorState._cooldownsStartedThisTurn === 'object'
                ? actorState._cooldownsStartedThisTurn
                : {};
        const freezeActive =
            hasStatusMetadataFlag(actorState, 'freezeCooldowns') ||
            hasStatusMetadataFlag(actorState, 'paralyzeCooldowns');
        if (freezeActive) {
            const cooldowns =
                actorState.cooldowns && typeof actorState.cooldowns === 'object' ? actorState.cooldowns : {};
            Object.keys(cooldowns).forEach((skillId) => {
                if (!startedThisTurn[skillId]) return;
                const current = Math.max(0, Number(cooldowns[skillId]) || 0);
                const next = tickCooldown(current);
                if (next <= 0) {
                    delete cooldowns[skillId];
                    if (current > 0) {
                        applyOnOwnerSkillCooldownFinishedBonuses({
                            match,
                            ownerUsername: endingUsername,
                            ownerSlot: unitSlot,
                            ownerUnit: unit,
                            finishedSkillId: skillId,
                        });
                    }
                } else {
                    cooldowns[skillId] = next;
                }
            });
            actorState.cooldowns = cooldowns;
            actorState._cooldownsStartedThisTurn = {};
            return;
        }
        const cooldowns =
            actorState.cooldowns && typeof actorState.cooldowns === 'object' ? actorState.cooldowns : {};
        Object.keys(cooldowns).forEach((skillId) => {
            const current = Math.max(0, Number(cooldowns[skillId]) || 0);
            const extraTicks = getTurnEndExtraCooldownTicksForSkill(actorState, skillId);
            const next = tickCooldown(current, 1 + extraTicks);
            if (next <= 0) {
                delete cooldowns[skillId];
                if (current > 0) {
                    applyOnOwnerSkillCooldownFinishedBonuses({
                        match,
                        ownerUsername: endingUsername,
                        ownerSlot: unitSlot,
                        ownerUnit: unit,
                        finishedSkillId: skillId,
                    });
                }
            } else {
                cooldowns[skillId] = next;
            }
        });
        actorState.cooldowns = cooldowns;
        if (!freezeActive) {
            actorState._cooldownsStartedThisTurn = {};
        }
    });
};

const reduceHulkRageForInactiveTurn = ({ match, endingUsername, pendingTurn }) => {
    if (!match || !endingUsername) return;
    const units = Array.isArray(match.board?.[endingUsername]) ? match.board[endingUsername] : [];
    const actualManualSkillSlots = Array.isArray(match?._manualSkillActorSlotsByUsername?.[endingUsername])
        ? match._manualSkillActorSlotsByUsername[endingUsername]
        : null;
    const usedActorSlots = new Set(
        (actualManualSkillSlots || Object.keys(pendingTurn?.queuedByActorSlot || {}))
            .map((slotKey) => Number.parseInt(slotKey, 10))
            .filter((slot) => Number.isInteger(slot))
    );
    units.forEach((unit, slot) => {
        if (!unit || unit.alive === false || usedActorSlots.has(slot)) return;
        const actorState = ensureUnitStateShape(unit);
        const inactiveTurnApplyStatuses = Array.isArray(actorState.statuses) ? actorState.statuses : [];
        inactiveTurnApplyStatuses.forEach((status) => {
            if (!isStatusActiveForMetadata(status, unit)) return;
            const applyStatusToOwner = status?.metadata?.turnEndApplyStatusToOwnerIfNoManualSkill;
            if (!applyStatusToOwner?.statusId) return;
            const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[endingUsername]) || 0);
            const lastAppliedTurnCount = Number(status?.metadata?._lastTurnEndInactiveApplyStatusTurnCount);
            if (Number.isFinite(lastAppliedTurnCount) && lastAppliedTurnCount === turnCount) return;
            status.metadata = {
                ...(status.metadata || {}),
                _lastTurnEndInactiveApplyStatusTurnCount: turnCount,
            };
            applyStatus({
                targetState: actorState,
                statusId: applyStatusToOwner.statusId,
                duration: applyStatusToOwner.duration,
                sourceSkillId: applyStatusToOwner.sourceSkillId || status?.sourceSkillId || null,
                sourceUsername: endingUsername,
                sourceSlot: slot,
                metadata: applyStatusToOwner.metadata || {},
                fresh: false,
            });
        });
        inactiveTurnApplyStatuses.forEach((status) => {
            if (!isStatusActiveForMetadata(status, unit)) return;
            const effects = Array.isArray(status?.metadata?.turnEndEffectsToOwnerIfNoManualSkill)
                ? status.metadata.turnEndEffectsToOwnerIfNoManualSkill.filter(
                      (effect) => effect && typeof effect === 'object'
                  )
                : [];
            if (!effects.length) return;
            const turnCount = Math.max(0, Number(match?.economy?.turnCounts?.[endingUsername]) || 0);
            const lastAppliedTurnCount = Number(status?.metadata?._lastTurnEndInactiveEffectsTurnCount);
            if (Number.isFinite(lastAppliedTurnCount) && lastAppliedTurnCount === turnCount) return;
            status.metadata = {
                ...(status.metadata || {}),
                _lastTurnEndInactiveEffectsTurnCount: turnCount,
            };
            applyTriggeredEffectsFromStatus({
                effects,
                match,
                status,
                targetUnit: unit,
                targetState: actorState,
                targetUsername: endingUsername,
                targetSlot: slot,
            });
        });
        const rageStatus = (Array.isArray(actorState.statuses) ? actorState.statuses : []).find(
            (status) => status?.id === 'hulk_anger_management' && (Number(status?.remainingTurns) || 0) > 0
        );
        if (!rageStatus?.metadata) return;
        const currentRage = Math.max(0, Number(rageStatus.metadata.hulkRage) || 0);
        if (currentRage <= 0) return;
        rageStatus.metadata.hulkRage = Math.max(0, currentRage - 35);
        if (typeof rageStatus.metadata.tooltipTextTemplate === 'string' && rageStatus.metadata.tooltipTextTemplate) {
            rageStatus.metadata.tooltipText = renderTooltipTemplate(
                rageStatus.metadata.tooltipTextTemplate,
                rageStatus.metadata
            );
        }
    });
};

module.exports = {
    DEFAULT_HP,
    recordEnergyLoss,
    removeRandomChakraFromMatch,
    configureBattleRuntime,
    resetBattleRuntime,
    buildInitialBoard,
    doesEffectConditionMatch,
    getSkillTargetType,
    resolveEffectiveSkill,
    computeTargetOptions,
    computeTargetDamagePreviews,
    validateTargetSelection,
    resolvePendingTurnSkills,
    computeEffectiveEnergyCost,
    tickStatusesForTurnEnd,
    tickCooldownsForTurnEnd,
    reduceHulkRageForInactiveTurn,
    setWeather,
    clearWeather,
    tickWeatherForTurnEnd,
    resolveMoltresFireSpinTeamDamage,
    getWeatherViewerPayload,
    getSkillCooldownRemaining,
    isSkillIndexBlockedForActor,
    isActorUnableToUseSkills,
    getUnitState,
    applyHealToUnit,
    applyDamageToUnit,
    cleanseHarmfulStatuses,
    reviveUnitToHp,
    applyStatus,
    getTurnStartChoiceTargetOptions,
    selectTurnStartChoiceTarget,
    queueTurnStartChoicePrompts,
    processTurnStartStatusEffects,
    isUnitBanished,
    getActivePokemonTypes,
    getPokemonMoveType,
    getPokemonTypeEffectiveness,
};
