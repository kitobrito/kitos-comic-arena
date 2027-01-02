'use strict';

/* Final Fantasy Arena battle engine.
 *
 * The same rules as the other arenas: two teams of three, 100 health each. The first player starts
 * with 1 aether; every turn after that, the side whose turn it is gains 1 random aether for each living
 * character. Each character can use one skill per turn; the turn's skills are paid for together when
 * the player presses ready (random costs are paid with aether the player picks), then used in order.
 * Effects last a number of turns counted the way the other arenas count them: "1 turn" lasts until
 * the caster's next turn starts. Exchange trades 2 of one aether for 1 of another.
 * The effect types a kit can use are listed at the top of roster.js.
 *
 * Pure logic with no page code, so it runs in the browser (window.FFArenaEngine) and in Node tests.
 */
(function (root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.FFArenaEngine = engine;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const AETHER = ['strength', 'intelligence', 'vitality', 'wisdom'];
  // Players call aether by its colour, so the battle log does too.
  const AETHER_WORDS = { strength: 'Red', intelligence: 'Blue', vitality: 'Green', wisdom: 'White' };
  const COST_TYPES = [...AETHER, 'random'];
  const HARMFUL = new Set(['aimedArrow','arrowBarrage','boomerang','iceDelay','paralyzed','boomerangMark','rangerMark','ricochet','damage', 'afflict', 'stun', 'comboStrike', 'channel', 'chain', 'sleep', 'tax', 'bleed', 'steal', 'silence',
    'leech', 'freeze', 'mark', 'expose', 'burnAether', 'stealAether', 'healBlock', 'healDown', 'damageDown', 'nextDamageDown', 'nextStrikeDown', 'vulnerable',
    // Kraken (kito, Dec 28): blind, Tentacle Counter's hidden counter on an enemy (snare) and Waterga's soak.
    'blind', 'snare', 'soak',
    // Ninja (kito, Dec 29): Caltrops, on every enemy for good.
    'caltrops',
    // Master (kito, Dec 29): Reflecting Strike's hidden mark on the enemy his reflect sends the next skill to.
    'reflectMark',
    // Knight (kito, Dec 29): Sword Lunge's taunt, and Shield Throw ending their active harmful non-Instant skills.
    'taunt', 'cancelActive',
    // Black Wizard (kito, Dec 29): QUAKE leaves enemies Fractured and ZAP! leaves them Electrified.
    'fracture', 'electrify', 'slow', 'boltStun', 'execute',
    // Warmech (kito, Dec 30): War Missiles' and Nuclear Strike's marks.
    'timedHit', 'limitDamage', 'soraMark', 'soraTrigger', 'banish', 'garlandBlades', 'garlandChain', 'garlandBlaze', 'garlandDuel', 'noInvulnerability']);
  // White Mage's Silence: while it lasts, a skill the target uses keeps only these.
  const DAMAGING = new Set(['aimedArrow','arrowBarrage','boomerang','damage', 'limitDamage', 'afflict', 'comboStrike', 'channel', 'chain', 'bleed', 'leech', 'execute', 'garlandBlades', 'garlandDuel']);
  const DELAYED_DAMAGE = new Set(['afflict', 'bleed', 'bounce', 'chain', 'channel', 'leech', 'randomFollowup', 'timedHit',
    'caltrops', 'thorns', 'blowback', 'garlandBlades']);
  // The Vampire Lord's skills that do more to a target at this much health or less.
  const LOW_HP = 50;
  // Pickpocket's five items, in the order kito listed them.
  const ITEMS = ['health', 'mana', 'knife', 'ring', 'coin'];
  const MAX_HP = 100;
  const maxHealth = unit => unit.fighter.hpMax ?? MAX_HP;
  const EXCHANGE_COST = 2;
  const TETRA_PRESENTATION = { duration: 23850, portal: 3000, impact: 21133, lead: 2200 };

  const FAT_CHOCOBO_PRESENTATION = { duration: 9450, portal: 3000, impact: 9400, lead: 2200 };
  const TITAN_PRESENTATION = { duration: 15000, portal: 3000, impact: 14850, lead: 2200 };
  const KEYHOLE_PRESENTATION = { duration: 6000, lead: 1200 };
  const summonPresentation = name => ({
    'tetra-disaster': TETRA_PRESENTATION, 'fat-chocobo': FAT_CHOCOBO_PRESENTATION, 'anger-of-the-land': TITAN_PRESENTATION,
    'sora-keyhole': KEYHOLE_PRESENTATION,
  })[name];
  function fatChocoboSkill(skill) {
    return { ...skill, name: 'The Fat Chocobo', icon: 'art/barrett-wallace-fat-chocobo.png', cinematic: 'fat-chocobo' };
  }
  function barrettSummonSkill(skill, summon) {
    if (summon === 'fat-chocobo') return fatChocoboSkill(skill);
    if (summon === 'anger-of-the-land') {
      return { ...skill, name: 'Anger of the Land', icon: 'art/barrett-wallace-titan.png', cinematic: summon };
    }
    return skill;
  }
  function equippedFighter(fighter, summon) {
    if (!summon || summon === 'tetra-disaster' || fighter.id !== 'barrett-wallace') return fighter;
    return { ...fighter, skills: fighter.skills.map(skill => skill.id === 'barrett-wallace-tetra-disaster' ? barrettSummonSkill(skill, summon) : skill) };
  }

  const emptyPool = () => Object.fromEntries(AETHER.map(type => [type, 0]));
  // Who an effect lands on besides the skill's target (character maker, kito Dec 25). Effects without `on` land on the target.
  const ALLY_SIDE = new Set(['self', 'allies', 'otherAllies', 'randomAlly', 'otherAlly']);
  // Cleanse with kind 'helpful' takes helpful effects off an enemy, so it counts as harmful.
  const harmfulEffect = effect => HARMFUL.has(effect.type) || (effect.type === 'cleanse' && effect.kind === 'helpful') || (effect.type === 'ignore' && effect.what === 'helpful');
  const isHarmful = skill => (skill?.effects || []).some(effect => !ALLY_SIDE.has(effect.on) && harmfulEffect(effect));
  /**
   * White Wizard's Focused Holy (kito's sheet, Dec 30: "Heals one ally 15HP every turn for 3 turns or deals 15 affliction
   * damage to one enemy every turn for 3 turns"): a skill with target 'anyone' is used on one ally or one enemy. Its
   * effects marked `side: 'ally'` land only on an ally and those marked `side: 'enemy'` only on an enemy, so it is a
   * helpful skill on an ally and a harmful one on an enemy (stuns, blinds and counters treat it that way).
   */
  const sided = (skill, friendly) => (skill?.target === 'anyone'
    ? { ...skill, effects: (skill.effects || []).filter(effect => !effect.side || effect.side === (friendly ? 'ally' : 'enemy')) } : skill);
  const other = side => 1 - side;
  const ref = unit => ({ side: unit.side, slot: unit.slot });
  const pickOne = (game, list) => list[Math.floor(game.random() * list.length) % list.length];

  /** A repeatable random number source (mulberry32): online games replay the same battle from one seed on the server and in both browsers. */
  function seeded(seed) {
    let state = (Number(seed) >>> 0) || 1;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * One online turn, as the server stores it: { exchanges: [[from, to], ...], plan, payment }, or { surrender: side }.
   * An empty turn (time ran out) is { exchanges: [], plan: [], payment: [] }. Returns the events, or throws if it isn't allowed.
   */
  function applyTurn(game, action) {
    if (game.winner !== null) throw new Error('The battle is over.');
    if (action && Number.isInteger(action.surrender)) { surrender(game, action.surrender); return [{ type: 'surrender', side: action.surrender }]; }
    const side = active(game);
    for (const pair of action?.exchanges || []) {
      if (!Array.isArray(pair) || !exchange(game, side, pair[0], pair[1])) throw new Error('That exchange is not allowed.');
    }
    const events = execute(game, action?.plan || [], action?.payment || []);
    if (game.winner === null) events.push(...endTurn(game));
    return events;
  }

  /** Builds an online battle again from its start and every turn so far. */
  function replay({ teams, roster, seed, firstSide, fatChocobo, barrettSummons, actions = [] }) {
    const game = create({ teams, roster, random: seeded(seed), firstSide, fatChocobo, barrettSummons });
    for (const action of actions) applyTurn(game, action);
    return game;
  }

  function create({ teams, roster, random = Math.random, firstSide = 0, fatChocobo = [], barrettSummons = fatChocobo.map(enabled => enabled ? 'fat-chocobo' : null) } = {}) {
    const catalog = new Map((roster || []).map(fighter => [fighter.id, fighter]));
    if (!Array.isArray(teams) || teams.length !== 2 || teams.some(team => !Array.isArray(team) || team.length !== 3 ||
        new Set(team).size !== 3 || team.some(id => !catalog.has(id)))) {
      throw new Error('Each team needs three different characters.');
    }
    const game = {
      turn: 0, firstSide: firstSide ? 1 : 0, winner: null, random, catalog,
      aether: [emptyPool(), emptyPool()], lastGain: [[], []], log: [],
      teams: teams.map((team, side) => team.map((id, slot) => ({
        id, side, slot, fighter: equippedFighter(catalog.get(id), barrettSummons[side]), hp: catalog.get(id).hpMax ?? MAX_HP, alive: true, statuses: [], readyAt: [0, 0, 0, 0], readyBy: {},
        combo: 0, affinity: null, affinitiesLeft: [], luck: catalog.get(id).passive?.luckStart || 0, jack: null, cooldownUp: {}, wrath: 0,
        tool: null, used: {}, limit: 0, limitOverflow: 0,
      }))),
    };
    // Ninja Tools: the tool her slot 3 starts the battle on.
    for (const team of game.teams) for (const unit of team) rollTool(game, unit);
    for (const team of game.teams) for (const unit of team) rollAffinity(game, unit);
    for (const unit of living(game, game.firstSide)) rollArrow(game, unit);
    const first = gain(game, game.firstSide, 1);
    // Red Mage's Jack of All Trades: the starting side's one aether counts as the first living character's.
    for (const team of game.teams) for (const unit of team) {
      if (!unit.fighter.passive?.jack) continue;
      unit.jack = unit.side === game.firstSide && unit.slot === 0 ? first[0] : pickOne(game, AETHER);
    }
    return game;
  }

  const active = game => (game.firstSide + game.turn) % 2;
  const unitAt = (game, at) => game.teams[at?.side]?.[at?.slot] || null;
  const living = (game, side) => game.teams[side].filter(unit => unit.alive && !unit.duel);

  // ---- Classes (kito, Dec 25). Every skill has one damage class, one action type and any number of tags.
  // The text that explains each one is in roster.js (`classes`). Skills written before this said 'Action': that is Ongoing.
  const DAMAGE_CLASSES = ['Physical', 'Magical', 'Mental', 'Affliction', 'Tactical'];
  const ACTION_TYPES = ['Instant', 'Ongoing', 'Control', 'Channeled'];
  const TAGS = ['Soulbound', 'Bypassing', 'Uncounterable', 'Unreflectable', 'True', 'Invisible'];
  const classesOf = skill => (skill?.classes || []).map(name => (name === 'Action' ? 'Ongoing' : name));
  const tagged = (skill, tag) => classesOf(skill).includes(tag);
  const actionOf = skill => ['Channeled', 'Control', 'Ongoing'].find(type => classesOf(skill).includes(type)) || 'Instant';
  // Bypassing: ignores invulnerability. (`ignoresInvulnerable` is what skills said before it was a class.)
  const bypassing = skill => tagged(skill, 'Bypassing') || Boolean(skill?.ignoresInvulnerable);
  // An effect with `against: [classes]` only works on skills of those damage classes (no list: every skill).
  const matches = (against, classes) => !against?.length || against.some(name => (classes || []).includes(name));
  // What `{ type: 'ignore', what }` makes a character ignore. True skills can't be ignored.
  const IGNORES = {
    stun: ['stun', 'sleep'],
    affliction: ['afflict'],
    helpful: [],
    damage: [...DAMAGING],
    nonDamage: [...HARMFUL].filter(kind => !DAMAGING.has(kind)),
    harmful: [...HARMFUL, 'ignore'],
  };

  // A status works unless it is paused or cancelled by its class (halted) or ignored. Checks that look at other
  // statuses (is the user stunned? is the target invulnerable?) go DEPTH deep, so two effects can't check each other forever.
  const DEPTH = 3;
  const live = (game, unit, kind) => unit.statuses.filter(status => status.until > game.turn && (!kind || status.kind === kind));
  function statusesOf(game, unit, kind, depth = 0) {
    const list = live(game, unit, kind);
    if (depth >= DEPTH) return list;
    return list.filter(status => !halted(game, status, unit, depth) && !ignored(game, unit, status, depth));
  }
  const has = (game, unit, kind, depth = 0) => statusesOf(game, unit, kind, depth).length > 0;
  // Gaze: an exposed character's invulnerability doesn't work. With a skill, invulnerability `against` some classes only counts for those.
  const invulnerable = (game, unit, skill = null, depth = 0) => unit.duel || stealthed(game, unit, depth) || (!has(game, unit, 'expose', depth) &&
    statusesOf(game, unit, 'invulnerable', depth).some(status => !skill || matches(status.against, classesOf(skill))));
  /**
   * Stealth (kito, Dec 29: "Stealth is a new invuln that can't be bypassed and ends when the user uses a new skill"): an
   * invulnerability nothing gets through, Bypassing skills and Gaze's expose included. It ends as soon as its holder uses
   * a new skill (see execute).
   */
  const stealthed = (game, unit, depth = 0) => live(game, unit, 'stealth').length > 0 && has(game, unit, 'stealth', depth);
  /** Whether a harmful skill can reach them: Bypassing gets through invulnerability, but never through Stealth. */
  const reachable = (game, unit, skill) => !unit.duel && !stealthed(game, unit) && (bypassing(skill) || !invulnerable(game, unit, skill));
  // A stun can stop every skill, or only harmful or only helpful ones (Red Mage's improved Thundera and Blizzard).
  const stunned = (game, unit, depth = 0) => unit.duel || statusesOf(game, unit, 'stun', depth).some(status => !status.only && !status.against?.length) ||
    has(game, unit, 'sleep', depth);
  /**
   * Nuclear Strike (kito's sheet, Dec 30: "have their physical and tactical skills stunned for 2 turns"): a stun with
   * `against: [classes]` stops only their skills of those damage classes.
   */
  const stunnedClass = (game, unit, classes, depth = 0) => statusesOf(game, unit, 'stun', depth)
    .some(status => status.against?.length && matches(status.against, classes || []));
  const stunnedFor = (game, unit, harmful, depth = 0) => stunned(game, unit, depth) ||
    statusesOf(game, unit, 'stun', depth).some(status => status.only === (harmful ? 'harmful' : 'helpful'));
  const blocked = (game, unit, skill) => stunnedFor(game, unit, isHarmful(skill)) || stunnedClass(game, unit, classesOf(skill)) || has(game, unit, 'busy');
  // A skill for one ally or one enemy (Focused Holy) can be picked while either of its two uses can.
  const blockedAll = (game, unit, skill) => (skill?.target === 'anyone'
    ? blocked(game, unit, sided(skill, true)) && blocked(game, unit, sided(skill, false)) : blocked(game, unit, skill));

  /**
   * Why an effect isn't working right now, or null if it is. Instant effects always work until they end.
   * Ongoing, Control and Channeled effects stop while their user is stunned (for that kind of skill), or while
   * a harmful one's target is invulnerable to it (unless it is Bypassing), and stop when their user dies.
   * Ongoing effects only pause; Control and Channeled ones are cancelled (see sweep).
   */
  function halted(game, status, unit, depth = 0) {
    if (!status.action || status.action === 'Instant') return null;
    if (unit.duel || game.teams[status.casterSide]?.[status.casterSlot]?.duel) return 'isolated';
    const caster = game.teams[status.casterSide]?.[status.casterSlot];
    if (!caster || !caster.alive) return 'dead';
    if (stunnedFor(game, caster, status.castHarmful, depth + 1) || stunnedClass(game, caster, status.classes, depth + 1)) return 'stunned';
    if (status.harmful && unit.side !== status.casterSide && (stealthed(game, unit, depth + 1) ||
        (!status.bypassing && invulnerable(game, unit, { classes: status.classes }, depth + 1)))) return 'invulnerable';
    return null;
  }
  /** Whether a character ignores this kind of harmful effect from the other team right now. */
  const ignores = (game, unit, kind, depth = 0) => statusesOf(game, unit, 'ignore', depth + 1)
    .some(status => (IGNORES[status.what] || IGNORES.harmful).includes(kind));
  const ignoresHelp = (game, unit, depth = 0) => statusesOf(game, unit, 'ignore', depth + 1)
    .some(status => status.what === 'helpful');
  const ignored = (game, unit, status, depth = 0) => !status.unignorable && (
    status.harmful && status.casterSide !== unit.side ? ignores(game, unit, status.kind, depth)
      : !status.harmful && status.casterSide === unit.side && ignoresHelp(game, unit, depth));

  /**
   * Control and Channeled effects that are halted end for good, and so does every effect whose user has died
   * unless it is Instant. Runs after every skill and at the start and end of every turn's effects.
   */
  function sweep(game, events) {
    for (let pass = 0; pass < 4; pass++) {
      let changed = false;
      for (const team of game.teams) for (const unit of team) {
        for (const status of live(game, unit)) {
          const why = halted(game, status, unit);
          if (!why || why === 'isolated' || (why !== 'dead' && status.action === 'Ongoing')) continue;
          status.until = game.turn;
          changed = true;
          events.push({ type: 'cancel', target: ref(unit), skill: status.skill, kind: status.kind, why });
          game.log.push(`${status.skill} on ${unit.fighter.name} ends: ${why === 'dead' ? `${status.source} is down` : why === 'stunned' ? `${status.source} is stunned` : `${unit.fighter.name} is invulnerable`}.`);
        }
      }
      if (!changed) return;
    }
  }

  /** Every effect on a character for the page to show, each with `halted` (why it's paused) when it is. Invisible effects are hidden from the other team. */
  function effectsOn(game, unit, viewer = null) {
    return live(game, unit)
      .filter(status => !(status.invisible && viewer !== null && viewer !== status.casterSide))
      .map(status => ({ ...status, halted: halted(game, status, unit), ignored: ignored(game, unit, status) }));
  }
  const modeStacks = (game, unit, mode) => statusesOf(game, unit, 'mode').filter(status => status.mode === mode).length;
  const total = pool => AETHER.reduce((sum, type) => sum + (pool[type] || 0), 0);

  /** Ninja Tools: a tool for slot 3 at random, never the one she had out last turn. */
  function rollTool(game, unit) {
    const slot = unit.fighter.skills.find(skill => skill.tools && !skill.sequence && !skill.chaosForms);
    if (!slot || !unit.alive) return null;
    const choices = slot.tools.filter(tool => tool.id !== unit.tool);
    unit.tool = pickOne(game, choices).id;
    return slot.tools.find(tool => tool.id === unit.tool);
  }
  // Black Mage's Spellbook: a new affinity at the start of each of his turns. kito (Dec 29): "his passive can't
  // select the same affinity before the others are also selected". Each affinity comes up once per round of
  // three, in a random order; then a new round starts, and it never opens on the affinity that just ended one.
  function rollAffinity(game, unit) {
    const choices = unit.fighter.passive?.affinities;
    if (!choices || !unit.alive) return;
    let left = (unit.affinitiesLeft || []).filter(choice => choices.includes(choice));
    let pool = left;
    if (!left.length) {
      left = choices.slice();
      pool = left.length > 1 && unit.affinity ? left.filter(choice => choice !== unit.affinity) : left;
    }
    unit.affinity = pickOne(game, pool);
    unit.affinitiesLeft = left.filter(choice => choice !== unit.affinity);
  }

  /**
   * The skill in a slot right now. Red Mage's Jack of All Trades swaps slot 1 for the skill that matches
   * the aether she generated at the start of her turn.
   */
  function skillAt(game, unit, index) {
    const skill = unit?.fighter.skills[index];
    if (skill?.chaosForms) {
      const stage = Math.min(skill.tools.length, Math.floor((unit.chaos || 0) / 2));
      return stage ? skill.tools[stage - 1] : skill;
    }
    if (skill?.sequence) {
      const forms = [skill, ...skill.tools];
      const latest = forms.reduce((last, form, at) =>
        (unit.usedAt?.[form.id] ?? -Infinity) > (unit.usedAt?.[forms[last].id] ?? -Infinity) ? at : last, 0);
      const used = unit.usedAt?.[forms[latest].id];
      if (used === undefined || (skill.sequence === 'nextTurn' && used !== nextOwnTurn(game, unit) - 2)) return skill;
      return forms[(latest + 1) % forms.length];
    }
    if (skill?.effects?.[0]?.type === 'aimedArrow') return loadedArrow(skill,unit.arrow || 'iron');
    if (skill?.effects?.[0]?.type === 'boomerang' && unit.returns && unit.returnUntil >= game.turn) {
      return {...skill,cost:skill.cost.concat(Array(Math.min(unit.returns,skill.effects[0].maxCost)).fill('random'))};
    }
    // Ninja Tools: the slot shows the tool she has out this turn.
    // (The slot itself is its first tool, so an edit made to that tool in the character editor shows.)
    if (skill?.tools) return unit.tool === skill.id ? skill : skill.tools.find(tool => tool.id === unit.tool) || skill;
    // Shuriken: once its throws are spent, its slot is Fukiya for the rest of the battle.
    if (skill?.swap && skill.swapWhen === 'spent') return (unit.used?.[skill.id] || 0) >= skill.uses ? skill.swap : skill;
    // Pickpocket: while Thief Gloves (its `swapWhile` mode) is on, its slot is Mug.
    if (skill?.swap && skill.swapWhile) return modeStacks(game, unit, skill.swapWhile) ? skill.swap : skill;
    // Flee: while it cools down, its slot is Swarm of Bats.
    if (skill?.swap) return (unit.readyBy?.[skill.id] || 0) > nextOwnTurn(game, unit) ? skill.swap : skill;
    return (skill?.jack && unit.jack && skill.jack[unit.jack]) || skill;
  }
  // A slot whose skills keep a cooldown each (Flee and Swarm of Bats, Pickpocket and Mug). Red Mage's slot 1 is not one:
  // kito, Dec 28: whichever skill she uses there, the slot itself goes on that skill's cooldown and stays on it when it
  // changes to a different skill.
  const perSkill = skill => Boolean(skill?.swap);
  const nextOwnTurn = (game, unit) => (unit.side === active(game) ? game.turn : game.turn + 1);

  /** The skill as it works right now: a mode the user is in can change its cost, targets or effects, or make it hit twice. */
  function effectiveSkill(game, unit, index) {
    const skill = skillAt(game, unit, index);
    if (!skill) return skill;
    let result = skill;
    // Life: every revive adds to its cooldown for the rest of the battle.
    const up = unit.cooldownUp?.[skill.id] || 0;
    if (up) result = { ...result, cooldown: result.cooldown + up };
    for (const [mode, change] of Object.entries(skill.modes || {})) if (modeStacks(game, unit, mode)) result = { ...result, ...change };
    if (result.extraHitsAtCombo) {
      result = { ...result, hits: (result.hits || 1) + result.extraHitsAtCombo.filter(points => unit.combo >= points).length };
    }
    if (result.lightWave) {
      const improved = unit.lightWaveReadyAt === game.turn;
      result = { ...result, lightWaveEnhanced: improved,
        effects: improved ? result.effects : result.effects.filter(effect => !effect.lightWaveOnly),
        cost: improved ? ['random'] : result.cost,
      };
    }
    if (result.lightBarrier && unit.lightBarrierReady) result = { ...result, cost: result.cost.map(() => 'random') };
    let awakeningDiscount = awakeningOf(game, unit)?.discount || 0;
    if (awakeningDiscount) {
      result = { ...result, cost: result.cost.filter(cost => !(cost === 'random' && awakeningDiscount > 0 && (awakeningDiscount -= 1, true))) };
    }
    // Dagger Stab: every skill costs 1 more random aether while it lasts.
    let tax = skill.empty ? 0 : Math.max(0, ...statusesOf(game, unit, 'tax').map(status => status.amount));
    // Stop Time: while it waits for the next harmful skill, the user's other skills cost more random aether.
    if (!skill.empty) tax += statusesOf(game, unit, 'fastChannel').filter(status => status.skillId !== skill.id).reduce((sum, status) => sum + (status.selfTax || 0), 0);
    if (statusesOf(game, unit, 'slow').length) result = { ...result, cooldown: result.cooldown + 2 };
    if (tax) result = { ...result, cost: [...result.cost, ...Array(tax).fill('random')] };
    // Red Wizard's Reflect (kito's sheet, Dec 30): "For each enemy countered, 'Dualcast' will cost 1 less random aether for 1
    // turn. If all 3 enemies are countered, 'Dualcast' will be free to cast."
    const discounts = skill.empty ? [] : statusesOf(game, unit, 'discount').filter(status => status.discountSkill === skill.id);
    if (discounts.some(status => status.free)) result = { ...result, cost: [] };
    else if (discounts.length) {
      let off = Math.max(...discounts.map(status => status.amount));
      result = { ...result, cost: result.cost.filter(cost => !(cost === 'random' && off > 0 && (off -= 1, true))) };
    }
    return result;
  }
  const affinityMatch = (unit, skill) => Boolean(skill?.affinity && unit.affinity === skill.affinity);

  function gain(game, side, count) {
    const gained = [];
    for (let i = 0; i < count; i++) gained.push(AETHER[Math.floor(game.random() * AETHER.length) % AETHER.length]);
    gained.forEach(type => { game.aether[side][type] += 1; });
    game.lastGain[side] = gained;
    return gained;
  }

  /** Can this pool pay these costs? Random costs take whatever is left after the coloured ones. */
  function affordable(pool, costs) {
    const left = { ...pool };
    let random = 0;
    for (const cost of costs) {
      if (cost === 'random') { random += 1; continue; }
      if (!AETHER.includes(cost) || !(left[cost] > 0)) return false;
      left[cost] -= 1;
    }
    return total(left) >= random;
  }

  /** Pick aether for random costs from what's left, taking from the biggest piles first. */
  function autoPayment(pool, costs) {
    const left = { ...pool };
    costs.filter(cost => cost !== 'random').forEach(cost => { left[cost] -= 1; });
    const payment = [];
    let random = costs.filter(cost => cost === 'random').length;
    while (random-- > 0) {
      const type = [...AETHER].sort((a, b) => left[b] - left[a])[0];
      if (!(left[type] > 0)) return null;
      left[type] -= 1;
      payment.push(type);
    }
    return payment;
  }

  /**
   * Who a skill can be used on right now: { mode, candidates }. mode 'one' picks one of the candidates, 'two' picks
   * two different ones, 'random' hits `count` of them at random when used, and 'all' hits every one.
   */
  function canReap(game, source, target) {
    return target.side !== source.side &&
      fromCaster(game, source, 'fog', source).length > 0 &&
      fromCaster(game, target, 'stun', source).some(status => status.fullBolt);
  }

  function garlandChain(game, source, target) {
    if (!source.alive || !target.alive) return null;
    return fromCaster(game, target, 'garlandChain', source)[0];
  }

  function garlandIncomingChain(game, unit) {
    return statusesOf(game, unit, 'garlandChain').map(status => unitAt(game, status.to)).find(source => source?.alive);
  }

  function garlandOutgoingChain(game, unit) {
    if (!unit.fighter.passive?.chaos) return null;
    return game.teams[other(unit.side)].find(target => garlandChain(game, unit, target));
  }

  // Unlike ordinary taunts, Chain Impact and Blaze also restrict secondary targets of a new skill.
  function garlandForcedTarget(game, unit) {
    return garlandOutgoingChain(game, unit) || garlandIncomingChain(game, unit) ||
      statusesOf(game, unit, 'garlandBlaze').map(status => unitAt(game, status.to)).find(source => source?.alive);
  }

  function outsideGarlandTarget(game, source, target, skill) {
    const cast = game.resolvingSkill;
    return cast?.user === source && cast.skillId === skill.id && cast.forcedTarget && target !== cast.forcedTarget;
  }

  function targets(game, unit, index) {
    const skill = effectiveSkill(game, unit, index);
    if (!skill || skill.empty || unit.duel) return { mode: 'one', candidates: [] };
    let enemies = living(game, other(unit.side))
      .filter(enemy => !isHarmful(skill) || reachable(game, enemy, skill))
      // Metsubushi (kito, Dec 29: "make it unusable on an already affected enemy"): not on an enemy who still has its effects.
      .filter(enemy => !skill.unlessAffected || !live(game, enemy).some(status => status.harmful && status.skillId === skill.id));
    if (skill.requires?.reaper) enemies = enemies.filter(enemy => canReap(game, unit, enemy));
    if (skill.requires?.soraMark) enemies = enemies.filter(enemy => soraMark(game, unit, enemy, skill.requires.soraMark));
    // Sword Lunge's taunt (kito, Dec 29: "forces them to only be able to target Knight with new harmful skills for 1 turn"):
    // while the Knight is up, a harmful skill of theirs can only be used on him, a skill on the whole team included.
    const forced = isHarmful(skill) && garlandForcedTarget(game, unit);
    const taunt = forced || (isHarmful(skill) && statusesOf(game, unit, 'taunt').map(status => unitAt(game, status.to)).find(to => to?.alive));
    if (taunt) enemies = enemies.filter(enemy => enemy === taunt);
    if (skill.effects?.[0]?.type === 'arrowBarrage') enemies = barrageTargets(game,unit,enemies);
    // Life can also be used on a fallen ally.
    // Protera (kito's sheet, Dec 30: "This cannot be used on an already affected ally"): `unlessAffected` keeps it off an
    // ally who still has its effect, as it keeps Metsubushi off an enemy.
    const allies = (skill.revives ? game.teams[unit.side].filter(ally => !ally.banishedUntil && !ally.duel) : living(game, unit.side))
      .filter(ally => !skill.unlessAffected || !live(game, ally).some(status => !status.harmful && status.skillId === skill.id));
    switch (skill.target) {
      case 'enemy': return { mode: 'one', candidates: enemies };
      case 'enemies': return { mode: 'all', candidates: enemies };
      case 'ally': return { mode: 'one', candidates: allies };
      case 'allies': return { mode: 'all', candidates: allies };
      case 'other': return { mode: 'one', candidates: allies.filter(ally => ally !== unit) };
      case 'others': return { mode: 'all', candidates: allies.filter(ally => ally !== unit) };
      case 'twoEnemies': return { mode: forced ? 'one' : 'two', candidates: enemies };
      case 'twoAllies': return { mode: 'two', candidates: allies };
      case 'randomEnemy': case 'randomEnemies': return { mode: 'random', candidates: enemies };
      case 'randomAlly': case 'randomAllies': return { mode: 'random', candidates: allies };
      case 'randomOther': return { mode: 'random', candidates: allies.filter(ally => ally !== unit) };
      case 'everyoneElse': return { mode: 'all', candidates: [...allies.filter(ally => ally !== unit), ...enemies] };
      case 'everyone': return { mode: 'all', candidates: [...allies, ...enemies] };
      // Focused Holy: one ally or one enemy (only the side whose use isn't stunned).
      case 'anyone': return { mode: 'one', candidates: [...(blocked(game, unit, sided(skill, true)) ? [] : allies.filter(ally => ally.alive)),
        ...(blocked(game, unit, sided(skill, false)) ? [] : enemies)] };
      default: return { mode: 'all', candidates: unit.alive ? [unit] : [] };
    }
  }

  /** Whether a skill can be picked now, and why not. */
  function usable(game, unit, index, pool = game.aether[unit?.side]) {
    const skill = effectiveSkill(game, unit, index);
    if (game.winner !== null) return { ok: false, reason: 'The battle is over.' };
    if (!skill) return { ok: false, reason: 'No skill.' };
    if (skill.effects?.[0]?.type === 'arrowBarrage' && live(game,unit,'barraging').length)
      return {ok:false,reason:'Arrow Barrage is already active.'};
    if (skill.empty) return { ok: false, reason: 'This skill slot is still empty.' };
    if (unit.side !== active(game)) return { ok: false, reason: 'Not your turn.' };
    if (!unit.alive) return { ok: false, reason: `${unit.fighter.name} is down.` };
    if (unit.duel) return { ok: false, reason: 'Isolated by Soul of Chaos.' };
    // Awakening Breath (kito, Dec 29: "This skill may be used even while stunned"): `whileStunned` skills ignore stuns and sleep.
    if (stunned(game, unit) && !skill.whileStunned) return { ok: false, reason: `${unit.fighter.name} is stunned.` };
    if (has(game, unit, 'busy')) return { ok: false, reason: `${unit.fighter.name} can't use a new skill during ${statusesOf(game, unit, 'busy')[0].label}.` };
    if (blockedAll(game, unit, skill) && !skill.whileStunned) {
      const byClass = statusesOf(game, unit, 'stun').find(status => status.against?.length && matches(status.against, classesOf(skill)));
      if (byClass) return { ok: false, reason: `${unit.fighter.name}'s ${byClass.against.join(' and ')} skills are stunned.` };
      return { ok: false, reason: `${unit.fighter.name}'s ${isHarmful(skill) ? 'harmful' : 'helpful'} skills are stunned.` };
    }
    if (readyTurn(game, unit, index) > game.turn) return { ok: false, reason: `On cooldown for ${cooldownLeft(game, unit, index)} more turn(s).` };
    if (skill.requires?.stealth && !stealthed(game, unit)) return { ok: false, reason: `${skill.name} may only be used from Stealth.` };
    // Shield Slam and Shield Guard (kito, Dec 29: "This cannot be used without his shield"): not while his shield is thrown.
    if (skill.requires?.notMode && modeStacks(game, unit, skill.requires.notMode)) {
      return { ok: false, reason: skill.requires.reason || `${skill.name} can't be used right now.` };
    }
    if (skill.requires?.limitBreak && !limitBreak(unit)) return { ok: false, reason: 'Requires Limit Break.' };
    if (skill.uses && (unit.used?.[skill.id] || 0) >= skill.uses) return { ok: false, reason: `${skill.name} is used up.` };
    if (skill.requires?.combo && unit.combo < skill.requires.combo) {
      return { ok: false, reason: `Needs at least ${skill.requires.combo} combo point${skill.requires.combo === 1 ? '' : 's'}.` };
    }
    if (!affordable(pool, skill.cost)) return { ok: false, reason: 'Not enough aether.' };
    if (!targets(game, unit, index).candidates.length) return { ok: false, reason: 'No one to use it on.' };
    return { ok: true };
  }

  /**
   * The turn a slot's skill is ready again. Flee's and Pickpocket's slots keep a cooldown for each of their skills;
   * every other slot, Red Mage's slot 1 included, keeps one cooldown for the slot, whichever skill sits in it.
   */
  const readyTurn = (game, unit, index) => (perSkill(unit.fighter.skills[index])
    ? (unit.readyBy?.[skillAt(game, unit, index).id] || 0) : unit.readyAt[index]);

  /** Own turns this skill still has to sit out. Counted from the unit's next turn, so the number doesn't jump by one while the opponent moves. */
  const cooldownLeft = (game, unit, index) => Math.max(0, Math.ceil((readyTurn(game, unit, index) - nextOwnTurn(game, unit)) / 2));

  /**
   * Vampire Claw and Gaze: every skill of theirs that is already cooling down waits `turns` more of their turns.
   * Skills that are ready stay ready.
   */
  function delayCooldowns(game, target, turns, events, skill) {
    const nextOwn = nextOwnTurn(game, target);
    let delayed = 0;
    target.readyAt = target.readyAt.map(ready => (ready > nextOwn ? (delayed++, ready + 2 * turns) : ready));
    for (const [id, ready] of Object.entries(target.readyBy || {})) {
      if (ready > nextOwn) { target.readyBy[id] = ready + 2 * turns; delayed++; }
    }
    events.push({ type: 'cooldowns', target: ref(target), turns, delayed, skill: skill.name });
    game.log.push(`${skill.name}: ${target.fighter.name}'s cooldowns wait ${turns} more turn${turns === 1 ? '' : 's'}.`);
  }

  function delayLastSkill(game, target, skill, events) {
    const last = target.lastSkill;
    if (!last || ignores(game, target, 'freeze')) return;
    const cooldowns = last.separate ? target.readyBy : target.readyAt;
    const key = last.separate ? last.id : last.slot;
    // The Dominant Heads strike as the target's team ends its turn. Count from their next opportunity to act.
    const next = game.turn + (active(game) === target.side ? 2 : 1);
    cooldowns[key] = Math.max(cooldowns[key] || 0, next) + 2;
    events.push({ type: 'cooldowns', target: ref(target), turns: 1, delayed: 1, skill: skill.name });
    game.log.push(`${skill.name}: ${target.fighter.name}'s ${last.name} waits one more turn.`);
  }

  /** Sleep: the own turn `turn` doesn't count toward their cooldowns. Skills that were ready stay ready. */
  function pauseCooldowns(game, unit, turn) {
    let paused = 0;
    unit.readyAt = unit.readyAt.map(ready => (ready > turn ? (paused++, ready + 2) : ready));
    for (const [id, ready] of Object.entries(unit.readyBy || {})) {
      if (ready > turn) { unit.readyBy[id] = ready + 2; paused++; }
    }
    if (paused) game.log.push(`${unit.fighter.name} is asleep, so their cooldowns don't count down this turn.`);
  }

  // Barrett Limiter: the displayed bar stops at 50. The next 30 points activate Limit Break.
  const limitBreak = unit => Boolean(unit.fighter.passive?.limiter && unit.limitOverflow >= unit.fighter.passive.limiter.overflow);
  function chargeLimit(unit, events, spend = false) {
    const limiter = unit.fighter.passive?.limiter;
    if (!limiter || !unit.alive) return;
    const before = unit.limit + unit.limitOverflow;
    const after = spend ? 0 : Math.min(limiter.max + limiter.overflow, before + limiter.charge);
    if (before === after) return;
    unit.limit = Math.min(limiter.max, after);
    unit.limitOverflow = Math.max(0, after - limiter.max);
    events.push({ type: 'limit', target: ref(unit), value: unit.limit, ready: limitBreak(unit) });
  }

  function lightSwordCharge(unit, amount, events, invisible = false) {
    const swords = unit.fighter.passive?.swordsOfLight;
    if (!unit.alive || !swords) return;
    const before = unit.lightSwords || 0;
    unit.lightSwords = Math.min(swords.max, Math.max(0, before + amount));
    if (unit.lightSwords !== before) events.push({ type: 'lightSwords', actor: ref(unit), amount, invisible });
  }

  function lightSwordStrike(game, source, target, status, events) {
    lightSwordCharge(source, -1, events);
    const skill = fromStatusOf(status);
    events.push({ type: 'lightBlade', actor: ref(source), targets: [ref(target)] });
    if (reachable(game, target, skill)) hurt(game, source, target, status.lightSwordDamage, skill, events, { piercing: true });
  }

  function releaseLightSwords(game, side, events) {
    for (const source of living(game, side)) {
      const passive = source.fighter.passive;
      const swords = passive?.swordsOfLight;
      if (!swords || source.lightSwords !== swords.max) continue;
      lightSwordCharge(source, -swords.max, events);
      const skill = { ...passive, classes: ['Magical', 'Instant', 'Bypassing'] };
      const targets = living(game, other(side)).filter(target => reachable(game, target, skill));
      events.push({ type: 'lightBlade', actor: ref(source), targets: targets.map(ref) });
      for (const target of targets) hurt(game, source, target, swords.damage, skill, events, { piercing: true });
      checkWinner(game);
      if (game.winner !== null) return;
    }
  }

  const healingMultiplier = (game, target) => 1 -
    Math.max(0, ...statusesOf(game, target, 'healDown').map(status => status.amount)) / 100;

  function restoreHealth(game, target, amount) {
    const before = target.hp;
    if (amount > 0 && !has(game, target, 'healBlock')) {
      const bonus = statusesOf(game, target, 'cap')[0]?.healBonus || 0;
      target.hp = Math.min(maxHealth(target), target.hp + Math.round((amount + bonus) * healingMultiplier(game, target)));
    }
    return target.hp - before;
  }

  /** Steals health: it's taken straight from them (no reduction or destructible defense) and heals the user. */
  function leech(game, source, target, amount, skill, events) {
    if (!target.alive || amount <= 0) return 0;
    const taken = hurt(game, source, target, amount, skill, events, { direct: true });
    if (taken && source.alive) {
      const healed = restoreHealth(game, source, taken);
      events.push({ type: 'heal', target: ref(source), amount: healed, hp: source.hp, skill: skill.name });
    }
    return taken;
  }
  const planCosts = (game, side, plan) => plan.flatMap(entry => effectiveSkill(game, game.teams[side][entry.slot], entry.skill).cost);

  /** A turn's plan: [{ slot, skill, target: { side, slot } }], one skill per character, all paid together. */
  function checkPlan(game, side, plan) {
    if (side !== active(game) || game.winner !== null) return 'Not your turn.';
    if (!Array.isArray(plan)) return 'Bad plan.';
    const slots = new Set();
    for (const entry of plan) {
      const unit = game.teams[side][entry?.slot];
      if (!unit || slots.has(entry.slot)) return 'Each character can use one skill per turn.';
      slots.add(entry.slot);
      const check = usable(game, unit, entry.skill, game.aether[side]);
      if (!check.ok) return check.reason;
      const { mode, candidates } = targets(game, unit, entry.skill);
      if ((mode === 'one' || mode === 'two') && !candidates.includes(unitAt(game, entry.target))) return 'That target can\'t be chosen.';
      // Two targets: the second must be another candidate, unless only one can be chosen.
      if (mode === 'two' && candidates.length > 1) {
        const second = unitAt(game, entry.target2);
        if (!second || second === unitAt(game, entry.target) || !candidates.includes(second)) return 'Pick a second target.';
      }
    }
    if (!affordable(game.aether[side], planCosts(game, side, plan))) return 'Not enough aether for all of these skills.';
    return null;
  }

  function checkPayment(game, side, plan, payment) {
    const costs = planCosts(game, side, plan);
    const random = costs.filter(cost => cost === 'random').length;
    if (!Array.isArray(payment) || payment.length !== random || payment.some(type => !AETHER.includes(type))) return false;
    return affordable(game.aether[side], [...costs.filter(cost => cost !== 'random'), ...payment]);
  }

  function castDamagePenalty(game, source, skill, events) {
    const cast = game.resolvingSkill;
    if (cast?.user !== source || cast.skillId !== skill.id) return skill.damagePenalty;
    if (cast.damagePenalty !== undefined) return cast.damagePenalty;
    const penalty = statusesOf(game, source, 'nextDamageDown')[0];
    cast.damagePenalty = penalty ? { remaining: penalty.amount } : null;
    if (penalty) {
      penalty.until = game.turn;
      events.push({ type: 'cancel', target: ref(source), skill: penalty.skill, kind: penalty.kind, why: 'used up' });
    }
    return cast.damagePenalty;
  }

  function harmfulDamageCast(game, source, skill) {
    if (skill.harmfulDamageCast != null) return skill.harmfulDamageCast;
    const cast = game.resolvingSkill;
    if (cast?.user === source && cast.skillId === skill.id && cast.harmful) return game.cast;
  }

  function addStatus(game, source, target, effect, skill, events, extra = {}) {
    if ((source.duel || target.duel) && effect.type !== 'pain') return;
    if (['invulnerable', 'stealth'].includes(effect.type) && has(game, target, 'noInvulnerability')) {
      events.push({ type: 'ignored', target: ref(target), skill: skill.name });
      return;
    }
    if (source.side !== target.side && (effect.type === 'stun' || effect.type === 'sleep') &&
        tagged(skill, 'Magical') && modeStacks(game, target, 'arcane-carapace')) {
      events.push({ type: 'ignored', target: ref(target), skill: skill.name });
      game.log.push(`${target.fighter.name}'s Arcane Carapace blocks ${skill.name}'s stun.`);
      return;
    }
    const status = {
      kind: effect.type, amount: effect.amount || 0, left: effect.amount || 0, mode: effect.mode, label: effect.label,
      bonus: effect.bonus || 0, combo: effect.combo || 0, piercing: Boolean(effect.piercing), notAffliction: Boolean(effect.notAffliction), luckOnEnd: effect.luckOnEnd || 0,
      // `lingers` keeps a "for 1 turn" effect on the user through their next turn, so they can use it.
      until: game.turn + 2 * Math.max(1, effect.turns || 1) + (effect.lingers ? 1 : 0), only: effect.only, casterSide: source.side, casterSlot: source.slot, skillId: skill.id,
      skill: skill.name, icon: skill.icon, source: source.fighter.name, harmful: HARMFUL.has(effect.type) || (effect.type === 'ignore' && effect.what === 'helpful'), at: game.turn,
      // The skill's classes travel with the effect: its action type decides when it pauses or ends, its tags what can stop it.
      classes: classesOf(skill), action: actionOf(skill), castHarmful: isHarmful(skill), cast: game.cast || 0,
      soulbound: tagged(skill, 'Soulbound'), bypassing: bypassing(skill), unignorable: tagged(skill, 'True'), invisible: tagged(skill, 'Invisible'),
      against: effect.against, what: effect.what, stunTurns: effect.stun || 0,
      // Evasion Guard: a counter whose skill "will miss" (it does nothing, as any counter), and who to play the guard on.
      ...(effect.miss ? { miss: true } : {}),
      // Reflect (Red Wizard): a counter that stops every enemy who uses a new skill on them while it lasts (`every`), and
      // makes the user's `discount` skill cheaper for each one it counters.
      ...(effect.every ? { every: true } : {}), ...(effect.discount ? { discount: effect.discount } : {}),
      ...(effect.lightSwordDamage ? { lightSwordDamage: effect.lightSwordDamage } : {}),
      // Marilith's Coil: Cleanse and Regen can't take it off.
      ...(skill.uncleansable ? { uncleansable: true } : {}),
      ...extra,
    };
    // Hits scheduled by the same cast share its remaining damage penalty, even across turns.
    if (DELAYED_DAMAGE.has(status.kind)) {
      const penalty = castDamagePenalty(game, source, skill, events);
      if (penalty) status.damagePenalty = penalty;
      const cast = harmfulDamageCast(game, source, skill);
      if (cast != null) status.harmfulDamageCast = cast;
    }
    // `refresh` (the Black Wizard's skills): using it again on someone replaces its effect there instead of adding a second.
    if (skill.refresh || effect.refresh) {
      for (const old of live(game, target, status.kind)) {
        if (old.skillId === skill.id && old.casterSide === source.side && old.casterSlot === source.slot &&
          (effect.type !== 'ignore' || old.what === effect.what)) old.until = game.turn;
      }
    }
    if (effect.permanent) {
      status.permanent = true;
      status.until = Number.MAX_SAFE_INTEGER;
    }
    if (effect.permanent && status.harmful) {
      const stacked = live(game, target, status.kind).find(existing => existing.permanent &&
        existing.casterSide === status.casterSide && existing.casterSlot === status.casterSlot);
      if (stacked) stacked.amount += status.amount;
      else target.statuses.push(status);
    } else target.statuses.push(status);
    events.push({ type: 'status', target: ref(target), kind: status.kind, harmful: status.harmful, skill: skill.name,
      ...(status.kind === 'healBlock' || status.kind === 'blind' || status.kind === 'timedHit' ? { actor: ref(source) } : {}),
      ...(status.invisible ? { invisible: true, caster: ref(source) } : {}) });
    return status;
  }

  /**
   * Temper: each hit by its holder spends one stack and gets that stack's extra damage (kito, Dec 28: "If the skill
   * hits more than once each hit will use a stack"). A non-affliction hit spends the oldest stack; an affliction hit
   * spends only a stack from an improved Temper, which boosts every damage type. The effect ends with its last stack.
   */
  const temperCharges = status => (status.charges || Array.from({ length: status.stacks || 1 }, () => status.amount / (status.stacks || 1)))
    .map(charge => (typeof charge === 'number' ? { amount: charge, all: false } : charge));
  function spendTemper(game, status, events, unit, affliction) {
    if (!status || status.until <= game.turn) return 0;
    const charges = temperCharges(status);
    const index = affliction ? charges.findIndex(charge => charge.all) : 0;
    if (index < 0 || !charges.length) return 0;
    const [spent] = charges.splice(index, 1);
    status.charges = charges;
    status.stacks = charges.length;
    status.amount = charges.reduce((sum, charge) => sum + charge.amount, 0);
    if (!charges.length) {
      status.until = game.turn;
      events.push({ type: 'used', target: ref(unit), kind: 'temper', skill: status.skill });
    }
    return spent.amount;
  }

  function addCombo(source, amount, events) {
    const max = source.fighter.passive?.comboMax;
    if (!max || !source.alive || !amount) return;
    const before = source.combo;
    source.combo = Math.min(max, source.combo + amount);
    if (source.combo !== before) events.push({ type: 'combo', target: ref(source), combo: source.combo });
  }

  function addLuck(source, amount, events) {
    const max = source.fighter.passive?.luckMax;
    if (!max || !source.alive || !amount) return;
    const before = source.luck;
    source.luck = Math.max(0, Math.min(max, source.luck + amount));
    if (source.luck !== before) events.push({ type: 'luck', target: ref(source), luck: source.luck });
  }

  // An item's effect is listed under the item's own name and picture (Knife Sharpener, Iron Ring).
  const itemSource = (skill, id, name) => ({ ...skill, name, icon: (skill.items || []).find(item => item.id === id)?.icon || skill.icon });
  /** Pickpocket: `count` different items at random, each helping the Thief (the Mana Potion takes from the target's team). */
  function steal(game, source, target, count, skill, events) {
    const left = [...ITEMS];
    const items = [];
    for (let i = 0; i < count && left.length; i++) items.push(left.splice(Math.floor(game.random() * left.length) % left.length, 1)[0]);
    events.push({ type: 'steal', actor: ref(source), target: ref(target), items });
    game.log.push(`${source.fighter.name} steals ${items.map(item => ITEM_NAMES[item]).join(' and ')} from ${target.fighter.name}.`);
    for (const item of items) {
      if (item === 'health') {
        const healed = restoreHealth(game, source, 15);
        events.push({ type: 'heal', target: ref(source), amount: healed, hp: source.hp, skill: 'Health Potion' });
      } else if (item === 'mana') {
        const pool = game.aether[target.side];
        // Any color they have (kito, Dec 28; it used to be only Red or White).
        const has = AETHER.filter(type => pool[type] > 0);
        if (has.length) {
          const type = pickOne(game, has);
          pool[type] -= 1;
          game.aether[source.side][type] += 1;
          events.push({ type: 'drain', actor: ref(source), target: ref(target), from: target.side, to: source.side, aether: type, skill: skill.name, item: 'mana' });
          game.log.push(`${source.fighter.name}'s Mana Potion steals 1 ${AETHER_WORDS[type]} Aether from ${target.fighter.name}'s team.`);
        }
      } else if (item === 'knife') {
        addStatus(game, source, source, { type: 'boost', amount: 5, turns: 3 }, itemSource(skill, 'knife', 'Knife Sharpener'), events, { harmful: false });
      } else if (item === 'ring') {
        // Permanent: lasts until it is broken (kito, Dec 28).
        addStatus(game, source, source, { type: 'defense', amount: 15, permanent: true }, itemSource(skill, 'ring', 'Iron Ring'), events, { harmful: false });
      } else if (item === 'coin') {
        addLuck(source, 1, events);
      }
    }
    return items;
  }
  const ITEM_NAMES = { health: 'a Health Potion', mana: 'a Mana Potion', knife: 'a Knife Sharpener', ring: 'an Iron Ring', coin: 'a Lucky Coin' };

  function turnHit(game, source, target) {
    if (!source.fighter.passive?.windCrystal || source.side === target.side) return null;
    if (source.hitTurn !== game.turn) {
      source.hitTurn = game.turn;
      source.turnHits = {};
    }
    return source.turnHits[target.slot] ||= { hits: 0, damage: 0 };
  }

  const fromStatusOf = status => ({ name: status.skill, id: status.skillId, icon: status.icon, classes: status.classes,
    damagePenalty: status.damagePenalty, harmfulDamageCast: status.harmfulDamageCast });
  // Damage boosts also apply to the damage a counter or Retaliatory Strikes deals back.
  const boostOf = (game, unit) => (unit ? statusesOf(game, unit, 'boost').reduce((sum, status) => sum + status.amount, 0) : 0);
  /** Their effects of this kind from this caster (the Black Wizard's Fractured and Electrified only count for his own skills). */
  const fromCaster = (game, unit, kind, caster) => statusesOf(game, unit, kind)
    .filter(status => status.casterSide === caster.side && status.casterSlot === caster.slot);
  /**
   * Black Wizard (kito, Dec 29). `vsKind` and `vsAmount` on a damage or afflict effect: that much more damage to a target
   * carrying an effect of that kind from the same user (ZAP! on Fractured enemies, BANE on Electrified ones).
   */
  const vsBonus = (game, source, target, holder) => (holder?.vsKind && holder.vsAmount && fromCaster(game, target, holder.vsKind, source).length
    ? holder.vsAmount : 0);
  function hurt(game, source, target, amount, skill, events, { piercing = false, affliction = false, fromSkill = false, direct = false, noWrath = false, noRotting = false, linked = false, stacks = 0, noResonance = false, notAffliction = false, executeAt, duelHit = false, reflectedDamage = false } = {}) {
    if ((source.duel || target.duel) && !duelHit) return 0;
    if (source.side !== target.side && outsideGarlandTarget(game, source, target, skill)) return 0;
    if (!target.alive || skill.slowHits?.has(target)) return 0;
    // Guardian Spirit just saved them from this skill: the rest of it deals them nothing.
    if (game.casting && target.savedCast === game.cast && source.side !== target.side) return 0;
    skill.slowHits?.add(target);
    // A skill of the Affliction class deals affliction damage with every hit, unless a hit says it's piercing instead
    // (`notAffliction`: Dualcast's main hit, kito Dec 30 "Piercing").
    if (classesOf(skill).includes('Affliction') && !notAffliction) affliction = true;
    // A character who ignores damage takes none from the other team, unless the skill is True.
    if (source.side !== target.side && !tagged(skill, 'True') && !skill.unignorable &&
        (ignores(game, target, 'damage') || (affliction && ignores(game, target, 'afflict')))) {
      events.push({ type: 'ignored', target: ref(target), skill: skill.name });
      return 0;
    }
    const vulnerable = noRotting ? 0 : statusesOf(game, target, 'vulnerable')
      .filter(status => status.casterSide === source.side && status.casterSlot === source.slot)
      .reduce((sum, status) => sum + status.amount, 0);
    // Waterga's soak: more damage from skills of the classes it names (Magical), whoever uses them.
    const soak = affliction ? 0 : statusesOf(game, target, 'soak')
      .filter(status => matches(status.against, classesOf(skill)))
      .reduce((sum, status) => sum + status.amount, 0);
    const damageDown = statusesOf(game, source, 'damageDown')
      .filter(status => status.allDamage ? source.side !== target.side : !affliction)
      .reduce((sum, status) => sum + status.amount, 0);
    const hits = turnHit(game, source, target);
    const repeat = hits?.hits ? skill.repeatHitBonus || 0 : 0;
    // Wrath of a Snake: every sword stack adds to every hit its owner deals.
    // `noWrath` (Flame Sword's burn, kito Dec 28): that damage gets nothing from the stacks.
    const wrath = amount > 0 && !noWrath && source.fighter.passive?.wrath ? (source.wrath || 0) * source.fighter.passive.wrath : 0;
    const rage = amount > 0 && target.side !== source.side && modeStacks(game, source, 'berserker-rage') ? 5 : 0;
    let damage = Math.max(0, amount + wrath + vulnerable + soak + repeat + rage - damageDown);
    // Sleep: the next skill that damages them hits harder, and any damage wakes them.
    const sleep = statusesOf(game, target, 'sleep')[0];
    if (sleep && fromSkill) damage += sleep.bonus;
    if (skill.slowHits) damage = Math.round(damage / 2);
    if (sleep && damage > 0) {
      target.statuses.filter(status => status.kind === 'sleep').forEach(status => { status.until = game.turn; });
      events.push({ type: 'wake', target: ref(target) });
    }
    if (damage > 0 && !affliction && source.side !== target.side) {
      const cast = harmfulDamageCast(game, source, skill);
      const stack = cast == null ? null : statusesOf(game, source, 'nextStrikeDown').find(status => status.cast < cast);
      if (stack) {
        damage = Math.max(0, damage - stack.amount);
        stack.until = game.turn;
        events.push({ type: 'cancel', target: ref(source), skill: stack.skill, kind: stack.kind, why: 'used up' });
      }
    }
    // Older battles keep the original Voltaic penalty, shared across the hits of one cast.
    if (damage > 0 && source.side !== target.side) {
      const penalty = skill.damagePenalty || ((fromSkill || direct) && castDamagePenalty(game, source, skill, events));
      if (penalty?.remaining) {
        const prevented = Math.min(damage, penalty.remaining);
        damage -= prevented;
        penalty.remaining -= prevented;
      }
    }
    damage = protera(game, source, target, damage, events);
    // Gaze's expose: their damage reduction doesn't work.
    if (!affliction && !direct && !has(game, target, 'expose')) {
      const reductions = statusesOf(game, target, 'reduce')
        .filter(status => (!piercing || status.unpierceable) && matches(status.against, classesOf(skill)));
      const swordReduction = living(game, target.side).reduce((sum, ally) => {
        const swords = ally.fighter.passive?.swordsOfLight;
        return !swords || (piercing && swords.pierceable) ? sum : sum + (ally.lightSwords || 0) * swords.reduction;
      }, 0);
      const chained = !piercing && garlandOutgoingChain(game, target);
      const chaos = !piercing && !ignoresHelp(game, target) ? (target.chaos || 0) * (target.fighter.passive?.chaos?.reduction || 0) : 0;
      const chainReduction = chained && !ignoresHelp(game, target) ? garlandChain(game, target, chained).amount : 0;
      const flat = reductions.reduce((sum, status) => sum + status.amount, swordReduction + chaos + chainReduction);
      const proportion = reductions.reduce((left, status) => left * (1 - (status.percent || 0) / 100), 1);
      damage = Math.max(0, damage - flat);
      if (proportion < 1) damage = Math.round(damage * proportion);
    }
    let absorbed = 0;
    if (!affliction && !direct) {
      for (const shield of statusesOf(game, target, 'defense')) {
        const take = Math.min(shield.left, damage);
        shield.left -= take;
        damage -= take;
        absorbed += take;
        if (shield.left <= 0) shield.until = game.turn;
      }
    }
    damage = deferPain(game, source, target, damage, events);
    const before = target.hp;
    takeHealth(game, target, damage);
    if (hits && (absorbed || before > target.hp)) {
      hits.hits += 1;
      hits.damage += before - target.hp;
    }
    events.push({ type: 'damage', target: ref(target), amount: before - target.hp, hp: target.hp, absorbed, affliction, skill: skill.name,
      ...(linked ? { linked: true } : {}) });
    game.log.push(`${source.fighter.name}'s ${skill.name} deals ${before - target.hp} damage to ${target.fighter.name}.`);
    // Wrath of a Snake: a sword stack for each enemy skill that damages her as it's used (once per skill, however many
    // hits it has; damage over time from earlier turns doesn't add stacks).
    const wrathMax = target.fighter.passive?.wrathMax;
    if (wrathMax && game.casting && target.hp > 0 && target.hp < before && source.side !== target.side &&
        target.wrathCast !== game.cast && (target.wrath || 0) < wrathMax) {
      target.wrathCast = game.cast;
      target.wrath = (target.wrath || 0) + 1;
      events.push({ type: 'wrath', target: ref(target), wrath: target.wrath, max: wrathMax });
      game.log.push(`${target.fighter.name}'s ${target.fighter.passive.name}: ${target.wrath} sword stack${target.wrath === 1 ? '' : 's'}.`);
    }
    const rotting = source.fighter.passive?.rottingEarth;
    if (target.hp > 0 && target.hp < before && source.side !== target.side && rotting && !noRotting &&
        !ignores(game, target, 'healBlock')) {
      const current = live(game, target, 'healBlock').find(status => status.casterSide === source.side && status.casterSlot === source.slot);
      if (current) current.until = game.turn + 2;
      else addStatus(game, source, target, { type: 'healBlock', turns: 1 }, source.fighter.passive, events);
    }
    const dealt = before - target.hp;
    const awakening = dealt > 0 && source.side !== target.side && !reflectedDamage && awakeningOf(game, target);
    if (dealt > 0 && source.side !== target.side) chargeLimit(target, events);
    const executed = dealt > 0 && source.side !== target.side && executeAt != null && target.hp <= executeAt;
    if (executed || target.hp <= 0) defeat(game, source, target, skill, events, executed);
    if (dealt > 0 && target.alive) linkedPoison(game, source, target, skill, events);
    // Arcane Resonance (Red Wizard): every time he deals damage to an enemy, they gain a stack (`stacks` more from Dualcast).
    if (!noResonance && source.side !== target.side && target.alive && (dealt > 0 || absorbed > 0)) resonate(game, source, target, 1 + stacks, events);
    if (awakening && source.alive) {
      const reflected = Math.round(dealt * awakening.reflectPercent / 100);
      const retaliation = fromStatusOf(awakening);
      if (reflected && !invulnerable(game, source, retaliation)) {
        hurt(game, target, source, reflected, retaliation, events, { reflectedDamage: true, noWrath: true });
      }
    }
    return dealt;
  }

  function takeHealth(game, target, damage) {
    const floor = statusesOf(game, target, 'endure').length ? 1 : 0;
    target.hp = Math.max(floor, target.hp - damage);
  }

  function loseHealth(game, source, target, damage, skill, events) {
    const before = target.hp;
    takeHealth(game, target, deferPain(game, source, target, damage, events));
    events.push({ type: 'damage', target: ref(target), amount: before - target.hp, hp: target.hp, skill: skill.name });
    if (!target.hp) defeat(game, source, target, skill, events);
  }

  // Ignore Pain splits the final damage after mitigation. Save one stack per hit
  // and distribute any rounding remainder to the earliest shares.
  function deferPain(game, source, target, damage, events) {
    const passive = target.fighter.passive;
    if (!passive?.ignorePain || damage <= 1) return damage;
    const parts = modeStacks(game, target, 'berserker-rage') ? 3 : 2;
    const now = Math.ceil(damage / parts);
    const remaining = damage - now;
    addStatus(game, target, target, { type: 'pain', amount: remaining, turns: parts }, passive, events,
      { label: 'Pain', uncleansable: true, unignorable: true, shares: parts - 1, attacker: ref(source) });
    return now;
  }

  function settlePain(game, side, events) {
    for (const unit of living(game, side)) {
      for (const stack of live(game, unit, 'pain')) {
        if (stack.at === game.turn) continue;
        if (unit.duel) { stack.until += 2; continue; }
        const before = unit.hp;
        const due = Math.ceil(stack.amount / stack.shares);
        stack.amount -= due;
        stack.shares--;
        if (!stack.amount) stack.until = game.turn;
        takeHealth(game, unit, due);
        events.push({ type: 'damage', target: ref(unit), amount: before - unit.hp, hp: unit.hp, skill: stack.skill });
        if (!unit.hp) { defeat(game, unitAt(game, stack.attacker) || unit, unit, fromStatusOf(stack), events); break; }
      }
    }
    checkWinner(game);
  }

  const awakeningOf = (game, unit) => statusesOf(game, unit, 'mode').find(status => status.awakeningBreath);
  function awakeningDefense(game, unit, status, events) {
    if (!status?.defense || ignoresHelp(game, unit)) return;
    addStatus(game, unit, unit, { type: 'defense', amount: status.defense, turns: 1 }, fromStatusOf(status), events);
    events.push({ type: 'defenseUp', target: ref(unit), amount: status.defense, skill: status.skill });
  }

  /**
   * Red Wizard's Arcane Resonance (kito's sheet, Dec 30): "Whenever Red Wizard deals damage to an enemy, they permanently
   * gain 1 stack of Arcane Resonance. When an enemy reaches 3 stacks, all 3 stacks are removed and they receive 15
   * affliction damage that cannot be ignored." The stacks are an effect on the enemy that Cleanse can't take off; the
   * blast is True (unignorable) and adds no stack of its own.
   */
  function resonate(game, source, target, count, events) {
    const passive = source.fighter.passive;
    const res = passive?.resonance;
    if (!res || !target.alive || count <= 0) return;
    const from = { ...passive, classes: ['Affliction', 'Instant', 'True'], unignorable: true };
    let status = live(game, target, 'resonance').find(held => held.casterSide === source.side && held.casterSlot === source.slot);
    if (!status) {
      status = addStatus(game, source, target, { type: 'resonance' }, from, events, { harmful: true, uncleansable: true, unignorable: true,
        stacks: 0, max: res.stacks, until: Number.MAX_SAFE_INTEGER, permanent: true });
    }
    status.stacks += count;
    events.push({ type: 'resonance', actor: ref(source), target: ref(target), stacks: Math.min(status.stacks, res.stacks), max: res.stacks, skillId: passive.id });
    while (status.stacks >= res.stacks && target.alive) {
      status.stacks -= res.stacks;
      events.push({ type: 'resonanceBurst', actor: ref(source), target: ref(target), stacks: status.stacks, max: res.stacks, skillId: passive.id });
      game.log.push(`${source.fighter.name}'s ${passive.name} bursts on ${target.fighter.name}.`);
      hurt(game, source, target, res.amount, from, events, { affliction: true, noResonance: true });
    }
    if (status.stacks <= 0) status.until = game.turn;
  }
  /** Red Wizard: whether the user used that skill on their last turn (Powerful Fire after Thunder Bolt and back). */
  const usedLastTurn = (game, unit, id) => unit.usedAt?.[id] === game.turn - 2;
  const gatlingRounds = (game, unit, skill) => unit.consecutivePairs && usedLastTurn(game, unit, skill.id) ? unit.consecutivePairs + 1 : 1;

  /**
   * Protera (kito's sheet, Dec 30): "The next 3 enemy damaging skills that deal damage to White Wizard or one selected ally
   * will have their damage capped to 25". Each new enemy skill that deals them damage as it is used spends one charge,
   * and all its damage to them that cast (every hit, affliction damage included) comes to 25 at most, before damage
   * reduction and destructible defense. Damage from effects already on them, acting as their user ends a turn, is not a
   * new skill: it neither spends a charge nor is capped. The effect ends with its last charge.
   */
  function protera(game, source, target, damage, events) {
    if (damage <= 0 || source.side === target.side || !game.casting || active(game) !== source.side) return damage;
    const cap = statusesOf(game, target, 'cap').find(status => status.capCast === game.cast || status.uses > 0);
    if (!cap) return damage;
    if (cap.capCast !== game.cast) {
      cap.capCast = game.cast;
      cap.capTaken = 0;
      cap.uses -= 1;
      events.push({ type: 'capped', target: ref(target), skill: cap.skill, uses: cap.uses, limit: cap.amount });
      game.log.push(`${cap.skill} caps this skill's damage to ${target.fighter.name} at ${cap.amount} (${cap.uses} left).`);
    }
    const allowed = Math.max(0, cap.amount - cap.capTaken);
    const capped = Math.min(damage, allowed);
    cap.capTaken += capped;
    return capped;
  }
  /** Protera's charges are spent: once the skill that used the last one is done, the effect ends. */
  function endSpentCaps(game, events) {
    for (const team of game.teams) for (const unit of team) {
      for (const status of live(game, unit, 'cap')) {
        if (status.uses > 0) continue;
        status.until = game.turn;
        events.push({ type: 'cancel', target: ref(unit), skill: status.skill, kind: 'cap', why: 'used up' });
      }
    }
  }

  /**
   * Guardian Spirit (kito's sheet, Dec 30): "if they die their health will instead be set to 30HP, they are made
   * Invulnerable for 1 turn, and this effect will end". Whatever would take them down (damage, an affliction, Reaper's
   * execution), the angel catches them: they stay up at 30 health and are invulnerable through the enemy team's next
   * turn. The rest of the skill that would have killed them does nothing more to them.
   */
  function guardianSave(game, target, events) {
    const guard = statusesOf(game, target, 'guardian')[0];
    if (!guard) return false;
    guard.until = game.turn;
    target.hp = Math.min(maxHealth(target), guard.revive || 30);
    target.savedCast = game.casting ? game.cast : null;
    const keeper = game.teams[guard.casterSide]?.[guard.casterSlot] || target;
    // Seen by everyone once it saves them (the skill itself is Invisible): the invulnerability isn't hidden.
    const from = { name: guard.skill, id: guard.skillId, icon: guard.icon, classes: ['Tactical', 'Instant'] };
    // The save shows first (they fall, then the angel revives them), then their invulnerability.
    events.push({ type: 'guardian', target: ref(target), actor: ref(keeper), hp: target.hp, skill: guard.skill, skillId: guard.skillId });
    addStatus(game, keeper, target, { type: 'invulnerable', turns: 1 }, from, events,
      { until: game.turn + (active(game) === target.side ? 2 : 3) });
    game.log.push(`${guard.skill}: the guardian angel saves ${target.fighter.name} at ${target.hp} health.`);
    return true;
  }

  function defeat(game, source, target, skill, events, executed = false) {
    if (guardianSave(game, target, events)) return false;
    target.hp = 0;
    if (executed) {
      target.executed = true;
      events.push({ type: 'executed', target: ref(target), skill: skill.name });
    }
    target.alive = false;
    target.statuses = target.statuses.filter(status => status.permanent && status.harmful);
    target.combo = 0;
    target.wrath = 0;
    events.push({ type: 'death', target: ref(target), killer: ref(source), killerId: source.id, skillId: skill.id, ...(executed ? { executed: true } : {}) });
    game.log.push(`${target.fighter.name} is defeated.`);
    // Soulbound effects end when their user dies, and so do Ongoing, Control and Channeled ones (Instant ones carry on).
    for (const team of game.teams) for (const unit of team) {
      for (const status of live(game, unit)) {
        if (status.casterSide !== target.side || status.casterSlot !== target.slot) continue;
        if (!status.soulbound && (!status.action || status.action === 'Instant')) continue;
        status.until = game.turn;
        events.push({ type: 'cancel', target: ref(unit), skill: status.skill, kind: status.kind, why: 'dead' });
      }
    }
  }

  /**
   * Tiamat's Poison Gas (kito, Dec 29): "Whenever an affected enemy takes damage from another of Tiamat's skills, they
   * take 5 additional affliction damage. This additional damage can trigger up to 3 times per enemy each turn. Wind
   * Crystal can trigger this effect". An affliction with `extraOnHit` adds that much affliction damage, from itself,
   * each time one of its user's other skills (or their passive) takes health from the enemy it's on, up to
   * `extraOnHitMax` times on that enemy each turn. Its own hits, and the extra damage itself, don't trigger it.
   */
  function linkedPoison(game, source, target, skill, events) {
    if (source.side === target.side) return;
    for (const status of live(game, target, 'afflict')) {
      if (!status.extraOnHit || status.skillId === skill.id || !target.alive) continue;
      if (status.casterSide !== source.side || status.casterSlot !== source.slot) continue;
      if (status.extraTurn !== game.turn) {
        status.extraTurn = game.turn;
        status.extraCount = 0;
      }
      if (status.extraCount >= (status.extraOnHitMax || 1)) continue;
      status.extraCount += 1;
      hurt(game, source, target, status.extraOnHit, fromStatusOf(status), events, { affliction: true, linked: true });
    }
  }

  function lowerDamage(game, source, target, amount, skill, events, allDamage = false) {
    if (!target.alive || ignores(game, target, 'damageDown')) return;
    const active = live(game, target, 'damageDown').find(status =>
      !status.permanent && status.skillId === skill.id && status.casterSide === source.side && status.casterSlot === source.slot);
    if (active) active.until = game.turn + 2;
    else addStatus(game, source, target, { type: 'damageDown', amount, turns: 1 }, skill, events, { allDamage });
  }

  /**
   * Kraken's blind (kito, Dec 28). A blinded character's next harmful skill misses: it does nothing at all. Ink Supremacy
   * and Ink Defense blind only their next Physical skill (`against: ['Physical']`); Tentacle Counter's blind works on a
   * harmful skill of any class. A character has one blind at most: blinding them again doesn't stack, but a blind on
   * every class replaces one on Physical skills only. It lasts until it makes them miss.
   */
  // A blind with `turns` (Ink Supremacy's, kito Dec 29: "only last 2 turns and if they get it again to refresh the duration")
  // runs out after that many turns, or sooner if they miss. Without `turns` it lasts until they miss.
  // Metsubushi's blind (kito, Dec 29: "fully Blinded ... (all skills)", then "last 3 turns or until they use a new skill", "Actually make it 2 turns") is
  // `full`: a harmful skill they use misses, of any class, and the blind ends once they use any new skill (see execute).
  // It takes the place of a blind that's already there.
  function blind(game, source, target, against, skill, events, turns, full = false) {
    if (!target.alive || target.side === source.side) return;
    const until = turns ? game.turn + 2 * turns : Number.MAX_SAFE_INTEGER;
    const held = live(game, target, 'blind')[0];
    if (held && full) {
      Object.assign(held, { against: undefined, full: true, until: Math.max(until, held.full ? held.until : 0), untilUsed: false,
        skill: skill.name, skillId: skill.id, icon: skill.icon, source: source.fighter.name, casterSide: source.side, casterSlot: source.slot });
      events.push({ type: 'status', target: ref(target), kind: 'blind', harmful: true, skill: skill.name, actor: ref(source) });
      game.log.push(`${source.fighter.name}'s ${skill.name} blinds ${target.fighter.name}.`);
      return;
    }
    if (held?.full) return; // a full blind already makes every harmful skill of theirs miss
    if (held) {
      if (!against?.length && held.against?.length) {
        Object.assign(held, { against: undefined, until, skill: skill.name, skillId: skill.id, icon: skill.icon, source: source.fighter.name,
          casterSide: source.side, casterSlot: source.slot });
        events.push({ type: 'status', target: ref(target), kind: 'blind', harmful: true, skill: skill.name });
      } else if (!against?.length === !held.against?.length && until > held.until) {
        // The same blind again refreshes how long it lasts (it never stacks).
        held.until = until;
        events.push({ type: 'status', target: ref(target), kind: 'blind', harmful: true, skill: skill.name });
      }
      return;
    }
    addStatus(game, source, target, { type: 'blind', against }, { ...skill, classes: ['Instant'] }, events,
      { until, untilUsed: !full, harmful: true, ...(full ? { full: true } : {}) });
    game.log.push(`${source.fighter.name}'s ${skill.name} blinds ${target.fighter.name}.`);
  }

  /**
   * Ink Defense: harmful skills the other team uses on the redirecting character's team land on that character instead
   * (each character on that team is hit once at most, so a skill on the whole team hits the redirecting character once).
   * A character who can't be targeted by the skill (invulnerable to it) doesn't pull it.
   */
  function redirected(game, unit, list, skill) {
    if (!isHarmful(skill) || game.resolvingSkill?.forcedTarget || garlandForcedTarget(game, unit)) return list;
    const out = [];
    for (const target of list) {
      let to = target;
      if (target.side !== unit.side) {
        const puller = living(game, target.side).find(ally => has(game, ally, 'redirect') && reachable(game, ally, skill));
        if (puller) to = puller;
      }
      if (!out.includes(to)) out.push(to);
    }
    return out;
  }

  function windCrystal(game, source, events) {
    const passive = source.fighter.passive;
    if (!source.alive || !passive?.windCrystal) return;
    const enemies = living(game, other(source.side)).filter(target => !invulnerable(game, target, passive));
    if (!enemies.length) return;
    const target = pickOne(game, enemies);
    const alreadyDamaged = turnHit(game, source, target).damage > 0;
    events.push({ type: 'passivePulse', actor: ref(source), target: ref(target), skillId: passive.id });
    hurt(game, source, target, passive.windCrystal, passive, events, { piercing: true, fromSkill: true });
    if (alreadyDamaged) lowerDamage(game, source, target, 5, passive, events, true);
  }

  /** Sixfold Instinct and Carapace run after a cast or when the turn is handed over. Their damage never casts a skill. */
  function hydraStrike(game, hydra, head, target, events) {
    const round = Math.floor(game.turn / 2);
    if (hydra.headRounds?.[head] === round) return;
    hydra.headRounds = { ...hydra.headRounds, [head]: round };
    if (!target?.alive || game.winner !== null || stunnedFor(game, hydra, true) || stunnedClass(game, hydra, ['Physical'])) return;

    const empowered = head === 'Predatory' && modeStacks(game, hydra, 'tempest-breath');
    const voltaic = head === 'Reactive' && modeStacks(game, hydra, 'voltaic-fangs');
    const venomous = head === 'Dominant' && modeStacks(game, hydra, 'venomous-breath');
    const carapace = head === 'Carapace';
    const passive = hydra.fighter.passive;
    const skill = { ...passive, name: carapace ? 'Arcane Carapace' : `${head} Heads`, classes: ['Physical', 'Instant'] };
    if (!reachable(game, target, skill)) return;

    // A battle keeps its original roster, so saved replays can still resolve the old versions.
    const revised = passive.revisedBreaths;
    const splash = (revised ? voltaic : empowered)
      ? living(game, target.side).filter(enemy => (revised || enemy !== target) && reachable(game, enemy, skill)) : [];
    const pair = head === 'Predatory' ? 'wind' : head === 'Reactive' ? 'volt' : 'venom';
    const anim = carapace ? 'carapace' : `${pair}-${empowered || voltaic || venomous ? 'cast' : 'bite'}`;
    const projectile = empowered ? 'tornado' : voltaic ? `bolt-${round % 8 + 1}`
      : venomous ? 'venom-fangs' : carapace ? 'bolt-8' : undefined;
    const newSheets = Boolean(hydra.fighter.sprite?.frames[anim]);
    events.push({ type: 'passivePulse', actor: ref(hydra), target: ref(target), targets: [...new Set([target, ...splash])].map(ref),
      skillId: passive.id, name: skill.name,
      ...(newSheets ? { anim, projectile, ...(projectile ? {} : { fx: { delivery: 'melee' } }) } : {
        anim: carapace ? 'barrier' : empowered || venomous ? 'cast' : 'bite',
        overlay: empowered ? 'wind' : voltaic ? 'lightning' : venomous ? 'poison' : undefined,
      }) });
    let damage = carapace ? 10 : 5 + (empowered || voltaic ? 10 : venomous ? 5 : 0);
    if (revised && empowered) {
      const missing = maxHealth(target) - target.hp;
      const bonusPercent = target.hp <= 40 ? missing : Math.floor(missing / 2);
      damage = Math.round(damage * (100 + bonusPercent) / 100);
    }
    hurt(game, hydra, target, damage, skill, events,
      { piercing: Boolean(empowered || carapace), affliction: Boolean(revised && venomous) });
    for (const enemy of splash) {
      hurt(game, hydra, enemy, 5, skill, events, { piercing: true });
      if (revised && voltaic) apply(game, hydra, enemy, { type: 'freeze', turns: 1 },
        { ...skill, name: 'Voltaic Fangs' }, events, {});
    }
    if (target.alive && voltaic) {
      const kind = revised ? 'nextStrikeDown' : 'nextDamageDown';
      if (!ignores(game, target, kind)) {
        addStatus(game, hydra, target, { type: kind, amount: 10, turns: 2, label: 'Voltaic Fangs' },
          { ...skill, name: 'Voltaic Fangs', refresh: !revised }, events,
          revised ? { until: Number.MAX_SAFE_INTEGER, untilUsed: true } : {});
      }
    }
    if (target.alive && venomous) {
      const poison = { ...skill, name: 'Venomous Breath', classes: ['Affliction', 'Instant'] };
      if (revised) {
        if (!ignores(game, target, 'afflict')) {
          addStatus(game, hydra, target, { type: 'afflict', turns: 2 }, poison, events, { venomHpPercent: true });
        }
        delayLastSkill(game, target, poison, events);
      } else {
        apply(game, hydra, target, { type: 'afflict', amount: 5, turns: 2, delay: true }, poison, events, {});
        if (!ignores(game, target, 'healDown')) {
          addStatus(game, hydra, target, { type: 'healDown', amount: 50, turns: 2, lingers: true, label: 'Venomous Breath' },
            { ...poison, refresh: true }, events);
        }
      }
    }
    checkWinner(game);
  }

  function hydraAfterCast(game, unit, skill, targets, events) {
    if (!isHarmful(skill) || game.winner !== null) return;
    for (const hydra of living(game, other(unit.side))) {
      if (!hydra.fighter.passive?.sixfold) continue;
      hydraStrike(game, hydra, 'Reactive', unit, events);
      if (tagged(skill, 'Magical') && targets.has(hydra) && modeStacks(game, hydra, 'arcane-carapace')) {
        hydraStrike(game, hydra, 'Carapace', unit, events);
      }
    }
  }

  function hydraEndTurn(game, side, events) {
    for (const owner of [side, other(side)]) {
      for (const hydra of living(game, owner)) {
        if (!hydra.fighter.passive?.sixfold) continue;
        const predatory = owner === side;
        const order = predatory ? 1 : -1;
        const [target] = living(game, other(owner)).sort((a, b) => order * (a.hp - b.hp));
        hydraStrike(game, hydra, predatory ? 'Predatory' : 'Dominant', target, events);
      }
    }
  }

  /**
   * Warmech (kito's sheet, Dec 30). A `timedHit` mark strikes: War Missiles' "15 damage that bypasses invulnerability ...
   * increased by 10 if the enemy is stunned by Nuclear Strike" (`stunBonus`: more if the mark's user has them stunned),
   * Nuclear Strike's "if the enemy is targetable, they take 45 damage and have their physical and tactical skills stunned
   * for 2 turns". A mark that doesn't bypass strikes only an enemy its user can target then; nothing gets through Stealth.
   * The mark ends either way.
   */
  function detonate(game, status, unit, events) {
    status.until = game.turn;
    if (!unit.alive) return;
    const source = game.teams[status.casterSide]?.[status.casterSlot] || unit;
    const skill = { ...fromStatusOf(status), unignorable: status.unignorable, effects: [{ type: 'timedHit' }] };
    if (stealthed(game, unit) || (!status.bypass && invulnerable(game, unit, skill))) {
      events.push({ type: 'cancel', target: ref(unit), skill: status.skill, kind: status.kind, why: 'invulnerable' });
      game.log.push(`${status.skill} can't reach ${unit.fighter.name}.`);
      return;
    }
    const stunnedByUser = fromCaster(game, unit, 'stun', source).length > 0;
    events.push({ type: 'detonate', actor: ref(source), target: ref(unit), skillId: status.skillId, skill: status.skill });
    game.log.push(`${source.fighter.name}'s ${status.skill} strikes ${unit.fighter.name}.`);
    hurt(game, source, unit, status.amount + (stunnedByUser ? status.stunBonus || 0 : 0), skill, events, { fromSkill: true });
    if (status.stunTurns && unit.alive) {
      apply(game, source, unit, { type: 'stun', turns: status.stunTurns, against: status.stunAgainst }, skill, events, { scale: 1, bonus: 0 });
    }
  }

  /** One effect on one target. ctx: { bonus, scale } for this cast (Spellbook, Flurry, Dual Wield). */
  // Ranger (kito): switch to a different random arrow each turn, with Iron in the pool.
  const ammunition = ['iron','fire','ice','lightning','earth','holy','demon'];
  function rollArrow(game, unit) {
    if (unit.fighter.passive?.rotateArrows) unit.arrow = pickOne(game, ammunition.filter(arrow => arrow !== unit.arrow));
  }
  function loadedArrow(skill, arrow) {
    const detail = skill.ammunition?.find(a=>a.key===arrow);
    return { ...skill, description:detail ? detail.description+' '+skill.description : skill.description, icon: 'art/ranger-' + arrow + '-px36.png', anim: arrow, projectile: arrow + '-shot' };
  }
  function fireArrow(game, source, target, skill, events, marked, arrow = source.arrow || 'iron') {
    const e = skill.effects[0];
    if (marked) source.readyAt[source.fighter.skills.findIndex(s => s.id === skill.id)] = game.turn;
    events.push({ type:'channelPulse', actor:ref(source), target:ref(target), skillId:skill.id,
      name:skill.name, anim:arrow, projectile:arrow + '-shot' });
    const hit = (unit, amount, piercing = false) => hurt(game,source,unit,amount,skill,events,{piercing,fromSkill:true});
    const status = (unit,type,extra={}) => {
      if (unit.alive && !ignores(game,unit,type)) addStatus(game,source,unit,{type,turns:e.turns,...extra},skill,events);
    };
    if (arrow === 'earth') for (const shield of live(game,target,'defense')) shield.until = game.turn;
    hit(target,e[arrow],arrow === 'lightning' || arrow === 'demon');
    switch (arrow) {
      case 'fire':
        if (target.alive) apply(game,source,target,{type:'afflict',now:e.burn,amount:e.tick,turns:e.burnTurns+1},
          {...skill,classes:['Physical','Instant']},events,{scale:1,bonus:0});
        break;
      case 'ice': status(target,'iceDelay',{amount:e.delay}); break;
      case 'lightning':
        for (const foe of living(game,target.side)) {
          if (foe !== target && !reachable(game,foe,skill)) continue;
          if (foe !== target) hit(foe,e.splash,true);
          status(foe,'paralyzed');
        }
        break;
      case 'earth': status(target,'stun',{only:'helpful'}); break;
      case 'holy': status(target,'silence'); mend(game,source,source,e.heal,skill,events); break;
      case 'demon':
        status(target,'healBlock');
        loseHealth(game, source, source, e.loss, skill, events);
        break;
    }
    if (!source.fighter.passive?.rotateArrows) source.arrow = pickOne(game,ammunition.filter(a => a !== arrow && (a !== 'iron' || source.fighter.allowIron)));
  }

  // Resolve pending shots after this turn's skills so a new mark can still refresh the cooldown.
  function pendingShots(game,side,events) {
    if (game.winner !== null) return;
    for (const target of living(game,other(side))) {
      for (const aim of statusesOf(game,target,'aimedArrow')) {
        if (aim.at >= game.turn || aim.casterSide !== side) continue;
        aim.until = game.turn;
        const archer = game.teams[side][aim.casterSlot];
        fireArrow(game,archer,target,archer.fighter.skills.find(s=>s.id===aim.skillId),events,false,aim.arrow);
      }
    }
    checkWinner(game);
  }

  function markBoomerang(game,source,target,skill,events) {
    if (!target.alive || ignores(game,target,'boomerangMark')) return;
    markRangerTarget(game,source,target,skill,events,{type:'boomerangMark',turns:skill.effects[0].turns,lingers:true});
  }
  function markRangerTarget(game,source,target,skill,events,effect) {
    if (!target.alive || !addStatus(game,source,target,{...effect,refresh:true},skill,events)) return;
    for (const aim of statusesOf(game,target,'aimedArrow')) {
      if (aim.casterSide !== source.side || (effect.type === 'rangerMark' && aim.casterSlot !== source.slot)) continue;
      aim.until = game.turn;
      const archer = game.teams[aim.casterSide][aim.casterSlot];
      fireArrow(game,archer,target,archer.fighter.skills.find(s=>s.id === aim.skillId),events,true,aim.arrow);
    }
  }
  const isRangerMarked = (game,source,target) =>
    has(game,target,'boomerangMark') || fromCaster(game,target,'rangerMark',source).length > 0;

  function barrageTargets(game,source,list) {
    const marked = list.filter(target=>isRangerMarked(game,source,target));
    return marked.length ? marked : list;
  }
  function barrageHit(game,source,target,skill,events,status) {
    // Ranger (kito): "only increase its own damage by 10 total (20 max)".
    const effect = skill.effects[0];
    const consecutive = status.last === game.turn - 2 && status.slot === target.slot;
    const bonus = consecutive ? Math.min(10, effect.bonus) : 0;
    const damage = Math.min(20, effect.amount + bonus);
    const dealt = hurt(game, source, target, damage, skill, events, { fromSkill: true });
    status.last = dealt > 0 ? game.turn : null;
    status.slot = target.slot;
  }

  const soraMark = (game, source, target, mark) => fromCaster(game, target, 'soraMark', source).find(status => status.mode === mark);

  function garlandHeal(game, unit, amount, skill, events) {
    if (!unit.alive) return;
    const healed = restoreHealth(game, unit, amount);
    if (healed) events.push({ type: 'heal', target: ref(unit), amount: healed, hp: unit.hp, skill: skill.name });
  }

  function bladeHit(game, source, target, amount, effect, skill, events) {
    const healed = effect.heal + (garlandChain(game, source, target) ? effect.chainHeal : 0);
    if (hurt(game, source, target, amount, skill, events, { fromSkill: true })) {
      garlandHeal(game, source, healed, skill, events);
    }
  }

  function apply(game, source, target, effect, skill, events, ctx) {
    if (target.banishedUntil || source.duel || target.duel) return;
    if (target.side !== source.side && harmfulEffect(effect) && outsideGarlandTarget(game, source, target, skill)) return;
    if (effect.garlandChained && !garlandChain(game, source, target)) return;
    if (!target.alive && !(effect.type === 'heal' && effect.revives)) return;
    // Focused Holy: an effect for one side only (see `sided`).
    if (effect.side && effect.side !== (target.side === source.side ? 'ally' : 'enemy')) return;
    // Guardian Spirit just saved them from this skill: nothing more of it lands on them.
    if (game.casting && target.savedCast === game.cast && target.side !== source.side && harmfulEffect(effect)) return;
    // `below`: only on a target at that much health or less (checked as the effect lands, after any hit before it).
    if (effect.below != null && target.hp > effect.below) return;
    // `above`: only on a target with more health than that.
    if (effect.above != null && target.hp <= effect.above) return;
    // Character maker conditions: only while the target has (or hasn't) an effect of a kind, only while the user is at
    // that much health or less, or only some of the time (`chance` out of 100, rolled with the battle's own numbers).
    if (effect.ifHas && !has(game, target, effect.ifHas)) return;
    if (effect.ifNot && has(game, target, effect.ifNot)) return;
    if (effect.soraMark && !soraMark(game, source, target, effect.soraMark)) return;
    if (effect.userBelow != null && source.hp > effect.userBelow) return;
    // Red Wizard (kito's sheet, Dec 30): only if (or unless) the user used that skill on their last turn.
    if (effect.ifUsedLastTurn && !usedLastTurn(game, source, effect.ifUsedLastTurn)) return;
    if (effect.unlessUsedLastTurn && usedLastTurn(game, source, effect.unlessUsedLastTurn)) return;
    if (effect.chance != null && effect.chance < 100 && game.random() * 100 >= effect.chance) {
      events.push({ type: 'missed', target: ref(target), skill: skill.name });
      return;
    }
    const cast = game.resolvingSkill;
    if (cast?.user === source && cast.skillId === skill.id && HARMFUL.has(effect.type)) cast.targets.add(target);
    // An ignored harmful effect from the other team doesn't land, unless the skill is True (unignorable).
    const ignoreKind = effect.type === 'garlandBlades' ? 'damage' : effect.type === 'boltStun' ? 'stun' : effect.type === 'limitDamage' ? 'damage' : effect.type;
    if (source.side !== target.side && harmfulEffect(effect) && !tagged(skill, 'True') && ignores(game, target, ignoreKind)) {
      events.push({ type: 'ignored', target: ref(target), skill: skill.name });
      return;
    }
    if (source.side === target.side && !harmfulEffect(effect) && !tagged(skill, 'True') && ignoresHelp(game, target)) {
      events.push({ type: 'ignored', target: ref(target), skill: skill.name });
      return;
    }
    // Knife Sharpener (ctx.boost) adds to every hit but affliction damage. Temper (ctx.temper) adds one stack's
    // damage to each hit until its stacks run out; only an improved Temper's stacks work on affliction damage (kito, Dec 28).
    const strike = (amount, affliction = false) => {
      if (skill.slowHits?.has(target)) return 0;
      const tempered = spendTemper(game, ctx.temper, events, source, affliction);
      return Math.round(amount * ctx.scale) + ctx.bonus + (affliction ? 0 : ctx.boost || 0) + tempered;
    };
    switch (effect.type) {
      case 'aimedArrow':
        if (isRangerMarked(game,source,target)) fireArrow(game,source,target,skill,events,true);
        else addStatus(game,source,target,{type:'aimedArrow',turns:2},skill,events, { arrow: source.fighter.passive?.rotateArrows ? source.arrow : undefined });
        break;
      case 'rangerMark':
        markRangerTarget(game,source,target,skill,events,effect);
        break;
      case 'boomerang': {
        const amount = Math.min(effect.cap,effect.amount * 2 ** (source.returns || 0));
        hurt(game,source,target,amount,skill,events,{fromSkill:true});
        markBoomerang(game,source,target,skill,events);
        if (game.random()*100 < effect.returnPct) {
          source.returns = Math.min(10,(source.returns || 0)+1);
          source.returnUntil = game.turn+2;
          events.push({type:'equip',target:ref(source),anim:'catch',skill:skill.name,spent:skill.name});
        } else {
          source.returns = 0;
          if (game.random()*100 < effect.bouncePct) {
            const others = living(game,target.side).filter(u=>u!==target && reachable(game,u,skill));
            if (others.length) {
              const next = pickOne(game,others);
              if (source.fighter.immediateBounce) hurt(game,source,next,amount,skill,events,{fromSkill:true});
              addStatus(game,source,next,{type:'ricochet',turns:2,amount},skill,events);
            }
          }
        }
        break;
      }
      case 'arrowBarrage': {
        addStatus(game,source,source,{...effect,type:'barraging'},skill,events);
        barrageHit(game,source,target,skill,events,source.statuses.at(-1));
        break;
      }
      case 'slow':
        addStatus(game, source, target, effect, skill, events);
        delayCooldowns(game, target, 2, events, skill);
        break;
      case 'boltStun': {
        const fullBolt = fromCaster(game, target, 'slow', source).length > 0;
        addStatus(game, source, target, { ...effect, type: 'stun', only: fullBolt ? undefined : 'helpful' },
          skill, events, { fullBolt });
        break;
      }
      case 'fog':
        addStatus(game, source, target, effect, skill, events);
        break;
      case 'execute':
        if (canReap(game, source, target)) defeat(game, source, target, skill, events, true);
        break;
      case 'soraMark':
        addStatus(game, source, target, { ...effect, refresh: true, lingers: true }, skill, events);
        break;
      case 'soraTrigger': {
        if (target.side === source.side) break;
        if (soraMark(game, source, target, 'ragnarok')) apply(game, source, target, { type: 'burnAether' }, skill, events, ctx);
        if (soraMark(game, source, target, 'blizzard')) apply(game, source, target,
          { type: 'stun', against: ['Tactical', 'Affliction'], turns: effect.turns }, skill, events, ctx);
        if (soraMark(game, source, target, 'thunder')) {
          for (const foe of living(game, target.side).filter(unit => reachable(game, unit, skill))) {
            apply(game, source, foe, { type: 'paralyzed', turns: effect.turns }, skill, events, ctx);
            apply(game, source, foe, { type: 'damage', amount: effect.thunder, piercing: true }, skill, events, ctx);
          }
        }
        if (soraMark(game, source, target, 'fire')) apply(game, source, target,
          { type: 'afflict', amount: effect.fire, once: true, turns: 1 }, skill, events, ctx);
        break;
      }
      case 'banish': {
        // A banished combatant cannot act, be targeted, generate Aether or be revived, but keeps their HP.
        target.banishedUntil = game.turn + 2 * effect.turns;
        target.alive = false;
        const castEvent = events.findLast(event => event.type === 'cast' && event.skillId === skill.id);
        if (castEvent && skill.cinematic) castEvent.cinematic = skill.cinematic;
        events.push({ type: 'banish', actor: ref(source), target: ref(target), skill: skill.name });
        game.log.push(`${skill.name} banishes ${target.fighter.name}.`);
        break;
      }
      case 'limitDamage':
        if (ctx.limitSpent > 0) hurt(game, source, target, strike(ctx.limitSpent), skill, events, { piercing: true, fromSkill: true });
        break;
      // Dagger Stab: piercing when this cast spends a Luck point on its critical strike (ctx.lucky).
      case 'damage': {
        // NUKE (`consume`): this much more for each of the user's other skills affecting them, then those effects end.
        const consumed = effect.consume ? live(game, target).filter(status => status.casterSide === source.side &&
          status.casterSlot === source.slot && status.skillId !== skill.id && (source.fighter.skills || []).some(own => own.id === status.skillId)) : [];
        const skills = new Set(consumed.map(status => status.skillId)).size;
        const extra = vsBonus(game, source, target, effect) + skills * (effect.consume || 0)
          + (effect.soraBonus && soraMark(game, source, target, effect.soraBonus) ? effect.soraBonusAmount : 0);
        const executeAt = ctx.fromStealth ? effect.stealthExecuteAt ?? effect.executeAt : effect.executeAt;
        const dealt = hurt(game, source, target, strike(effect.amount + extra), skill, events, {
          piercing: effect.piercing || (effect.luckPiercing && ctx.lucky), fromSkill: true, stacks: effect.resonance || 0, executeAt,
        });
        for (const status of consumed) {
          if (status.until <= game.turn) continue;
          status.until = game.turn;
          events.push({ type: 'cancel', target: ref(target), skill: status.skill, kind: status.kind, why: 'consumed' });
        }
        if (skills) game.log.push(`${source.fighter.name}'s ${skill.name} ends ${skills === 1 ? 'one of his effects' : `${skills} of his effects`} on ${target.fighter.name}.`);
        // QUAKE (`extendAfflict`, kito Dec 29: "the duration of BANE on that enemy is extended by 1 turn, up to a maximum
        // remaining duration of 3 turns"): damage it deals to them adds turns to the user's affliction effects there.
        if (effect.extendAfflict && dealt > 0 && target.alive) {
          for (const status of live(game, target, 'afflict')) {
            if (status.casterSide !== source.side || status.casterSlot !== source.slot) continue;
            const until = Math.min(status.until + 2 * effect.extendAfflict, game.turn + 2 * (effect.extendMax || 3));
            if (until <= status.until) continue;
            status.until = until;
            events.push({ type: 'extend', target: ref(target), skill: status.skill });
            game.log.push(`${source.fighter.name}'s ${skill.name} makes ${status.skill} on ${target.fighter.name} last longer.`);
          }
        }
        break;
      }
      case 'afflict':
        // `now` is a bigger first hit (Fira); `once` deals it all at once with nothing after.
        if (!effect.once) {
          addStatus(game, source, target, effect, skill, events, {
            ...(skill.slowHits && effect.delay ? { until: game.turn + 3, halfDamage: true } : {}),
            ...(effect.damageDown && !ctx.silence ? { damageDown: effect.damageDown } : {}), ...(effect.noWrath ? { noWrath: true } : {}), ...(effect.noRotting ? { noRotting: true } : {}),
            // Poison Gas: more affliction damage when the user's other skills damage them (see linkedPoison).
            ...(effect.extraOnHit && !ctx.silence ? { extraOnHit: effect.extraOnHit, extraOnHitMax: effect.extraOnHitMax || 1 } : {}),
            // A recurring Aether removal is armed by a cast from Stealth, not by Stealth on a later turn.
            ...(effect.freezes && !ctx.silence ? { freezes: effect.freezes } : {}),
            ...(effect.burnFromStealth && ctx.fromStealth && !ctx.silence ? { burnAether: true } : {}),
            ...(effect.vsKind ? { vsKind: effect.vsKind, vsAmount: effect.vsAmount || 0 } : {}),
            // Powerful Fire (Red Wizard): each later hit also stuns them (`hitStun` turns, `hitStunOnly` harmful or helpful
            // skills), and plays the skill's follow-up animation (`tickFx`).
            ...(effect.hitStun && !ctx.silence ? { hitStun: effect.hitStun, hitStunOnly: effect.hitStunOnly } : {}),
            ...(effect.tickFx ? { tickFx: true } : {}), ...(effect.skipCastTick ? { skipCastTick: true } : {}) });
        }
        // `delay` (Flame Sword's burn): no hit now, only on the user's next turns.
        if (!effect.delay) hurt(game, source, target, strike((effect.now ?? effect.amount) + vsBonus(game, source, target, effect), true), skill, events, { affliction: true, fromSkill: true });
        if (effect.damageDown && !ctx.silence) lowerDamage(game, source, target, effect.damageDown, skill, events);
        break;
      case 'channel': {
        const turns = effect.turns || 1;
        if (ctx.fastChannel) {
          for (let i = 0; i < turns && target.alive; i++) {
            channelTick(game, source, target, effect, skill, events, i === turns - 1, { strike, accelerated: true, silence: ctx.silence });
          }
        } else {
          addStatus(game, source, target, effect, skill, events, { hitsLeft: turns - 1, healMissing: effect.healMissing,
            lowCooldownUp: effect.lowCooldownUp, drainHealth: effect.drainHealth, finalDamage: effect.finalDamage,
            finish: ctx.silence ? [] : effect.finish, resonance: effect.resonance || 0, comboOncePerTurn: effect.comboOncePerTurn,
            // Its beam plays again on each later hit, toward the target only (Dualcast's hits on the other enemies, `on`, don't
            // replay the whole cast for each of them).
            beam: effect.on ? undefined : skill.beam,
            // `endless` (Marilith's Coil): it keeps hitting until its class or a new Coil ends it.
            ...(effect.endless ? { endless: true, hitsLeft: Infinity, until: Number.MAX_SAFE_INTEGER } : {}) });
          channelTick(game, source, target, effect, skill, events, !effect.endless && turns <= 1, { strike, silence: ctx.silence });
        }
        break;
      }
      case 'leech':
        // Swarm of Bats: steals now, then again on each of the user's next turns.
        leech(game, source, target, effect.amount + (target.hp <= LOW_HP ? effect.low || 0 : 0), skill, events);
        if ((effect.turns || 1) > 1) addStatus(game, source, target, effect, skill, events, { low: effect.low || 0 });
        break;
      case 'freeze':
        // Gaze: their cooldowns stop for a turn, so whatever is cooling down waits a turn longer.
        addStatus(game, source, target, effect, skill, events);
        delayCooldowns(game, target, effect.turns || 1, events, skill);
        break;
      case 'garlandBlades':
        addStatus(game, source, target, effect, skill, events, { heal: effect.heal, chainHeal: effect.chainHeal });
        bladeHit(game, source, target, strike(effect.amount), effect, skill, events);
        break;
      case 'garlandChain':
        if (target.side !== source.side) addStatus(game, source, target, effect, skill, events, { to: ref(source) });
        break;
      case 'garlandBlaze':
        if (target.side !== source.side) addStatus(game, source, target, effect, skill, events, { to: ref(source), heal: effect.heal });
        break;
      case 'garlandDuel':
        if (target.side === source.side || !source.alive) break;
        game.duels ??= [];
        game.duels.push({ actor: ref(source), target: ref(target), skill, amount: effect.amount, heal: effect.heal, remaining: effect.turns });
        source.duel = target.duel = true;
        events.push({ type: 'duelStart', actor: ref(source), target: ref(target) });
        break;
      case 'garlandThrill':
        garlandHeal(game, target, (source.chaos || 0) * effect.amount, skill, events);
        addStatus(game, source, target, { type: 'ignore', what: 'stun', turns: Math.max(1, Math.ceil((source.chaos || 0) / 2)) }, skill, events);
        break;
      case 'noInvulnerability':
      case 'paralyzed':
        addStatus(game, source, target, effect, skill, events);
        break;
      case 'stealAether': {
        const pool = game.aether[target.side];
        const owned = AETHER.filter(type => pool[type] > 0);
        if (!owned.length || target.side === source.side) break;
        const type = pickOne(game, owned);
        pool[type] -= 1;
        game.aether[source.side][type] += 1;
        events.push({ type: 'drain', actor: ref(source), target: ref(target), from: target.side, to: source.side, aether: type, skill: skill.name });
        game.log.push(`${source.fighter.name}'s ${skill.name} steals 1 ${AETHER_WORDS[type]} Aether from ${target.fighter.name}'s team.`);
        break;
      }
      case 'mark': case 'expose': case 'busy': case 'damageDown':
        addStatus(game, source, target, effect, skill, events);
        break;
      case 'fastChannel':
        addStatus(game, source, target, effect, skill, events, { selfTax: effect.tax || 0 });
        break;
      case 'burnAether': {
        // Vampire Bite: 1 aether of one of these colours leaves their team's pool, if they have one.
        const pool = game.aether[target.side];
        const owned = (effect.from || AETHER).filter(type => pool[type] > 0);
        if (owned.length) {
          const type = pickOne(game, owned);
          pool[type] -= 1;
          events.push({ type: 'burn', actor: ref(source), target: ref(target), side: target.side, aether: type, skill: skill.name });
          game.log.push(`${source.fighter.name}'s ${skill.name} removes 1 ${AETHER_WORDS[type]} Aether from ${target.fighter.name}'s team.`);
        }
        break;
      }
      case 'chain':
        hurt(game, source, target, strike(effect.amount), skill, events, { piercing: effect.piercing, fromSkill: true });
        if (!skill.slowHits) addStatus(game, source, source, { ...effect, turns: game.teams[target.side].length }, skill, events,
          { struck: [target.slot], enemySide: target.side, harmful: false });
        break;
      case 'comboStrike': {
        const points = source.combo;
        source.combo = 0;
        events.push({ type: 'combo', target: ref(source), combo: 0 });
        hurt(game, source, target, strike(points * effect.perPoint), skill, events, { piercing: effect.piercing, fromSkill: true });
        break;
      }
      case 'combo':
        if (skill.id === 'monk-flurry-of-punches') grantFlurryCombo(game, source, skill, events);
        else addCombo(target, effect.amount, events);
        break;
      case 'luck': addLuck(target, effect.amount, events); break;
      case 'tax': {
        // Doesn't stack: a second Dagger Stab refreshes the one that's there.
        const old = statusesOf(game, target, 'tax')[0];
        if (old) { old.until = Math.max(old.until, game.turn + 2 * effect.turns); events.push({ type: 'status', target: ref(target), kind: 'tax', harmful: true, skill: skill.name }); }
        else addStatus(game, source, target, effect, skill, events);
        break;
      }
      case 'bleed':
        // A bleed deals piercing damage on later turns. Dagger Stab needs Luck to apply it.
        if (effect.luck) {
          if ((source.luck || 0) < effect.luck) break;
          addLuck(source, -effect.luck, events);
          events.push({ type: 'crit', actor: ref(source), target: ref(target) });
        }
        addStatus(game, source, target, effect, skill, events, {
          until: game.turn + 2 * effect.turns + 1, noWrath: effect.noWrath,
          ...(skill.slowHits && !effect.luck ? { halfDamage: true } : {}),
        });
        break;
      case 'steal': {
        // Pickpocket and Mug: a Luck point, if he has one, buys 1 more item (kito, Dec 28).
        let count = ctx.steals || effect.count || 1;
        if (effect.luck && (source.luck || 0) >= effect.luck) {
          addLuck(source, -effect.luck, events);
          count += 1;
        }
        steal(game, source, target, count, skill, events);
        break;
      }
      case 'cleanse': {
        // Cleanse: takes off every effect of that kind on them ('harmful' or 'helpful' for all of those).
        const before = target.statuses.length;
        const goes = status => (effect.kind === 'harmful' ? status.harmful && status.casterSide !== target.side
          : effect.kind === 'helpful' ? !status.harmful && status.casterSide === target.side : status.kind === effect.kind || (effect.kind === 'afflict' && status.kind === 'channel' && status.classes?.includes('Affliction')));
        target.statuses = target.statuses.filter(status => status.uncleansable || !goes(status));
        if (target.statuses.length !== before) events.push({ type: 'cleanse', target: ref(target), kind: effect.kind, skill: skill.name });
        break;
      }
      case 'heal': {
        if (!target.alive) {
          // Life on a fallen ally: they stand back up with the heal as their health, and Life's cooldown grows for good.
          target.alive = true;
          delete target.executed;
          target.hp = 0;
          target.statuses = target.statuses.filter(status => status.permanent && status.harmful);
          target.combo = 0;
          target.wrath = 0;
          source.cooldownUp = { ...source.cooldownUp, [skill.id]: (source.cooldownUp?.[skill.id] || 0) + (effect.cooldownUp || 0) };
          ctx.revived = true;
          events.push({ type: 'revive', target: ref(target), skill: skill.name });
          game.log.push(`${source.fighter.name}'s ${skill.name} brings ${target.fighter.name} back.`);
        }
        const healed = restoreHealth(game, target, effect.amount);
        events.push({ type: 'heal', target: ref(target), amount: healed, hp: target.hp, skill: skill.name });
        game.log.push(`${source.fighter.name}'s ${skill.name} heals ${target.fighter.name} for ${healed}.`);
        break;
      }
      // Focused Holy on an ally (`mend`): heals now, then again as the user ends each of their next turns.
      case 'mend':
        if (!effect.delayed) mend(game, source, target, effect.amount, skill, events);
        if ((effect.turns || 1) > 1) addStatus(game, source, target, effect, skill, events);
        break;
      // Guardian Spirit: the angel heals them now and as its user ends each of their next turns, and saves them from
      // dying once while it lasts (see guardianSave).
      case 'guardian':
        // The angel arrives first, so its heal animation plays when it heals them.
        addStatus(game, source, target, effect, skill, events, { revive: effect.revive || 30 });
        mend(game, source, target, effect.amount, skill, events, { guardian: true });
        if (!tagged(skill, 'Invisible')) game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      // Protera: caps the damage of the next `count` enemy skills that damage them (see protera).
      case 'cap':
        addStatus(game, source, target, effect, skill, events, { uses: effect.count || 1, healBonus: effect.healBonus || 0, until: Number.MAX_SAFE_INTEGER, untilUsed: true });
        game.log.push(`${source.fighter.name}'s ${skill.name} protects ${target.fighter.name}.`);
        break;
      case 'regen':
        // Regen: heals and cleanses afflictions now, then again on each of the user's next turns.
        regen(game, source, target, effect.amount, skill, events);
        if ((effect.turns || 1) > 1) addStatus(game, source, target, effect, skill, events);
        break;
      case 'silence':
        addStatus(game, source, target, effect, skill, events, { amount: effect.extra || 0 });
        game.log.push(`${source.fighter.name}'s ${skill.name} silences ${target.fighter.name}.`);
        break;
      case 'randomFollowup':
        addStatus(game, source, target, effect, skill, events, { repeatHitBonus: skill.repeatHitBonus });
        break;
      case 'reduce':
        addStatus(game, source, target, effect, skill, events, { percent: effect.percent, unpierceable: effect.unpierceable });
        game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      case 'temper': {
        // Temper (kito, Dec 28): each stack makes one of their hits `amount` higher: non-affliction hits, or any damage
        // with `all` (an improved Temper). Stacks stay until used; each new Temper adds a stack to the same effect,
        // and a skill that hits more than once uses one per hit.
        const charge = { amount: effect.amount, all: Boolean(effect.all) };
        const held = live(game, target, 'temper')[0];
        if (held) {
          held.charges = [...temperCharges(held), charge];
          held.amount += effect.amount;
          held.stacks = held.charges.length;
          events.push({ type: 'status', target: ref(target), kind: 'temper', harmful: false, skill: skill.name });
        } else {
          addStatus(game, source, target, effect, skill, events, { until: Number.MAX_SAFE_INTEGER, stacks: 1, charges: [charge], untilUsed: true, harmful: false });
        }
        game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      }
      case 'blind': blind(game, source, target, effect.against, skill, events, effect.turns, Boolean(effect.full)); break;
      case 'stealth': {
        // Stealth (kito, Dec 29). "For 1 turn" stays on through her next turn, so she can use Katana from it; it ends sooner
        // when she uses a new skill. A new Stealth takes the place of the one she has.
        target.statuses.filter(status => status.kind === 'stealth').forEach(status => { status.until = game.turn; });
        addStatus(game, source, target, effect, skill, events, { until: game.turn + 2 * Math.max(1, effect.turns || 1) + 1, harmful: false });
        game.log.push(`${target.fighter.name} is in Stealth.`);
        break;
      }
      case 'caltrops':
        // Caltrops (kito, Dec 29): permanent, and each one stacks (addStatus adds a permanent effect's amount to the last one).
        addStatus(game, source, target, effect, skill, events);
        game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      case 'soak': {
        // Waterga (kito, Dec 29): when it hits twice, the soak stacks: one effect, 5 more for each hit.
        const held = live(game, target, 'soak').find(status => status.skillId === skill.id && status.at === game.turn &&
          status.casterSide === source.side && status.casterSlot === source.slot);
        if (held) {
          held.amount += effect.amount || 0;
          events.push({ type: 'status', target: ref(target), kind: 'soak', harmful: true, skill: skill.name });
        } else addStatus(game, source, target, effect, skill, events);
        break;
      }
      case 'snare':
        // Tentacle Counter (kito, Dec 28): hidden on the enemy. Their first harmful skill is countered (see execute).
        addStatus(game, source, target, effect, skill, events, { blindsAll: Boolean(effect.blindsAll) });
        if (!tagged(skill, 'Invisible')) game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      case 'reflectMark': {
        // Reflecting Strike (kito, Dec 29): the enemy it hits is marked for 1 turn, and the Master reflects the first new
        // enemy harmful skill used on him in that time onto them. kito: "the mark is invisible for skill 1 but the fact that
        // he used the skill is not. So show the icon on him that the skill has been used just don't show on who": the mark
        // is hidden from the marked team; the reflect on him shows to everyone.
        if (target.side === source.side) break;
        live(game, target, 'reflectMark').filter(status => status.casterSide === source.side && status.casterSlot === source.slot)
          .forEach(status => { status.until = game.turn; });
        addStatus(game, source, target, effect, skill, events, { invisible: true });
        source.statuses.filter(status => status.kind === 'reflect' && status.skillId === skill.id).forEach(status => { status.until = game.turn; });
        addStatus(game, source, source, { type: 'reflect', turns: effect.turns || 1 }, skill, events, { harmful: false, to: ref(target) });
        break;
      }
      case 'taunt':
        // Sword Lunge (kito, Dec 29): their new harmful skills can only target the Knight (see targets).
        if (target.side === source.side) break;
        addStatus(game, source, target, effect, skill, events, { to: ref(source) });
        game.log.push(`${source.fighter.name}'s ${skill.name}: ${target.fighter.name} can only use harmful skills on ${source.fighter.name}.`);
        break;
      case 'cancelActive': {
        // Shield Throw (kito, Dec 29: "cancels their active harmful non-instant skills"): every harmful effect of theirs
        // that isn't Instant ends now.
        if (target.side === source.side) break;
        for (const team of game.teams) for (const held of team) {
          for (const status of live(game, held)) {
            if (status.casterSide !== target.side || status.casterSlot !== target.slot || !status.harmful) continue;
            if (!status.action || status.action === 'Instant') continue;
            status.until = game.turn;
            events.push({ type: 'cancel', target: ref(held), skill: status.skill, kind: status.kind, why: 'cancelled', by: skill.name });
            game.log.push(`${skill.name} cancels ${target.fighter.name}'s ${status.skill}.`);
          }
        }
        break;
      }
      case 'bounce':
        // Shield Throw (kito, Dec 29: "The following turn, this same effect bounces to a random different enemy", then "have the
        // ricochet deal only 10 damage and silence the second enemy without cancelling their active skills"): the skill's
        // `bounce` effects land on another enemy as the Knight ends his next turn (see tick).
        if (target.side === source.side) break;
        source.statuses.filter(status => status.kind === 'bounce').forEach(status => { status.until = game.turn; });
        addStatus(game, source, source, effect, skill, events, { harmful: false, until: game.turn + 3, struck: [target.slot], enemySide: target.side,
          carries: skill.bounce || skill.effects.filter(other => !other.on && other.type !== 'bounce') });
        break;
      case 'ruse':
        // Shield Slam (kito, Dec 29: "Passive: Ruse will guarantee the first enemy skill used against him misses for 1 turn"):
        // he gets Ruse's miss for 1 turn. It doesn't stack: if he already holds it, nothing changes.
        if (live(game, target, 'ruse').length) break;
        addStatus(game, source, target, { type: 'ruse', turns: 1 }, target.fighter.passive || skill, events, { harmful: false });
        break;
      case 'retaliate':
        // Retaliatory Strikes (kito, Dec 29): tied to the destructible defense the same cast gave them (see execute).
        addStatus(game, source, target, effect, skill, events, { harmful: false });
        break;
      case 'endure':
        addStatus(game, source, target, effect, skill, events, { harmful: false });
        break;
      case 'shedPain': {
        if (!target.alive) break;
        for (const stack of live(game, target, 'pain').slice(0, effect.amount)) {
          stack.until = game.turn;
          events.push({ type: 'cancel', target: ref(target), kind: 'pain', skill: stack.skill, why: 'removed', by: skill.name });
        }
        break;
      }
      case 'awakeningBreath': {
        const status = addStatus(game, source, target, { ...effect, type: 'mode', mode: 'awakening', label: skill.name, refresh: true }, skill, events,
          { awakeningBreath: true, discount: effect.discount, reflectPercent: effect.reflectPercent, defense: effect.defense });
        awakeningDefense(game, target, status, events);
        break;
      }
      case 'redirect':
        addStatus(game, source, target, effect, skill, events, { blinds: Boolean(effect.blinds) });
        game.log.push(`${source.fighter.name}'s ${skill.name}: harmful skills on ${target.fighter.name}'s team go to ${target.fighter.name}.`);
        break;
      // Warmech (kito, Dec 30): a mark that strikes as the user ends its last turn (see tick and detonate). Marks coexist.
      case 'timedHit':
        addStatus(game, source, target, effect, skill, events, { bypass: Boolean(effect.bypass), stunBonus: effect.stunBonus || 0,
          stunTurns: effect.stun || 0, stunAgainst: effect.against });
        if (!tagged(skill, 'Invisible')) game.log.push(`${source.fighter.name}'s ${skill.name} locks on to ${target.fighter.name}.`);
        break;
      // War Lasers: enemies who use a new harmful skill on them take damage (see execute).
      case 'thorns':
        addStatus(game, source, target, effect, skill, events, { harmful: false });
        break;
      // War Booster Blowback: the first enemy to use a new harmful skill on them is blasted (see execute).
      case 'lightGuard':
      case 'blowback':
        addStatus(game, source, target, effect, skill, events, { harmful: false, detonates: effect.detonates });
        break;
      case 'defense': case 'invulnerable': case 'stun': case 'mode': case 'sleep': case 'boost':
      case 'counter': case 'reflect': case 'ignore': case 'fracture': case 'electrify':
        addStatus(game, source, target, effect, skill, events);
        if (!tagged(skill, 'Invisible')) game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      default: break;
    }
  }

  /** `count` different characters from a list, at random (the battle's own random numbers, so online replays match). */
  function pickSome(game, list, count) {
    const left = [...list];
    const out = [];
    while (out.length < count && left.length) out.push(left.splice(Math.floor(game.random() * left.length) % left.length, 1)[0]);
    return out;
  }

  /**
   * Who an effect with `on` lands on (character maker): 'randomEnemy', 'otherEnemy' (a random enemy who wasn't targeted),
   * 'otherEnemies' (every enemy who wasn't targeted), 'enemies', 'allies', 'otherAllies' (the user's team but the user),
   * 'randomAlly', 'otherAlly' (a random ally who isn't the user). `count` picks more than one at random.
   * Harmful effects skip invulnerable enemies unless the skill is Bypassing.
   */
  function recipients(game, unit, effect, hit, skill) {
    const harmful = harmfulEffect(effect);
    const forced = harmful && game.resolvingSkill?.user === unit && game.resolvingSkill.forcedTarget;
    const enemies = living(game, other(unit.side)).filter(enemy =>
      (!forced || enemy === forced) && (!harmful || reachable(game, enemy, skill)));
    const allies = living(game, unit.side);
    const count = Math.max(1, effect.count || 1);
    switch (effect.on) {
      case 'randomEnemy': return pickSome(game, enemies, count);
      case 'otherEnemy': return pickSome(game, enemies.filter(enemy => !hit.includes(enemy)), count);
      case 'otherEnemies': return enemies.filter(enemy => !hit.includes(enemy));
      case 'enemies': return enemies;
      case 'allies': return allies;
      case 'otherAllies': return allies.filter(ally => ally !== unit);
      case 'randomAlly': return pickSome(game, allies, count);
      case 'otherAlly': return pickSome(game, allies.filter(ally => ally !== unit), count);
      default: return [];
    }
  }

  /** After each Vampire Claw hit: slow a weakened target's cooldowns, and heal on the last hit. */
  function channelHit(game, source, target, { healMissing = 0, lowCooldownUp = 0, last = false }, skill, events) {
    if (lowCooldownUp && target.alive && target.hp <= LOW_HP) delayCooldowns(game, target, lowCooldownUp, events, skill);
    if (last && healMissing && source.alive) {
      const healed = restoreHealth(game, source, Math.round((maxHealth(source) - source.hp) * healMissing));
      events.push({ type: 'heal', target: ref(source), amount: healed, hp: source.hp, skill: skill.name });
      game.log.push(`${source.fighter.name}'s ${skill.name} heals him for ${healed}.`);
    }
  }

  function grantFlurryCombo(game, source, skill, events) {
    if (source.channelComboAt?.[skill.id] === game.turn) return;
    source.channelComboAt = { ...source.channelComboAt, [skill.id]: game.turn };
    addCombo(source, 1, events);
  }

  function channelTick(game, source, target, effect, skill, events, last, { strike = amount => amount, accelerated = false, silence = false } = {}) {
    const amount = strike(effect.amount, classesOf(skill).includes('Affliction'));
    if (effect.drainHealth) leech(game, source, target, amount, skill, events);
    else hurt(game, source, target, amount, skill, events, { piercing: effect.piercing, notAffliction: Boolean(effect.notAffliction), fromSkill: true, stacks: effect.resonance || 0 });
    if (last && effect.finalDamage && target.alive) {
      hurt(game, source, target, strike(effect.finalDamage), skill, events, { piercing: true, fromSkill: true });
    }
    // Older saves can lack the per-turn flag on Flurry's area ticks.
    if (skill.id === 'monk-flurry-of-punches') grantFlurryCombo(game, source, skill, events);
    else if (effect.combo && (!effect.comboOncePerTurn || source.channelComboAt?.[skill.id] !== game.turn)) {
      if (effect.comboOncePerTurn) source.channelComboAt = { ...source.channelComboAt, [skill.id]: game.turn };
      addCombo(source, effect.combo, events);
    }
    channelHit(game, source, target, { ...effect, last }, skill, events);
    if (!last || !target.alive) return;
    // Final effects are separate from the channel and last even after its final hit.
    const finisher = { ...skill, classes: classesOf(skill).filter(kind => kind !== 'Channeled') };
    if (!silence) for (const finish of effect.finish || []) apply(game, source, target, finish, finisher, events, {});
    const bonus = source.fighter.passive?.rottingEarth;
    if (bonus && !accelerated && source.side !== target.side && !ignores(game, target, 'vulnerable')) {
      addStatus(game, source, target, { type: 'vulnerable', amount: bonus, permanent: true }, source.fighter.passive, events);
    }
  }

  /** A plain heal from a skill or an effect on them (Focused Holy, Guardian Spirit's angel). */
  function mend(game, source, target, amount, skill, events, extra = {}) {
    if (!target.alive) return;
    const healed = restoreHealth(game, target, amount);
    events.push({ type: 'heal', target: ref(target), amount: healed, hp: target.hp, skill: skill.name, ...extra,
      ...(extra.guardian ? { actor: ref(source), skillId: skill.id } : {}) });
    game.log.push(`${skill.name} heals ${target.fighter.name} for ${healed}.`);
  }

  /** Regen's heal and Cleanse: health back, and every affliction on them taken off. */
  function regen(game, source, target, amount, skill, events) {
    if (!target.alive) return;
    const healed = restoreHealth(game, target, amount);
    events.push({ type: 'heal', target: ref(target), amount: healed, hp: target.hp, skill: skill.name });
    const count = target.statuses.length;
    target.statuses = target.statuses.filter(status => status.uncleansable || (status.kind !== 'afflict' &&
      !(status.kind === 'channel' && status.classes?.includes('Affliction'))));
    if (target.statuses.length !== count) events.push({ type: 'cleanse', target: ref(target), kind: 'afflict', skill: skill.name });
  }

  function checkWinner(game) {
    if (game.winner !== null) return;
    const down = game.teams.map(team => team.every(unit => !unit.alive));
    if (down[0] && down[1]) game.winner = active(game);
    else if (down[0]) game.winner = 1;
    else if (down[1]) game.winner = 0;
  }

  /** Pay for and use a turn's skills, in order. Returns what happened, for the page to animate. */
  function execute(game, plan, payment = []) {
    const side = active(game);
    const problem = checkPlan(game, side, plan);
    if (problem) throw new Error(problem);
    if (!checkPayment(game, side, plan, payment)) throw new Error('Pick aether for every random cost.');
    const pool = game.aether[side];
    const skills = plan.map(entry => effectiveSkill(game, game.teams[side][entry.slot], entry.skill));
    planCosts(game, side, plan).filter(cost => cost !== 'random').forEach(cost => { pool[cost] -= 1; });
    payment.forEach(type => { pool[type] -= 1; });
    const events = [];
    // Effects from earlier turns act as the user ends their turn, before this turn's new skills (kito, Dec 29:
    // continuous moves happen at the end of the user's turn, not the start). Going first keeps every effect's
    // number of hits the same: a Channeled effect still gets this turn's hit before a new skill ends it.
    endOfTurnEffects(game, side, events);
    if (game.winner !== null) return events;
    // While a turn's skills are used (not their effects on later turns): Wrath of a Snake counts skills as they hit.
    game.casting = true;
    // Ninja: things that wait for the end of her turn's skills (Katana's kill check, Shuriken's last throw).
    const afterTurn = [];
    try { plan.forEach((entry, order) => {
      if (game.winner !== null) return;
      const unit = game.teams[side][entry.slot];
      let skill = skills[order];
      // Who it reaches is settled before its cooldown starts: Flee's slot turns into Swarm of Bats as soon as Flee cools down.
      const { mode, candidates } = targets(game, unit, entry.skill);
      // Focused Holy: on an ally only its ally effects are used, on an enemy only its enemy effects.
      if (skill.target === 'anyone') skill = sided(skill, unitAt(game, entry.target)?.side === unit.side);
      const ice = statusesOf(game,unit,'iceDelay')[0];
      const readyAgain = game.turn + 2 * (skill.cooldown + 1 + (ice?.amount || 0));
      if (ice) ice.until = game.turn;
      const separate = perSkill(unit.fighter.skills[entry.skill]);
      if (separate) unit.readyBy = { ...unit.readyBy, [skill.id]: readyAgain };
      else unit.readyAt[entry.skill] = readyAgain;
      if (!unit.alive || unit.duel || (blocked(game, unit, skill) && !(skill.whileStunned && !has(game, unit, 'busy')))) return;
      if (skill.lightBarrier) unit.lightBarrierReady = false;
      if (skill.lightWave && !skill.lightWaveEnhanced) unit.lightWaveReadyAt = game.turn + 2;
      unit.lastSkill = { slot: entry.skill, id: skill.id, name: skill.name, separate };
      const slowed = isHarmful(skill) ? statusesOf(game, unit, 'slow')[0] : null;
      if (slowed) {
        slowed.until = game.turn;
        events.push({ type: 'cancel', target: ref(unit), skill: slowed.skill, kind: 'slow', why: 'new skill' });
        skill = { ...skill, hits: 1, slowHits: new Set() };
      }
      game.cast = (game.cast || 0) + 1;
      const resolution = { user: unit, skillId: skill.id, harmful: isHarmful(skill), targets: new Set(), forcedTarget: garlandForcedTarget(game, unit) };
      game.resolvingSkill = resolution;
      // Red Wizard: which skill he used this turn (Powerful Fire and Thunder Bolt each do more after the other).
      const rounds = skill.consecutivePairs ? gatlingRounds(game, unit, skill) : 0;
      if (rounds) unit.consecutivePairs = rounds;
      else if (unit.consecutivePairs) unit.consecutivePairs = 0;
      unit.usedAt = { ...unit.usedAt, [skill.id]: game.turn };
      const limitSpent = skill.spendLimit ? unit.limit : 0;
      // Each new harmful skill charges once, except the two skills that empty the bar.
      if (skill.spendLimit || isHarmful(skill)) chargeLimit(unit, events, skill.spendLimit);
      // Ruse (kito, Dec 29: "After Knight uses 3 new skills, the next enemy harmful skill used on him will miss. This effect
      // cannot stack"): each new skill he uses counts, while he doesn't already hold the miss; the third gives it to him,
      // and it stays until a skill misses him.
      const ruse = unit.fighter.passive?.ruse;
      if (ruse && !live(game, unit, 'ruse').length) {
        unit.ruseCount = (unit.ruseCount || 0) + 1;
        if (unit.ruseCount >= ruse) {
          unit.ruseCount = 0;
          addStatus(game, unit, unit, { type: 'ruse' }, unit.fighter.passive, events, { harmful: false, until: Number.MAX_SAFE_INTEGER, untilUsed: true });
          game.log.push(`${unit.fighter.name}'s ${unit.fighter.passive.name}: the next enemy harmful skill used on him will miss.`);
        }
        events.push({ type: 'ruse', target: ref(unit), count: unit.ruseCount, held: Boolean(live(game, unit, 'ruse').length) });
      }
      // Stealth ends when its holder uses a new skill (kito, Dec 29). Whether this skill was used from it is kept:
      // Shuriken and Fukiya hit harder from Stealth.
      const fromStealth = stealthed(game, unit);
      for (const status of live(game, unit, 'stealth')) {
        status.until = game.turn;
        events.push({ type: 'cancel', target: ref(unit), skill: status.skill, kind: 'stealth', why: 'new skill' });
        game.log.push(`${unit.fighter.name} leaves Stealth.`);
      }
      // Metsubushi's full blind (kito, Dec 29: "or until they use a new skill") ends once this skill is done:
      // the skill that ends it still misses if it is harmful.
      const fullBlinds = live(game, unit, 'blind').filter(status => status.full);
      if (fullBlinds.length) {
        afterTurn.push(() => {
          for (const status of fullBlinds) {
            if (status.until <= game.turn) continue;
            status.until = game.turn;
            if (unit.alive) events.push({ type: 'cancel', target: ref(unit), skill: status.skill, kind: 'blind', why: 'new skill' });
            game.log.push(`${unit.fighter.name}'s ${status.skill} blind ends.`);
          }
        });
      }
      // Shuriken: one of its throws. The last one turns its slot into Fukiya once her turn's skills are done.
      // Its ammo left shows as the throw is used (kito, Dec 30: "add ammo to ninjas shuriken and make it more obvious how many are left").
      let ammo = null;
      if (skill.uses) {
        unit.used = { ...unit.used, [skill.id]: (unit.used?.[skill.id] || 0) + 1 };
        ammo = { type: 'ammo', target: ref(unit), skillId: skill.id, name: skill.name, used: unit.used[skill.id], uses: skill.uses,
          ...(unit.fighter.skills[entry.skill]?.swap ? { next: unit.fighter.skills[entry.skill].swap.name } : {}) };
        const base = unit.fighter.skills[entry.skill];
        if (unit.used[skill.id] >= skill.uses && base?.swap && base.swapWhen === 'spent') {
          afterTurn.push(() => {
            if (!unit.alive) return;
            events.push({ type: 'equip', target: ref(unit), anim: base.equip, skill: base.swap.name, spent: base.name });
            game.log.push(`${unit.fighter.name} is out of ${base.name}: the slot is ${base.swap.name} now.`);
          });
        }
      }
      // Caltrops (kito, Dec 29): each enemy who uses a new harmful skill takes 3 piercing damage for each Caltrops on them,
      // once the skill is done (whether it hit, missed or was countered).
      // Retaliatory Strikes: owed by this skill (worked out once its targets are known, below), dealt as it ends.
      let retaliate = null;
      let blazeMarks = [];
      const finishCast = () => {
        if (retaliate) { const run = retaliate; retaliate = null; run(); }
        for (const status of blazeMarks) {
          status.spent = true;
          const garland = unitAt(game, status.to);
          if (!unit.alive || !garland?.alive || unit.duel || garland.duel) continue;
          const blaze = fromStatusOf(status);
          hurt(game, garland, unit, status.amount, blaze, events, { affliction: true });
          garlandHeal(game, garland, status.heal, blaze, events);
        }
        if (blazeMarks.length) checkWinner(game);
        hydraAfterCast(game, unit, skill, resolution.targets, events);
        if (isHarmful(skill) && unit.alive && game.winner === null) {
          for (const status of statusesOf(game, unit, 'caltrops')) {
            if (!unit.alive) break;
            const thrower = game.teams[status.casterSide]?.[status.casterSlot] || unit;
            events.push({ type: 'caltrops', target: ref(unit), actor: ref(thrower), amount: status.amount, skill: status.skill });
            hurt(game, thrower, unit, status.amount, fromStatusOf(status), events, { piercing: true });
          }
          checkWinner(game);
        }
        lightSwordCharge(unit, 1, events, tagged(skill, 'Invisible'));
      };
      // Channeled: the user's earlier Channeled effects end when they use a new skill. An `exclusive` skill (Coil) also
      // ends the user's earlier effects from that same skill, so it is only ever on one enemy.
      for (const team of game.teams) for (const other of team) {
        for (const status of live(game, other)) {
          if (status.casterSide !== unit.side || status.casterSlot !== unit.slot) continue;
          const again = skill.exclusive && status.skillId === skill.id;
          // (A countered skill ends only Channeled effects: Coil's earlier hold ends below, once Coil gets through.)
          if (status.action !== 'Channeled') continue;
          status.until = game.turn;
          events.push({ type: 'cancel', target: ref(other), skill: status.skill, kind: status.kind, why: again ? 'used again' : 'new skill' });
        }
      }
      const chosen = [unitAt(game, entry.target), mode === 'two' ? unitAt(game, entry.target2) : null];
      const pairs = rounds && candidates.length ? Array.from({ length: slowed ? 1 : rounds },
        () => skill.effects.map(() => pickOne(game, candidates))) : null;
      const picked = pairs ? [...new Set(pairs.flat())] : mode === 'one' || mode === 'two' ? candidates.filter(candidate => chosen.includes(candidate))
        : mode === 'random' ? pickSome(game, candidates, skill.count || 1) : candidates;
      // Kraken's Ink Defense pulls the other team's harmful skills onto him.
      let hit = redirected(game, unit, picked, skill);
      resolution.targets = new Set(hit);
      if (isHarmful(skill)) blazeMarks = statusesOf(game, unit, 'garlandBlaze')
        .filter(status => !status.spent && hit.includes(unitAt(game, status.to)));
      // Retaliatory Strikes (kito, Dec 29: "Any enemy that uses a new skill on a member of your team is dealt 15 damage
      // (once). If the DD is destroyed on an ally, this will not deal damage to an enemy who attacks them"): a harmful skill
      // used on someone whose Retaliatory Strikes defense is still up when it's used deals its user the damage once the
      // skill is done (hit, missed or countered). Each enemy takes it once per Retaliatory Strikes.
      if (isHarmful(skill)) {
        const owed = [];
        for (const target of hit) {
          if (target.side === unit.side) continue;
          for (const status of statusesOf(game, target, 'retaliate')) {
            const shield = live(game, target, 'defense').some(held => held.cast === status.cast && held.casterSide === status.casterSide &&
              held.casterSlot === status.casterSlot && held.left > 0);
            const key = `${status.casterSide}-${status.casterSlot}-${status.cast}`;
            game.retaliated = game.retaliated || {};
            if (!shield || owed.some(entry => entry.key === key) || (game.retaliated[key] || []).includes(unit.slot)) continue;
            owed.push({ key, status });
          }
        }
        if (owed.length) {
          retaliate = () => {
            for (const { key, status } of owed) {
              if (!unit.alive || game.winner !== null) break;
              game.retaliated[key] = [...(game.retaliated[key] || []), unit.slot];
              const striker = game.teams[status.casterSide]?.[status.casterSlot];
              if (!striker) continue;
              events.push({ type: 'retaliate', actor: ref(striker), target: ref(unit), skill: status.skill });
              game.log.push(`${status.skill} strikes back at ${unit.fighter.name}.`);
              hurt(game, striker, unit, status.amount + boostOf(game, striker), fromStatusOf(status), events, { fromSkill: true });
              checkWinner(game);
            }
          };
        }
      }
      // War Lasers (kito's sheet, Dec 30: "whenever an enemy uses a new harmful skill on Warmech, that enemy takes 10
      // affliction damage") and War Booster Blowback ("the first enemy to use a new harmful skill on Warmech takes 40
      // affliction damage, and all War Missiles marks on that enemy immediately activate"): owed by this skill once it is
      // done (hit, missed or countered), once for each Warmech it was used on. Blowback is used up by the first one.
      if (isHarmful(skill)) {
        const punish = [];
        for (const target of hit) {
          if (target.side === unit.side) continue;
          for (const status of statusesOf(game, target, 'thorns')) punish.push({ status, kind: 'thorns' });
          const blast = statusesOf(game, target, 'blowback')[0];
          if (blast) { blast.until = game.turn; punish.push({ status: blast, kind: 'blowback' }); }
          const guard = statusesOf(game, target, 'lightGuard')[0];
          if (guard) { guard.until = game.turn; punish.push({ status: guard, kind: 'lightGuard' }); }
        }
        if (punish.length) {
          const before = retaliate;
          retaliate = () => {
            if (before) before();
            for (const { status, kind } of punish) {
              if (!unit.alive || game.winner !== null) break;
              const striker = game.teams[status.casterSide]?.[status.casterSlot];
              if (!striker) continue;
              if (kind === 'lightGuard') {
                if (striker.alive && striker.lightSwords) lightSwordStrike(game, striker, unit, status, events);
                checkWinner(game);
                continue;
              }
              const from = fromStatusOf(status);
              // War Lasers is Ongoing: like its own damage, it pauses on an enemy who is invulnerable to it.
              if (kind === 'thorns' && !reachable(game, unit, from)) continue;
              events.push({ type: kind, actor: ref(striker), target: ref(unit), skill: status.skill, skillId: status.skillId });
              game.log.push(`${status.skill} strikes back at ${unit.fighter.name}.`);
              hurt(game, striker, unit, status.amount, from, events, { fromSkill: true });
              if (kind === 'blowback' && status.detonates) {
                for (const mark of live(game, unit, 'timedHit')) {
                  if (mark.skillId !== status.detonates || mark.casterSide !== status.casterSide || mark.casterSlot !== status.casterSlot) continue;
                  if (!unit.alive) break;
                  detonate(game, mark, unit, events);
                }
              }
              checkWinner(game);
            }
          };
        }
      }
      const boosted = affinityMatch(unit, skill);
      // An Invisible skill's use is hidden from the other team (Tentacle Counter, kito Dec 28: "make the counter invisible").
      events.push({ type: 'cast', actor: ref(unit), skill: entry.skill, skillId: skill.id, characterId: unit.id,
        name: skill.name, harmful: isHarmful(skill), targets: hit.map(ref), boosted,
        ...(skill.effects?.[0]?.type === 'aimedArrow' ? { aiming:skill.anim } : {}),
        ...(skill.cinematic && !skill.effects.some(effect => effect.type === 'banish') ? { cinematic: skill.cinematic } : {}),
        ...(tagged(skill, 'Invisible') ? { invisible: true } : {}) });
      if (ammo) events.push(ammo);
      if (!hit.length) {
        events.push({ type: 'fizzle', actor: ref(unit), name: skill.name });
        game.log.push(`${unit.fighter.name}'s ${skill.name} has no target left.`);
        windCrystal(game, unit, events);
        checkWinner(game);
        finishCast();
        return;
      }
      if (boosted) {
        // Mage's Spellbook: a spell that matches the affinity hits harder (the bonus is added below).
        game.log.push(`${unit.fighter.name}'s ${skill.name} matches his affinity: +${unit.fighter.passive.affinityBonus} damage.`);
      }
      const ctx = {
        scale: skill.scale || 1, steals: skill.steals, limitSpent,
        bonus: (boosted ? unit.fighter.passive.affinityBonus : 0) + (skill.bonus ? skill.bonus.damage * modeStacks(game, unit, skill.bonus.mode) : 0),
        // Knife Sharpener: more damage while it lasts (these stack), but not on affliction damage.
        boost: statusesOf(game, unit, 'boost').reduce((sum, status) => sum + status.amount, 0),
        // Temper: one stack of extra damage on each of this skill's non-affliction hits (see strike in apply).
        temper: statusesOf(game, unit, 'temper')[0] || null,
      };
      // Silence: the skill keeps only its damage, and using it costs them more health afterwards.
      const silence = statusesOf(game, unit, 'silence')[0];
      let effects = silence ? skill.effects.filter(effect => !ALLY_SIDE.has(effect.on) && DAMAGING.has(effect.type)) : skill.effects;
      // Used from Stealth, each hit deals `stealthBonus` more (Shuriken and each of Fukiya's hits).
      if (slowed) {
        effects = effects.filter(effect => effect.type !== 'bounce').map(effect => {
          if (!(effect.turns > 1 || effect.permanent || effect.endless || effect.lingers)) return effect;
          return { ...effect, turns: 1, permanent: false, endless: false, lingers: false };
        });
      }
      if (fromStealth && skill.stealthBonus) {
        effects = effects.map(effect => ((effect.type === 'damage' || effect.type === 'afflict') && !ALLY_SIDE.has(effect.on)
          ? { ...effect, amount: effect.amount + skill.stealthBonus } : effect));
      }
      const harmful = isHarmful(skill);
      const fast = harmful && statusesOf(game, unit, 'fastChannel')[0];
      ctx.fastChannel = Boolean(fast);
      ctx.silence = Boolean(silence);
      ctx.fromStealth = fromStealth;
      // Dagger Stab: a cast that will spend a Luck point on a bleed is a critical strike, so its damage pierces.
      ctx.lucky = effects.some(effect => effect.type === 'bleed' && (unit.luck || 0) >= (effect.luck || 0) && (effect.luck || 0) > 0);
      const owner = status => game.teams[status.casterSide]?.[status.casterSlot] || unit;
      const fromStatus = fromStatusOf;
      // Tentacle Counter (kito, Dec 28): the first harmful skill the snared character uses is countered, whoever it is
      // used on. It does nothing; they take the counter's damage and are blinded for every class of skill.
      const snare = harmful && !tagged(skill, 'Uncounterable') ? statusesOf(game, unit, 'snare')[0] : null;
      if (snare) {
        snare.until = game.turn;
        const kraken = owner(snare);
        events.push({ type: 'countered', actor: ref(unit), target: ref(kraken), name: skill.name, by: snare.skill, snare: true });
        game.log.push(`${kraken.fighter.name}'s ${snare.skill} counters ${unit.fighter.name}'s ${skill.name}.`);
        if (snare.amount) hurt(game, kraken, unit, snare.amount, fromStatus(snare), events, { fromSkill: true });
        if (snare.blindsAll && unit.alive) blind(game, kraken, unit, undefined, fromStatus(snare), events);
        windCrystal(game, unit, events);
        checkWinner(game);
        finishCast();
        sweep(game, events);
        return;
      }
      // Blinded: their next harmful skill (of the classes the blind names) misses and does nothing. The blind is used up.
      const sureHit = skill.cannotMiss || has(game, unit, 'fog');
      const blindness = harmful && !sureHit ? statusesOf(game, unit, 'blind').find(status => matches(status.against, classesOf(skill))) : null;
      if (blindness) {
        // A full blind (Metsubushi) ends after this skill whatever it was (see above); any other blind is used up now.
        if (!blindness.full) blindness.until = game.turn;
        events.push({ type: 'blindMiss', actor: ref(unit), name: skill.name, by: blindness.skill });
        game.log.push(`${unit.fighter.name} is blinded, so ${skill.name} misses.`);
        windCrystal(game, unit, events);
        checkWinner(game);
        finishCast();
        sweep(game, events);
        return;
      }
      // Fog and Ruse make the skill miss only the protected target, consuming that protection.
      if (harmful && !sureHit) {
        for (const target of [...hit]) {
          if (target.side === unit.side) continue;
          const fog = statusesOf(game, target, 'fog').find(status => {
            const phase = Math.floor((game.turn - status.at) / 2);
            return phase < 2 && phase !== status.usedPhase && matches([phase === 0 ? 'Physical' : 'Magical'], classesOf(skill));
          });
          const dodge = fog || statusesOf(game, target, 'ruse')[0];
          if (!dodge) continue;
          if (fog) fog.usedPhase = Math.floor((game.turn - fog.at) / 2);
          else dodge.until = game.turn;
          hit = hit.filter(other => other !== target);
          events.push({ type: 'dodge', actor: ref(unit), target: ref(target), name: skill.name, by: dodge.skill, all: !hit.length });
          game.log.push(`${target.fighter.name}'s ${dodge.skill}: ${unit.fighter.name}'s ${skill.name} misses ${target.fighter.name}.`);
        }
        if (!hit.length) {
          windCrystal(game, unit, events);
          checkWinner(game);
          finishCast();
          sweep(game, events);
          return;
        }
      }
      // Counter: the first harmful skill used on a countering enemy does nothing at all (unless it is Uncounterable).
      // The counter can hurt or stun the user back.
      if (harmful && !tagged(skill, 'Uncounterable')) {
        for (const target of hit) {
          if (target.side === unit.side) continue;
          const counter = statusesOf(game, target, 'counter').find(status => (!sureHit || !status.miss) && matches(status.against, classesOf(skill)));
          if (!counter) continue;
          if (!counter.every) counter.until = game.turn;
          // Evasion Guard's counter makes the skill miss: the guard plays on the Master who set it (`owner`).
          events.push({ type: 'countered', actor: ref(unit), target: ref(target), name: skill.name, by: counter.skill,
            ...(counter.miss ? { miss: true } : {}), owner: ref(owner(counter)) });
          game.log.push(counter.miss ? `${owner(counter).fighter.name}'s ${counter.skill}: ${unit.fighter.name}'s ${skill.name} misses.`
            : `${target.fighter.name}'s ${counter.skill} counters ${unit.fighter.name}'s ${skill.name}.`);
          if (counter.amount) hurt(game, owner(counter), unit, counter.amount + boostOf(game, owner(counter)), fromStatus(counter), events, { fromSkill: true });
          if (counter.stunTurns && unit.alive) {
            addStatus(game, owner(counter), unit, { type: 'stun', turns: counter.stunTurns }, fromStatus(counter), events);
          }
          if (counter.discount) discountFrom(game, counter, owner(counter), unit, events);
          const defender = owner(counter);
          if (counter.lightSwordDamage && defender.alive && defender.lightSwords) {
            defender.lightBarrierReady = true;
            lightSwordStrike(game, defender, unit, counter, events);
          }
          windCrystal(game, unit, events);
          checkWinner(game);
          finishCast();
          sweep(game, events);
          return;
        }
      }
      // The skill gets through: only now does it use up Fast Channel, end the user's earlier hold from this same skill
      // (Coil), and show that it is silenced. A counter (kito, Dec 29: "a counter should stop a skill in its tracks,
      // cancel it from working, then do something retaliatory") stops all of that above.
      if (silence) events.push({ type: 'silenced', actor: ref(unit), name: skill.name });
      if (fast) fast.until = game.turn;
      if (skill.exclusive) {
        for (const team of game.teams) for (const other of team) {
          for (const status of live(game, other)) {
            if (status.casterSide !== unit.side || status.casterSlot !== unit.slot || status.skillId !== skill.id) continue;
            status.until = game.turn;
            events.push({ type: 'cancel', target: ref(other), skill: status.skill, kind: status.kind, why: 'used again' });
          }
        }
      }
      // Reflect: a harmful skill used on a reflecting enemy lands on its user instead (unless it is Unreflectable).
      const landsOn = new Map();
      if (harmful && !tagged(skill, 'Unreflectable')) {
        for (const target of hit) {
          if (target.side === unit.side) continue;
          const reflect = statusesOf(game, target, 'reflect').find(status => matches(status.against, classesOf(skill)));
          if (!reflect) continue;
          // Reflecting Strike sends it to the enemy it marked, while that enemy is up and still marked.
          let to = unit;
          if (reflect.to) {
            to = unitAt(game, reflect.to);
            const mark = to?.alive && statusesOf(game, to, 'reflectMark').find(status => status.casterSide === reflect.casterSide && status.casterSlot === reflect.casterSlot);
            if (!mark) continue;
            mark.until = game.turn;
          }
          reflect.until = game.turn;
          landsOn.set(target, to);
          events.push({ type: 'reflected', actor: ref(unit), target: ref(target), name: skill.name, by: reflect.skill, to: ref(to) });
          game.log.push(`${target.fighter.name}'s ${reflect.skill} reflects ${unit.fighter.name}'s ${skill.name}.`);
        }
      }
      // Gatling Gun rolls each shot separately, with the regular cast's counters, misses and redirects.
      if (pairs) for (const shots of pairs) {
        shots.forEach((shot, index) => {
          const [target] = redirected(game, unit, [shot], skill);
          const effect = effects[index];
          if (!hit.includes(target) || !effect) return;
          const destinations = effect.on === 'self' ? [unit]
            : !effect.on || effect.on === 'target' ? [landsOn.get(target) || target]
            : redirected(game, unit, recipients(game, unit, effect, [target], skill), skill);
          for (const destination of destinations) apply(game, unit, destination, effect, skill, events, ctx);
        });
        checkWinner(game);
        if (game.winner !== null) break;
      }
      for (let cast = 0; !pairs && cast < (skill.hits || 1); cast++) {
        for (const target of hit) for (const effect of effects) if (!effect.on || effect.on === 'target') apply(game, unit, landsOn.get(target) || target, effect, skill, events, ctx);
        // Effects that land on someone else: a random enemy, the enemies who weren't targeted, the whole team...
        for (const effect of effects) {
          if (!effect.on || effect.on === 'target' || effect.on === 'self') continue;
          for (const other of redirected(game, unit, recipients(game, unit, effect, hit, skill), skill)) apply(game, unit, other, effect, skill, events, ctx);
        }
        for (const effect of effects) if (effect.on === 'self') apply(game, unit, unit, effect, skill, events, ctx);
        checkWinner(game);
        if (game.winner !== null) break;
      }
      // Life: a revive's longer cooldown starts with this use.
      // Gaze's mark: a new skill the Vampire Lord uses on a marked target steals health from them.
      if (game.winner === null) {
        for (const target of hit) {
          const mark = statusesOf(game, target, 'mark').find(status => status.casterSide === unit.side && status.casterSlot === unit.slot && status.at < game.turn);
          if (!mark || !target.alive) continue;
          mark.until = game.turn;
          leech(game, unit, target, mark.amount, { name: mark.skill, id: mark.skillId }, events);
          checkWinner(game);
        }
      }
      // Ink Supremacy: every enemy Kraken's harmful skills land on is blinded for Physical skills (not Tentacle Counter,
      // which blinds only who it counters). Ink Defense: whoever uses a harmful skill on Kraken while it's up is blinded too.
      if (game.winner === null && harmful) {
        if (unit.fighter.passive?.ink && !skill.inkless) {
          for (const target of hit) if (target.side !== unit.side && !landsOn.has(target)) blind(game, unit, target, ['Physical'], unit.fighter.passive, events, unit.fighter.passive.blindTurns);
        }
        for (const target of hit) {
          if (target.side === unit.side || landsOn.has(target) || !unit.alive) continue;
          const ink = statusesOf(game, target, 'redirect').find(status => status.blinds);
          if (ink) blind(game, target, unit, ['Physical'], { name: ink.skill, id: ink.skillId, icon: ink.icon }, events);
        }
      }
      if (game.winner === null) {
        windCrystal(game, unit, events);
        checkWinner(game);
      }
      if (ctx.revived && !perSkill(unit.fighter.skills[entry.skill])) {
        unit.readyAt[entry.skill] = game.turn + 2 * (effectiveSkill(game, unit, entry.skill).cooldown + 1);
      }
      if (silence && silence.amount && game.winner === null) {
        const caster = game.teams[silence.casterSide][silence.casterSlot] || unit;
        hurt(game, caster, unit, silence.amount, { name: silence.skill, id: silence.skillId }, events, { fromSkill: true });
        checkWinner(game);
      }
      // Katana: an enemy it hit who is down once her turn's skills are done (kito: "they die the same turn it's used on
      // them") gives her Smoke Bomb's Stealth again. kito, Dec 29: "make ninja toss another smoke bomb at her feet if she
      // gets a kill with katana": the event names the bomb, and the screen plays its toss and cloud.
      if (skill.killStealth) {
        afterTurn.push(() => {
          if (!unit.alive || game.winner !== null || !hit.some(target => target.side !== unit.side && !target.alive)) return;
          const bomb = unit.fighter.skills.find(slot => slot.id === skill.killStealth);
          if (!bomb) return;
          events.push({ type: 'restealth', target: ref(unit), skill: skill.name, by: bomb.name, bomb: bomb.id });
          game.log.push(`${skill.name} took down an enemy: ${bomb.name} puts ${unit.fighter.name} back in Stealth.`);
          for (const effect of bomb.effects) apply(game, unit, unit, effect, bomb, events, { scale: 1, bonus: 0 });
        });
      }
      finishCast();
      sweep(game, events);
      endSpentCaps(game, events);
    });
    for (const later of afterTurn) later();
    pendingShots(game,side,events);
    } finally {
      game.casting = false;
      delete game.resolvingSkill;
    }
    return events;
  }

  /**
   * Effects from earlier turns that act again as their caster ends a turn: afflictions, Regen, bleeds, channels,
   * Swarm of Bats, Flurry and Thunder's chain. Once per turn: when the turn's skills are used, or, on a turn with no
   * skills used (a pass), as the turn ends.
   */
  function endOfTurnEffects(game, side, events) {
    if (game.winner !== null || game.ticked === game.turn) return;
    game.ticked = game.turn;
    sweep(game, events);
    tick(game, side, events);
    sweep(game, events);
    checkWinner(game);
  }

  function endGarlandTurn(game, side, events) {
    for (const duel of game.duels || []) {
      const source = unitAt(game, duel.actor);
      const target = unitAt(game, duel.target);
      if (source.alive && target.alive && source.side === side) {
        hurt(game, source, target, duel.amount, duel.skill, events, { piercing: true, duelHit: true });
        garlandHeal(game, source, duel.heal, duel.skill, events);
        duel.remaining -= 1;
      }
      if (duel.remaining > 0 && source.alive && target.alive) continue;
      delete source.duel;
      delete target.duel;
      duel.ended = true;
      events.push({ type: 'duelEnd', actor: duel.actor, target: duel.target });
    }
    if (game.duels) game.duels = game.duels.filter(duel => !duel.ended);
    for (const unit of game.teams.flat()) {
      const passive = unit.fighter.passive;
      if (!unit.alive || !passive?.chaos) continue;
      if (side === unit.side || !passive.chaos.stackOnOwnTurn) {
        unit.chaos = Math.min(passive.chaos.max, (unit.chaos || 0) + 1);
        events.push({ type: 'chaos', target: ref(unit), chaos: unit.chaos });
      }
      if (unit.chaos && !ignoresHelp(game, unit)) garlandHeal(game, unit, unit.chaos * passive.chaos.heal, passive, events);
    }
    checkWinner(game);
  }

  /**
   * Reflect (Red Wizard, kito's sheet): "For each enemy countered, 'Dualcast' will cost 1 less random aether for 1 turn. If
   * all 3 enemies are countered, 'Dualcast' will be free to cast." The discount lasts through the user's next turn.
   */
  function discountFrom(game, counter, user, attacker, events) {
    if (!user?.alive) return;
    counter.countered = [...new Set([...(counter.countered || []), attacker.slot])];
    let status = live(game, user, 'discount').find(held => held.discountCast === counter.cast && held.casterSlot === user.slot);
    if (!status) {
      status = addStatus(game, user, user, { type: 'discount', turns: 1 }, { name: counter.skill, id: counter.skillId, icon: counter.icon, classes: counter.classes },
        events, { harmful: false, discountSkill: counter.discount, discountCast: counter.cast });
    }
    status.amount = counter.countered.length;
    status.free = counter.countered.length >= 3;
    const name = user.fighter.skills.find(skill => skill.id === counter.discount)?.name || 'its skill';
    events.push({ type: 'discount', target: ref(user), amount: status.amount, free: status.free, skill: name, invisible: status.invisible });
    game.log.push(status.free ? `${name} is free for ${user.fighter.name} next turn.` : `${name} costs ${status.amount} less random aether for ${user.fighter.name} next turn.`);
  }

  /** One round of the effects above, for the side whose turn it is. */
  function tick(game, side, events) {
    const again = new Set();
    const strikes = [];
    for (const team of game.teams) for (const unit of team) {
      for (const status of unit.statuses.slice()) {
        if (status.casterSide !== side || status.until <= game.turn || !unit.alive || unit.duel) continue;
        // Ongoing effects pause while their user is stunned or their target is invulnerable; Instant ones keep going.
        if (halted(game, status, unit)) continue;
        const source = game.teams[status.casterSide][status.casterSlot] || unit;
        if (source.duel) continue;
        const skill = { ...fromStatusOf(status), unignorable: status.unignorable };
        if (status.kind === 'garlandBlades' && status.at < game.turn && reachable(game, unit, skill)) {
          events.push({ type: 'channelPulse', actor: ref(source), target: ref(unit), skillId: status.skillId });
          bladeHit(game, source, unit, status.amount, status, skill, events);
        }
        if (['ricochet','barraging'].includes(status.kind)) {
          const move = source.fighter.skills.find(s=>s.id===status.skillId);
          if (status.kind === 'ricochet') {
            status.until = game.turn;
            if (!source.fighter.immediateBounce) {
              events.push({type:'channelPulse',actor:ref(source),target:ref(unit),skillId:move.id});
              hurt(game,source,unit,status.amount,move,events,{fromSkill:true});
            }
            markBoomerang(game,source,unit,move,events);
          } else {
            const foes = living(game,other(side)).filter(u=>reachable(game,u,move));
            if (foes.length) {
              const foe = pickOne(game,barrageTargets(game,source,foes));
              events.push({type:'channelPulse',actor:ref(source),target:ref(foe),skillId:move.id});
              barrageHit(game,source,foe,move,events,status);
            }
          }
          continue;
        }
        if (status.kind === 'afflict' && (!status.skipCastTick || status.at < game.turn)) {
          if (status.tickFx) events.push({ type: 'tickFx', actor: ref(source), target: ref(unit), skillId: status.skillId });
          const amount = status.venomHpPercent ? Math.round(unit.hp * (unit.hp >= 60 ? 0.20 : 0.10)) : status.amount;
          hurt(game, source, unit, amount + vsBonus(game, source, unit, status), status.halfDamage ? { ...skill, slowHits: new Set() } : skill, events, { affliction: true, noWrath: status.noWrath, noRotting: status.noRotting });
          if (status.damageDown) lowerDamage(game, source, unit, status.damageDown, skill, events);
          if (status.freezes && unit.alive && !ignores(game, unit, 'freeze')) {
            addStatus(game, source, unit, { type: 'freeze', turns: status.freezes }, skill, events);
            delayCooldowns(game, unit, status.freezes, events, skill);
          }
          if (status.burnAether) apply(game, source, unit, { type: 'burnAether' }, skill, events, {});
          if (status.hitStun && unit.alive && (status.unignorable || !ignores(game, unit, 'stun'))) {
            const stun = addStatus(game, source, unit, { type: 'stun', turns: status.hitStun, only: status.hitStunOnly }, skill, events);
            if (stun) game.log.push(`${status.skill} stuns ${unit.fighter.name}'s ${status.hitStunOnly ? `${status.hitStunOnly} skills` : 'skills'}.`);
          }
        }
        if (status.kind === 'randomFollowup') {
          const targets = recipients(game, source, { type: 'damage', on: 'randomEnemy' }, [], skill);
          for (const target of targets) {
            events.push({ type: 'channelPulse', actor: ref(source), target: ref(target), skillId: status.skillId });
            hurt(game, source, target, status.amount, { ...skill, repeatHitBonus: status.repeatHitBonus }, events, { fromSkill: true });
          }
        }
        // A mark on its last turn strikes as its user ends that turn (after the other effects, below).
        if (status.kind === 'timedHit' && status.until - game.turn <= 2) strikes.push({ status, unit });
        if (status.kind === 'regen') regen(game, source, unit, status.amount, skill, events);
        if (status.kind === 'mend') mend(game, source, unit, status.amount, skill, events);
        if (status.kind === 'guardian') mend(game, source, unit, status.amount, { ...skill, id: status.skillId }, events, { guardian: true });
        if (status.kind === 'bleed') {
          hurt(game, source, unit, status.amount, status.halfDamage ? { ...skill, slowHits: new Set() } : skill,
            events, { piercing: true, noWrath: status.noWrath });
        }
        if (status.kind === 'channel') {
          if (status.beam) events.push({ type: 'channelPulse', actor: ref(source), target: ref(unit), skillId: status.skillId });
          status.hitsLeft = Math.max(0, (status.hitsLeft || 0) - 1);
          channelTick(game, source, unit, status, skill, events, status.hitsLeft === 0);
          if (!status.hitsLeft) status.until = game.turn;
        }
        if (status.kind === 'leech') {
          // Swarm of Bats strikes again: once per caster, before the first steal.
          const key = `${status.casterSide}-${status.casterSlot}-${status.skillId}`;
          if (!again.has(key)) {
            again.add(key);
            events.push({ type: 'cast', actor: ref(source), skillId: status.skillId, characterId: source.id, name: status.skill,
              harmful: true, targets: [], again: true });
          }
          leech(game, source, unit, status.amount + (unit.hp <= LOW_HP ? status.low || 0 : 0), skill, events);
        }
        if (status.kind === 'bounce') {
          // Shield Throw's shield bounces once, to an enemy it didn't hit, at random. Jumping to a new enemy is a new
          // target, so it skips invulnerable ones (and Stealth); with no one to bounce to, it comes back with nothing.
          status.until = game.turn;
          const open = living(game, status.enemySide).filter(enemy => !status.struck.includes(enemy.slot) && !stealthed(game, enemy) &&
            (status.bypassing || !invulnerable(game, enemy, skill)));
          if (!open.length) continue;
          const next = pickOne(game, open);
          const thrown = { ...skill, effects: status.carries };
          events.push({ type: 'cast', actor: ref(unit), skillId: status.skillId, characterId: unit.id, name: status.skill,
            harmful: true, targets: [ref(next)], bounced: true, from: { side: status.enemySide, slot: status.struck[0] } });
          for (const effect of status.carries || []) apply(game, unit, next, effect, thrown, events, { scale: 1, bonus: 0 });
          continue;
        }
        if (status.kind === 'chain') {
          const unstruck = living(game, status.enemySide).filter(enemy => !status.struck.includes(enemy.slot));
          if (!unstruck.length) { status.until = game.turn; continue; }
          // Jumping to a new enemy is a new target, so it skips invulnerable ones unless the skill is Bypassing.
          const open = unstruck.filter(enemy => !stealthed(game, enemy) && (status.bypassing || !invulnerable(game, enemy, skill)));
          if (!open.length) continue;
          const next = pickOne(game, open);
          status.struck.push(next.slot);
          events.push({ type: 'cast', actor: ref(unit), skillId: status.skillId, characterId: unit.id, name: status.skill,
            harmful: true, targets: [ref(next)], chained: true });
          hurt(game, unit, next, status.amount, skill, events, { piercing: status.piercing, fromSkill: true });
        }
      }
    }
    // Marks that stun strike first, so a War Missiles mark expiring the same turn gets its bonus on the stunned enemy.
    strikes.sort((a, b) => (b.status.stunTurns ? 1 : 0) - (a.status.stunTurns ? 1 : 0));
    for (const { status, unit } of strikes) {
      if (status.until <= game.turn) continue;
      detonate(game, status, unit, events);
      checkWinner(game);
      if (game.winner !== null) return;
    }
    for (const unit of living(game, side)) regenerate(game, unit, events);
  }

  /**
   * Warmech's Regenerator (kito's sheet, Dec 30): "Warmech heals 10 health every turn, reduced to 5 while at 50 health or
   * below. Any excess healing beyond 100 health is converted into destructible defense, up to a maximum of 30 destructible
   * defense from this passive." It heals as he ends each of his turns. The defense stays until it is broken, and the
   * passive's defense never holds more than 30 at once. Blocked healing heals nothing and gives no defense.
   */
  function regenerate(game, unit, events) {
    const passive = unit.fighter.passive;
    const regen = passive?.regenerator;
    if (!regen || !unit.alive) return;
    if (has(game, unit, 'healBlock')) return;
    const amount = unit.hp <= (regen.lowAt ?? LOW_HP) ? regen.low ?? regen.amount : regen.amount;
    const healed = restoreHealth(game, unit, amount);
    const excess = Math.round(amount * healingMultiplier(game, unit)) - healed;
    events.push({ type: 'regenerate', target: ref(unit), skillId: passive.id });
    events.push({ type: 'heal', target: ref(unit), amount: healed, hp: unit.hp, skill: passive.name });
    if (healed) game.log.push(`${unit.fighter.name}'s ${passive.name} heals ${unit.fighter.name} for ${healed}.`);
    if (excess <= 0 || !regen.defenseMax) return;
    const held = live(game, unit, 'defense').find(status => status.skillId === passive.id);
    const room = regen.defenseMax - (held ? held.left : 0);
    const add = Math.min(excess, room);
    if (add <= 0) return;
    if (held) {
      held.left += add; held.amount = held.left;
      events.push({ type: 'status', target: ref(unit), kind: 'defense', harmful: false, skill: passive.name });
    } else {
      addStatus(game, unit, unit, { type: 'defense', amount: add, permanent: true }, { ...passive, classes: ['Tactical', 'Instant'] }, events, { harmful: false });
    }
    events.push({ type: 'defenseUp', target: ref(unit), amount: add, skill: passive.name });
    game.log.push(`${unit.fighter.name}'s ${passive.name} turns ${add} extra healing into destructible defense.`);
  }

  /** Pass the turn: ongoing effects act (if they haven't yet), effects that ran out end, and the new side gains aether. */
  function endTurn(game) {
    const events = [];
    if (game.winner !== null) return events;
    for (const unit of game.teams[active(game)]) {
      if (unit.consecutivePairs && unit.usedAt?.[unit.lastSkill?.id] !== game.turn) unit.consecutivePairs = 0;
    }
    endOfTurnEffects(game, active(game), events);
    pendingShots(game,active(game),events);
    hydraEndTurn(game, active(game), events);
    if (game.winner !== null) return events;
    endGarlandTurn(game, active(game), events);
    if (game.winner !== null) return events;
    settlePain(game, active(game), events);
    if (game.winner !== null) return events;
    // Sleep (kito, Dec 27): a sleeping character's cooldowns are paralyzed. A turn they spend asleep doesn't count
    // toward any cooldown, so whatever is cooling down picks up where it stopped once they wake.
    const sleepers = living(game, active(game)).filter(unit => has(game, unit, 'sleep') || has(game,unit,'paralyzed'));
    const turnAsleep = game.turn;
    game.turn += 1;
    for (const team of game.teams) for (const unit of team) if (unit.returnUntil < game.turn) unit.returns = 0;
    for (const unit of sleepers) pauseCooldowns(game, unit, turnAsleep);
    const side = active(game);
    for (const team of game.teams) for (const unit of team) {
      if (!unit.banishedUntil || unit.banishedUntil > game.turn) continue;
      delete unit.banishedUntil;
      unit.alive = true;
      events.push({ type: 'returnFromBanish', target: ref(unit), hp: unit.hp });
    }
    sweep(game, events);
    for (const team of game.teams) for (const unit of team) {
      // Backflip: a Luck point when it ends.
      for (const status of unit.statuses) if (status.until <= game.turn && status.luckOnEnd && unit.alive) addLuck(unit, status.luckOnEnd, events);
      if (unit.alive && unit.fighter.sprite?.frames.release &&
          unit.statuses.some(status => status.mode === 'steelskin' && status.until <= game.turn)) {
        events.push({ type: 'steelskinEnd', target: ref(unit) });
      }
      unit.statuses = unit.statuses.filter(status => status.until > game.turn);
    }
    checkWinner(game);
    if (game.winner === null) releaseLightSwords(game, side, events);
    if (game.winner === null) {
      for (const unit of living(game, side)) awakeningDefense(game, unit, awakeningOf(game, unit), events);
      for (const unit of living(game, side)) {
        rollAffinity(game, unit);
        rollArrow(game, unit);
      }
      // Ninja Tools: slot 3 takes out a different tool as each of her turns starts.
      for (const unit of living(game, side)) {
        const tool = rollTool(game, unit);
        if (tool) events.push({ type: 'equip', target: ref(unit), anim: `equip-${tool.tool}`, skill: tool.name });
      }
      const gained = gain(game, side, living(game, side).length);
      // Jack of All Trades: each living character brings one of the new aether; the Red Mage's picks her slot 1 skill.
      living(game, side).forEach((unit, i) => {
        if (!unit.fighter.passive?.jack || !gained[i]) return;
        unit.jack = gained[i];
        events.push({ type: 'jack', target: ref(unit), aether: gained[i], skill: skillAt(game, unit, 0).name });
      });
      events.push({ type: 'gain', side, types: gained });
    }
    return events;
  }

  function exchange(game, side, from, to) {
    if (side !== active(game) || !AETHER.includes(from) || !AETHER.includes(to) || from === to ||
        game.aether[side][from] < EXCHANGE_COST) return false;
    game.aether[side][from] -= EXCHANGE_COST;
    game.aether[side][to] += 1;
    return true;
  }

  function surrender(game, side) {
    if (game.winner === null) game.winner = other(side);
  }

  // Roughly how hard a skill hits, for the practice opponent's choices.
  function threat(game, unit, skill) {
    let score = 0;
    const hits = skill.consecutivePairs ? gatlingRounds(game, unit, skill) : skill.hits || 1;
    for (const effect of skill.effects) {
      if (effect.type === 'randomFollowup') score += effect.amount * (effect.turns - 1);
      if (effect.on === 'self') continue;
      if (effect.type === 'damage') score += effect.amount * (skill.scale || 1) * hits;
      if (effect.type === 'limitDamage') score += unit.limit;
      if (effect.type === 'afflict') score += (effect.now ?? effect.amount) + (effect.once ? 0 : effect.amount * ((effect.turns || 1) - 1));
      if (['channel', 'garlandBlades', 'garlandDuel'].includes(effect.type)) {
        score += effect.amount * (effect.endless ? 3 : effect.turns || 1);
      }
      if (effect.type === 'chain') score += effect.amount * 2;
      if (effect.type === 'comboStrike') score += effect.perPoint * unit.combo;
      if (effect.type === 'stun' || effect.type === 'sleep' || effect.type === 'boltStun' || effect.type === 'slow') score += 12;
      if (effect.type === 'execute') score += MAX_HP;
      if (effect.type === 'bleed' && unit.luck >= (effect.luck || 0)) score += effect.amount * effect.turns;
      if (effect.type === 'steal') score += 8;
      if (effect.type === 'leech') score += effect.amount * (effect.turns || 1);
      if (effect.type === 'freeze' || effect.type === 'mark') score += 6;
      if (effect.type === 'caltrops') score += 6;
      if (effect.type === 'blind') score += effect.full ? 10 : 6;
      if (effect.type === 'silence' || effect.type === 'taunt') score += 6;
      if (effect.type === 'timedHit') score += effect.amount * 0.8 + (effect.stun ? 10 : 0);
    }
    if (skill.target === 'enemies' || skill.target === 'everyone') score *= 1.5;
    if (skill.target === 'twoEnemies' || skill.target === 'randomEnemies') score *= 1.3;
    if (skill.bonus) score += skill.bonus.damage * modeStacks(game, unit, skill.bonus.mode);
    if (affinityMatch(unit, skill)) score += 20;
    return score;
  }

  /** The practice opponent: guards when hurt, otherwise uses its hardest-hitting skill it can afford. */
  function botPlan(game, side = active(game)) {
    const plan = [];
    const costs = [];
    const tryAdd = (unit, index, target, target2 = null) => {
      const skill = effectiveSkill(game, unit, index);
      if (!usable(game, unit, index).ok || !affordable(game.aether[side], [...costs, ...skill.cost])) return false;
      costs.push(...skill.cost);
      plan.push({ slot: unit.slot, skill: index, target: target ? ref(target) : ref(unit), ...(target2 ? { target2: ref(target2) } : {}) });
      return true;
    };
    for (const unit of living(game, side)) {
      const skills = unit.fighter.skills.map((skill, index) => ({ skill: effectiveSkill(game, unit, index), index })).filter(({ skill }) => !skill.empty);
      if (unit.fighter.passive?.sixfold) {
        const order = unit.hp <= 40 ? [3, 0, 2, 1] : [0, 2, 1, 3];
        if (order.some(index => tryAdd(unit, index))) continue;
      }
      const guard = skills.find(({ skill }) => !isHarmful(skill) && skill.effects.some(effect => effect.type === 'invulnerable' || effect.type === 'stealth'));
      if (unit.hp <= 40 && guard && tryAdd(unit, guard.index)) continue;
      const attacks = skills.filter(({ skill }) => isHarmful(skill)).sort((a, b) => threat(game, unit, b.skill) - threat(game, unit, a.skill));
      for (const { index } of attacks) {
        const { mode, candidates: all } = targets(game, unit, index);
        // Focused Holy can also be used on an ally: as an attack, only on an enemy.
        const candidates = all.filter(candidate => candidate.side !== side || effectiveSkill(game, unit, index).target !== 'anyone');
        if (!candidates.length) continue;
        const weakest = [...candidates].sort((a, b) => a.hp - b.hp);
        const target = mode === 'one' || mode === 'two' ? weakest[0] : null;
        if (tryAdd(unit, index, target, mode === 'two' ? weakest[1] : null)) break;
      }
    }
    return { plan, payment: autoPayment(game.aether[side], costs) || [] };
  }

  return {
    AETHER, AETHER_WORDS, COST_TYPES, MAX_HP, maxHealth, EXCHANGE_COST, ITEMS, HARMFUL, DAMAGING, DAMAGE_CLASSES, ACTION_TYPES, TAGS, IGNORES,
    TETRA_PRESENTATION, summonPresentation, barrettSummonSkill, fatChocoboSkill, limitBreak, classesOf, actionOf, tagged, bypassing, halted, effectsOn, stealthed, sided, stunnedClass,
    LOW_HP, create, active, unitAt, living, statusesOf, has, invulnerable, stunned, blocked, skillAt, modeStacks, total, affordable, autoPayment, targets, usable,
    cooldownLeft, effectiveSkill, affinityMatch, planCosts, checkPlan, checkPayment, execute, endTurn, exchange, surrender,
    botPlan, isHarmful, seeded, applyTurn, replay,
  };
}));
