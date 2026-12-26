'use strict';

globalThis.ShinobiCombat = (() => {
  const resolution = typeof module === 'object' && module.exports
    ? require('../scripts/battle-resolution') : globalThis.BattleResolution;
  const classRules = typeof module === 'object' && module.exports
    ? require('../scripts/arena-class-rules') : globalThis.ArenaClassRules;
  const { roster } = globalThis.shinobiRoster;
  const fighterIds = ['uzumaki-naruto', 'haruno-sakura', 'uchiha-sasuke', 'inuzuka-kiba',
    'aburame-shino', 'hyuuga-hinata', 'nara-shikamaru'].map(slug => '/chars/' + slug);
  const catalog = new Map(roster.map(fighter => [fighter.id, fighter]));
  const chakraTypes = ['taijutsu', 'bloodline', 'ninjutsu', 'genjutsu'];
  const chakraIcons = { 11: 'taijutsu', 24: 'bloodline', 5: 'ninjutsu', 40: 'genjutsu', 3: 'random' };
  // Numbers changed in the website character editor (character-edits.js); unchanged numbers pass straight through.
  const edited = (game, source, kind, value) => globalThis.ShinobiCharacterEdits?.number(game, source, kind, value) ?? value;
  function createFighter(id, side, slot) {
    // A character made in the Character Maker (made-characters.js) plays its own kit, even if it replaces one in code.
    // A Rework (madeNew false) keeps the code's kit for the skills it didn't rebuild.
    const made = globalThis.ShinobiMade?.isMade(id) ? globalThis.ShinobiMade : null;
    const madeNew = Boolean(made && !made.original(id));
    const unit = {
      side, slot, fighter: made ? made.fighter(id) : ready.get(id), kind: madeNew ? -1 : fighterIds.indexOf(id),
      madeKit: made ? made.kitFor(id, madeTools) : null, madeNew,
      hp: 100, shields: 0, acted: -1, effects: {}, marks: new Map(), cooldown: [0, 0, 0, 0],
      history: [], counters: new Map(), modifiers: [], traps: [],
      reserveHealth: 0, whiteClones: null, jionguHearts: 0,
    };
    // Destructible defense goes through a setter so the character editor can change how much a skill grants.
    let hp = unit.hp;
    Object.defineProperty(unit, 'hp', {
      enumerable: true, configurable: true,
      get: () => hp,
      set: next => { hp = unit.hpCap == null ? next : Math.min(next, unit.hpCap); },
    });
    // Lowering a character's maximum health (Soul Snatch, Extremely Steaming Murder) also lowers health above it.
    let hpCap;
    Object.defineProperty(unit, 'hpCap', {
      enumerable: true, configurable: true,
      get: () => hpCap,
      set: next => { hpCap = next; if (next != null && hp > next) hp = next; },
    });
    let shields = 0;
    const shieldLayers = [];
    Object.defineProperty(unit, 'shieldLayers', { value: shieldLayers });
    Object.defineProperty(unit, 'game', { value: null, writable: true, enumerable: false, configurable: true });
    Object.defineProperty(unit, 'shields', {
      enumerable: true, configurable: true,
      get: () => shields,
      set(next) {
        const gained = next - shields;
        const game = unit.game;
        // The Reaper of Death's Ethereal Being: only he can give himself destructible defense.
        if (gained > 0 && kitOf(unit)?.ethereal && game?.context?.source !== unit) return;
        if (gained > 0 && game?.context?.source) next = shields + edited(game, game.context.source, 'defense', gained);
        if (next > shields) {
          const context = game?.context;
          const origin = context && { source: context.source, index: context.index, name: context.name };
          shieldLayers.push({ points: next - shields, origin });
        }
        let spent = shields - next;
        while (spent > 0 && shieldLayers.length) {
          const layer = shieldLayers[0];
          const absorbed = Math.min(layer.points, spent);
          layer.points -= absorbed;
          spent -= absorbed;
          if (layer.points <= 0) shieldLayers.shift();
        }
        shields = next;
      },
    });
    if (!madeNew) extra[id]?.initialize?.(unit);
    return unit;
  }

  // Paired fighters (Fukasaku (S) and Shima (S)) always share a squad: a team with one needs the other too.
  const pairOf = id => catalog.get(id)?.pair ?? null;
  const pairsTogether = team => team.every(id => !pairOf(id) || team.includes(pairOf(id)));
  // A character that takes the whole team (Juubi - Ten-Tails): `squad` is the team it brings, slot by slot (a
  // Ten-Tails Fission on top and at the bottom, the Juubi in the middle). Its members (`squadOf`) can't be picked
  // on their own.
  const squadOf = id => catalog.get(id)?.squad ?? catalog.get(catalog.get(id)?.squadOf)?.squad ?? null;
  const wholeSquad = team => Array.isArray(team) && team.length === 3 && Boolean(squadOf(team[0])) &&
    squadOf(team[0]).every((id, slot) => team[slot] === id) && team.every(id => ready.has(id));
  const validBattleTeam = team => wholeSquad(team) || (Array.isArray(team) && team.length === 3 && new Set(team).size === 3 &&
    team.every(id => ready.has(id) && !squadOf(id)) && pairsTogether(team));
  const validTeam = team => validBattleTeam(team) && team.every(id => !catalog.get(id)?.retired);
  // A random battle-ready squad that keeps pairs together (and the Juubi's whole team, when it comes up first).
  function randomTeam(random = Math.random, pool = [...ready.keys()]) {
    const team = [];
    const left = [...pool].filter(id => !catalog.get(id)?.retired);
    while (team.length < 3 && left.length) {
      const id = left.splice(Math.floor(random() * left.length), 1)[0];
      const partner = pairOf(id);
      if (team.includes(id)) continue;
      const squad = squadOf(id);
      if (squad) {
        if (team.length || !catalog.get(id)?.squad || !squad.every(member => ready.has(member))) continue;
        return [...squad];
      }
      if (partner) {
        if (team.length > 1 || !ready.has(partner)) continue;
        team.push(id, partner);
        if (left.includes(partner)) left.splice(left.indexOf(partner), 1);
      } else team.push(id);
    }
    return team;
  }

  function create(teams, random = Math.random) {
    if (teams.length !== 2 || teams.some(team => !validBattleTeam(team))) {
      throw new Error('Each team needs three different battle-ready fighters (paired fighters together), or the Juubi\'s whole team.');
    }
    const game = {
      turn: 0, winner: null, random, log: [], ticks: [], recurring: [],
      startingTeams: teams.map(team => team.slice()), missionActions: [], battleCasts: [], chakraLosses: [], lastChakraGain: [],
      teams: teams.map((team, side) => team.map((id, slot) => createFighter(id, side, slot))),
      chakra: teams.map(() => Object.fromEntries(chakraTypes.map(type => [type, 0]))),
    };
    game.teams.flat().forEach(unit => { unit.game = game; });
    gather(game);
    return game;
  }

  const active = game => game.turn % 2;
  // A fighter under 'forgotten' (Rehabilitated Obito) is treated as if dead: out of the battle but not defeated.
  const living = (game, side) => game.teams[side].filter(unit => unit.hp > 0 && !(unit.effects.forgotten?.until >= game.turn));
  const toxic = game => game.teams.flat().find(unit => unit.hp && kitOf(unit)?.toxicField);
  const effect = (game, unit, key) => {
    const entry = unit.effects[key];
    if (!(entry?.until >= game.turn && (entry.from ?? -1) <= game.turn)) return undefined;
    // Skill class rules: an Action skill's effect does nothing while it is paused, a Control one while it is ending.
    if (entry.origin?.rules && classHalt(game, unit, entry.origin.rules)) return undefined;
    return entry.value;
  };

  // A character that ignores every skill and effect but its own for as long as its kit says (Gedo Mazo's Titan Statue
  // (Dormant)): nothing can target it, area skills pass over it, and no damage, healing, effect, mark, stun, chakra
  // loss or instant kill from anyone else reaches it, Bypassing and Unignorable ones included.
  const ignoresAll = (game, unit) => Boolean(unit?.hp > 0 && kitOf(unit)?.ignoresAll?.(game, unit));
  const ignoredBy = (game, unit, source = game.context?.source) => ignoresAll(game, unit) && source !== unit;
  const reversedEffect = (game, unit, source = game.context?.source) =>
    effect(game, unit, 'pretaEnergyReversal') && source === game.context?.source &&
    game.context?.classes && !game.context.classes.split(/[^a-z-]+/).includes('physical');

  // Which skill put an effect or mark on a character, for the status icons beside each portrait. Its hidden `rules`
  // (the cast it came from and that skill's classes) is what the skill class rules read; the icons never show it.
  function statusOrigin(game, harmful) {
    const context = game.statusContext ?? game.context;
    if (!context?.source || !Number.isInteger(context.index)) return undefined;
    const origin = { side: context.source.side, slot: context.source.slot, index: context.index, name: context.name, harmful: Boolean(harmful) };
    const rules = context.rules ?? (context === game.context ? game.context?.rules : undefined);
    if (rules && rules.actionClass !== 'instant') {
      Object.defineProperty(origin, 'rules', { value: { ...rules, onEnemy: Boolean(harmful) }, enumerable: false });
    }
    return origin;
  }

  // Skill class rules (../scripts/arena-class-rules.js) in Shinobi's own terms. Why an effect from a skill isn't
  // working right now ('dead', 'stunned', 'invulnerable'), or null. Instant effects always work until they end;
  // Action, Control and Soulbound ones follow the table (Action pauses, Control ends, all three end on death).
  function classHalt(game, unit, rules) {
    if (!rules || !classRules || game.legacyClassRules || rules.actionClass === 'instant' || (game.classDepth ?? 0) >= 2) return null;
    const source = game.teams[rules.side]?.[rules.slot];
    game.classDepth = (game.classDepth ?? 0) + 1;
    try {
      const userDead = !source?.hp;
      const userStunned = !userDead && stunnedForClasses(game, source, rules.classes, rules.harmful);
      const targetInvulnerable = rules.onEnemy && !rules.bypassing && unit.side !== rules.side &&
        Boolean(effect(game, unit, 'invulnerable')) && !effect(game, unit, 'exposed');
      return classRules.haltReason(rules.actionClass, { userDead, userStunned, targetInvulnerable });
    } finally {
      game.classDepth--;
    }
  }

  // Ends every effect, mark and turn-by-turn effect a cast left (a Control skill whose user was stunned, say).
  function endCast(game, castId) {
    // Turn-by-turn checks a kit set to run through stuns and defeat are its own watchers (a chant that cancels itself,
    // say): they stay and do their own ending.
    game.ticks = game.ticks.filter(entry => entry.context?.rules?.castId !== castId || entry.ignoresStun || entry.resolveWhileDefeated);
    for (const unit of game.teams.flat()) {
      for (const [key, entry] of Object.entries(unit.effects)) {
        if (entry?.origin?.rules?.castId === castId) delete unit.effects[key];
      }
      for (const [markKey, statusMark] of unit.statusMarks ?? []) {
        if (statusMark.origin?.rules?.castId !== castId) continue;
        const entries = unit.marks.get(statusMark.source);
        if (entries) delete entries[statusMark.name];
        unit.statusMarks.delete(markKey);
      }
    }
  }

  // After every skill and at each turn change: Control effects that are halted end for good, and so does every
  // Action, Control or Soulbound effect whose user is dead. (Action effects that are only paused stay.)
  function sweepClassRules(game) {
    if (game.legacyClassRules || !classRules) return;
    const ended = new Set();
    for (const unit of game.teams.flat()) {
      for (const entry of Object.values(unit.effects)) {
        const rules = entry?.origin?.rules;
        if (!rules || ended.has(rules.castId) || !(entry.until >= game.turn)) continue;
        const verdict = classRules.verdict(rules.actionClass, classHalt(game, unit, rules));
        if (verdict === 'end') ended.add(rules.castId);
      }
    }
    for (const castId of ended) endCast(game, castId);
  }

  // Runs `run` with status icons credited to `origin` ({ source, index, name }) instead of the skill being cast.
  function withStatusContext(game, origin, run) {
    if (!origin) return run();
    const before = game.statusContext;
    game.statusContext = origin;
    try { return run(); } finally { if (before) game.statusContext = before; else delete game.statusContext; }
  }

  function kamuiTransportBlocks(game, source, target) {
    const obito = effect(game, target, 'obitoKamuiTransport');
    return Boolean(source && obito && source !== obito);
  }

  function monsterTauntTarget(game, unit) {
    const target = effect(game, unit, 'monsterTaunt');
    return target?.hp && !effect(game, target, 'forgotten') ? target : null;
  }

  function monsterTauntBlocks(game, source, target) {
    const context = game.context;
    return context?.tauntTargets && source === context.source && target.side !== source.side && !context.tauntTargets.has(target);
  }

  // Characters `unit` can't target or affect for now (Battlefield Genjutsu): entries { target, active(game) }.
  function cannotTarget(game, unit, target) {
    return Boolean(unit.cannotTarget?.some(entry => entry.target === target && entry.active(game)));
  }

  // Hidan (S)'s Blood Curse Ritual: the character `unit` is linked to while it lasts (Hidan's cursed enemy, or Hidan
  // for that enemy). Everything either of them receives is also received by the other, in full; what is passed on
  // this way is not passed back again (game.bloodCurseSharing).
  function bloodCursePartner(game, unit) {
    const link = unit?.bloodCurse;
    return link && link.until >= game.turn && unit.hp > 0 && link.partner.hp > 0 ? link.partner : null;
  }

  function shareBloodCurse(game, unit, run) {
    const partner = !game.bloodCurseSharing && bloodCursePartner(game, unit);
    if (!partner) return;
    game.bloodCurseSharing = true;
    try { run(partner); } finally { game.bloodCurseSharing = false; }
  }

  // Damage passed on by Blood Curse Ritual: the amount the other one actually took, straight to health (in full).
  function bloodCurseDamage(game, unit, amount) {
    if (!unit.hp || amount <= 0) return;
    const partner = bloodCursePartner(game, unit);
    const minimum = effect(game, unit, 'survival') ||
      (partner && partner.side !== unit.side && kitOf(unit)?.cannotDieTo?.(game, unit, partner)) ? 1 : 0;
    const { hpLost } = resolution.applyResolvedDamage(unit, Math.round(amount), minimum);
    game.log.push(`${nameOf(unit)} took ${hpLost} damage through Blood Curse Ritual.`);
    if (!unit.hp) defeat(game, unit);
  }

  function apply(game, unit, key, rounds, value = true, harmful = false) {
    const source = game.context?.source;
    if (ignoredBy(game, unit) || reversedEffect(game, unit, source)) return;
    if (game.context?.noEffects || kamuiTransportBlocks(game, source, unit) || monsterTauntBlocks(game, source, unit)) return;
    if (game.context?.source && game.context.source.side !== unit.side && effect(game, unit, 'tenTailsShield')) return;
    if (game.context?.convert && unit.side !== game.context.source.side) return;
    const enemyEffect = game.context?.source && game.context.source.side !== unit.side;
    if (!unit.hp || (harmful && effect(game, unit, 'immunity')) ||
        ((harmful || enemyEffect) && effect(game, unit, 'perfectSusanoo'))) return;
    if (key === 'invulnerable' && (unit.whiteClones !== null || effect(game, unit, 'noInvulnerability'))) return;
    // Kurama's The Fox Unleashed: the partial stuns an enemy puts on him last 1 less turn (full stuns are
    // shortened in stun below).
    if ((unit.kyuubiUnleashed || unit.beastUnleashed) && enemyEffect && ['harmStun', 'supportStun', 'nonMentalHarmStun', 'golemSmashStun'].includes(key) &&
        --rounds <= 0) return;
    if (key === 'hardGuard' && typeof value === 'number') value = edited(game, game.context?.source, 'reduction', value);
    unit.effects[key] = { until: game.turn + rounds * 2 - 1, value };
    const origin = statusOrigin(game, harmful);
    if (origin) unit.effects[key].origin = origin;
    if (key !== 'stun') shareBloodCurse(game, unit, partner => apply(game, partner, key, rounds, value, harmful));
    if (key === 'invulnerable' && !game.sharingGuard) {
      const partner = effect(game, unit, 'sixPathsPartner');
      if (partner?.hp) {
        game.sharingGuard = true;
        apply(game, partner, key, 1);
        game.sharingGuard = false;
      }
    }
    if (key === 'invulnerable') {
      const owner = toxic(game);
      if (owner) {
        harm(game, owner, unit, 3, 'affliction');
        game.recurring.push({ source: owner, active: () => unit.hp, run: () => harm(game, owner, unit, 3, 'affliction') });
      }
    }
  }

  function mark(game, unit, source, name, rounds) {
    if (ignoredBy(game, unit, source) || reversedEffect(game, unit, source)) return;
    if (game.context?.noEffects || kamuiTransportBlocks(game, source, unit) || monsterTauntBlocks(game, source, unit)) return;
    if (game.context?.source && game.context.source.side !== unit.side && effect(game, unit, 'tenTailsShield')) return;
    if (game.context?.convert && unit.side !== source.side) return;
    if (!unit.hp || effect(game, unit, 'immunity') ||
        (source.side !== unit.side && effect(game, unit, 'perfectSusanoo'))) return;
    const entries = unit.marks.get(source) ?? {};
    entries[name] = rounds === Infinity ? Infinity : game.turn + rounds * 2 - 1;
    unit.marks.set(source, entries);
    const origin = statusOrigin(game, source.side !== unit.side);
    if (origin) (unit.statusMarks ??= new Map()).set(`${source.side}:${source.slot}:${name}`, { origin, source, name });
    shareBloodCurse(game, unit, partner => mark(game, partner, source, name, rounds));
  }

  const marked = (game, unit, source, name) => (unit.marks.get(source)?.[name] ?? -1) >= game.turn;
  const nameOf = unit => unit.fighter.name;

  function gainChakra(game, side) {
    const type = chakraTypes[Math.floor(game.random() * chakraTypes.length)];
    game.chakra[side][type]++;
  }

  function gather(game) {
    const side = active(game);
    const before = { ...game.chakra[side] };
    for (const unit of living(game, side)) {
      // Eight Trigrams 128-Palms: a character with closed chakra points adds no chakra.
      if (!effect(game, unit, 'noChakraGain')) gainChakra(game, side);
      kitOf(unit)?.startTurn?.(game, unit);
      if (unit.pills === 3 || unit.manda) gainChakra(game, side);
      if (effect(game, unit, 'kunaiIncome')) gainChakra(game, side);
      if (unit.reincarnated) gainChakra(game, side);
    }
    game.lastChakraGain = chakraTypes.flatMap(type =>
      Array(Math.max(0, game.chakra[side][type] - before[type])).fill(type));
  }

  function heal(game, unit, value) {
    if (!Number.isFinite(value) || ignoredBy(game, unit) || reversedEffect(game, unit)) return;
    if (toxic(game) || kamuiTransportBlocks(game, game.context?.source, unit)) return;
    value = edited(game, game.context?.source, 'heal', value);
    if (kitOf(unit)?.ethereal && game.context?.source !== unit) return;
    if (!unit.hp || unit.mangekyo || effect(game, unit, 'friendlyGuard') || effect(game, unit, 'healBlock') ||
        effect(game, unit, 'guySixthGate')) return;
    game.context?.repeatingTargets?.add(unit);
    const received = (target, amount) => {
      const reduction = effect(game, target, 'healingReduction');
      return reduction ? Math.round(amount * (1 - reduction)) : amount;
    };
    const healing = resolution.applyResolvedHealing(unit, received(unit, value), unit.hpCap ?? 100);
    if (healing) game.log.push(`${nameOf(unit)} recovered ${healing} health.`);
    // Blood Curse Ritual: the other one recovers the same amount (unless they can't be healed).
    if (healing) shareBloodCurse(game, unit, partner => {
      if (partner.mangekyo || effect(game, partner, 'friendlyGuard') || effect(game, partner, 'healBlock') ||
          effect(game, partner, 'guySixthGate')) return;
      const shared = resolution.applyResolvedHealing(partner, received(partner, healing), partner.hpCap ?? 100);
      if (shared) game.log.push(`${nameOf(partner)} recovered ${shared} health through Blood Curse Ritual.`);
    });
  }

  // Classes of skills a fighter's own kit ignores right now (Chomei's Cocoon and Seven Tails).
  function kitClassGuard(game, target, source) {
    return kitOf(target)?.classGuard?.(game, target, source) ?? [];
  }

  // A damage skill: its text deals damage, or drains or steals health (the glossary counts draining and stealing
  // health as damage). Counters and effects that answer only "damage skills" used to miss health-stealing skills
  // such as Shino's Chakra Leach.
  function dealsDamage(description = '') {
    return /\d+[^.]{0,25}damage/i.test(description) ||
      /\b(?:steal|drain)\w*\s+(?:\w+\s+){0,2}\d+\s+(?:\w+\s+)?health/i.test(description);
  }

  // Effects that strip a target's invulnerability against `source`'s team.
  function exposedTo(game, source, target) {
    return Boolean(effect(game, target, 'exposed') || effect(game, target, 'ignoreHelpful') ||
      game.teams[source.side].some(unit =>
        unit.hp && (marked(game, target, unit, 'air') ||
          (unit.awakened && effect(game, unit, 'sharingan') === target))));
  }

  // Invulnerability to only some kinds of skills ("invulnerable to non-mental skills", Chomei's Cocoon).
  // `damaging`: whether the skill deals damage (Jiraiya's Kebari Senbon guards only against non-mental damage skills).
  function guardedFromClasses(game, source, target, classes, damaging = true) {
    return Boolean((effect(game, target, 'nonMentalGuard') && !classes.includes('mental')) ||
      (damaging && effect(game, target, 'nonMentalDamageGuard') && !classes.includes('mental')) ||
      (effect(game, target, 'nonAfflictionGuard') && !classes.includes('affliction')) ||
      (effect(game, target, 'nonPhysicalGuard') && !classes.includes('physical')) ||
      effect(game, target, 'classGuard')?.some(type => classes.includes(type)) ||
      kitClassGuard(game, target, source).some(type => classes.includes(type)));
  }

  function damageFlags(game, source, target) {
    const exposed = exposedTo(game, source, target);
    const classes = game.context?.source === source ? game.context.classes : '';
    const protectedFromClass = guardedFromClasses(game, source, target, classes);
    return { exposed, classes, blocked: kamuiTransportBlocks(game, source, target) ||
      (!exposed && (effect(game, target, 'invulnerable') || protectedFromClass)) };
  }

  // Whether a skill reaches invulnerable enemies: a move's own rule (for skills that only do so at times, such as
  // Gai's Strong Whirlwind during Sixth Gate Opening), otherwise its text ("ignores invulnerability"). A sentence
  // about a random enemy (Ino's Mind Body Disturbance) is about that other enemy, not the one being targeted.
  function ignoresInvulnerability(game, unit, index, move) {
    if (typeof move.ignoresInvulnerability === 'function') return Boolean(move.ignoresInvulnerability(game, unit));
    if (move.ignoresInvulnerability !== undefined) return Boolean(move.ignoresInvulnerability);
    return (skillFor(game, unit, index, move).description ?? '').split(/(?<=\.)\s+/)
      .some(sentence => /ignor\w*\s+invulnerab/i.test(sentence) && !/\brandom\b/i.test(sentence));
  }

  // An enemy a new harmful skill can't be used on: invulnerable (to everything, or to this kind of skill), inside
  // the Ten-Tails' shield, or carried off by Obito's Kamui Transport. Before this, such enemies could be picked
  // and the skill was simply wasted on them. Matches recorded under the old rule replay by it (legacyTargeting).
  function unreachable(game, unit, index, move, target, classes) {
    if (game.legacyTargeting || target.side === unit.side) return false;
    if (kamuiTransportBlocks(game, unit, target)) return true;
    if (effect(game, target, 'tenTailsShield') && !move.tenTailsRod) return true;
    if (ignoresInvulnerability(game, unit, index, move) || exposedTo(game, unit, target)) return false;
    const damaging = dealsDamage(skillFor(game, unit, index, move).description);
    return Boolean(effect(game, target, 'invulnerable')) || guardedFromClasses(game, unit, target, classes, damaging);
  }

  function defeat(game, unit) {
    if (unit.hp > 0 && ignoredBy(game, unit)) return;
    if (unit.hp > 0 && kitOf(unit)?.ethereal) {
      game.log.push(`${nameOf(unit)} can't be killed instantly.`);
      return;
    }
    // Hidan (S)'s Passive: Gift of Immortality: a stack is used and he stays alive (at 1 health if he was at 0).
    if (unit.immortality > 0) {
      unit.immortality--;
      unit.hp = Math.max(1, unit.hp);
      game.log.push(`${nameOf(unit)} refused to die.`);
      return;
    }
    if (unit.jionguHearts > 0) {
      unit.jionguHearts--;
      unit.hp = 15;
      return;
    }
    if (effect(game, unit, 'edoKoto')) {
      restoreEdoKoto(game, unit);
      return;
    }
    if (effect(game, unit, 'cellsTakeover')) {
      delete unit.effects.cellsTakeover;
      unit.hp = 35;
      gainChakra(game, unit.side);
      gainChakra(game, unit.side);
      return;
    }
    if (unit.reserveHealth > 0) {
      unit.hp = unit.reserveHealth;
      unit.reserveHealth = 0;
      game.log.push(`${nameOf(unit)}'s partner took over.`);
      return;
    }
    // Eight-Headed Serpent Unleashed: the ally the Serpent hid in turns into it instead of dying.
    if (unit.revivesAs) {
      const { id, hp, state, message } = unit.revivesAs;
      const fallen = nameOf(unit);
      transform(game, unit, id, hp, state);
      game.log.push(message ?? `${fallen} became ${nameOf(unit)}.`);
      return;
    }
    unit.hp = 0;
    if (unit.anbuTechnique) {
      const { target, name } = unit.anbuTechnique;
      const marks = target.marks.get(unit);
      if (marks) delete marks[name];
      target.statusMarks?.delete(`${unit.side}:${unit.slot}:${name}`);
      delete unit.anbuTechnique;
    }
    const edo = game.teams[unit.side].find(ally => ally.hp && ally.edoReserve);
    if (edo && edo !== unit) {
      becomeFighter(game, unit, createFighter(edo.edoReserve.id, unit.side, unit.slot), 35);
      game.ticks = game.ticks.filter(entry => entry.source !== unit);
      game.recurring = game.recurring.filter(entry => entry.source !== unit);
      edo.edoReserve = null;
      return;
    }
    for (const owner of unit.nanoInfections?.keys() ?? []) {
      if (owner.side !== unit.side && owner.hp) kitOf(owner)?.onEnemyDefeat?.(game, owner, unit);
    }
    unit.nanoInfections?.clear();
    for (const [owner] of unit.marks) if (owner.hp && marked(game, unit, owner, 'kabutoEdo') && !owner.edoUsed) {
      owner.edoUsed = true;
      const fallen = game.teams[owner.side].find(ally => !ally.hp);
      owner.edoReserve = unit.fighter;
      if (fallen) defeat(game, fallen);
    }
    for (const [owner] of unit.marks) {
      if (owner.hp && marked(game, unit, owner, 'curseSeal')) gainChakra(game, owner.side);
      if (owner.hp && marked(game, unit, owner, 'fierceBite')) {
        apply(game, owner, 'survival', 2);
        apply(game, owner, 'stunImmune', 2);
        apply(game, owner, 'power', 2, 10);
      }
    }
    const linked = effect(game, unit, 'lifeLink');
    if (linked?.hp) {
      game.log.push(`${nameOf(linked)} fell to Life Link.`);
      defeat(game, linked);
    }
    // Kits that answer an ally's death (Gedo Mazo awakens once his allies are dead).
    for (const ally of living(game, unit.side)) kitOf(ally)?.onAllyDefeat?.(game, ally, unit);
  }

  // Swaps everything about `unit` for `replacement`'s, keeping `unit`'s health, defense and maximum-health
  // accessors (copying them over as plain values dropped the maximum-health limit and the editor's defense rules).
  function becomeFighter(game, unit, replacement, hp, state = {}) {
    const accessors = ['hp', 'shields', 'hpCap'];
    for (const key of Object.keys(unit)) if (!accessors.includes(key)) delete unit[key];
    const values = { ...replacement };
    for (const key of accessors) delete values[key];
    Object.assign(unit, values, { acted: game.turn }, state);
    unit.hpCap = undefined;
    unit.shields = replacement.shields;
    unit.hp = hp;
  }

  // Turns `unit` into a fresh copy of another fighter in the same slot (skills, portrait and all), with `hp` health.
  // Effects the old fighter had started stop; it can act again next turn.
  function transform(game, unit, id, hp, state = {}) {
    becomeFighter(game, unit, createFighter(id, unit.side, unit.slot), hp, state);
    game.ticks = game.ticks.filter(entry => entry.source !== unit);
    game.recurring = game.recurring.filter(entry => entry.source !== unit);
  }

  function restoreEdoKoto(game, unit) {
    delete unit.effects.edoKoto;
    unit.hp = 40;
    for (let count = 1; count <= 3; count++) later(game, unit, count, () => heal(game, unit, 5));
  }

  function harm(game, source, target, value, type = 'normal') {
    if (ignoredBy(game, target, source) || reversedEffect(game, target, source)) return 0;
    if (!target.hp || kamuiTransportBlocks(game, source, target) || monsterTauntBlocks(game, source, target)) return 0;
    if (game.context?.source === source) game.context?.repeatingTargets?.add(target);
    // The Reaper of Death's Ethereal Being: all damage to him is normal damage that can't be increased, and only his
    // own damage reduction (Reaper's Hand) and destructible defense (Soul Snatch) reduce it.
    const ethereal = Boolean(kitOf(target)?.ethereal);
    if (ethereal) type = 'fixed';
    const unignorable = type === 'unignorableAffliction';
    const afflictionIgnoresGuard = type === 'afflictionIgnoresGuard';
    if (unignorable || afflictionIgnoresGuard) type = 'affliction';
    if (!unignorable && source.side !== target.side && effect(game, target, 'tenTailsShield')) return 0;
    if (!unignorable && !type.startsWith('irreducible') && source.side !== target.side &&
        (effect(game, source, 'spaceTimeDefense') || effect(game, source, 'hugWithSwords')?.active?.(game)) &&
        game.context?.source === source && game.context.harmful !== false) return 0;
    value = edited(game, source, 'damage', value);
    if (game.context?.source === source && game.context.hiashiReflectedTargets?.includes(target)) value *= .5;
    // A skill used without the charge-up it counts on (a copied or mirrored skill) can hand over no number at all:
    // that deals no damage instead of breaking the target's health or defenses.
    if (!Number.isFinite(value)) value = 0;
    const irreducible = type.startsWith('irreducible');
    // 'fixed' damage is normal damage that nothing can increase (reductions still apply).
    const fixed = type === 'fixed';
    if (fixed) type = 'normal';
    const baseValue = value;
    if (irreducible) type = type === 'irreduciblePiercing' ? 'piercing' : 'piercingIgnoresGuard';
    const isolated = effect(game, target, 'isolatedWith');
    if (!unignorable && isolated?.hp && source !== isolated && source !== target) return 0;
    if (!unignorable && effect(game, target, 'kamuiEnemy') === source) return 0;
    if (game.context?.convert && game.context.source === source && source.side !== target.side) {
      heal(game, target, value);
      return 0;
    }
    if (type !== 'affliction' && !ethereal && game.context?.absorb?.has(target)) {
      target.shields += value;
      return 0;
    }
    if (!unignorable && target.izanagi) return 0;
    if (!unignorable && (effect(game, target, 'absoluteGuard') || effect(game, target, 'damageGuard'))) return 0;
    const { exposed, classes, blocked } = damageFlags(game, source, target);
    if (!unignorable && source.side !== target.side && effect(game, target, 'goofyUnderground') &&
        /\b(physical|chakra)\b/.test(classes)) return 0;
    if (!unignorable && type === 'affliction' && (effect(game, target, 'afflictionGuard') || target.whiteClones >= 9)) return 0;
    const ignoresGuard = ['affliction', 'ignoresGuard', 'piercingIgnoresGuard'].includes(type);
    if (!unignorable && !afflictionIgnoresGuard && blocked && (!ignoresGuard || (type === 'affliction' && (effect(game, target, 'classGuard')?.includes('affliction') ||
        // A kit's own class guard stops affliction damage too when it covers one of the skill's classes.
        kitClassGuard(game, target, source).some(guarded => guarded === 'affliction' || classes.includes(guarded)) ||
        (effect(game, target, 'nonPhysicalGuard') && !classes.includes('physical')))))) {
      game.log.push(`${nameOf(target)} blocked the hit.`);
      return 0;
    }
    const golem = effect(game, target, 'stoneGolemGuardian');
    if (!unignorable && source.side !== target.side && golem?.hp && golem.stoneGolem > 0 && value > 0) {
      golem.stoneGolem = Math.max(0, golem.stoneGolem - value);
      game.log.push(`${nameOf(golem)}'s Stone Golem intercepted the hit.`);
      return 0;
    }
    if (source.pinned === target && game.context?.source === source) value += 5;
    if (source.drunkBonus && game.context?.source === source) value += source.drunkBonus;
    if (source.youthBonus && source !== target && game.context?.source === source) value += source.youthBonus;
    if (source !== target && source.raikageCharge && game.context?.source === source) value += 10 * source.raikageCharge;
    if (source.releasedGates && source !== target && game.context?.source === source && !game.context.delayed) {
      value += 5 * source.releasedGates;
    }
    value += kitOf(source)?.damageBonus?.(game, source, target) ?? 0;
    // The Kyuubi sealed: Three-Tailed Kyuubi and Massive Chakra Influx add damage to all of the host's skills.
    if (source.kyuubi && source !== target && game.context?.source === source) value += kurama?.hostDamageBonus(game, source) ?? 0;
    if (marked(game, target, source, 'imbuedKunai')) value += 10;
    if (marked(game, target, source, 'blackLily')) value += 10;
    if (marked(game, target, source, 'assimilation')) value += 5;
    if (marked(game, target, source, 'mayhem')) value += 15;
    if (classes.includes('physical') && effect(game, target, 'wolfExposure')) value += 5;
    if (marked(game, target, source, 'thirdMoon')) value += 5;
    if (marked(game, target, source, 'wireDamage')) value += 5;
    if (marked(game, target, source, 'majesticSting')) value += 10;
    if (target.counters.get(source)?.darkUnseal) value += 5;
    if (source !== target) value += game.context?.source === source ? game.context.bonusDamage ?? 0 : 0;
    if (effect(game, target, 'skeletalWound') && source.side !== target.side) value += 5;
    value += 5 * (target.counters.get(source)?.demonShroud ?? 0);
    if (marked(game, target, source, 'parasiticGrab')) value *= 1.5;
    if (marked(game, target, source, 'earthSpears')) value += 5;
    if (marked(game, target, source, 'hiramekarei')) value += 10;
    if (type !== 'affliction' && marked(game, target, source, 'clayDoll')) value += 5;
    if (classes.includes('ranged') && effect(game, target, 'rangedExposure')) value *= 1.5;
    if (classes.includes('mental') && effect(game, target, 'crowOpen')) value += 5;
    if (type === 'affliction' && effect(game, target, 'afflictionFragile') && game.context?.name !== 'Dragon Fire') value += 5;
    if (type === 'affliction') value += effect(game, target, 'akatsukiAfflictionExposure') ?? 0;
    if (type === 'affliction' && living(game, 1 - target.side).some(unit => unit.gamabunta)) value += 5;
    if (classes.includes('mental') && effect(game, target, 'mentalFragile')) value *= 2;
    // Saiken: affliction-only skills (affliction damage from an Affliction skill) deal 5 more to enemies in Slug Goo
    // and 3 more per Saiken Tailed Beast Bomb stack.
    if (type === 'affliction' && /\baffliction\b/.test(classes)) {
      value += (effect(game, target, 'saikenGoo') ? 5 : 0) + 3 * (target.saikenBomb ?? 0);
    }
    // Saiken's Slug Goo: physical and affliction skills of a fighter in it deal half damage.
    if (source.side !== target.side && effect(game, source, 'saikenGoo') && /\b(physical|affliction)\b/.test(classes)) value *= .5;
    // Repeated Rasenshuriken: each stack lowers all of this fighter's damage by 25% for 1 turn (up to 100%). It is an
    // Action skill, so the stacks end if Naruto dies.
    if (source.kcm2Cuts?.length) {
      const cut = source.kcm2Cuts.filter(entry => entry.until >= game.turn && entry.owner.hp).reduce((sum, entry) => sum + entry.amount, 0);
      value *= 1 - Math.min(1, cut);
    }
    if (fixed) value = Math.min(value, baseValue);
    // Damage soaked up by destructible defense, barriers or a jacket (Kinkaku (Edo Tensei Kyuubi)'s rage counts it).
    let soaked = 0;
    if (value > 0 && !ethereal && effect(game, target, 'goofyWackExposure')) value += 5;
    if (type !== 'affliction' && !irreducible) {
      const weakened = [...source.marks.keys()].some(unit => marked(game, source, unit, 'female'));
      if (weakened) value -= 5;
      value -= effect(game, source, 'weakness') || 0;
      value -= effect(game, source, 'chouzaSweep') ?? 0;
      value -= (effect(game, source, 'windShear') ? 5 : 0) + (effect(game, source, 'windGuillotineWeakness') ?? 0);
      value -= (source.tailFatigue ?? 0) * 5;
      if (!fixed) value += effect(game, source, 'manAnimalPower') || 0;
      value -= (source.sealedStats ? 5 : 0) + (target.sealedStats ? 5 : 0);
      value *= effect(game, source, 'halfPower') ? .5 : 1;
      if (!fixed && effect(game, source, 'puppetry')) value *= 1.25;
      if (!fixed) value += effect(game, target, 'poisonFragile') || 0;
      if (!fixed && game.context?.source === source) value += effect(game, source, 'power') || 0;
      if (!fixed && classes.includes('melee') && [...target.marks.keys()].some(unit => marked(game, target, unit, 'bell'))) value += 5;
      const classPenalty = effect(game, source, 'classWeakness');
      if (classPenalty?.classes.some(type => classes.includes(type))) value -= classPenalty.amount;
      if (!fixed && classes.includes('melee') && [...target.marks.keys()].some(unit => marked(game, target, unit, 'seals'))) value *= 1.75;
      if (!fixed && classes.includes('melee') && effect(game, target, 'meleeOpening') && target.meleeHitTurn !== game.turn) {
        target.meleeHitTurn = game.turn;
        value += 10;
      }
      if (!fixed && classes.includes('melee')) value += effect(game, target, 'meleeFragile') || 0;
      if (!fixed && classes.includes('chakra') && effect(game, target, 'chakraOpening')) value += 5;
      const outgoingBarrier = effect(game, source, 'outgoingBarrier');
      if (outgoingBarrier?.points) {
        const outgoing = resolution.absorbDamage(value, outgoingBarrier.points);
        value = outgoing.remainingDamage;
        outgoingBarrier.points = outgoing.remainingPoints;
        if (!outgoingBarrier.points) delete source.effects.outgoingBarrier;
      }
      // Barrier layers that stack (Kazekage Puppeteer Sasori (S)): each absorbs this fighter's outgoing
      // non-affliction damage until it runs out or ends, oldest first.
      for (const layer of source.outgoingBarriers ?? []) {
        if (layer.until < game.turn || !layer.points || value <= 0) continue;
        const outgoing = resolution.absorbDamage(value, layer.points);
        value = outgoing.remainingDamage;
        layer.points = outgoing.remainingPoints;
      }
      const brickOven = effect(game, source, 'brickOven');
      if (brickOven) {
        const outgoing = resolution.absorbDamage(value, brickOven);
        value = outgoing.remainingDamage;
        if (outgoing.remainingPoints) source.effects.brickOven.value = outgoing.remainingPoints;
        else delete source.effects.brickOven;
      }
      if (ethereal && !exposed && effect(game, target, 'reaperGuard')) value *= 1 - effect(game, target, 'reaperGuard');
      if (!exposed && !ethereal && !effect(game, target, 'ignoreHelpful')) {
        const reduction = (effect(game, target, 'hardGuard') || 0) +
          (starterKit(target)?.damageReduction?.(game, target) ?? 0) +
          (kitOf(target)?.damageReduction?.(game, target) ?? 0) +
          // The Kyuubi sealed: Three-Tailed Kyuubi and Kurama Chakra Share (unpierceable).
          (target.kyuubi ? kurama?.hostDamageReduction(game, target) ?? 0 : 0) + (effect(game, target, 'kuramaShare') || 0) +
          // The Matatabi sealed: 15 unpierceable damage reduction.
          (target.matatabiHost ? 15 : 0) +
          // The Saiken (and other beast) sealed: the host's unpierceable damage reduction.
          (target.beastHost ? extra[target.beastHost]?.hostDamageReduction?.(game, target) ?? 0 : 0);
        value -= reduction;
        value -= target.puppetMastery ?? 0;
        if (target.pills === 3) value *= .25;
        if (effect(game, target, 'threeTails')) value *= .5;
        if (effect(game, target, 'kuromaru')) value *= .5;
        if (effect(game, target, 'halfGuard')) value *= .5;
        if (effect(game, target, 'kakashiMangekyou')) value *= .9;
        if (effect(game, target, 'whirlwindGuard')) value *= .65;
        // Edo Tensei Rinnegan: 35% damage reduction that piercing damage doesn't get past.
        if (effect(game, target, 'rinneganGuard')) value *= .65;
        // Kokuo's Steam Headbutt: 20% damage reduction that piercing damage doesn't get past.
        if (effect(game, target, 'kokuoSteam')) value *= .8;
        // Kurama after The Fox Unleashed: 15% unpierceable damage reduction.
        if (target.kyuubiUnleashed) value *= .85;
        // Kurama Chakra Mode II Naruto's Kurama Chakra Share: 30% unpierceable damage reduction.
        if (effect(game, target, 'kcm2Share')) value *= .7;
        // Might Guy (8th Gate)'s Final Stance: 50% unpierceable damage reduction.
        if (effect(game, target, 'guyFinalStance')) value *= .5;
        if (effect(game, target, 'chouzaGuard')) value *= .5;
        if (target.hiashiCloak > 0) value *= .8;
        if (effect(game, target, 'killerImpulse')) value *= .25;
        if ((target.susanoo?.points && target.susanooMangekyo) || target.katsuyuHealth > 0) value *= .75;
        if (target.hachibi === 1) value -= 5;
        if (target.hachibi >= 2) value *= target.hachibi === 2 ? .7 : .5;
        if (target.windClones) value *= 1 - target.windClones / 10;
        if (effect(game, target, 'madaraWoodClones')) value *= .85;
        value *= 1 - (target.releasedGates ?? 0) / 10;
        if (!['piercing', 'piercingIgnoresGuard'].includes(type)) {
          value -= (effect(game, target, 'clones') ? 15 : 0) +
            (effect(game, target, 'inner') ? 10 : 0) +
            (effect(game, target, 'nunchukuDefense') ? 25 : 0) +
            (effect(game, target, 'sharingan') || effect(game, target, 'visionGuard') ? 5 : 0);
          value -= target.modifiers.filter(entry => entry.until >= game.turn)
            .reduce((sum, entry) => sum + entry.reduction, 0);
          value -= effect(game, target, 'isobuRazorShell') ?? 0;
          if (effect(game, target, 'kyuubiChakra')) value -= 10;
          if (target.raikageCharge) value -= 5 + 5 * target.raikageCharge;
          if (target.whiteClones >= 3) value -= 15;
          if (target.parasite?.hp) value -= 15;
        }
      }
      if (!fixed && classes.includes('melee') && effect(game, source, 'samuraiMelee')) value += 5;
      // Damage is whole points before defenses soak it up, so a cut like 25% never leaves half a point of
      // destructible defense or barrier behind (it was already rounded when it reached health).
      value = Math.round(value);
      const beforeDefenses = value;
      const jacket = !toxic(game) && !ethereal && effect(game, target, 'jacket');
      if (jacket?.points) {
        const impact = resolution.absorbDamage(value, jacket.points);
        jacket.points = impact.remainingPoints;
        value = impact.remainingDamage;
        if (!jacket.points) delete target.effects.immunity;
      }
      const barriers = toxic(game) || ethereal ? [] : target.barriers ?? [];
      for (const barrier of barriers) {
        if (barrier.until < game.turn) continue;
        const impact = resolution.absorbDamage(value, barrier.points);
        barrier.points = impact.remainingPoints;
        value = impact.remainingDamage;
        if (impact.absorbed && !barrier.points) barrier.onBreak?.(source);
      }
      if (!toxic(game)) {
        const impact = resolution.absorbDamage(value, target.shields);
        target.shields = impact.remainingPoints;
        value = impact.remainingDamage;
      }
      soaked = Math.max(0, beforeDefenses - Math.max(0, value));
    }
    if (type !== 'affliction' && effect(game, source, 'damageCap')) value = Math.min(value, effect(game, source, 'damageCap'));
    if (type !== 'affliction' && effect(game, target, 'eternalMangekyou')) value = Math.min(value, 25);
    if (type !== 'affliction' && value > 25) {
      const owner = living(game, 1 - source.side).find(unit => effect(game, unit, 'paperOcean'));
      if (owner) { value = 25; gainChakra(game, owner.side); }
    }
    if (effect(game, source, 'zeroPower')) value = 0;
    if (irreducible || unignorable) value = baseValue;
    const grasp = effect(game, target, 'reaperGrasp');
    if (grasp?.hp && grasp !== target && source.side !== target.side && value > 0) {
      const share = Math.round(value / 3);
      value -= share;
      const { hpLost } = resolution.applyResolvedDamage(grasp, share, 0);
      game.log.push(`${nameOf(grasp)} took ${hpLost} of the damage for ${nameOf(target)}.`);
      if (!grasp.hp) defeat(game, grasp);
    }
    if (type !== 'affliction' && !irreducible && value > 0 && target.ibuse?.health > 0) {
      const shared = Math.min(target.ibuse.health, Math.round(value / 2));
      target.ibuse.health -= shared;
      value -= shared;
      if (!target.ibuse.health) target.ibuse.explode();
    }
    // Might Guy (8th Gate)'s Death Gate Rage: enemy damage can't kill him (kit hook).
    const minimum = effect(game, target, 'survival') ||
      (source.side !== target.side && kitOf(target)?.cannotDieTo?.(game, target, source)) ? 1 : 0;
    // Kurama Chakra Mode II Naruto's Kurama Chakra Mode: damage dealt to him lands in thirds over 3 turns.
    const spread = kitOf(target)?.spreadDamage;
    if (spread && Math.round(value) > 0) value = spread(game, target, source, Math.round(value));
    // Drunken Lee's Drunken Frenzy: damage dealt to him lands over 2 turns (half now, the rest a turn later).
    if (effect(game, target, 'drunkenFrenzy') && Math.round(value) > 1) {
      const total = Math.round(value);
      const rest = Math.floor(total / 2);
      value = total - rest;
      later(game, target, 1, () => {
        if (!target.hp) return;
        const { hpLost } = resolution.applyResolvedDamage(target, rest, effect(game, target, 'survival') ? 1 : 0);
        game.log.push(`${nameOf(target)} took ${hpLost} delayed damage.`);
        if (!target.hp) defeat(game, target);
      }).ignoresStun = true;
    }
    // Blood Curse Ritual: damage Hidan deals to himself heals him instead, and the cursed enemy takes it.
    if (source === target && !game.bloodCurseSharing && target.bloodCurse?.owner && bloodCursePartner(game, target)) {
      const amount = Math.max(0, Math.round(value));
      const partner = bloodCursePartner(game, target);
      game.bloodCurseSharing = true;
      try { heal(game, target, amount); } finally { game.bloodCurseSharing = false; }
      shareBloodCurse(game, target, () => bloodCurseDamage(game, partner, amount));
      return 0;
    }
    const { hpLost: damage } = resolution.applyResolvedDamage(target, Math.max(0, Math.round(value)), minimum);
    if (damage) shareBloodCurse(game, target, partner => bloodCurseDamage(game, partner, damage));
    if (damage && source.side !== target.side) {
      (source.lastHit ??= new Map()).set(target, game.turn);
    }
    if (damage && source.side !== target.side && game.context?.source === source) {
      delete target.effects.ambushTactics;
      if (effect(game, target, 'longRange')) apply(game, target, 'tacticsInterrupted', 1);
      if (target.powerOfYouth) target.youthBonus = (target.youthBonus ?? 0) + 5;
    }
    game.log.push(`${nameOf(target)} took ${damage} damage.`);
    // Madara Human Path: the damage this enemy deals with a new harmful skill heals Madara.
    const siphon = effect(game, source, 'humanPathSiphon');
    if (damage && siphon?.hp && source.side !== target.side && game.context?.source === source && !game.context.delayed) {
      heal(game, siphon, damage);
    }
    // Health lost to a skill the enemy has just used (not to an effect still running from an earlier turn).
    if (damage && source.side !== target.side && game.context?.source === source && !game.context.delayed) {
      kitOf(target)?.onHealthLost?.(game, target, source);
    }
    if (damage && source.side !== target.side && type !== 'affliction' && classes.includes('physical') &&
        effect(game, target, 'nunchukuDefense')?.reflect && !exposed) {
      harm(game, target, source, Math.round(damage / 2), 'affliction');
    }
    // Uchiha Itachi's Mangekyou Sharingan: a share of enemy damage is reflected back at the attacker.
    const mirror = effect(game, target, 'mangekyoReflect');
    if (mirror?.owner?.hp && damage && source.side !== target.side && source.hp && !game.reflectingDamage) {
      game.reflectingDamage = true;
      harm(game, mirror.owner, source, Math.round(damage * mirror.share), 'affliction');
      game.reflectingDamage = false;
    }
    const sickle = effect(game, target, 'sickleLink');
    if (sickle?.hp && type !== 'affliction' && damage) harm(game, target, sickle, Math.round(damage / 2), 'affliction');
    if (damage && target.hp && source.side !== target.side && !game.resolvingNeedles) {
      game.resolvingNeedles = true;
      for (const [owner, stamps] of target.marks) {
        if (target.hp && owner.hp && stamps.needleUntil >= game.turn && stamps.needles > 0) {
          stamps.needles--;
          harm(game, owner, target, 10, 'affliction');
        }
      }
      game.resolvingNeedles = false;
      if (!target.hp) return damage;
    }
    if (damage && type !== 'affliction' && effect(game, target, 'toadMouth')) {
      guard(game, target);
      if (target.effects.invulnerable) target.effects.invulnerable.until++;
    }
    if (damage && type !== 'affliction' && effect(game, target, 'sandfall')) {
      (target.barriers ??= []).push({ points: 5, until: Infinity });
    }
    if (damage && type !== 'affliction' && source.side !== target.side) {
      for (const ally of living(game, target.side)) {
        if (!effect(game, ally, 'adaptivePainting')) continue;
        ally.effects.power = { value: (effect(game, ally, 'power') ?? 0) + 10, until: game.turn + 2 };
      }
    }
    if (!target.hp) defeat(game, target);
    if (target.hp > 0 && target.hp <= 5 && effect(game, target, 'edoKoto')) restoreEdoKoto(game, target);
    if (damage && source.side !== target.side && effect(game, source, 'yasakaForm')) heal(game, source, damage);
    else if (target.hp <= 15 && !effect(game, target, 'survival') &&
        living(game, 1 - target.side).some(unit => unit.payback === target)) defeat(game, target);
    if (target.hp > 0 && target.hp <= 50 && !target.awakened && starterKit(target)?.awakens) {
      target.awakened = true;
      game.log.push(`${nameOf(target)} awakened.`);
    }
    if (target.hp > 0 && target.hp <= 50) kitOf(target)?.onLowHealth?.(game, target);
    if (damage && target.hp > 0) kitOf(target)?.onDamageTaken?.(game, target, damage);
    // Any hit that reached this character, even one their defenses soaked up entirely.
    if ((damage || soaked) && target.hp > 0) kitOf(target)?.onHitTaken?.(game, target, source, { damage, soaked, type });
    if (damage && target.hp && source.side !== target.side && game.context?.source === source &&
        Number.isInteger(game.context.index) && !game.context.noEffects) {
      kitOf(source)?.onSkillDamage?.(game, source, target);
    }
    // Effects that react whenever this character takes affliction damage (True Form Sasori (S)'s Poison-Drenched Wire).
    if (damage && target.hp > 0 && type === 'affliction') {
      for (const watch of [...(target.afflictionWatchers ?? [])]) watch(game, source);
    }
    return damage;
  }

  function disrupt(game, unit, allowed, source, transfer = false) {
    if (ignoredBy(game, unit, source) || reversedEffect(game, unit, source)) return;
    if (game.context?.noEffects || kamuiTransportBlocks(game, source, unit) || monsterTauntBlocks(game, source, unit)) return;
    if (effect(game, source, 'drainSuppressed')) return;
    if (effect(game, unit, 'chakraShelter') || effect(game, unit, 'madaraWoodClones') ||
        (source.side !== unit.side && unit.hiashiCloak > 0) ||
        (source.side !== unit.side && kitOf(unit)?.chakraShelter) ||
        (source.side !== unit.side && effect(game, unit, 'kuramaShare')) ||
        (source.side !== unit.side && effect(game, unit, 'perfectSusanoo'))) return;
    if (game.context?.convert && unit.side !== source.side) return;
    if (!unit.hp) return;
    const supply = game.chakra[unit.side];
    const available = allowed.filter(type => supply[type] > 0);
    if (!available.length) return;
    const type = available[Math.floor(game.random() * available.length)];
    supply[type]--;
    if (transfer) game.chakra[source.side][type]++;
    game.chakraLosses.push({
      side: unit.side, type, kind: transfer ? 'stolen' : 'destroyed', sourceSlot: source.slot,
    });
    if (living(game, unit.side).some(ally => effect(game, ally, 'adaptivePainting'))) gainChakra(game, unit.side);
    game.log.push(`${nameOf(unit)} lost one ${type} chakra.`);
    for (const owner of living(game, 1 - unit.side)) kitOf(owner)?.onChakraLoss?.(game, owner, unit, source);
  }

  function stun(game, unit, type, rounds, ignoreGuard = false) {
    if (ignoredBy(game, unit) || reversedEffect(game, unit)) return;
    const requested = rounds;
    if (effect(game, unit, 'longerStun')) rounds++;
    rounds -= effect(game, game.context?.source ?? unit, 'stunShortened') || 0;
    if (rounds <= 0) return;
    const caster = game.context?.source;
    if (caster && marked(game, unit, caster, 'lilyStun')) {
      rounds++;
      delete unit.marks.get(caster).lilyStun;
    }
    if (effect(game, unit, 'stunImmune') || effect(game, unit, 'chirikuRage') ||
        (effect(game, unit, 'guySeventhGate') && caster?.side !== unit.side)) return;
    if (!ignoreGuard && effect(game, unit, 'invulnerable') && !effect(game, unit, 'exposed')) return;
    // True Form Sasori (S)'s Flamethrower Jets: the first stun used on this character lasts 1 more turn.
    if (effect(game, unit, 'nextStunLonger')) {
      rounds++;
      delete unit.effects.nextStunLonger;
    }
    // Kurama's The Fox Unleashed and Shukaku's The Shukaku Unleashed: stuns on him last 1 less turn.
    if ((unit.kyuubiUnleashed || unit.beastUnleashed) && --rounds <= 0) return;
    apply(game, unit, 'stun', rounds, (effect(game, unit, 'stun') ?? []).concat(type), true);
    // Blood Curse Ritual: the stun Hidan or his cursed enemy receives is also received by the other.
    shareBloodCurse(game, unit, partner => stun(game, partner, type, requested, true));
    // Shinobi War A (S): being stunned resets Version 2 Lightning Cloak's dodge chance.
    if (unit.allianceDodgeStacks && effect(game, unit, 'stun')) {
      unit.allianceDodgeStacks = 0;
      delete unit.effects.allianceLightningDodge;
    }
    if (living(game, unit.side).some(ally => effect(game, ally, 'adaptivePainting'))) guard(game, unit);
  }

  function tick(game, source, rounds, action, shouldContinue = () => true, removable = null, displayTargets = null) {
    rounds -= game.context?.shorter ?? 0;
    for (let round = 1; round < rounds; round++) {
      game.ticks.push({ turn: game.turn + round * 2, source, action, shouldContinue, context: game.context, displayOrigin: game.statusContext, removable, displayTargets });
    }
  }

  // Damage that was held back and lands now (Kurama Chakra Mode II Naruto's split damage): straight to health.
  function delayedDamage(game, unit, amount) {
    if (!unit.hp || amount <= 0) return;
    const { hpLost } = resolution.applyResolvedDamage(unit, amount, effect(game, unit, 'survival') ? 1 : 0);
    game.log.push(`${nameOf(unit)} took ${hpLost} delayed damage.`);
    if (!unit.hp) defeat(game, unit);
  }

  function later(game, source, rounds, action, displayTargets) {
    const entry = { turn: game.turn + rounds * 2, source, action, shouldContinue: () => true, context: game.context, displayTargets: displayTargets && new Set(displayTargets) };
    game.ticks.push(entry);
    return entry;
  }

  const guard = (game, unit) => apply(game, unit, 'invulnerable', 1);
  const effectValue = (value, game, actor, recipient) =>
    typeof value === 'function' ? value(game, actor, recipient) : value;
  const effectHandlers = {
    damage: (g, u, t, entry) => harm(g, u, t, effectValue(entry.amount, g, u, t), entry.damageType),
    heal: (g, u, t, entry) => heal(g, t, effectValue(entry.amount, g, u, t)),
    status: (g, u, t, entry, target) => apply(g, t, entry.status, entry.rounds, effectValue(entry.value, g, u, target)),
    stun: (g, u, t, entry) => stun(g, t, entry.classes, effectValue(entry.rounds, g, u, t)),
    mark: (g, u, t, entry) => mark(g, t, u, entry.status, entry.rounds),
    disrupt: (g, u, t, entry) => disrupt(g, t, entry.chakra, u),
    defense: (g, u, t, entry) => { t.shields += effectValue(entry.amount, g, u, t); },
  };
  const effectAction = resolution.createTargetedEffectAction(effectHandlers);

  const starters = globalThis.buildShinobiStarterKits({
    apply, disrupt, effect, effectAction, guard, harm, heal, living, mark, marked, tick,
  });
  const starterKit = unit => starters[unit.kind];

  const extra = globalThis.buildShinobiKits({
    transform, dealsDamage,
    apply, chakraTypes, chakraIcons, damageFlags, defeat, disrupt, effect, effectAction, gainChakra, guard, harm,
    delayedDamage, heal, later, living, mark, marked, rift, accelerateRift, stun, tick, putReadySkillsOnCooldown, withStatusContext,
    copyMoves: (g, u) => u.fighter.skills.slice(0, slotCount(g, u)).flatMap((_skill, index) => {
      const move = moveFor(g, u, index);
      return move?.target === 'enemy' && !move.allow ? [{ ...move, copiedSkill: skillFor(g, u, index) }] : [];
    }),
    // Every one of a fighter's four skills that can be used on its own (White Snake Orochimaru (S) takes them over),
    // keeping each skill's own chakra cost.
    bodyMoves: (g, u) => u.fighter.skills.slice(0, slotCount(g, u)).flatMap((_skill, index) => {
      const move = moveFor(g, u, index);
      return move && !move.allow && !move.copiedSkill
        ? [{ ...move, copiedSkill: skillFor(g, u, index), preserveCost: true, stolenFrom: index }] : [];
    }),
  });
  const ready = new Map([...fighterIds, ...Object.keys(extra)].map(id => [id, catalog.get(id)]));
  // The kit written in code for this fighter (none for a new character made in the Character Maker).
  function kitOf(unit) {
    return unit?.madeNew ? undefined : extra[unit?.fighter?.id];
  }
  // What a made character's skills can do (made-characters.js turns each effect into these).
  const madeTools = { apply, chakraTypes, disrupt, gainChakra, harm, heal, living, mark, marked, stun, tick };
  // Characters launched or taken back in the Character Maker: battles started from now on use the new list.
  const codeReady = new Set(ready.keys());
  const madeIds = new Set();
  function syncMade() {
    const made = globalThis.ShinobiMade;
    if (!made) return;
    for (const id of [...madeIds]) {
      if (made.isMade(id)) continue;
      madeIds.delete(id);
      if (codeReady.has(id)) ready.set(id, catalog.get(id));
      else ready.delete(id);
    }
    for (const id of made.specs.keys()) {
      madeIds.add(id);
      ready.set(id, made.fighter(id));
    }
  }
  syncMade();
  // Kurama sealed inside an ally (The Fox Sealed): that ally's sealed skill slots and lasting bonuses.
  const kurama = extra['/chars/kurama'];
  // How many skill boxes a fighter has in battle (Kurama has only two until he picks a form).
  function slotCount(game, unit) {
    return kitOf(unit)?.slots?.(game, unit) ?? Math.min(4, unit.fighter.skills.length);
  }

  function moveFor(game, unit, index) {
    const forced = effect(game, unit, 'puppetMove');
    if (forced) return forced;
    const rift = unit.rifts?.get(index);
    if (rift) return riftMove(unit, index, rift);
    const sealed = unit.kyuubi && kurama?.hostMove(game, unit, index);
    if (sealed) return sealed;
    if (unit.madeKit?.[index]) return { ...unit.madeKit[index] };
    if (unit.madeNew) return null;
    const extension = kitOf(unit)?.[index];
    if (extension) return resolution.resolveSkillReplacement(extension, move => move.replace?.(game, unit));
    const starterMove = starterKit(unit)?.moves[index];
    return starterMove ? { ...starterMove } : null;
  }

  // Space-Time Rift (Rehabilitated Obito): the skill in this slot is replaced. Using the Rift removes it; each of
  // the fighter's turns it is left unused it costs 1 more random chakra, and after 3 unused turns it is permanent.
  function riftMove(unit, index, rift) {
    return {
      target: 'self', copiedSkill: rift.skill, preserveCost: true, overrideCooldown: true,
      allow: () => !rift.permanent,
      cost: (_game, _unit, costs) => [...costs, ...Array(rift.extra).fill('random')],
      action(game) {
        unit.rifts.delete(index);
        game.log.push(`${nameOf(unit)} escaped the Space-Time Rift.`);
      },
    };
  }
  function rift(game, owner, unit, index, skill) {
    const slots = slotCount(game, unit);
    if (!unit.hp || !Number.isInteger(index) || index < 0 || index >= slots) return;
    unit.rifts ??= new Map();
    if (unit.rifts.has(index) || unit.rifts.size >= slots - 1 || [...unit.rifts.values()].some(entry => !entry.permanent)) return;
    const origin = game.statusContext ?? game.context;
    const leftEye = origin?.source === owner && origin.name === 'Left-Eye Kamui';
    unit.rifts.set(index, { owner, skill, from: game.turn, unused: 0, extra: 0, permanent: false,
      origin: { side: owner.side, slot: owner.slot, index: leftEye ? origin.index : 5,
        name: leftEye ? origin.name : skill.name, harmful: true } });
    game.log.push(`${nameOf(unit)}'s ${unit.fighter.skills[index]?.name ?? 'skill'} was sent into a Space-Time Rift.`);
  }
  function stepRift(game, unit, index, entry) {
    entry.unused += 1;
    entry.extra += 1;
    if (entry.unused >= 3) {
      entry.permanent = true;
      game.log.push(`${nameOf(unit)}'s ${unit.fighter.skills[index]?.name ?? 'skill'} is lost to the Space-Time Rift for good.`);
    }
  }
  function resolveRifts(game, unit) {
    for (const [index, entry] of unit.rifts ?? []) {
      if (entry.permanent || entry.from >= game.turn) continue;
      stepRift(game, unit, index, entry);
    }
  }
  function accelerateRift(game, unit) {
    for (const [index, entry] of unit.rifts ?? []) {
      if (entry.permanent) continue;
      stepRift(game, unit, index, entry);
      return true;
    }
    return false;
  }

  function skillFor(game, unit, index, move = moveFor(game, unit, index)) {
    return move?.copiedSkill ?? unit.fighter.skills[move?.catalogIndex ?? index];
  }

  function skillCosts(game, unit, index) {
    let costs = skillFor(game, unit, index).images.filter(ref => ref.kind === 'page-energy')
      .map(ref => chakraIcons[ref.asset]);
    const move = moveFor(game, unit, index);
    if (move?.free?.(game, unit)) return [];
    if (effect(game, unit, 'randomChakra')) costs = costs.map(() => 'random');
    if (effect(game, unit, 'yugitoCheap')) costs = ['random'];
    if (move?.copiedSkill && !move.preserveCost) costs = costs.map(() => 'random');
    if (move?.cost) costs = move.cost(game, unit, costs);
    if (effect(game, unit, 'discount') || ((effect(game, unit, 'harmDiscount') || (unit.payback?.hp && index !== 0)) && isHarmful(move))) {
      const randomCost = costs.indexOf('random');
      if (randomCost >= 0) costs.splice(randomCost, 1);
    }
    if (unit.sandMastery) {
      const randomCost = costs.indexOf('random');
      if (randomCost >= 0) costs.splice(randomCost, 1);
    }
    if (effect(game, unit, 'supportTax') && ['ally', 'all allies'].includes(move?.target)) costs.push('random');
    if (effect(game, unit, 'harmTax') && isHarmful(move)) {
      costs.push(...Array(Number(effect(game, unit, 'harmTax')) || 1).fill('random'));
    }
    if (isHarmful(move) && !effect(game, unit, 'sharkDanceExempt')) {
      const owner = game.teams.flat().find(fighter => fighter.hp && effect(game, fighter, 'sharkDance'));
      if (owner === unit && costs.includes('random')) costs.splice(costs.indexOf('random'), 1);
      else if (owner && owner !== unit) costs.push('random');
    }
    const skillTax = effect(game, unit, 'skillTax');
    if (skillTax) costs.push(...Array(skillTax).fill('random'));
    const genjutsuTax = effect(game, unit, 'genjutsuTax');
    if (genjutsuTax) costs.push(...Array(genjutsuTax).fill('genjutsu'));
    if (unit.extraRandomCost) costs.push(...Array(unit.extraRandomCost).fill('random'));
    const tax = effect(game, unit, 'classTax');
    if (tax?.some(type => skillFor(game, unit, index).classes.toLowerCase().includes(type))) costs.push('random');
    if (effect(game, unit, 'nonMentalTax') && isHarmful(move) &&
        !skillFor(game, unit, index).classes.toLowerCase().includes('mental')) costs.push('random');
    const lizardTax = effect(game, unit, 'goofyLizardTax');
    if (lizardTax && isHarmful(move)) costs.push(lizardTax);
    if (effect(game, unit, 'bloodlineTax') && isHarmful(move)) costs.push('bloodline');
    if (effect(game, unit, 'pretaNinjutsuTax')) costs.push('ninjutsu');
    if (effect(game, unit, 'pretaBloodlineTax')) costs.push('bloodline');
    if (effect(game, unit, 'mindShatter')) {
      const types = { physical: 'taijutsu', chakra: 'ninjutsu', mental: 'genjutsu', affliction: 'bloodline' };
      const classes = skillFor(game, unit, index).classes.toLowerCase().split(/[^a-z]+/);
      for (const type of Object.keys(types)) if (classes.includes(type)) costs.push(types[type]);
    }
    return starterKit(unit)?.adjustCost?.(game, unit, index, costs) ?? costs;
  }

  function price(game, unit, index, randomPayment) {
    const costs = skillCosts(game, unit, index);
    const remaining = { ...game.chakra[unit.side] };
    for (const type of costs.filter(type => type !== 'random')) {
      if (!(remaining[type] > 0)) return null;
      remaining[type]--;
    }
    for (const ignored of costs.filter(type => type === 'random')) {
      const type = chakraTypes.reduce((best, candidate) => remaining[candidate] > remaining[best] ? candidate : best);
      if (!remaining[type]) return null;
      remaining[type]--;
      randomPayment?.push(type);
    }
    return remaining;
  }

  function skillName(unit, index, game, skill) {
    const own = !unit.kyuubi?.slots?.[index];
    return (own ? starterKit(unit)?.skillName?.(unit, index) : undefined) ?? (skill ?? skillFor(game, unit, index)).name;
  }

  function isHarmful(move) {
    return move?.harmful ?? ['enemy', 'all enemies', 'two enemies', 'enemy or all enemies'].includes(move?.target);
  }

  function chouzaBlocksTarget(game, actor, target, harmful) {
    if (target === actor) return false;
    if (!harmful) return target.side === actor.side && Boolean(effect(game, actor, 'chouzaGrapple'));
    const chouza = effect(game, actor, 'chouzaBarrier');
    return Boolean(chouza && target.side === chouza.side && target !== chouza);
  }

  // Targets a skill can be used on now. A character that ignores everything (Gedo Mazo while Dormant) is never one,
  // except for its own skills on itself.
  function options(game, unit, index, settings) {
    const choices = optionsIncludingIgnoring(game, unit, index, settings);
    if (!choices.length) return choices;
    const move = moveFor(game, unit, index);
    const open = target => (target === unit || !ignoresAll(game, target)) &&
      !chouzaBlocksTarget(game, unit, target, move.target === 'any' ? target.side !== unit.side : isHarmful(move));
    return choices.filter(choice => {
      if (typeof choice !== 'string') return Array.isArray(choice) ? choice.every(open) : open(choice);
      const chouza = effect(game, unit, 'chouzaBarrier');
      return choice !== 'all enemies' || !chouza || living(game, 1 - unit.side).includes(chouza);
    });
  }

  function optionsIncludingIgnoring(game, unit, index, { ignoreCost = false, targetAs } = {}) {
    if (game.winner !== null || unit.side !== active(game) || !unit.hp || unit.acted === game.turn ||
        unit.effects.forgotten?.until >= game.turn) return [];
    if ((unit.izanamiLocks?.[index] ?? -1) >= game.turn) return [];
    const move = moveFor(game, unit, index);
    // Neji's Chakra Chop can be used while stunned, and for 2 turns after it he ignores stuns.
    const rage = effect(game, unit, 'chirikuRage') || move?.usableWhileStunned || effect(game, unit, 'stunIgnore');
    const harmStun = !rage && effect(game, unit, 'harmStun');
    const supportStun = !rage && effect(game, unit, 'supportStun');
    if (!rage && effect(game, unit, 'golemSmashStun') === index && !effect(game, unit, 'stunImmune') &&
        !effect(game, unit, 'guySeventhGate')) return [];
    if (unit.fuuLocked?.index === index && unit.fuuLocked.until >= game.turn) return [];
    if (!move || cooldownRemaining(game, unit, index, move) ||
        move.allow?.(game, unit) === false || (!ignoreCost && !price(game, unit, index))) return [];
    if (harmStun && isHarmful(move)) return [];
    if (supportStun && !isHarmful(move) && !['any', 'either team'].includes(move.target)) return [];
    const stunTypes = effect(game, unit, 'stunImmune') || rage || effect(game, unit, 'guySeventhGate') ? [] : effect(game, unit, 'stun') ?? [];
    if (effect(game, unit, 'stunSkillBlock') && /stun/i.test(skillFor(game, unit, index).description)) return [];
    if (effect(game, unit, 'drainSkillBlock') && /(remov\w*|steal\w*)[^.]{0,45}chakra/i.test(skillFor(game, unit, index).description)) return [];
    if (effect(game, unit, 'healSkillBlock') && /heal/i.test(skillFor(game, unit, index).description)) return [];
    const starter = unit.kyuubi?.slots?.[index] ? null : starterKit(unit);
    const classes = starter?.selectionClasses?.(unit, index) ?? skillFor(game, unit, index).classes.toLowerCase();
    if (!rage && effect(game, unit, 'nonMentalHarmStun') && isHarmful(move) && !classes.includes('mental')) return [];
    if (resolution.skillClassIsBlocked(classes.split(/[^a-z-]+/), stunTypes, { allowNegation: true })) return [];
    if (starter?.allowsSkill?.(game, unit, index) === false) return [];
    // A choice between the enemy team and one enemy (Might Guy (8th Gate)'s Evening Elephant Next Steps): 'all enemies'
    // picks the first option, and any enemy the skill could target on its own picks the second.
    if (move.target === 'enemy or all enemies' && !targetAs) {
      return ['all enemies', ...optionsIncludingIgnoring(game, unit, index, { ignoreCost, targetAs: 'enemy' })];
    }
    const type = targetAs ?? move.target;
    // Enemies this skill can reach: a harmful skill can't be used on an invulnerable enemy.
    const reachable = target => (type !== 'any' && !isHarmful(move)) || !unreachable(game, unit, index, move, target, classes);
    if (type === 'self') return resolution.selectSkillTargets({
      type, actorSlot: unit.slot, allies: () => [unit],
    }).targets;
    if (type === 'all allies' || type === 'all enemies') return [type];
    const taunter = (type === 'any' || isHarmful(move)) && monsterTauntTarget(game, unit);
    const forced = effect(game, unit, 'forcedTarget');
    const partner = effect(game, unit, 'isolatedWith');
    if (partner?.hp && type === 'enemy') return (taunter && taunter !== partner) ||
      move.validTarget?.(game, unit, partner) === false || !reachable(partner) ? [] : [partner];
    if (!taunter && forced?.hp && ['any', 'enemy', 'ally', 'self'].includes(type)) {
      if (type === 'enemy' || type === 'any') return reachable(forced) ? [forced] : [];
      return [];
    }
    if (type === 'either team') return harmStun ? ['all allies'] : ['all enemies', 'all allies'];
    const repeatMark = starter?.singleUseMarks?.[index];
    const validTarget = target => (!repeatMark || !marked(game, target, unit, repeatMark)) &&
      move.validTarget?.(game, unit, target) !== false;
    // A defeated fighter marked noRevive (the Eight-Headed Serpent after it sacrifices itself) can't be revived.
    const candidates = side => move.allowDefeated
      ? game.teams[side].filter(target => target.hp || !target.noRevive) : living(game, side);
    if (type === 'two enemies') {
      if (taunter || forced?.hp || partner?.hp) return [];
      const targets = living(game, 1 - unit.side)
        .filter(target => validTarget(target) && !cannotTarget(game, unit, target) && reachable(target));
      return targets.flatMap(first => targets.filter(second => second !== first).map(second => [first, second]));
    }
    return resolution.selectSkillTargets({
      type: type === 'any' ? 'single-character' : type === 'ally' ? 'self-or-single-ally' : 'single-enemy',
      actorSlot: unit.slot,
      allies: () => type === 'any' && supportStun ? []
        : (type === 'any' ? living(game, unit.side) : candidates(unit.side)).filter(validTarget),
      enemies: () => type === 'any' && harmStun ? []
        : (type === 'any' ? living(game, 1 - unit.side) : candidates(1 - unit.side))
          .filter(target => (!taunter || target === taunter) && validTarget(target) && !cannotTarget(game, unit, target) &&
            reachable(target)),
    }).targets;
  }

  // A team is beaten once every member is dead or banished (treated as dead): two dead and one banished, or one
  // banished and the other two dying before the banish ends. Only a pending revive (Hidden Izanagi) keeps a fallen
  // team in the match; other effects that resolve after their user dies (watchers, Heaven Concealed's meteor) do not.
  function checkWinner(game) {
    const banished = unit => unit.effects.forgotten?.until >= game.turn;
    const alive = game.teams.map((_, side) => game.teams[side].some(unit => unit.hp > 0 && !banished(unit)) ||
      game.ticks.some(entry => entry.keepsTeamAlive && entry.source.side === side));
    if (!alive[0] || !alive[1]) game.winner = alive[0] ? 0 : alive[1] ? 1 : 'draw';
  }

  function matchesTarget(choice, target) {
    return Array.isArray(choice)
      ? Array.isArray(target) && choice.length === target.length && choice.every((fighter, index) => fighter === target[index])
      : choice === target;
  }

  function cast(game, unit, index, target, { prepaid = false, randomPayment = [] } = {}) {
    const choices = options(game, unit, index, { ignoreCost: prepaid });
    if (!choices.some(choice => matchesTarget(choice, target))) return false;
    unit.lastUsedIndex = index;
    const move = moveFor(game, unit, index);
    const skill = skillFor(game, unit, index, move);
    const name = skillName(unit, index, game, skill);
    if (!prepaid) game.chakra[unit.side] = price(game, unit, index, randomPayment);
    unit.acted = game.turn;
    if (!move.overrideCooldown) {
      const spiderTax = living(game, 1 - unit.side).some(enemy => effect(game, enemy, 'spiderTax')) ? 1 : 0;
      const moveTax = (move.cooldownTax?.(game, unit) ?? 0) + (effect(game, unit, 'ashCloud') ? 1 : 0)
        + (kitOf(unit)?.cooldownTax?.(game, unit) ?? 0)
        + (effect(game, unit, 'waterShockTax') ? 1 : 0)
        + (effect(game, unit, 'bloodshedTax') ? 1 : 0)
        + (effect(game, unit, 'lightningTax') || 0) + (unit.fusionTax ?? 0)
        // Chomei Tailed Beast Bomb: permanent stacking cooldown increase.
        + (effect(game, unit, 'chomeiBomb') || 0)
        + (effect(game, unit, 'hiashiPalmTax') || 0)
        // Thousand Hands (Kazekage Puppeteer Sasori (S)): +1 cooldown while its Barrier is on this fighter.
        + (unit.outgoingBarriers?.some(layer => layer.cooldownTax && layer.points > 0 && layer.until >= game.turn) ? 1 : 0);
      const cooldown = (Number(skill.cooldown) || 0) + spiderTax + moveTax - (effect(game, unit, 'teamTactics') ? 1 : 0);
      resolution.commitCastCooldown(unit.cooldown, move.cooldownSlot ?? index, cooldown, { currentTurn: game.turn, turnStep: 2 });
    }
    game.log.push(`${nameOf(unit)} used ${name}.`);
    let recipients = typeof target === 'string'
      ? living(game, target === 'all allies' ? unit.side : 1 - unit.side) : target;
    game.missionActions.push({ side: unit.side, id: unit.fighter.id, name,
      sharingan: starterKit(unit)?.sharinganTarget?.(game, unit, target) ?? false });
    const classes = skill.classes.toLowerCase();
    game.castCount = (game.castCount ?? 0) + 1;
    game.context = { source: unit, classes, name, index, move, randomPayment, costs: skillCosts(game, unit, index) };
    game.context.rules = {
      castId: game.castCount, side: unit.side, slot: unit.slot, name, classes, actionClass: actionClassOfSkill(skill, unit.fighter),
      harmful: true, bypassing: /\bbypassing\b/.test(classes) || ignoresInvulnerability(game, unit, index, move),
    };
    if (effect(game, unit, 'granite') || effect(game, unit, 'daruiSoulNullification')) game.context.noEffects = true;
    const harmful = move.target === 'either team' ? target === 'all enemies'
      : move.target === 'any' ? target.side !== unit.side : isHarmful(move);
    game.context.harmful = harmful;
    game.context.rules.harmful = harmful;
    // Channeled: the user's channeled skills end when they use a new skill (using the same one again keeps it going).
    if (!game.legacyClassRules && classRules) {
      const channeled = new Set();
      for (const entry of [...game.teams.flat().flatMap(other => Object.values(other.effects)), ...game.ticks.map(tick => ({ origin: { rules: tick.context?.rules } }))]) {
        const rules = entry?.origin?.rules;
        if (rules?.actionClass === 'channeled' && rules.side === unit.side && rules.slot === unit.slot && rules.name !== name &&
            rules.castId !== game.context.rules.castId) channeled.add(rules.castId);
      }
      for (const castId of channeled) endCast(game, castId);
    }
    const taunter = harmful && monsterTauntTarget(game, unit);
    if (taunter) {
      game.context.tauntTargets = new Set([taunter]);
      recipients = Array.isArray(recipients) ? [taunter] : taunter;
    }
    if (harmful && effect(game, unit, 'invasion')) {
      game.context.convert = true;
      delete unit.effects.invasion;
    }
    if (harmful && !taunter && !Array.isArray(recipients) && effect(game, unit, 'blind')) {
      const enemies = living(game, 1 - unit.side);
      recipients = enemies[Math.floor(game.random() * enemies.length)];
    }
    // Skills that hit a random enemy (Drunken Lee's Unpredictable Assault): one of the enemies the skill could
    // target, preferring those who aren't invulnerable.
    if (harmful && !taunter && !Array.isArray(recipients) && move.randomTarget?.(game, unit)) {
      const open = choices.filter(enemy => !effect(game, enemy, 'invulnerable'));
      const pool = open.length ? open : choices;
      recipients = pool[Math.floor(game.random() * pool.length)];
    }
    if (harmful && recipients && !Array.isArray(recipients) && recipients.side !== unit.side) {
      const guard = effect(game, recipients, 'chouzaCover');
      if (guard?.hp && !effect(game, recipients, 'ignoreHelpful')) recipients = guard;
    }
    const actual = Array.isArray(recipients) ? recipients : [recipients];
    const skillClasses = classes.split(/[^a-z-]+/);
    const { counterable, reflectable } = resolution.skillInterruptionRules({
      classes: skillClasses,
      cannotBeCountered: /cannot be countered/i.test(skill.description),
      cannotBeReflected: move.cannotReflect || /cannot be (?:countered or )?reflected/i.test(skill.description),
    });
    const trappedOutgoing = triggerTraps(game, unit, unit, classes, counterable, true, { harmful, skill });
    // Effects that react whenever this fighter uses a new skill (they cannot be cleansed; each keeps its own end).
    if (unit.castWatchers?.length) {
      unit.castWatchers = unit.castWatchers.filter(watch => watch.until >= game.turn && watch.active());
      for (const watch of [...unit.castWatchers]) {
        withStatusContext(game, watch.origin, () => watch.run(game, unit, { harmful, skill, index, target }));
      }
    }
    if (effect(game, unit, 'daruiSoulNullification') ||
        (harmful && (effect(game, unit, 'windShear') || effect(game, unit, 'gyukiSilence')))) game.context.noEffects = true;
    const blockedOutgoing = harmful && counterable && effect(game, unit, 'nextPunch');
    if (blockedOutgoing) {
      delete unit.effects.nextPunch;
      const guardSource = blockedOutgoing;
      if (guardSource.hp) harm(game, guardSource, unit, 30, 'ignoresGuard');
      game.log.push(`${nameOf(unit)} was countered.`);
    }
    const wall = harmful && reflectable && !trappedOutgoing && !blockedOutgoing && effect(game, unit, 'hiashiPalmWall');
    if (wall?.owner?.hp) {
      delete unit.effects.hiashiPalmWall;
      const pool = living(game, unit.side).filter(target => !ignoresAll(game, target));
      const targets = [];
      for (let i = 0; pool.length && i < (wall.owner.hiashiCloak > 0 ? 2 : 1); i++) {
        targets.push(pool.splice(Math.floor(game.random() * pool.length), 1)[0]);
      }
      game.context.hiashiReflectedTargets = targets;
      game.log.push(`${nameOf(wall.owner)} reflected ${name} with Air Vacuum Palm Wall.`);
    }
    let activeIzanagi = [];
    let acceptedPositions;
    const reflected = game.context.hiashiReflectedTargets;
    const resolved = resolution.resolveCastRecipients(reflected ?? actual, {
      eligible: recipient => {
        if (chouzaBlocksTarget(game, unit, recipient, harmful)) return false;
        if (ignoredBy(game, recipient, unit)) return false;
        if (kamuiTransportBlocks(game, unit, recipient)) return false;
        if (recipient.side !== unit.side && effect(game, recipient, 'tenTailsShield') && !move.tenTailsRod) return false;
        // An area skill passes over an invulnerable enemy: it has no effect on them, and their counters stay up
        // instead of being used up by a skill that couldn't touch them.
        if (harmful && unreachable(game, unit, index, move, recipient, classes)) return false;
        const isolated = effect(game, recipient, 'isolatedWith');
        const partner = effect(game, unit, 'isolatedWith');
        if ((isolated?.hp && recipient !== unit && isolated !== unit) ||
            (partner?.hp && recipient !== unit && recipient !== partner)) return false;
        if (cannotTarget(game, unit, recipient)) return false;
        const dodge = effect(game, recipient, 'allianceLightningDodge');
        if (harmful && recipient.side !== unit.side && dodge && game.random() < dodge) {
          delete recipient.effects.allianceLightningDodge;
          game.log.push(`${nameOf(recipient)} ${dodge >= 1 ? 'nullified' : 'evaded'} ${name}.`);
          return false;
        }
        // Drunken Lee's Lee’n Back (on Lee or an ally): nullifies one new harmful enemy skill per turn, and Lee answers with
        // Unpredictable Assault.
        const leen = effect(game, recipient, 'leenBack');
        if (harmful && recipient.side !== unit.side && leen && recipient.drunkDodgedTurn !== game.turn) {
          recipient.drunkDodgedTurn = game.turn;
          game.log.push(`${nameOf(recipient)} nullified ${name}.`);
          extra['/chars/drunken-lee']?.leenBackCounter?.(game, leen === true ? recipient : leen, unit);
          return false;
        }
        // Evasion: a lasting chance to evade new harmful enemy skills (it isn't used up).
        const evasion = lastingEvasion(game, recipient);
        if (harmful && recipient.side !== unit.side && evasion > 0 && game.random() < evasion) {
          game.log.push(`${nameOf(recipient)} evaded ${name}.`);
          kitOf(recipient)?.onDodge?.(game, recipient, unit);
          return false;
        }
        return true;
      },
      accepts: recipient => {
        if (blockedOutgoing) return false;
        const reversal = effect(game, recipient, 'pretaEnergyReversal');
        if (reversal && !trappedOutgoing && !skillClasses.includes('physical')) {
          reversal({ harmful, source: unit });
          return false;
        }
        return !harmful || recipient.side === unit.side ||
          (!triggerTraps(game, unit, recipient, classes, counterable, false, { harmful, skill, index }) &&
            !game.context.nullify?.has(recipient));
      },
      beforeRedirect(targets) {
        if (move.target === 'two enemies' && !reflected) acceptedPositions = targets.map(target => actual.indexOf(target));
        if (!reflected && !Array.isArray(recipients) && targets.length && game.context.redirectTarget?.hp) {
          targets[0] = game.context.redirectTarget;
        }
        for (const recipient of targets) {
          if (harmful && recipient.side !== unit.side && !classes.includes('mental') &&
              (recipient.boneSpikes || effect(game, recipient, 'boneGuard'))) {
            if (effect(game, recipient, 'boneGuard')) recipient.boneSpikes = (recipient.boneSpikes ?? 0) + 1;
            harm(game, recipient, unit, 3 * recipient.boneSpikes, 'piercing');
          }
          if (!harmful || !recipient.lightningStacks || recipient.lastLightningCounter === game.turn) continue;
          recipient.lastLightningCounter = game.turn;
          recipient.lightningStacks--;
          harm(game, recipient, unit, 10, 'piercing');
        }
        if (harmful) activeIzanagi = targets.filter(recipient => recipient.izanagi);
      },
      redirect: harmful && reflectable && !reflected ? recipient => {
        let redirected = recipient;
        const linked = effect(game, recipient, 'reflectTo');
        if (linked?.hp && !effect(game, recipient, 'ignoreHelpful')) redirected = linked;
        else if (effect(game, recipient, 'reflectNonMental') && !effect(game, recipient, 'ignoreHelpful') &&
          resolution.skillMatchesReflectRule({
            statusMetadata: { reflectExcludeSkillClasses: ['mental'] }, skillClasses, skillIsHarmful: harmful,
          })) redirected = unit;
        else if (effect(game, recipient, 'reflectPhysicalChakra') && !effect(game, recipient, 'ignoreHelpful') &&
          resolution.skillMatchesReflectRule({
            statusMetadata: { reflectOnlySkillClasses: ['physical', 'chakra'] }, skillClasses, skillIsHarmful: harmful,
          })) redirected = unit;
        const vacuum = effect(game, recipient, 'vacuumReflect');
        if (vacuum?.hp && !effect(game, recipient, 'ignoreHelpful')) {
          redirected = resolution.selectReflectedTarget(living(game, unit.side), recipient, game.random);
          delete recipient.effects.vacuumReflect;
        }
        if ((effect(game, recipient, 'reflectAll') ||
             (effect(game, recipient, 'reversal') && recipient.lastReversal !== game.turn)) &&
            !effect(game, recipient, 'ignoreHelpful')) {
          recipient.lastReversal = game.turn;
          redirected = unit;
        }
        const pillar = effect(game, recipient, 'waterPillar');
        if (pillar?.hp && !effect(game, recipient, 'ignoreHelpful')) {
          redirected = pillar;
          delete recipient.effects.waterPillar;
          heal(game, recipient, 20);
          recipient.shields += 15;
        }
        const bodySlip = effect(game, recipient, 'goofyBodySlip');
        if (bodySlip?.hp && recipient.side !== unit.side && !effect(game, recipient, 'ignoreHelpful')) {
          delete recipient.effects.goofyBodySlip;
          return bodySlip;
        }
        const reflected = effect(game, recipient, 'chirikuReflection')?.filter(target => target.hp);
        if (reflected?.length && recipient.side !== unit.side && !effect(game, recipient, 'ignoreHelpful')) {
          delete recipient.effects.chirikuReflection;
          return reflected.includes(unit) ? unit : reflected[0];
        }
        return redirected;
      } : undefined,
    });
    const barrier = unit.effects.chouzaBarrier;
    if (harmful && barrier?.until >= game.turn && actual.includes(barrier.value)) barrier.until -= 2;
    const allowed = resolved.filter(recipient => !kamuiTransportBlocks(game, unit, recipient));
    if (reflected) game.context.hiashiReflectedTargets = allowed;
    // Leave a blocked target’s position empty so the other hit keeps its original effect.
    const ordered = acceptedPositions && actual.map((_, position) => {
      const recipient = resolved[acceptedPositions.indexOf(position)];
      return recipient && allowed.includes(recipient) ? recipient : null;
    });
    if (effect(game, unit, 'leeStrain')) unit.hp = Math.max(1, unit.hp - 10);
    if (unit.hp && !trappedOutgoing && !blockedOutgoing && (allowed.length || move.target === 'all enemies' ||
        (move.target === 'enemy or all enemies' && target === 'all enemies'))) {
      const eligible = harmful || move.target === 'self' ? allowed
        : allowed.filter(recipient => !effect(game, recipient, 'friendlyGuard') || recipient === unit);
      if (eligible.length || Array.isArray(recipients)) {
        let infections;
        let helpedInfections = [];
        const delay = harmful && (effect(game, unit, 'stickyEarthDrop') ? 2 : effect(game, unit, 'delayCast'));
        resolution.resolveCastEffects({
          effects: [move],
          schedule: delay ? run => {
            delete unit.effects.delayCast;
            // A delayed skill lands as it was used: Fuu (Reanimated)'s recast still repeats the skill used before it,
            // not itself (which looped forever).
            const castBefore = unit.lastCast;
            later(game, unit, typeof delay === 'number' ? delay : 2, () => {
              const castNow = unit.lastCast;
              unit.lastCast = castBefore;
              try { run(); } finally { unit.lastCast = castNow; }
            }).delayedCast = true;
          } : undefined,
          beforeEffects() {
            if (reflected) {
              for (const recipient of eligible) {
                const stacks = (effect(game, recipient, 'hiashiPalmTax') ?? 0) + 1;
                withStatusContext(game, wall.origin, () => apply(game, recipient, 'hiashiPalmTax', Infinity, stacks, true));
                if (recipient.effects.hiashiPalmTax?.value === stacks) {
                  recipient.effects.hiashiPalmTax.lines = [`Skill cooldowns permanently increased by ${stacks} turn${stacks === 1 ? '' : 's'}.`];
                }
              }
            }
            if (game.context.tauntTargets) {
              for (const target of eligible) game.context.tauntTargets.add(target);
            }
            if (harmful && effect(game, unit, 'longRange') && !effect(game, unit, 'tacticsInterrupted')) {
              guard(game, unit);
              unit.effects.tacticsReady = { value: true, until: game.turn + 2 };
            }
            game.battleCasts.push({
              side: unit.side, slot: unit.slot, classes,
              targets: eligible.map(({ side, slot }) => ({ side, slot })),
            });
            game.context.resolvedTargets = eligible;
            infections = [...(unit.nanoInfections ?? [])];
            // Infections on the fighters a helpful skill lands on (they spread back to its user).
            helpedInfections = harmful ? [] : eligible.filter(recipient => recipient !== unit && recipient.nanoInfections?.size)
              .map(recipient => [recipient, [...recipient.nanoInfections].map(([owner, stacks]) => [owner, [...stacks]])]);
            if (harmful) kitOf(unit)?.onHarmfulCast?.(game, unit, eligible.filter(target => target.side !== unit.side));
            for (const target of eligible) {
              if (harmful && target.side !== unit.side) kitOf(target)?.onTargeted?.(game, target, unit, classes);
            }
          },
          apply: effect => safely(game, `${unit.fighter.name}'s ${name}`,
            () => {
              if (reflected && !Array.isArray(recipients)) {
                for (const recipient of eligible) effect.action(game, unit, recipient);
              } else {
                const targets = reflected && move.target === 'two enemies' ? [eligible[0], eligible[1]] : eligible;
                effect.action(game, unit, ordered ?? (Array.isArray(recipients) ? targets : eligible[0]));
              }
            }),
          afterEffects() {
            if (harmful) for (const recipient of eligible) {
              if (recipient.side === unit.side) continue;
              effect(game, recipient, 'obitoStyleBarrier')?.(game, unit);
              kitOf(recipient)?.afterReceivingHarmfulSkill?.(game, recipient, unit);
              if (!game.context.noEffects && !game.context.convert && recipient.hp) {
                effect(game, unit, 'sonGokuFourTails')?.strike(game, recipient);
              }
            }
            // Nano infections spread from an infected fighter who uses a Melee skill (to its targets),
            // and from an infected fighter who receives a helpful skill (to the skill's user).
            if (classes.includes('melee')) {
              const targets = eligible.filter(recipient => recipient !== unit);
              for (const [owner, stacks] of infections) kitOf(owner)?.onInfectedCast?.(game, owner, unit, targets, stacks);
            }
            for (const [recipient, list] of helpedInfections) {
              for (const [owner, stacks] of list) kitOf(owner)?.onInfectedCast?.(game, owner, recipient, [unit], stacks);
            }
            if (harmful && (dealsDamage(skill.description) || classes.includes('action') || classes.includes('ongoing'))) {
              if (eligible.some(recipient => effect(game, recipient, 'insectCoffin'))) heal(game, unit, 15);
            }
            const copy = harmful && effect(game, unit, 'shisuiKoto');
            if (copy?.hp && move.target === 'enemy') {
              delete unit.effects.shisuiKoto;
              const allies = living(game, unit.side);
              if (allies.length) move.action(game, unit, allies[Math.floor(game.random() * allies.length)]);
            }
            if (!harmful) for (const recipient of eligible) {
              triggerTraps(game, unit, recipient, classes, false, false, { harmful, skill });
              const barrage = effect(game, recipient, 'barrageTrigger');
              if (barrage?.hp && unit !== recipient) harm(game, barrage, recipient, 15);
            }
          },
        });
      }
    }
    if (harmful && unit.hp) {
      if (game.teams.flat().some(fighter => fighter.hp && effect(game, fighter, 'sharkDance'))) {
        unit.effects.sharkDanceExempt = { value: true, until: game.turn + 2 };
      }
      unit.raikageCharge = 0;
      if (unit.fourTails) {
        unit.hp = Math.max(1, unit.hp - 10);
        unit.bombGathers = 0;
      }
      for (const recipient of allowed) if (effect(game, recipient, 'moonVeil')) {
        const users = effect(game, recipient, 'moonVeil');
        if (!users.has(unit)) {
          users.add(unit);
          guard(game, unit);
        }
      }
      if (unit.beastPartner?.hp) {
        (unit.beastPartner.barriers ??= []).push({ points: 10, until: game.turn + 1 });
      }
      for (const ally of living(game, unit.side).filter(friend => friend.beastPartner === unit)) {
        ally.effects.power = { value: 5, from: game.turn + 2, until: game.turn + 3 };
      }
    }
    if (unit.shadowAlly?.hp && effect(game, unit, 'shadowAllyLink')) {
      apply(game, unit.shadowAlly, 'damageGuard', 1);
    }
    if (effect(game, unit, 'surveillance')) {
      game.log.push(`${nameOf(unit)} used ${name} on ${actual.map(nameOf).join(', ')}.`);
    }
    if (unit.hundredSeals && index !== 3 && !move.preserveSeals) unit.hundredSeals--;
    if (unit.tsunadeEmpowered && index < 2) unit.tsunadeEmpowered = false;
    if (harmful && !classes.startsWith('affliction') && dealsDamage(skill.description)) {
      for (const recipient of allowed) if (recipient.windClones) recipient.windClones--;
      for (const recipient of allowed) if (recipient.puppetMastery) recipient.puppetMastery -= 5;
    }
    for (const recipient of activeIzanagi) {
      recipient.izanagi--;
      if (!recipient.izanagi) recipient.cooldown[0] = Math.max(recipient.cooldown[0], game.turn + 4);
    }
    for (const after of game.context.afterAction ?? []) after();
    if (harmful && !trappedOutgoing && !blockedOutgoing) {
      for (const recipient of new Set(allowed)) {
        if (recipient.side !== unit.side && recipient.hiashiCloak > 0) recipient.hiashiCloak--;
      }
    }
    kitOf(unit)?.afterCast?.(game, unit, { harmful, targets: allowed });
    // The Son Goku sealed: the host's new harmful skills burn their target once.
    if (unit.beastHost) extra[unit.beastHost]?.hostAfterCast?.(game, unit, { harmful, targets: allowed });
    if (unit.kyuubi) kurama?.hostAfterCast(game, unit);
    if (unit.clearDrainAfterAct) {
      if (unit.effects.weakness === unit.clearDrainAfterAct) delete unit.effects.weakness;
      delete unit.clearDrainAfterAct;
    }
    if (unit.isobu && unit.hp) apply(game, unit, 'stunImmune', 1);
    if (unit.whiteClones !== null) unit.whiteClones = Math.max(0, unit.whiteClones - 6);
    for (const ally of living(game, unit.side)) {
      if (ally === unit || !effect(game, ally, 'obitoSharingan') || ally.lastDiscount === unit) continue;
      unit.effects.harmDiscount = { from: game.turn + 2, until: game.turn + 3, value: true };
      ally.lastDiscount = unit;
    }
    game.context = null;
    sweepClassRules(game);
    resolution.recordCommittedCast(unit, { skill, move, historyEntry: { turn: game.turn, index, name } });
    checkWinner(game);
    return true;
  }

  function triggerTraps(game, source, target, classes, counterable, outgoing = false, context) {
    for (const trap of target.traps.filter(entry => entry.until >= game.turn && entry.owner.hp)) {
      const counter = trap.counter || trap.counterWhen?.(context);
      if (counter && effect(game, target, 'ignoreHelpful')) continue;
      const cancels = counter || trap.cancelAction;
      if (trap.spent || Boolean(trap.outgoing) !== outgoing || (cancels && !counterable)) continue;
      if (resolution.resolveReactiveDefense({
        trigger: () => {
          // A sprung trap's effects belong to the trap's skill, not to the skill that sprang it (status icons only).
          return withStatusContext(game, trap.origin, () => trap.run(game, source, target, classes, context));
        },
        consume: () => { if (!trap.repeatCounter) trap.spent = true; },
        cancels,
      })) {
        // A counter placed on an enemy (Gai's Counter Punch, Omoi (S)'s Crescent Moon Reverse Beheading) stops that
        // enemy's own skill, so the log names them as the one countered rather than as someone protected.
        game.log.push(outgoing ? `${nameOf(target)} was countered.` : `${nameOf(target)} was protected by a counter.`);
        return true;
      }
    }
    return false;
  }

  function resolveEndingPassives(game) {
    for (const unit of game.teams[active(game)].filter(fighter => fighter.hp > 0)) resolveRifts(game, unit);
    for (const unit of living(game, active(game))) {
      starterKit(unit)?.endTurn?.(game, unit);
      // Kits that answer the end of their own turn (Kinkaku (Edo Tensei Kyuubi) loses rage if he used no new skill).
      kitOf(unit)?.endTurn?.(game, unit);
      if (effect(game, unit, 'punishIdle') && unit.acted !== game.turn) {
        const owner = effect(game, unit, 'punishIdle');
        if (owner.hp) harm(game, owner, unit, 10);
      }
      if (unit.acted !== game.turn) effect(game, unit, 'sonGokuFlowerFruit')?.(game);
      const chamber = effect(game, unit, 'tortureChamber');
      if (chamber?.hp && unit.acted !== game.turn) harm(game, chamber, unit, 20, 'piercing');
      if (effect(game, unit, 'cooldownFreeze')) {
        const freeze = until => until > game.turn ? until + 2 : until;
        unit.cooldown = unit.cooldown.map(freeze);
        if (unit.hiashiCooldownLocks) unit.hiashiCooldownLocks = unit.hiashiCooldownLocks.map(freeze);
      }
    }
    for (const roshi of game.teams.flat().filter(unit => unit.hp && effect(game, unit, 'magmaField'))) {
      living(game, 1 - roshi.side).forEach(enemy => harm(game, roshi, enemy, roshi.fieryBody ?? 1, 'affliction'));
    }
  }

  // A skill that fails part-way (a rare combination, such as a copied skill missing its owner's state) stops
  // there instead of throwing: a throw would stop the whole turn and leave an online match unable to continue.
  // The same thing happens every time the match is replayed, so both players still see the same battle.
  function safely(game, what, run) {
    try {
      return run();
    } catch (error) {
      game.log.push(`${what} could not finish.`);
      if (typeof console !== 'undefined') console.error(`Shinobi battle: ${what} failed:`, error);
      return undefined;
    }
  }

  // Skill class rules (../scripts/arena-class-rules.js), in Shinobi's own terms: Instant, Action, Control and
  // Soulbound (an Instant skill whose lasting effects end when its user dies, as Settings > Terms classes it).
  const actionClassCache = new WeakMap();
  function actionClassOfSkill(skill, fighter) {
    if (!skill) return 'instant';
    const cached = actionClassCache.get(skill);
    // Keyed by the class text too, so a class the character editor changes takes effect at once.
    if (cached && cached.classes === skill.classes && cached.description === skill.description) return cached.result;
    let result = classRules?.actionClassOf('shinobi', skill.classes) ?? 'instant';
    // "This skill ends if <its user> dies" on an Instant skill: Soulbound.
    const name = String(fighter?.name ?? '').split(/[\s(]/)[0].toLowerCase();
    const deathEnd = /\b(?:will\s+)?ends?\s+(?:if|when)\s+(\S+(?:\s+\S+)?)\s+(?:dies|is killed)\b/i.exec(skill.description ?? '');
    if (result === 'instant' && deathEnd &&
        (/^(?:he|she|they|the user)$/i.test(deathEnd[1]) || (name && deathEnd[1].toLowerCase().startsWith(name)))) result = 'soulbound';
    actionClassCache.set(skill, { classes: skill.classes, description: skill.description, result });
    return result;
  }
  // Is `unit` stopped from using a skill of these classes by a stun right now?
  function stunnedForClasses(game, unit, classes = '', harmful = true) {
    if (effect(game, unit, 'chirikuRage') || effect(game, unit, 'stunIgnore')) return false;
    // A stun the user's own team put on them (Chomei's Cocoon) doesn't stop their skills' lasting effects.
    if (unit.effects.stun?.origin && unit.effects.stun.origin.side === unit.side &&
        !effect(game, unit, 'harmStun') && !effect(game, unit, 'supportStun') && !effect(game, unit, 'nonMentalHarmStun')) return false;
    if (harmful && effect(game, unit, 'harmStun')) return true;
    if (!harmful && effect(game, unit, 'supportStun')) return true;
    if (harmful && effect(game, unit, 'nonMentalHarmStun') && !classes.includes('mental')) return true;
    const stunTypes = effect(game, unit, 'stunImmune') || effect(game, unit, 'guySeventhGate') ? [] : effect(game, unit, 'stun') ?? [];
    return resolution.skillClassIsBlocked(classes.split(/[^a-z-]+/).filter(Boolean), stunTypes, { allowNegation: true });
  }
  // What the class rules say about a lasting effect that is due now: 'run', 'skip' (Action, paused this turn) or
  // 'cancel' (it ends for good). Effects a kit marked to go on after its user's defeat or through stuns keep doing so.
  function ongoingVerdict(game, entry) {
    const context = entry.context;
    const actionClass = game.legacyClassRules || !classRules ? undefined : context?.rules?.actionClass;
    const source = entry.source;
    const dead = !source.hp && !entry.resolveWhileDefeated;
    const stunned = !entry.ignoresStun && Boolean(source.hp) &&
      stunnedForClasses(game, source, context?.classes ?? '', context?.harmful !== false);
    if (!actionClass) {
      // Not from a skill (passives and the like): the old rule, which stops for a full stun or a defeat.
      if (dead) return 'cancel';
      return !entry.ignoresStun && !effect(game, source, 'stunImmune') && !effect(game, source, 'chirikuRage') &&
        effect(game, source, 'stun')?.includes('all') ? 'skip' : 'run';
    }
    const why = classRules.haltReason(actionClass, { userDead: dead, userStunned: stunned });
    const verdict = classRules.verdict(actionClass, why);
    return verdict === 'end' ? 'cancel' : verdict === 'pause' ? 'skip' : 'run';
  }

  function resolveOngoingEffects(game) {
    game.turn++;
    sweepClassRules(game);
    const due = game.ticks.filter(entry => entry.turn === game.turn);
    game.ticks = game.ticks.filter(entry => entry.turn > game.turn);
    resolution.resolveSkillEffects(due, {
      materialize(entry) {
        game.context = entry.context ? { ...entry.context, delayed: true } : null;
        return entry;
      },
      canApply: entry => {
        const verdict = ongoingVerdict(game, entry);
        if (verdict === 'cancel') {
          // A Control (or dead user's Action) skill ends for good: its later turns and its other effects go too.
          if (entry.context?.rules?.castId) endCast(game, entry.context.rules.castId);
          else game.ticks = game.ticks.filter(other => other.action !== entry.action || other.source !== entry.source);
          return false;
        }
        return verdict === 'run' && (entry.source.hp || entry.resolveWhileDefeated || entry.context?.rules?.actionClass === 'instant') &&
          entry.shouldContinue();
      },
      apply: entry => safely(game, `${entry.source.fighter.name}'s ongoing effect`, () => entry.action()),
    });
    game.context = null;
    const recurring = game.recurring.filter(entry => (entry.source.hp || entry.persistsAfterDefeat) && entry.active());
    game.recurring = recurring;
    for (const entry of recurring) {
      if ((entry.source.hp || entry.persistsAfterDefeat) && entry.source.side === active(game)) {
        safely(game, `${entry.source.fighter.name}'s ongoing effect`, () => entry.run());
      }
    }
  }

  function resolveStartingPassives(game) {
    for (const unit of living(game, active(game))) {
      if (unit.whiteClones !== null) {
        const old = unit.whiteClones;
        unit.whiteClones = Math.min(9, old + 3);
        if (old < 6 && unit.whiteClones >= 6) unit.shields += 15;
        if (effect(game, unit, 'stun')) apply(game, unit, 'hardGuard', 1, 15);
      }
      if (unit.mangekyo) {
        const damage = Math.min(unit.hp, 15);
        unit.hp -= damage;
        if (!unit.hp) defeat(game, unit);
      }
      if (living(game, unit.side).some(ally => ally.katsuyu)) heal(game, unit, 5);
      if (effect(game, unit, 'spiderTax')) unit.shields += 10;
      if (unit.lightningStarted) unit.lightningStacks++;
      kitOf(unit)?.beforeTurn?.(game, unit);
      // Eight-Headed Serpent Unleashed: 1 extra random chakra each turn while the Serpent hides in this ally.
      if (unit.revivesAs?.bonusChakra) gainChakra(game, unit.side);
      // The Kyuubi sealed: 1 extra random chakra every turn, and Kurama Chakra Mode's heal.
      if (unit.kyuubi) kurama?.hostBeforeTurn(game, unit);
      // The Shukaku sealed: 1 extra random chakra and 5 destructible defense every turn.
      if (unit.shukakuHost) extra['/chars/shukaku']?.hostBeforeTurn(game, unit);
      // The Matatabi sealed: 1 extra random chakra every turn.
      if (unit.matatabiHost) extra['/chars/matatabi']?.hostBeforeTurn(game, unit);
      // Isobu, Son Goku, Kokuo, Saiken, Chomei or Gyuki sealed: 1 extra random chakra every turn and the beast's perk.
      if (unit.beastHost) extra[unit.beastHost]?.hostBeforeTurn?.(game, unit);
      if (unit.butterflyControl) unit.extraRandomCost = Math.max(0, (unit.extraRandomCost ?? 0) - 1);
      if (unit.pinned?.hp) harm(game, unit, unit.pinned, 5, 'affliction');
      if (effect(game, unit, 'copying')) {
        const available = living(game, 1 - unit.side).flatMap(enemy => enemy.fighter.skills.slice(0, slotCount(game, enemy))
          .map((_skill, index) => ({ move: moveFor(game, enemy, index), enemy, index }))
          .filter(({ move, enemy }) => isHarmful(move) && !move.copiedSkill && !move.allow && enemy.hp));
        const pick = available[Math.floor(game.random() * available.length)];
        unit.copied = pick ? { ...pick.move, copiedSkill: skillFor(game, pick.enemy, pick.index), overrideCooldown: true } : null;
      }
      if (unit.reaperTarget?.hp) {
        harm(game, unit, unit.reaperTarget, 40, 'affliction');
        stun(game, unit.reaperTarget, 'all', 1, true);
        apply(game, unit.reaperTarget, 'exposed', 1);
        harm(game, unit, unit, 20, 'affliction');
        stun(game, unit, 'all', 1, true);
      }
      if (!unit.parasite?.hp) continue;
      harm(game, unit, unit.parasite, 15, 'affliction');
      heal(game, unit, 5);
    }
    checkWinner(game);
    if (game.winner === null) gather(game);
    // Start-of-turn passives run while gathering chakra (Chomei's strikes, for one) can finish off a team.
    checkWinner(game);
  }

  function turnEnd(game) {
    return {
      canEnd: () => game.winner === null,
      afterSkills: () => resolveEndingPassives(game),
      ongoingEffects: () => resolveOngoingEffects(game),
      afterEffects: () => resolveStartingPassives(game),
    };
  }

  function end(game) {
    resolution.resolveBattleTurnEnd(turnEnd(game));
  }

  function cooldownRemaining(game, unit, index, move = moveFor(game, unit, index)) {
    const slot = move?.cooldownSlot ?? index;
    const expires = move?.overrideCooldown ? unit.hiashiCooldownLocks?.[slot] : unit.cooldown[slot];
    return resolution.tickCooldown(Math.ceil(((expires ?? 0) - game.turn) / 2), 0);
  }

  function putReadySkillsOnCooldown(game, unit, turns) {
    for (let index = 0; index < slotCount(game, unit); index++) {
      const move = moveFor(game, unit, index);
      if (!move || cooldownRemaining(game, unit, index, move)) continue;
      const cooldowns = move.overrideCooldown ? (unit.hiashiCooldownLocks ??= []) : unit.cooldown;
      cooldowns[move.cooldownSlot ?? index] = game.turn + turns * 2;
    }
  }

  // The skills currently affecting a character, newest last: one entry per skill, with the turn its
  // longest effect ends on (Infinity for permanent ones).
  function statuses(game, unit) {
    const found = new Map();
    const statusKey = origin => `${origin.side}:${origin.slot}:${origin.index}:${origin.name}`;
    // An effect can carry its own tip lines (e.g. which of Tenten's weapons hit this turn), shown above the usual ones.
    function add(origin, until, lines) {
      const key = statusKey(origin);
      const entry = found.get(key);
      if (!entry) found.set(key, { ...origin, until, ...(lines?.length ? { lines: [...lines] } : {}) });
      else {
        entry.until = Math.max(entry.until, until);
        if (lines?.length) entry.lines = [...(entry.lines ?? []), ...lines];
      }
    }
    // Some effects are carried by a trap, defense layer or scheduled hit rather than a status or mark.
    // Only expose effects documented for this recipient, and keep invisible casts concealed.
    function documented(origin) {
      const source = origin?.source;
      if (!source || !Number.isInteger(origin.index)) return;
      const skill = source.fighter.skills.find(entry => entry.name === origin.name);
      if (!skill || /\binvisible\b/i.test(skill.description) || /\binvisible\b/i.test(skill.classes)) return;
      const harmful = source.side !== unit.side;
      const group = harmful ? 'enemy' : source === unit ? 'self' : 'ally';
      if (!globalThis.shinobiEffectTips?.[source.fighter.id]?.[origin.name]?.[group]?.length) return;
      return { side: source.side, slot: source.slot, index: origin.index, name: origin.name, harmful };
    }
    function addDocumented(origin, until) {
      const visible = until >= game.turn && documented(origin);
      if (visible) add(visible, until);
    }
    if (unit.hiashiCloak > 0) {
      const name = 'Passive: Hiashi Kyuubi Cloak';
      const index = unit.fighter.skills.findIndex(skill => skill.name === name);
      if (index >= 0) add({ side: unit.side, slot: unit.slot, index, name, harmful: false }, Infinity,
        [`Cloak stacks: ${unit.hiashiCloak}.`]);
    }
    for (const entry of Object.values(unit.effects)) {
      if (entry?.origin && entry.until >= game.turn && (entry.from ?? -1) <= game.turn + 1) {
        // An Action skill's effect paused by the class rules says so.
        const why = entry.origin.rules && classHalt(game, unit, entry.origin.rules);
        const paused = why ? [why === 'invulnerable' ? 'Paused while this character is invulnerable.' : 'Paused while its user is stunned.'] : [];
        add(entry.origin, entry.until, [...(entry.lines ?? []), ...paused]);
      }
      if (entry?.displayOrigin && (entry.from ?? -1) <= game.turn) addDocumented(entry.displayOrigin, entry.until);
    }
    for (const { origin, source, name } of unit.statusMarks?.values() ?? []) {
      const until = unit.marks.get(source)?.[name] ?? -1;
      if (until >= game.turn) add(origin, until);
    }
    for (const trap of unit.traps) if (trap.owner.hp && !trap.spent) addDocumented(trap.origin, trap.until);
    for (const watcher of unit.castWatchers ?? []) if (watcher.active()) addDocumented(watcher.origin, watcher.until);
    for (const display of unit.displayEffects?.values() ?? []) {
      if (display.from <= game.turn && display.until >= game.turn && display.active()) addDocumented(display.origin, display.until);
    }
    for (const modifier of unit.modifiers) if (modifier.reduction > 0) addDocumented(modifier.origin, modifier.until);
    for (const layer of unit.barriers ?? []) {
      if (layer.points <= 0) continue;
      addDocumented(layer.origin, layer.until);
      if (!layer.contributions) continue;
      let absorbed = layer.contributions.reduce((sum, entry) => sum + entry.points, 0) - layer.points;
      const remaining = new Map();
      for (const entry of layer.contributions) {
        const points = Math.max(0, entry.points - absorbed);
        absorbed = Math.max(0, absorbed - entry.points);
        const origin = points > 0 && documented(entry.origin);
        if (!origin) continue;
        const key = statusKey(origin);
        const existing = remaining.get(key) ?? { origin, points: 0 };
        existing.points += points;
        remaining.set(key, existing);
      }
      for (const { origin, points } of remaining.values()) {
        const key = statusKey(origin);
        if (!found.has(key)) add({ ...origin, onlyLines: true }, layer.until,
          [`Destructible defense remaining: ${points}.`]);
      }
    }
    for (const tick of game.ticks) {
      const target = tick.removable?.target;
      if ((target ? target === unit : tick.displayTargets?.has(unit)) && (tick.source.hp || tick.resolveWhileDefeated)) {
        addDocumented(tick.displayOrigin ?? tick.context, tick.turn);
      }
    }
    for (const [index, rift] of unit.rifts ?? []) {
      const name = unit.fighter.skills[index]?.name ?? 'Skill';
      add(rift.origin, rift.permanent ? Infinity : game.turn + (3 - rift.unused) * 2 - 1,
        [rift.permanent ? `${name} is lost to the Rift.` : `${name} is replaced by Space-Time Rift.`]);
    }
    for (const [source, infections] of unit.nanoInfections ?? []) {
      if (!infections.length) continue;
      const counts = [0, 0, 0, 0];
      for (const stack of infections) counts[stack.tier]++;
      const tiers = ['Primary', 'Lesser', 'Minor', 'Trace'];
      add({ side: source.side, slot: source.slot, index: 0, name: 'Nano Beetles Cloud', harmful: true },
        game.turn + Math.max(...infections.map(stack => stack.remaining)) * 2 - 1,
        [counts.flatMap((count, tier) => count ? [`${tiers[tier]}: ${count}`] : []).join(', ') + '.']);
    }
    const stacks = new Map();
    for (const effect of game.recurring) {
      const { source, status } = effect;
      if (status?.target !== unit || !source.hp || !effect.active()) continue;
      const key = `${source.side}:${source.slot}:${status.index}:${status.name}`;
      const entry = stacks.get(key) ?? { side: source.side, slot: source.slot, index: status.index,
        name: status.name, harmful: source.side !== unit.side, count: 0 };
      entry.count++;
      stacks.set(key, entry);
    }
    for (const { count, ...origin } of stacks.values()) add(origin, Infinity, [`${origin.name} stacks: ${count}.`]);
    for (const layer of unit.shieldLayers) {
      const origin = documented(layer.origin);
      if (!origin || found.has(statusKey(origin))) continue;
      add({ ...origin, onlyLines: true }, Infinity, ['Grants destructible defense while its shield remains.']);
    }
    return [...found.values()];
  }

  // Evasion (for the battle screen's portrait): the chance, above 0 and under 1, that this character evades the
  // next harmful enemy skill. A guaranteed (100%) block is Nullify, not Evasion, so it is left out here: 5th Gate
  // Agility, Lee’n Back and the "nullify the next skill" traps keep their own status icons. It reads the chances
  // cast() rolls (Version 2 Lightning Cloak's stacks and a character's lasting chance). Display only: nothing is rolled.
  // A character's lasting evasion: their own kit's chance, combined with Kurama Chakra Mode's when Kurama is sealed in them.
  function lastingEvasion(game, unit) {
    const own = kitOf(unit)?.dodgeChance?.(game, unit) ?? 0;
    const sealed = unit.kyuubi ? kurama?.hostEvasion(game, unit) ?? 0 : 0;
    // The Chomei sealed: the host's Evasion.
    const beast = unit.beastHost ? extra[unit.beastHost]?.hostDodgeChance?.(game, unit) ?? 0 : 0;
    return 1 - (1 - own) * (1 - sealed) * (1 - beast);
  }

  function evasionChance(game, unit) {
    if (!unit?.hp) return 0;
    const chances = [];
    const lightning = effect(game, unit, 'allianceLightningDodge');
    if (typeof lightning === 'number' && lightning > 0) chances.push(lightning);
    const lasting = lastingEvasion(game, unit);
    if (lasting > 0) chances.push(lasting);
    if (chances.some(chance => chance >= 1)) return 0;
    const miss = chances.reduce((left, chance) => left * (1 - chance), 1);
    const chance = 1 - miss;
    return chance > 0 && chance < 1 ? chance : 0;
  }

  return { syncMade, create, active, cast, end, turnEnd, options, matchesTarget, skillName, skillFor, skillCosts, cooldownRemaining, ready, chakraTypes, effect, statuses, evasionChance, slotCount,
    pairOf, pairsTogether, squadOf, wholeSquad, validTeam, randomTeam, chouzaBlocksTarget };
})();
