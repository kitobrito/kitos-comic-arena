/* Character Maker for Comic Arena and Pokémon Arena (admins only).
   One list of every effect, target and class the shared battle engine (battleLogic.js) understands in a
   general way, each with a short explanation, in each arena's own words. The maker page, the server
   (arena-maker.cjs) and the tests all use this file, so what the page offers is exactly what the server
   accepts and what battles play.
   A made skill is written in the same shape as the skills in characters.js: { id, name, skilldescription,
   energy, target, cooldown, classes, effects: [...] }, where each effect is one the engine already runs
   (damage, heal, apply_status with settings, cleanse_statuses, drain_chakra...). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaMaker = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const POKEMON_TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground',
    'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

  const ACTION_TEXT = {
    Instant: 'Happens at once. Any effect it leaves keeps going even if the user is stunned or the target becomes invulnerable.',
    Ongoing: 'An effect that lasts. It pauses while the user is stunned or the target is invulnerable, and picks up again after. (Called Action before.)',
    Control: 'An effect that lasts. It ends for good if the user is stunned or the target becomes invulnerable.',
    Channeled: 'Like Control, and it also ends if the user uses another skill while it is going.',
  };
  const TAG_TEXT = {
    Invisible: 'The enemy team can\'t see it was used or what it put on anyone until it shows itself.',
    Bypassing: 'Ignores invulnerability: it lands on a target that is invulnerable.',
    Uncounterable: 'Counter effects can\'t stop it.',
    Unreflectable: 'Reflect effects can\'t send it back.',
    Unremovable: 'Its harmful effects can\'t be cleansed off.',
    Passive: 'Not used by hand: it is always on, or starts by itself. Only skills already passive in the game have it; the maker can\'t make a new passive.',
  };

  // Each arena's own words for the same engine.
  const ARENAS = {
    comic: {
      id: 'comic', name: 'Comic Arena', universe: 'marvel', page: '/character-maker',
      energy: [
        { value: 'Taijutsu', name: 'Green' }, { value: 'Bloodline', name: 'Red' }, { value: 'Ninjutsu', name: 'Blue' },
        { value: 'Genjutsu', name: 'White' }, { value: 'Random', name: 'Random (any colour)' },
      ],
      damage: [
        { name: 'Physical', text: 'Physical damage. Some effects only protect against, or only boost, Physical skills.' },
        { name: 'Energy', text: 'Energy damage, like blasts and beams. Some effects only protect against Energy skills.' },
        { name: 'Mental', text: 'Mind and willpower. Some effects only stop Mental skills.' },
        { name: 'Affliction', text: 'Affliction damage goes past damage reduction and destructible defense.' },
        { name: 'Strategic', text: 'A skill that does no damage of its own: buffs, protection, tricks.' },
      ],
      range: [
        { name: 'Melee', text: 'Up close. Some effects only stop Melee skills.' },
        { name: 'Ranged', text: 'From a distance. Some effects only stop Ranged skills.' },
      ],
      universes: [
        { value: 'marvel', name: 'Marvel' }, { value: 'dc', name: 'DC' }, { value: 'image', name: 'Image' },
        { value: 'star-wars', name: 'Star Wars' }, { value: 'aliens-vs-predator', name: 'Aliens vs Predator' },
        { value: 'the-boys', name: 'The Boys' }, { value: 'other', name: 'Other' },
      ],
      roles: ['damage', 'assassin', 'bruiser', 'tank', 'support', 'controller', 'specialist', 'hybrid'],
      newsTitle: name => `New character: ${name}`,
    },
    pokemon: {
      id: 'pokemon', name: 'Pokémon Arena', universe: 'pokemon', page: '/pokemon-character-maker',
      energy: [
        { value: 'Taijutsu', name: 'Green' }, { value: 'Bloodline', name: 'Red' }, { value: 'Ninjutsu', name: 'Blue' },
        { value: 'Genjutsu', name: 'Yellow' }, { value: 'Random', name: 'Random (any colour)' },
      ],
      damage: [
        { name: 'Physical', text: 'A physical move. Some effects only protect against, or only boost, Physical moves.' },
        { name: 'Special', text: 'A special move. Some effects only protect against Special moves.' },
        { name: 'Affliction', text: 'Affliction damage goes past damage reduction and destructible defense. Shown as Special too.' },
        { name: 'Strategic', text: 'A move that does no damage of its own: buffs, protection, tricks.' },
      ],
      range: [],
      types: POKEMON_TYPES,
      roles: ['spike-dps', 'aoe-dps', 'dot-dps', 'fast-dps', 'bruiser', 'tank', 'controller', 'disruptor', 'heal-support', 'shield-support', 'specialist', 'hybrid'],
      newsTitle: name => `New Pokémon: ${name}`,
    },
  };
  const ACTIONS = Object.keys(ACTION_TEXT);
  const TAGS = Object.keys(TAG_TEXT);

  // Who the player aims the skill at.
  const TARGETS = [
    { id: 'single-enemy', name: 'One enemy', text: 'The player picks one enemy.' },
    { id: 'all-enemy', name: 'All enemies', text: 'Every enemy at once, no picking.' },
    { id: 'random-enemy', name: 'A random enemy', text: 'One enemy picked at random when it lands.' },
    { id: 'self', name: 'Themselves', text: 'Only the user.' },
    { id: 'single-ally', name: 'One ally (not themselves)', text: 'The player picks a teammate other than the user.' },
    { id: 'self-or-single-ally', name: 'Themselves or one ally', text: 'The player picks the user or a teammate.' },
    { id: 'all-allies', name: 'Their whole team', text: 'The user and every teammate at once.' },
    { id: 'single-ally-or-dead-ally', name: 'One ally, standing or fallen', text: 'The player picks a teammate, including one who has been defeated. Use it with Bring back.' },
    { id: 'single-character', name: 'Anyone', text: 'The player picks any one character, enemy or ally.' },
    { id: 'single-enemy-or-ally', name: 'One enemy or one ally', text: 'The player picks one enemy or one teammate.' },
  ];

  // Who an effect lands on, next to the skill's target.
  const SCOPES = [
    { id: 'target', name: 'The target', text: 'Whoever the skill is aimed at (every one of them, for skills that hit a group).' },
    { id: 'self', name: 'The user', text: 'The character using the skill.' },
    { id: 'all-enemy', name: 'All enemies', text: 'Every enemy, whoever the skill is aimed at.' },
    { id: 'other-enemies', name: 'The other enemies', text: 'Every enemy except the target.' },
    { id: 'random-enemy', name: 'A random enemy', text: 'One enemy picked at random.' },
    { id: 'random-other-enemy', name: 'A random different enemy', text: 'One enemy picked at random who isn\'t the target.' },
    { id: 'all-allies', name: 'The user\'s whole team', text: 'The user and every teammate.' },
    { id: 'all-allies-except-target', name: 'The user\'s team except the target', text: 'For skills aimed at an ally: everyone on the team but them.' },
  ];

  // Numbers: { key, label, kind: 'int', min, max, default } · { kind: 'bool' } · { kind: 'select', options }.
  const n = (key, label, min, max, extra) => Object.assign({ key, label, kind: 'int', min, max, default: min }, extra || {});
  const turns = n('duration', 'Turns', 1, 10, { default: 1, help: 'How many of the user\'s turns it lasts.' });
  const harmful = { harmful: true };

  // A lasting status: the maker writes it as apply_status with a status id of its own and these settings.
  // `meta(p)` gives the engine settings; `tip(p)` is the line shown on the character while it lasts.
  const EFFECTS = {
    damage: {
      name: 'Damage', text: 'Deals damage. Damage reduction and destructible defense take some of it, unless it is piercing or Affliction.',
      params: [n('amount', 'Damage', 0, 200, { default: 20 }), { key: 'piercing', label: 'Piercing (ignores damage reduction)', kind: 'bool' },
        { key: 'breaksDefense', label: 'Ignores destructible defense', kind: 'bool' }],
      build: p => effect('damage', { amount: p.amount }, Object.assign({}, p.piercing ? { ignoreDamageReduction: true } : {}, p.breaksDefense ? { ignoreDestructibleDefense: true } : {})),
      say: p => `deals ${p.amount}${p.piercing ? ' piercing' : ''} damage`,
    },
    affliction: {
      name: 'Affliction damage', text: 'Damage that goes past damage reduction and destructible defense.',
      params: [n('amount', 'Damage', 0, 200, { default: 15 })],
      build: p => effect('damage', { amount: p.amount }, { afflictionDamage: true, ignoreDamageReduction: true, ignoreDestructibleDefense: true }),
      say: p => `deals ${p.amount} affliction damage`,
    },
    steal: {
      name: 'Steal health', text: 'Deals damage and heals the user for the damage dealt.',
      params: [n('amount', 'Damage', 1, 200, { default: 15 })],
      build: p => effect('health_steal_damage', { amount: p.amount }),
      say: p => `steals ${p.amount} health`,
    },
    execute: {
      name: 'Defeat if low', text: 'Defeats the character at once if their health is at or below the number.',
      params: [n('threshold', 'Health at or below', 1, 99, { default: 15 })],
      build: p => effect('execute_below_hp', { threshold: p.threshold }),
      say: p => `defeats them if they have ${p.threshold} health or less`,
    },
    heal: {
      name: 'Heal', text: 'Gives back health, up to their most.',
      params: [n('amount', 'Health', 1, 100, { default: 20 })],
      build: p => effect('heal', { amount: p.amount }),
      say: p => `heals ${p.amount} health`,
    },
    healthLoss: {
      name: 'Health loss', text: 'Takes away health directly: nothing reduces or blocks it. Often used as a cost on the user.',
      params: [n('amount', 'Health', 1, 100, { default: 10 })],
      build: p => effect('HealthLoss', { amount: p.amount }),
      say: p => `loses ${p.amount} health`,
    },
    revive: {
      name: 'Bring back', text: 'Brings a defeated ally back with this much health. Aim the skill at "One ally, standing or fallen" so a defeated ally can be picked.',
      params: [n('amount', 'Health', 1, 100, { default: 30 })],
      build: p => effect('revive', { amount: p.amount }),
      say: p => `brings them back with ${p.amount} health`,
    },
    stun: {
      name: 'Stun', text: 'They can\'t use skills (or only the chosen classes) while it lasts.',
      params: [turns, { key: 'classes', label: 'Only these classes (leave all unticked: every skill)', kind: 'classes' }],
      lasting: true,
      build: (p, s) => p.classes && p.classes.length
        ? status(s, p, Object.assign({ cannotUseSkillClasses: p.classes.map(c => c.toLowerCase()), stunLikeEffect: true }, harmful), `This character can't use ${p.classes.join(' or ')} skills.`)
        : effect('apply_status', { statusId: 'stunned', duration: p.duration }, { harmful: true, cannotUseSkills: true, tooltipText: 'This character is stunned.' }),
      say: p => `stuns ${p.classes && p.classes.length ? p.classes.join(' and ') + ' skills' : 'them'} for ${turnsWord(p.duration)}`,
    },
    stopHarmful: {
      name: 'Can\'t use harmful skills', text: 'They can still use skills that help, but not ones that hurt an enemy.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, Object.assign({ cannotUseHarmfulSkills: true }, harmful), 'This character can\'t use harmful skills.'),
      say: p => `stops them using harmful skills for ${turnsWord(p.duration)}`,
    },
    silence: {
      name: 'Silence', text: 'Their skills still deal damage, but every other effect of their skills (healing, stuns, protection...) does nothing.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, Object.assign({ silenceNonDamageEffects: true }, harmful), 'This character\'s skills only deal damage.'),
      say: p => `silences them for ${turnsWord(p.duration)}`,
    },
    invulnerable: {
      name: 'Invulnerable', text: 'Harmful skills can\'t target or affect them, unless the skill is Bypassing.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, { invulnerable: true }, 'This character is invulnerable.'),
      say: p => `makes them invulnerable for ${turnsWord(p.duration)}`,
    },
    reduction: {
      name: 'Damage reduction', text: 'Damage they take is lowered by this much each time. Piercing and Affliction damage go past it, unless it is unpierceable.',
      params: [turns, n('amount', 'Less damage', 1, 100, { default: 10 }), { key: 'percent', label: 'The number is a percent', kind: 'bool' },
        { key: 'unpierceable', label: 'Unpierceable (piercing damage is reduced too)', kind: 'bool' }],
      lasting: true,
      build: (p, s) => {
        const key = (p.unpierceable ? 'unpierceableDamageReduction' : 'damageReduction') + (p.percent ? 'Percent' : 'Flat');
        return status(s, p, { [key]: p.amount }, `This character takes ${p.amount}${p.percent ? '%' : ''} less damage${p.unpierceable ? ', even from piercing damage' : ''}.`);
      },
      say: p => `gives ${p.amount}${p.percent ? '%' : ''}${p.unpierceable ? ' unpierceable' : ''} damage reduction for ${turnsWord(p.duration)}`,
    },
    defense: {
      name: 'Destructible defense', text: 'A shield of points that soaks up damage before health. It goes when the points run out or the turns end.',
      params: [n('duration', 'Turns', 1, 99, { default: 99, help: '99 means until it is broken.' }), n('amount', 'Points', 1, 200, { default: 20 })],
      lasting: true,
      build: (p, s) => status(s, p, { destructibleDefensePoints: p.amount }, `This character has ${p.amount} points of destructible defense.`),
      say: p => `gives ${p.amount} destructible defense`,
    },
    overTime: {
      name: 'Damage every turn', text: 'Deals damage at the end of each of the user\'s turns while it lasts.',
      params: [n('duration', 'Turns', 2, 10, { default: 3 }), n('amount', 'Damage each turn', 1, 100, { default: 10 }),
        { key: 'afflict', label: 'Affliction (goes past damage reduction and destructible defense)', kind: 'bool' },
        { key: 'now', label: 'The first hit lands at once', kind: 'bool' }],
      lasting: true,
      build: (p, s) => status(s, p, Object.assign({ turnEndDamage: p.amount, turnEndTrigger: 'source_turn', turnDurationAnchor: 'source_turn' },
        p.afflict ? { afflictionDamage: true } : {}, p.now ? { triggerOnApply: true } : {}, harmful), `This character takes ${p.amount}${p.afflict ? ' affliction' : ''} damage each turn.`),
      say: p => `deals ${p.amount}${p.afflict ? ' affliction' : ''} damage each turn for ${turnsWord(p.duration)}`,
    },
    healOverTime: {
      name: 'Heal every turn', text: 'Heals at the end of each turn while it lasts.',
      params: [n('duration', 'Turns', 2, 10, { default: 3 }), n('amount', 'Health each turn', 1, 100, { default: 10 })],
      lasting: true,
      build: (p, s) => status(s, p, { turnEndHealFlat: p.amount }, `This character heals ${p.amount} health each turn.`),
      say: p => `heals ${p.amount} health each turn for ${turnsWord(p.duration)}`,
    },
    stronger: {
      name: 'Deal more damage', text: 'Their skills that deal damage deal this much more.',
      params: [turns, n('amount', 'More damage', 1, 50, { default: 10 })], lasting: true,
      build: (p, s) => status(s, p, { damageBonusFlat: p.amount }, `This character deals ${p.amount} more damage.`),
      say: p => `makes their damaging skills deal ${p.amount} more for ${turnsWord(p.duration)}`,
    },
    weaker: {
      name: 'Deal less damage', text: 'Their skills that deal damage deal this much less.',
      params: [turns, n('amount', 'Less damage', 1, 50, { default: 10 })], lasting: true,
      build: (p, s) => status(s, p, Object.assign({ DamageDebuff: p.amount }, harmful), `This character deals ${p.amount} less damage.`),
      say: p => `makes their damaging skills deal ${p.amount} less for ${turnsWord(p.duration)}`,
    },
    exposed: {
      name: 'Take more damage', text: 'Damage they take is raised by this much each time.',
      params: [turns, n('amount', 'More damage taken', 1, 50, { default: 5 })], lasting: true,
      build: (p, s) => status(s, p, Object.assign({ damageTakenBonusFlat: p.amount }, harmful), `This character takes ${p.amount} more damage.`),
      say: p => `makes them take ${p.amount} more damage for ${turnsWord(p.duration)}`,
    },
    taunt: {
      name: 'Taunt', text: 'Enemies who can must aim their harmful skills at this character.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, { taunt: true }, 'Enemies must target this character.'),
      say: p => `makes enemies target them for ${turnsWord(p.duration)}`,
    },
    evade: {
      name: 'Chance to dodge', text: 'Each harmful skill aimed at them has this chance to miss.',
      params: [turns, n('amount', 'Chance (%)', 5, 100, { default: 25 })], lasting: true,
      build: (p, s) => status(s, p, { evadeChancePercent: p.amount }, `This character has a ${p.amount}% chance to dodge harmful skills.`),
      say: p => `gives a ${p.amount}% chance to dodge for ${turnsWord(p.duration)}`,
    },
    healBlock: {
      name: 'Can\'t be healed', text: 'Healing does nothing to them while it lasts.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, Object.assign({ healReceivedMultiplier: 0 }, harmful), 'This character can\'t be healed.'),
      say: p => `stops them being healed for ${turnsWord(p.duration)}`,
    },
    counter: {
      name: 'Counter', text: 'The next harmful skill an enemy uses on them is stopped and does nothing, unless it is Uncounterable. It is used up after one counter.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, { counterCancelsSkill: true, triggerOnEnemyHarmfulSkill: true }, 'The next harmful skill used on this character is countered.'),
      say: p => `counters the next harmful skill used on them (${turnsWord(p.duration)})`,
    },
    reflect: {
      name: 'Reflect', text: 'The next harmful skill used on them is sent back at whoever used it, unless it is Unreflectable.',
      params: [turns], lasting: true,
      build: (p, s) => status(s, p, { reflectNextIncomingSkill: true }, 'The next harmful skill used on this character is reflected.'),
      say: p => `reflects the next harmful skill used on them (${turnsWord(p.duration)})`,
    },
    costMore: {
      name: 'Skills cost more', text: 'Their skills cost this much more random energy.',
      params: [turns, n('amount', 'More random energy', 1, 3, { default: 1 })], lasting: true,
      build: (p, s) => status(s, p, Object.assign({ randomCostIncrease: p.amount }, harmful), `This character's skills cost ${p.amount} more random energy.`),
      say: p => `makes their skills cost ${p.amount} more random energy for ${turnsWord(p.duration)}`,
    },
    mark: {
      name: 'Mark (a named state)', text: 'Puts a named state on them that does nothing by itself. Other effects can then check for it with "Only if they have", like a mark that a later skill exploits.',
      params: [turns, { key: 'label', label: 'Name of the state', kind: 'text', max: 30 }], lasting: true,
      build: (p, s) => status(s, p, Object.assign({}, p.onEnemy ? harmful : {}), `${p.label || 'Marked'}.`),
      say: p => `marks them with ${p.label || 'a state'} for ${turnsWord(p.duration)}`,
    },
    cleanse: {
      name: 'Cleanse', text: 'Removes harmful effects (or helpful ones, from an enemy).',
      params: [{ key: 'kind', label: 'What it removes', kind: 'select', options: [{ value: 'harmful', name: 'Harmful effects (on allies)' }, { value: 'helpful', name: 'Helpful effects (on enemies)' }] }],
      build: p => p.kind === 'helpful'
        ? effect('cleanse_statuses', { count: 0, helpfulOnly: true })
        : effect('cleanse_harmful', { count: 99 }),
      say: p => `removes ${p.kind === 'helpful' ? 'helpful' : 'harmful'} effects`,
    },
    breakDefense: {
      name: 'Destroy destructible defense', text: 'Removes all of their destructible defense.',
      params: [], build: () => effect('destroy_destructible_defense', {}), say: () => 'destroys their destructible defense',
    },
    drain: {
      name: 'Steal energy', text: 'Takes energy from the enemy team and gives it to the user\'s team.',
      params: [n('amount', 'Energy', 1, 3, { default: 1 }), { key: 'chakraType', label: 'Colour', kind: 'energy' }],
      build: p => effect('drain_chakra', { amount: p.amount, chakraType: String(p.chakraType || 'random').toLowerCase() }),
      say: p => `steals ${p.amount} energy`,
    },
    removeEnergy: {
      name: 'Remove energy', text: 'Takes random energy away from the enemy team.',
      params: [n('amount', 'Energy', 1, 3, { default: 1 })],
      build: p => effect('remove_random_chakra', { amount: p.amount }), say: p => `removes ${p.amount} random energy`,
    },
    gainEnergy: {
      name: 'Gain energy', text: 'Gives the user\'s team energy of a colour.',
      params: [n('amount', 'Energy', 1, 3, { default: 1 }), { key: 'chakraType', label: 'Colour', kind: 'energy' }],
      build: p => effect('gain_chakra', { amount: p.amount, chakraType: String(p.chakraType || 'random').toLowerCase() }),
      say: p => `gives ${p.amount} energy`,
    },
    cooldowns: {
      name: 'Change cooldowns', text: 'Longer adds turns to the cooldown of every one of their skills, so even a ready skill has to wait. Shorter takes turns off, and Back to 0 makes every skill ready now.',
      params: [n('amount', 'Turns', 1, 5, { default: 1 }), { key: 'operation', label: 'Change', kind: 'select', options: [{ value: 'increase', name: 'Longer (on enemies)' }, { value: 'decrease', name: 'Shorter (on allies)' }, { value: 'set', name: 'Back to 0 (ready now)' }] }],
      build: p => effect('modify_cooldowns', { operation: p.operation || 'increase', amount: p.operation === 'set' ? 0 : p.amount, includeAllCharacterSkills: true }, p.operation === 'increase' || !p.operation ? harmful : {}),
      say: p => p.operation === 'set' ? 'makes their skills ready again' : `makes their cooldowns ${p.amount} ${p.operation === 'decrease' ? 'shorter' : 'longer'}`,
    },
    stealBuff: {
      name: 'Steal a helpful effect', text: 'Takes one helpful effect from the enemy and puts it on the user.',
      params: [n('maxDuration', 'Most turns it keeps', 1, 5, { default: 2 })],
      build: p => effect('steal_helpful_status', { maxDuration: p.maxDuration }), say: () => 'steals one helpful effect',
    },
    swap: {
      name: 'Swap places', text: 'The user swaps places with the target on the battlefield.',
      params: [], build: () => effect('swap_positions', {}), say: () => 'swaps places with them',
    },
  };

  // When an effect happens (every one optional; all that are set must be true).
  const CONDITIONS = [
    { key: 'ifHas', label: 'Only if they have this state', kind: 'state' },
    { key: 'ifNot', label: 'Only if they don\'t have this state', kind: 'state' },
    { key: 'checkUser', label: 'Check the state on the user instead', kind: 'bool' },
    n('userBelow', 'Only if the user has this much health or less', 1, 99, { optional: true }),
    n('userAbove', 'Only if the user has at least this much health', 1, 100, { optional: true }),
    n('chance', 'Chance it happens (%)', 1, 99, { optional: true }),
  ];

  function turnsWord(value) { return Number(value) === 1 ? '1 turn' : `${value} turns`; }
  function effect(type, fields, metadata) {
    const out = Object.assign({ type }, fields);
    if (metadata && Object.keys(metadata).length) out.metadata = metadata;
    return out;
  }
  // s: { statusId, label } of the lasting status this effect writes.
  function status(s, p, metadata, tooltip) {
    const meta = Object.assign({}, metadata, { tooltipText: tooltip, sourceSkillName: s.skillName || undefined });
    if (s.ongoing) meta.ongoingClass = s.ongoing;
    if (!meta.sourceSkillName) delete meta.sourceSkillName;
    return { type: 'apply_status', statusId: s.statusId, duration: Number(p.duration) || 1, metadata: meta };
  }

  const slug = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const text = (value, max) => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
  const int = (value, min, max, fallback) => {
    const number = Math.round(Number(value));
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  };

  function classesFor(arenaId) {
    const arena = ARENAS[arenaId];
    return { damage: arena.damage.map(c => c.name), range: arena.range.map(c => c.name), types: arena.types || [], actions: ACTIONS, tags: TAGS };
  }

  // Clean what the page sent for one effect. Returns { maker, engine } or an error string.
  function cleanEffect(raw, ctx) {
    const spec = EFFECTS[raw && raw.type];
    if (!spec) return 'An effect has a type the maker doesn\'t know.';
    const p = { type: raw.type };
    for (const param of spec.params) {
      const value = raw[param.key];
      if (param.kind === 'int') {
        if ((value === '' || value == null) && param.optional) continue;
        p[param.key] = int(value, param.min, param.max, param.default);
      } else if (param.kind === 'bool') { if (value) p[param.key] = true; }
      else if (param.kind === 'select') { p[param.key] = param.options.some(o => o.value === value) ? value : param.options[0].value; }
      else if (param.kind === 'text') { p[param.key] = text(value, param.max || 30); }
      else if (param.kind === 'energy') { p[param.key] = ARENAS[ctx.arena].energy.some(e => e.value === value) ? value : 'Random'; }
      else if (param.kind === 'classes') {
        const allowed = classesFor(ctx.arena);
        const names = [].concat(allowed.damage, allowed.range);
        p[param.key] = (Array.isArray(value) ? value : []).filter(v => names.indexOf(v) !== -1);
      }
    }
    p.scope = SCOPES.some(s => s.id === raw.scope) ? raw.scope : 'target';
    for (const cond of CONDITIONS) {
      const value = raw[cond.key];
      if (cond.kind === 'state') { if (typeof value === 'string' && value) p[cond.key] = value.slice(0, 80); }
      else if (cond.kind === 'bool') { if (value) p[cond.key] = true; }
      else if (value !== '' && value != null) p[cond.key] = int(value, cond.min, cond.max, cond.min);
    }
    // Every lasting effect writes its own status, named after the character, skill and place, so states can be checked.
    const statusId = (raw.statusId && /^made-[a-z0-9-]+$/.test(raw.statusId)) ? raw.statusId : `made-${slug(ctx.characterId).replace(/^made-/, '')}-${ctx.skillIndex + 1}-${ctx.effectIndex + 1}`;
    if (p.type === 'mark' && SCOPES.find(s => s.id === p.scope) && !['self', 'all-allies', 'all-allies-except-target'].includes(p.scope)) p.onEnemy = true;
    const built = spec.build(p, { statusId, skillName: ctx.skillName, ongoing: spec.lasting && ctx.action !== 'Instant' ? ctx.action.toLowerCase() : null });
    // An Unremovable skill's lasting effects can't be cleansed.
    if (built.type === 'apply_status' && (ctx.classes || []).indexOf('Unremovable') !== -1) built.metadata = Object.assign({}, built.metadata, { unremovable: true });
    // For a skill aimed at a whole team, "the target" means every one of them, as the engine writes it.
    built.scope = p.scope === 'target' && (ctx.target === 'all-enemy' || ctx.target === 'all-allies') ? ctx.target : p.scope;
    const condition = {};
    if (p.ifHas || p.ifNot) {
      condition.scope = p.checkUser ? 'self' : 'target';
      if (p.ifHas) condition.statusId = p.ifHas;
      if (p.ifNot) condition.missingStatusId = p.ifNot;
    }
    if (p.userBelow != null) { condition.scope = condition.scope || 'self'; condition.sourceCurrentHpAtMost = p.userBelow; }
    if (p.userAbove != null) { condition.scope = condition.scope || 'self'; condition.sourceCurrentHpAtLeast = p.userAbove; }
    if (Object.keys(condition).length) built.condition = condition;
    if (p.chance != null) built.chance = p.chance;
    if (spec.lasting && built.type === 'apply_status' && built.statusId !== 'stunned') p.statusId = statusId;
    if (p.type === 'mark') built.metadata.madeStateName = p.label || 'Marked';
    return { maker: p, engine: built };
  }

  function cleanClasses(raw, arenaId) {
    const allowed = classesFor(arenaId);
    // Action is the old name for Ongoing (Dec 2026).
    const list = Array.isArray(raw) ? raw.map(String).map(x => (x === 'Action' ? 'Ongoing' : x)) : [];
    const pick = (names, one) => { const found = names.filter(x => list.indexOf(x) !== -1); return one ? found.slice(0, 1) : found; };
    const damage = pick(allowed.damage, true);
    const action = pick(allowed.actions, true);
    return [].concat(
      pick(allowed.types, true),
      damage.length ? damage : [allowed.damage[0]],
      pick(allowed.range, true),
      action.length ? action : ['Instant'],
      pick(allowed.tags));
  }

  // One skill from the page. ctx: { arena, characterId, skillIndex, base }.
  function cleanSkill(raw, ctx, problems) {
    raw = raw || {};
    const where = `Skill ${ctx.skillIndex + 1}`;
    const name = text(raw.name, 40);
    if (!name) problems.push(`${where} needs a name.`);
    const classes = cleanClasses(raw.classes, ctx.arena);
    const action = classes.find(c => ACTIONS.indexOf(c) !== -1) || 'Instant';
    const energy = (Array.isArray(raw.energy) ? raw.energy : []).filter(e => ARENAS[ctx.arena].energy.some(x => x.value === e)).slice(0, 4);
    const target = TARGETS.some(t => t.id === raw.target) ? raw.target : 'single-enemy';
    const id = (raw.id && /^[A-Za-z0-9_-]{1,80}$/.test(raw.id)) ? raw.id : `${ctx.characterId}-${slug(name) || 'skill-' + (ctx.skillIndex + 1)}`;
    const effects = [];
    const maker = [];
    (Array.isArray(raw.effects) ? raw.effects : []).slice(0, ctx.base ? 100 : 8).forEach((e, i) => {
      if (e && e.type === 'keep') {
        // An effect from a character in code that the maker can't edit: it is kept exactly as it was.
        const kept = ctx.base && ctx.base.effects && ctx.base.effects[e.index];
        if (kept) { effects.push(JSON.parse(JSON.stringify(kept))); maker.push({ type: 'keep', index: e.index }); }
        return;
      }
      const made = cleanEffect(e, Object.assign({}, ctx, { effectIndex: i, skillName: name, action, target, classes }));
      if (typeof made === 'string') { problems.push(`${where}: ${made}`); return; }
      effects.push(made.engine); maker.push(made.maker);
    });
    if (!effects.length && !ctx.base) problems.push(`${where} needs at least one effect.`);
    const skill = {
      id, name,
      skillimage: typeof raw.skillimage === 'string' ? raw.skillimage.slice(0, 300) : '',
      skilldescription: text(raw.skilldescription, 600),
      energy: energy.length ? energy : [],
      target,
      damage: 0,
      cooldown: int(raw.cooldown, 0, 10, 0),
      classes,
      effects,
    };
    const b = ctx.base;
    if (b) {
      // A Rework keeps every field of the skill it doesn't show (animations, hidden flags, conditions...), and keeps
      // a shown field exactly as written in the game when the page sends it back unchanged.
      Object.keys(b).forEach(key => { if (!(key in skill) && key !== 'maker') skill[key] = JSON.parse(JSON.stringify(b[key])); });
      const sameList = (x, y) => JSON.stringify((x || []).map(v => String(v).toLowerCase()).sort()) === JSON.stringify((y || []).map(v => String(v).toLowerCase()).sort());
      if (sameList(raw.classes, b.classes)) skill.classes = JSON.parse(JSON.stringify(b.classes || []));
      if (sameList(raw.energy, b.energy)) skill.energy = JSON.parse(JSON.stringify(b.energy || []));
      if (raw.target === (b.target || 'single-enemy')) skill.target = b.target;
      if (!('effects' in b) && !effects.length) delete skill.effects;
      if ('damage' in b) skill.damage = b.damage; else delete skill.damage;
      if (!b.skillimage && !skill.skillimage) skill.skillimage = b.skillimage;
      if (text(raw.skilldescription, 600) === text(b.skilldescription, 600)) skill.skilldescription = b.skilldescription;
    }
    const added = name => classes.indexOf(name) !== -1 && !(b && (b.classes || []).indexOf(name) !== -1);
    const dropped = name => classes.indexOf(name) === -1 && b && (b.classes || []).indexOf(name) !== -1;
    if (added('Uncounterable')) skill.cannotBeCountered = true; else if (dropped('Uncounterable')) delete skill.cannotBeCountered;
    if (added('Unreflectable')) skill.cannotBeReflected = true; else if (dropped('Unreflectable')) delete skill.cannotBeReflected;
    if (added('Bypassing')) skill.ignoreInvulnerability = true; else if (dropped('Bypassing')) delete skill.ignoreInvulnerability;
    if (ctx.arena === 'pokemon' && !(b && !b.madeType)) skill.madeType = classes.find(c => POKEMON_TYPES.indexOf(c) !== -1) || 'Normal';
    if (!skill.skilldescription && !b) skill.skilldescription = describe(skill, maker);
    if (maker.some(m => m.type !== 'keep')) skill.maker = maker;
    return skill;
  }

  function describe(skill, maker) {
    const parts = (maker || []).map(p => {
      if (p.type === 'keep') return '';
      const spec = EFFECTS[p.type];
      const scope = SCOPES.find(s => s.id === p.scope);
      const who = p.scope === 'target' ? '' : ` (${scope ? scope.name.toLowerCase() : ''})`;
      return spec ? spec.say(p) + who : '';
    }).filter(Boolean);
    const target = TARGETS.find(t => t.id === skill.target);
    if (!parts.length) return '';
    const sentence = parts.join(', then ');
    return `${target ? target.name : 'Target'}: ${sentence}.`.replace(/^./, c => c.toUpperCase());
  }

  // A whole character from the page. opts: { arena, base, ids } where base is the character in the game for a Rework.
  function cleanCharacter(body, opts) {
    body = body || {};
    const arena = ARENAS[opts.arena] ? opts.arena : 'comic';
    const problems = [];
    const base = opts.base || null;
    const name = text(body.name, 40);
    if (!name) problems.push('The character needs a name.');
    const id = base ? (base.characterId || base.id) : (/^[a-z0-9-]{2,60}$/.test(body.id || '') ? body.id : `made-${slug(name) || 'character'}`);
    if (!base && opts.ids && opts.ids.indexOf(id) !== -1 && !opts.sameEntry) problems.push(`A character called ${name} is already in the game: pick another name.`);
    const rawSkills = Array.isArray(body.skills) ? body.skills.slice(0, 8) : [];
    if (!base && rawSkills.length < 4) problems.push('A character needs 4 skills.');
    const skills = rawSkills.map((raw, i) => {
      const baseSkill = base && base.skills && base.skills.find(s => s.id === raw.id);
      return cleanSkill(raw, { arena, characterId: id, skillIndex: i, base: baseSkill || null }, problems);
    });
    const ids = skills.map(s => s.id);
    ids.forEach((sid, i) => { if (ids.indexOf(sid) !== i) problems.push(`Two skills are called ${skills[i].name}: give each a different name.`); });
    const character = base ? JSON.parse(JSON.stringify(base)) : { id, characterId: id };
    Object.assign(character, {
      id, characterId: id, name,
      facePicture: typeof body.facePicture === 'string' && body.facePicture ? body.facePicture.slice(0, 300) : (base ? base.facePicture : ''),
      characterdeescription: text(body.description, 1200),
      description: text(body.description, 1200),
      role: text(body.role, 40) || (base ? base.role : ''),
      roleCategory: ARENAS[arena].roles.indexOf(body.roleCategory) !== -1 ? body.roleCategory : (base ? base.roleCategory : ARENAS[arena].roles[0]),
      universe: arena === 'pokemon' ? 'pokemon' : (ARENAS.comic.universes.some(u => u.value === body.universe) ? body.universe : (base ? base.universe : 'other')),
      skills: base ? mergeSkills(base.skills || [], skills) : skills,
    });
    if (character.role === undefined) delete character.role;
    delete character.descriptionHtml;
    if (arena === 'pokemon') {
      character.arena = 'pokemon';
      const types = (Array.isArray(body.types) ? body.types : []).filter(t => POKEMON_TYPES.indexOf(t) !== -1).slice(0, 2);
      if (!base && !types.length) problems.push('A Pokémon needs at least one type.');
      const same = base && JSON.stringify(types.slice().sort()) === JSON.stringify((base.pokemonTypes || []).slice().sort());
      if (types.length && !same) character.madeTypes = types;
    }
    if (!character.facePicture) problems.push('The character needs a face picture.');
    skills.forEach((s, i) => { if (!s.skillimage && !(base && (base.skills || []).some(b => b.id === s.id))) problems.push(`Skill ${i + 1} needs a picture.`); });
    character.made = { arena, kind: base ? 'rework' : 'new' };
    return { character, problems };
  }

  // A Rework edits skills by id; skills it doesn't send stay as they were.
  function mergeSkills(baseSkills, madeSkills) {
    const byId = new Map(madeSkills.map(s => [s.id, s]));
    const out = baseSkills.map(s => byId.get(s.id) || JSON.parse(JSON.stringify(s)));
    madeSkills.forEach(s => { if (!baseSkills.some(b => b.id === s.id)) out.push(s); });
    return out;
  }

  // Back from the game's shape to what the page edits (for Reworks and for opening a saved draft).
  function toBody(character, arenaId) {
    const arena = ARENAS[arenaId] || ARENAS.comic;
    return {
      id: character.characterId || character.id,
      name: character.name,
      description: character.characterdeescription || character.description || '',
      role: character.role || '',
      roleCategory: character.roleCategory || arena.roles[0],
      universe: character.universe,
      types: character.madeTypes || character.pokemonTypes || [],
      facePicture: character.facePicture || '',
      skills: (character.skills || []).filter(s => !s.isHidden).map(skill => ({
        id: skill.id, name: skill.name, skillimage: skill.skillimage || '', skilldescription: skill.skilldescription || '',
        energy: (skill.energy || []).map(e => String(e).replace(/^./, c => c.toUpperCase())), target: skill.target || 'single-enemy',
        cooldown: Number(skill.cooldown) || 0, classes: skill.classes || [],
        effects: skill.maker || (skill.effects || []).map((e, index) => ({ type: 'keep', index, summary: summarize(e) })),
      })),
    };
  }
  function summarize(e) {
    if (!e || typeof e !== 'object') return 'An effect';
    const tip = e.metadata && (e.metadata.tooltipText || e.metadata.tooltipTextTemplate);
    const bits = [e.type.replace(/_/g, ' ')];
    if (e.amount != null) bits.push(String(e.amount));
    if (e.duration != null) bits.push(`for ${turnsWord(e.duration)}`);
    if (e.scope && e.scope !== 'target') bits.push(`on ${e.scope.replace(/-/g, ' ')}`);
    if (tip) bits.push(`("${String(tip).slice(0, 90)}")`);
    return bits.join(' ');
  }

  // States a character's skills put on anyone, for the "Only if they have this state" lists.
  function statesOf(character) {
    const found = [{ value: 'stunned', name: 'Stunned' }];
    (character.skills || []).forEach(skill => (skill.effects || []).forEach(e => {
      if (e && e.type === 'apply_status' && e.statusId && e.statusId !== 'stunned' && !found.some(f => f.value === e.statusId)) {
        const label = (e.metadata && (e.metadata.madeStateName || e.metadata.tooltipText)) || e.statusId;
        found.push({ value: e.statusId, name: `${skill.name}: ${String(label).slice(0, 60)}` });
      }
    }));
    return found;
  }

  return { ARENAS, ACTIONS, ACTION_TEXT, TAGS, TAG_TEXT, TARGETS, SCOPES, EFFECTS, CONDITIONS, POKEMON_TYPES,
    classesFor, cleanCharacter, cleanSkill, cleanEffect, describe, toBody, statesOf, slug };
}));
