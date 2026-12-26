'use strict';

// Characters made in the Shinobi Character Maker (shinobi-maker.cjs). Each one is data: the character as the
// roster shows it, and for every skill a list of effects this file turns into a kit the battle engine plays
// (combat.js asks ShinobiMade.kitFor for them). The server sends the launched ones to the game client with
// this file, as character-edits.js does, so a launch reaches new battles without a deploy.
//
// The list of effects, targets and classes, with their explanations, is in CATALOG below; the maker page, the
// server and the tests all use it, so what the page offers is exactly what battles play.
globalThis.ShinobiMade = (() => {
  const chakraIcons = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const chakraNames = { taijutsu: 'Taijutsu', bloodline: 'Bloodline', ninjutsu: 'Ninjutsu', genjutsu: 'Genjutsu', random: 'Random' };
  const specs = new Map();
  const n = (key, label, min, max, def, extra) => Object.assign({ key, label, kind: 'int', min, max, default: def }, extra || {});
  const turns = n('turns', 'Turns', 1, 10, 1, { help: 'How many of the user\'s turns it lasts.' });

  const CATALOG = {
    chakra: ['taijutsu', 'bloodline', 'ninjutsu', 'genjutsu', 'random'].map(value => ({ value, name: chakraNames[value] })),
    damage: [
      { name: 'Physical', text: 'Body and weapons. Some effects only stop or weaken Physical skills.' },
      { name: 'Chakra', text: 'Jutsu that use chakra. Some effects only stop Chakra skills.' },
      { name: 'Mental', text: 'Genjutsu and the mind. Some effects only stop Mental skills.' },
      { name: 'Affliction', text: 'Poison, bleeding, curses. Affliction damage ignores destructible defense and damage reduction.' },
    ],
    range: [
      { name: 'Melee', text: 'Up close. Some effects only stop Melee skills.' },
      { name: 'Ranged', text: 'From a distance. Some effects only stop Ranged skills.' },
    ],
    actions: [
      { name: 'Instant', text: 'Happens at once. Any effect it leaves keeps working even if the user is stunned or dies.' },
      { name: 'Ongoing', text: 'An effect that lasts. It pauses while the user is stunned, and ends if the user dies. (Called Action before.)' },
      { name: 'Control', text: 'An effect that lasts. It ends at once if the user is stunned or dies, or if the target becomes invulnerable.' },
      { name: 'Channeled', text: 'Like Control, and it also ends when the user uses a new skill.' },
      { name: 'Soulbound', text: 'Like Instant, but its lasting effects end when the user dies.' },
    ],
    tags: [
      { name: 'Bypassing', text: 'Reaches invulnerable enemies (ignores invulnerability).' },
      { name: 'Uncounterable', text: 'Counter effects can\'t stop this skill.' },
      { name: 'Unreflectable', text: 'Reflect effects can\'t send this skill back.' },
      { name: 'Invisible', text: 'The enemy team can\'t see this skill or its effects until it is revealed or triggered.' },
    ],
    targets: [
      { id: 'enemy', name: 'One enemy', text: 'The player picks one enemy.' },
      { id: 'all enemies', name: 'All enemies', text: 'Every enemy at once, no picking.' },
      { id: 'self', name: 'Themselves', text: 'Only the user.' },
      { id: 'ally', name: 'One ally or themselves', text: 'The player picks the user or a teammate.' },
      { id: 'all allies', name: 'Their whole team', text: 'The user and every teammate at once.' },
      { id: 'any', name: 'Anyone', text: 'The player picks any one character, enemy or ally.' },
    ],
    scopes: [
      { id: 'target', name: 'The target', text: 'Whoever the skill is aimed at (every one of them, for skills that hit a team).' },
      { id: 'self', name: 'The user', text: 'The character using the skill.' },
      { id: 'enemies', name: 'All enemies', text: 'Every living enemy.' },
      { id: 'otherEnemies', name: 'The other enemies', text: 'Every living enemy except the target.' },
      { id: 'randomEnemy', name: 'A random enemy', text: 'One living enemy picked at random.' },
      { id: 'otherEnemy', name: 'A random different enemy', text: 'One living enemy picked at random who isn\'t the target.' },
      { id: 'allies', name: 'The user\'s whole team', text: 'The user and every living teammate.' },
    ],
    // Each effect: name, text (what it does, shown on the maker page), params (the numbers and choices it takes) and
    // say(params, who), the words for the skill's description ("deals 20 damage to one enemy").
    effects: {
      damage: { name: 'Damage', text: 'Deals damage. Damage reduction and destructible defense take some of it, unless it is piercing or affliction damage.',
        params: [n('amount', 'Damage', 0, 200, 20), { key: 'kind', label: 'Kind of damage', kind: 'select', options: [
          { value: 'normal', name: 'Normal' }, { value: 'piercing', name: 'Piercing (goes past damage reduction)' },
          { value: 'affliction', name: 'Affliction (goes past damage reduction and destructible defense)' }] }],
        say: (p, who) => `deals ${p.amount}${kindWord(p)} damage to ${who}` },
      overTime: { name: 'Damage every turn', text: 'Deals damage now and again on each of the user\'s next turns until it ends.',
        params: [n('turns', 'Turns', 2, 6, 3), n('amount', 'Damage each turn', 1, 50, 10), { key: 'kind', label: 'Kind of damage', kind: 'select', options: [
          { value: 'normal', name: 'Normal' }, { value: 'piercing', name: 'Piercing (goes past damage reduction)' },
          { value: 'affliction', name: 'Affliction (goes past damage reduction and destructible defense)' }] }],
        say: (p, who) => `deals ${p.amount}${kindWord(p)} damage to ${who} each turn for ${turnsWord(p.turns)}` },
      drainHealth: { name: 'Steal health', text: 'Deals damage, and the user gets back as much health as the damage took.',
        params: [n('amount', 'Damage', 1, 100, 15), { key: 'kind', label: 'Kind of damage', kind: 'select', options: [
          { value: 'normal', name: 'Normal' }, { value: 'piercing', name: 'Piercing (goes past damage reduction)' },
          { value: 'affliction', name: 'Affliction (goes past damage reduction and destructible defense)' }] }],
        say: (p, who) => `steals ${p.amount}${kindWord(p)} health from ${who}` },
      execute: { name: 'Defeat if low', text: 'Defeats them at once if their health is at or below this number when the effect happens.',
        params: [n('amount', 'Health at or below', 1, 60, 20)],
        say: (p, who) => `defeats ${who} if they have ${p.amount} health or less` },
      heal: { name: 'Heal', text: 'Gives back health, up to 100.', params: [n('amount', 'Health', 1, 100, 20)],
        say: (p, who) => `heals ${who} for ${p.amount} health` },
      healOverTime: { name: 'Heal every turn', text: 'Heals now and again on each of the user\'s next turns until it ends.',
        params: [n('turns', 'Turns', 2, 6, 3), n('amount', 'Health each turn', 1, 50, 10)],
        say: (p, who) => `heals ${who} for ${p.amount} health each turn for ${turnsWord(p.turns)}` },
      stun: { name: 'Stun', text: 'They can\'t use skills while it lasts, or only skills of the classes you tick (Physical, Chakra and so on). Invulnerable characters can\'t be stunned.',
        params: [turns, { key: 'classes', label: 'Only stun these classes (leave all unticked to stun every skill)', kind: 'classes' }],
        say: (p, who) => `stuns ${who}${p.classes && p.classes.length ? '\'s ' + listWords(p.classes) + ' skills' : ''} for ${turnsWord(p.turns)}` },
      stunImmune: { name: 'Ignore stuns', text: 'Stuns do nothing to them while it lasts.', params: [turns],
        say: (p, who) => `makes ${who} ignore stuns for ${turnsWord(p.turns)}` },
      invulnerable: { name: 'Invulnerable', text: 'Enemies can\'t use new harmful skills on them while it lasts (Bypassing skills still can).', params: [turns],
        say: (p, who) => `makes ${who} invulnerable for ${turnsWord(p.turns)}` },
      reduction: { name: 'Damage reduction', text: 'Each hit of damage they take is this much lower while it lasts. Piercing and affliction damage go past it.',
        params: [turns, n('amount', 'Less damage per hit', 1, 50, 10)],
        say: (p, who) => `gives ${who} ${p.amount} points of damage reduction for ${turnsWord(p.turns)}` },
      defense: { name: 'Destructible defense', text: 'Points that soak up damage before health does, until they run out. Affliction damage goes past them.',
        params: [n('amount', 'Points', 1, 100, 20)], say: (p, who) => `gives ${who} ${p.amount} points of destructible defense` },
      breakDefense: { name: 'Destroy destructible defense', text: 'Takes away all of their destructible defense.', params: [],
        say: (_p, who) => `destroys ${poss(who)} destructible defense` },
      power: { name: 'Deal more damage', text: 'Skills they use deal this much more damage while it lasts.',
        params: [turns, n('amount', 'More damage', 1, 50, 10)], say: (p, who) => `makes ${who} deal ${p.amount} more damage for ${turnsWord(p.turns)}` },
      weakness: { name: 'Deal less damage', text: 'Skills they use deal this much less damage while it lasts.',
        params: [turns, n('amount', 'Less damage', 1, 50, 10)], say: (p, who) => `makes ${who} deal ${p.amount} less damage for ${turnsWord(p.turns)}` },
      healBlock: { name: 'Can\'t be healed', text: 'Healing does nothing to them while it lasts.', params: [turns],
        say: (p, who) => `stops ${who} from being healed for ${turnsWord(p.turns)}` },
      exposed: { name: 'Exposed', text: 'They can\'t reduce damage or become invulnerable while it lasts.', params: [turns],
        say: (p, who) => `exposes ${who} for ${turnsWord(p.turns)}` },
      immunity: { name: 'Ignore harmful effects', text: 'Harmful effects other than damage (stuns, marks and the like) do nothing to them while it lasts.', params: [turns],
        say: (p, who) => `makes ${who} ignore harmful effects for ${turnsWord(p.turns)}` },
      costMore: { name: 'Harmful skills cost more', text: 'Their harmful skills cost this much more random chakra while it lasts.',
        params: [turns, n('amount', 'More random chakra', 1, 3, 1)],
        say: (p, who) => `makes ${poss(who)} harmful skills cost ${p.amount} more random chakra for ${turnsWord(p.turns)}` },
      taunt: { name: 'Taunt', text: 'Their skills that target one enemy can only target the user while it lasts.', params: [turns],
        say: (p, who) => `makes ${who} target the user for ${turnsWord(p.turns)}` },
      counter: { name: 'Counter', text: 'The next harmful skill an enemy uses on them while it lasts does nothing (Uncounterable skills go through). You can choose to counter only some classes.',
        params: [turns, { key: 'classes', label: 'Only counter these classes (leave all unticked to counter every harmful skill)', kind: 'classes' },
          n('amount', 'Damage to whoever is countered (0 for none)', 0, 60, 0)],
        say: (p, who) => `counters the next${p.classes && p.classes.length ? ' ' + listWords(p.classes) : ''} harmful skill used on ${who} for ${turnsWord(p.turns)}${p.amount ? `, dealing ${p.amount} damage to its user` : ''}` },
      drain: { name: 'Steal chakra', text: 'Takes one random chakra from the enemy team and gives it to the user\'s team.', params: [],
        say: () => 'steals 1 random chakra' },
      removeChakra: { name: 'Remove chakra', text: 'Takes one random chakra away from the enemy team.', params: [], say: () => 'removes 1 random chakra' },
      gainChakra: { name: 'Gain chakra', text: 'Gives the user\'s team one random chakra.', params: [], say: () => 'gains 1 random chakra' },
      cleanse: { name: 'Remove harmful effects', text: 'Removes harmful effects (stuns, weaknesses and the like) and enemy marks from them.', params: [],
        say: (_p, who) => `removes harmful effects from ${who}` },
      mark: { name: 'Mark', text: 'Puts a named mark on them that does nothing by itself. Other effects of this character can check for it with "Only if they have the mark", to do more to marked characters.',
        params: [turns, { key: 'label', label: 'Name of the mark', kind: 'text', max: 30, default: 'Mark' }],
        say: (p, who) => `marks ${who} with "${p.label || 'Mark'}" for ${turnsWord(p.turns)}` },
    },
    // Unlock missions (a made character with one is unlocked only by finishing it; without one everyone has them).
    ranks: ['Academy Student', 'Genin', 'Chuunin', 'Missing-Nin', 'ANBU', 'Jounin', 'Sannin', 'Jinchuuriki', 'Akatsuki', 'Kage'],
    missionCategories: ['Tales Missions', 'Shippuuden Missions', 'Five Kage Summit Missions', 'Fourth Shinobi World War Pt. 1 Missions',
      'B Rank Missions', 'A Rank Missions', 'S Rank Missions'],
    conditions: [
      { key: 'ifMarked', label: 'Only if they have this mark', kind: 'mark',
        text: 'Type the name of a mark one of this character\'s skills puts on (with the Mark effect). The effect only happens to characters who have it.' },
      { key: 'ifNotMarked', label: 'Only if they don\'t have this mark', kind: 'mark',
        text: 'The effect only happens to characters who don\'t have this mark from the user.' },
      n('userBelow', 'Only if the user has this much health or less', 1, 99, null, { optional: true,
        text: 'For example 50: the effect only happens while the user is at 50 health or below.' }),
      n('targetBelow', 'Only if they have this much health or less', 1, 99, null, { optional: true,
        text: 'For example 30: the effect only happens to characters at 30 health or below.' }),
      n('chance', 'Chance it happens (%)', 1, 99, null, { optional: true,
        text: 'For example 25: the effect happens one time in four. Leave empty for every time.' }),
    ],
  };
  const markKey = label => String(label || 'mark').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') || 'mark';
  const poss = who => (who === 'them' ? 'their' : who + '\'s');
  const kindWord = p => (p.kind && p.kind !== 'normal' ? ' ' + p.kind : '');
  const listWords = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0]);
  function turnsWord(value) { return Number(value) === 1 ? '1 turn' : `${value} turns`; }

  // Status keys the engine already understands (combat.js), each with the value it expects.
  const STATUS = { stunImmune: 'stunImmune', invulnerable: 'invulnerable', reduction: 'hardGuard', power: 'power', weakness: 'weakness', healBlock: 'healBlock',
    exposed: 'exposed', immunity: 'immunity', costMore: 'harmTax', taunt: 'forcedTarget' };
  const HARMFUL = new Set(['weakness', 'healBlock', 'exposed', 'costMore', 'taunt']);
  const harmfulKeys = ['stun', 'weakness', 'exposed', 'ignoreHelpful', 'friendlyGuard', 'harmStun', 'supportStun', 'healBlock', 'harmTax', 'forcedTarget'];

  // One move for the engine from a made skill: { target, action(game, user, target) }.
  // The engine calls action with one character, or with the whole team for 'all enemies' and 'all allies'.
  function move(skill, tk) {
    const target = skill.target || 'enemy';
    const bypassing = (skill.classes || []).includes('Bypassing');
    return {
      target,
      madeSkill: true,
      ...(bypassing ? { ignoresInvulnerability: true } : {}),
      action(g, u, t) {
        const anchors = (Array.isArray(t) ? t : [t || u]).filter(Boolean);
        for (const effect of skill.effects || []) {
          if (effect.chance != null && g.random() * 100 >= effect.chance) continue;
          const scope = effect.scope || 'target';
          // "The target" and "The user" happen once for each target; the other choices happen once per use.
          const targets = scope === 'target' ? anchors : scope === 'self' ? [u] : recipients(g, u, anchors, scope);
          for (const who of targets) {
            if (who.hp > 0 && passes(g, u, who, effect)) run(g, u, who, effect, tk);
          }
        }
      },
    };
    function recipients(g, u, anchors, scope) {
      const enemies = tk.living(g, 1 - u.side);
      const pick = from => (from.length ? [from[Math.floor(g.random() * from.length)]] : []);
      switch (scope) {
        case 'enemies': return enemies;
        case 'otherEnemies': return enemies.filter(x => !anchors.includes(x));
        case 'randomEnemy': return pick(enemies);
        case 'otherEnemy': return pick(enemies.filter(x => !anchors.includes(x)));
        case 'allies': return tk.living(g, u.side);
        default: return [];
      }
    }
    function passes(g, u, who, effect) {
      const has = key => tk.marked(g, who, u, 'made:' + markKey(key));
      if (effect.ifMarked && !has(effect.ifMarked)) return false;
      if (effect.ifNotMarked && has(effect.ifNotMarked)) return false;
      if (effect.userBelow != null && u.hp > effect.userBelow) return false;
      if (effect.targetBelow != null && who.hp > effect.targetBelow) return false;
      return true;
    }
  }

  function run(g, u, t, effect, tk) {
    const amount = Number(effect.amount) || 0;
    const rounds = Number(effect.turns) || 1;
    const harmful = t.side !== u.side;
    switch (effect.type) {
      case 'drainHealth': tk.heal(g, u, tk.harm(g, u, t, amount, effect.kind || 'normal') || 0); break;
      case 'execute': if (t.hp > 0 && t.hp <= amount) tk.harm(g, u, t, t.hp, 'unignorableAffliction'); break;
      case 'breakDefense': t.shields = 0; break;
      case 'counter': {
        const only = (effect.classes || []).map(name => name.toLowerCase());
        t.traps.push({ owner: u, until: g.turn + rounds * 2 - 1, spent: false, counter: true,
          run(game, source, _target, classes) {
            if (source.side === t.side) return false;
            if (only.length && !only.some(name => String(classes).includes(name))) return false;
            if (amount) tk.harm(game, u, source, amount, 'normal');
            return true;
          } });
        break;
      }
      case 'damage': tk.harm(g, u, t, amount, effect.kind || 'normal'); break;
      case 'heal': tk.heal(g, t, amount); break;
      case 'stun': tk.stun(g, t, effect.classes && effect.classes.length ? effect.classes.map(c => c.toLowerCase()) : 'all', rounds); break;
      case 'defense': t.shields += amount; break;
      case 'overTime':
        tk.harm(g, u, t, amount, effect.kind || 'normal');
        tk.tick(g, u, rounds, () => { if (t.hp > 0) tk.harm(g, u, t, amount, effect.kind || 'normal'); });
        break;
      case 'healOverTime':
        tk.heal(g, t, amount);
        tk.tick(g, u, rounds, () => { if (t.hp > 0) tk.heal(g, t, amount); });
        break;
      case 'drain': tk.disrupt(g, t, tk.chakraTypes, u, true); break;
      case 'removeChakra': tk.disrupt(g, t, tk.chakraTypes, u); break;
      case 'gainChakra': tk.gainChakra(g, u.side); break;
      case 'cleanse':
        harmfulKeys.forEach(key => { delete t.effects[key]; });
        for (const [source] of t.marks) if (source.side !== t.side) t.marks.delete(source);
        break;
      case 'mark': tk.mark(g, t, u, 'made:' + markKey(effect.label), rounds); break;
      default: {
        const key = STATUS[effect.type];
        if (!key) return;
        const value = effect.type === 'taunt' ? u : (['reduction', 'power', 'weakness', 'costMore'].includes(effect.type) ? amount : true);
        tk.apply(g, t, key, rounds, value, harmful && HARMFUL.has(effect.type));
      }
    }
  }

  // ---- Checking a character sent from the maker page (server side, before saving or launching).
  const text = (value, max) => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
  const PICTURE = /^made-art\/[a-f0-9]{24}\.(png|jpg|webp|gif)$/;
  const classNames = () => [...CATALOG.damage, ...CATALOG.range, ...CATALOG.actions, ...CATALOG.tags].map(c => c.name);
  const stunClasses = ['Physical', 'Chakra', 'Mental', 'Affliction', 'Melee', 'Ranged'];
  function cleanNumber(param, value) {
    if (value === '' || value === null || value === undefined) return param.optional ? null : param.default;
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return param.optional ? null : param.default;
    return Math.min(param.max, Math.max(param.min, number));
  }
  function cleanEffect(raw) {
    const kind = CATALOG.effects[raw?.type];
    if (!kind) return null;
    const out = { type: raw.type };
    for (const param of kind.params) {
      if (param.kind === 'int') out[param.key] = cleanNumber(param, raw[param.key]);
      else if (param.kind === 'select') out[param.key] = param.options.some(o => o.value === raw[param.key]) ? raw[param.key] : param.options[0].value;
      else if (param.kind === 'classes') out[param.key] = (Array.isArray(raw[param.key]) ? raw[param.key] : []).filter(c => stunClasses.includes(c));
      else if (param.kind === 'text') out[param.key] = text(raw[param.key], param.max) || param.default || '';
    }
    out.scope = CATALOG.scopes.some(scope => scope.id === raw.scope) ? raw.scope : 'target';
    for (const condition of CATALOG.conditions) {
      if (condition.kind === 'mark') { const mark = text(raw[condition.key], 30); if (mark) out[condition.key] = mark; }
      else { const value = cleanNumber(condition, raw[condition.key]); if (value !== null) out[condition.key] = value; }
    }
    return out;
  }
  // Who an effect lands on, in words, for the skill's description.
  function whoWords(skill, effect) {
    const scope = effect.scope || 'target';
    if (scope !== 'target') return { self: 'the user', enemies: 'all enemies', otherEnemies: 'the other enemies',
      randomEnemy: 'a random enemy', otherEnemy: 'a random other enemy', allies: 'the user\'s team' }[scope];
    return { enemy: 'one enemy', 'all enemies': 'all enemies', self: 'the user', ally: 'one ally', 'all allies': 'the user\'s team',
      any: 'the target' }[skill.target] || 'the target';
  }
  // A description written from the effects, for a skill whose description box is left empty.
  function describe(skill) {
    let before = null;
    const parts = (skill.effects || []).map(effect => {
      const kind = CATALOG.effects[effect.type];
      if (!kind) return '';
      // The same character twice in a row reads as "them" the second time ("stuns one enemy and marks them").
      const who = whoWords(skill, effect);
      const random = /random/.test(who);
      let words = kind.say(effect, who === before && !random ? 'them' : who);
      before = who;
      if (effect.ifMarked) words += ` if they are marked with "${effect.ifMarked}"`;
      if (effect.ifNotMarked) words += ` if they aren't marked with "${effect.ifNotMarked}"`;
      if (effect.userBelow != null) words += ` if the user has ${effect.userBelow} health or less`;
      if (effect.targetBelow != null) words += ` if they have ${effect.targetBelow} health or less`;
      if (effect.chance != null) words += ` (${effect.chance}% chance)`;
      return words;
    }).filter(Boolean);
    if (!parts.length) return '';
    const sentence = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
    return `This skill ${sentence}.`;
  }
  // Returns { spec, problems }. `base` is the character a Rework starts from (null for a new character); `names`
  // are the other characters' names (a made character can't take a name already in the game).
  function clean(body, { base = null, names = [], fighterIds = [] } = {}) {
    const problems = [];
    const spec = { name: text(body?.name, 80), bio: text(body?.bio, 2000), face: PICTURE.test(body?.face) ? body.face : '' };
    if (!spec.name) problems.push('Give the character a name.');
    else if (names.some(name => name.toLowerCase() === spec.name.toLowerCase())) problems.push(`There is already a character called ${spec.name}.`);
    if (!base && !spec.face) problems.push('Upload a face picture.');
    const count = base ? Math.min(4, base.skills.length) : 4;
    const skills = Array.isArray(body?.skills) ? body.skills.slice(0, count) : [];
    if (skills.length !== count) problems.push(`The character needs ${count} skills.`);
    const allowed = classNames();
    spec.skills = skills.map((raw, index) => {
      const label = `Skill ${index + 1}`;
      const skill = {
        name: text(raw?.name, 60),
        description: text(raw?.description, 1000),
        // Action is the old name for Ongoing: drafts saved before the rename keep working.
        classes: (Array.isArray(raw?.classes) ? raw.classes : []).map(c => (c === 'Action' ? 'Ongoing' : c))
          .filter((c, i, list) => allowed.includes(c) && list.indexOf(c) === i),
        cost: (Array.isArray(raw?.cost) ? raw.cost : []).filter(type => chakraIcons[type] !== undefined).slice(0, 5),
        cooldown: cleanNumber({ min: 0, max: 10, default: 0 }, raw?.cooldown),
        target: CATALOG.targets.some(t => t.id === raw?.target) ? raw.target : 'enemy',
        picture: PICTURE.test(raw?.picture) ? raw.picture : '',
        keep: Boolean(base && raw?.keep),
        effects: [],
      };
      if (!skill.name) problems.push(`${label} needs a name.`);
      const actions = skill.classes.filter(c => CATALOG.actions.some(a => a.name === c));
      if (actions.length !== 1) problems.push(`${label} (${skill.name || 'no name'}) needs exactly one of Instant, Ongoing, Control, Channeled or Soulbound.`);
      if (skill.classes.filter(c => CATALOG.damage.some(d => d.name === c)).length > 1) problems.push(`${label} (${skill.name || 'no name'}) can only have one of Physical, Chakra, Mental or Affliction.`);
      if (skill.classes.filter(c => CATALOG.range.some(d => d.name === c)).length > 1) problems.push(`${label} (${skill.name || 'no name'}) can only be Melee or Ranged, not both.`);
      // Classes in the order Shinobi writes them: damage, range, action, then the rest.
      const order = name => [...CATALOG.damage, ...CATALOG.range, ...CATALOG.actions, ...CATALOG.tags].findIndex(c => c.name === name);
      skill.classes.sort((x, y) => order(x) - order(y));
      if (!skill.keep) {
        skill.effects = (Array.isArray(raw?.effects) ? raw.effects : []).slice(0, 12).map(cleanEffect).filter(Boolean);
        if (!skill.effects.length) problems.push(`${label} (${skill.name || 'no name'}) needs at least one effect.`);
        if (!skill.description) skill.description = describe(skill);
      } else if (!skill.description) skill.description = base.skills[index]?.description || '';
      if (!skill.picture && !base) skill.picture = spec.face;
      return skill;
    });
    // The unlock mission: a name, category, rank and one goal (win battles, or win them in a row, with any of up to
    // three characters). `fighterIds` are the characters a mission can name.
    const raw = body?.mission;
    if (raw && raw.on) {
      const mission = {
        on: true,
        name: text(raw.name, 80),
        category: CATALOG.missionCategories.includes(raw.category) ? raw.category : CATALOG.missionCategories[0],
        rank: cleanNumber({ min: 0, max: 9, default: 1 }, raw.rank),
        streak: Boolean(raw.streak),
        goal: cleanNumber({ min: 1, max: 20, default: 4 }, raw.goal),
        fighters: (Array.isArray(raw.fighters) ? raw.fighters : []).filter((id, i, list) => fighterIds.includes(id) && list.indexOf(id) === i).slice(0, 3),
      };
      if (!mission.name) problems.push('Give the unlock mission a name.');
      if (!mission.fighters.length) problems.push('Pick at least one character the mission\'s battles have to be won with.');
      spec.mission = mission;
    }
    return { spec, problems };
  }
  const missionId = spec => '/mission/made-' + String(spec.id).replace(/^\/chars\/(made-)?/, '');
  // The mission in the form content files write them (missions.js reads globalThis.shinobiMissions).
  function missionOf(spec, fighter) {
    const m = spec.mission;
    if (!m) return null;
    const face = fighter.images.find(ref => ref.kind === 'pageborda') ?? fighter.images[0];
    const names = m.fighters.map(id => globalThis.shinobiRoster.roster.find(f => f.id === id)?.name).filter(Boolean);
    const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];
    return {
      id: missionId(spec), name: m.name, category: m.category, made: true, rankGated: true,
      requirements: [`Rank: At least ${CATALOG.ranks[m.rank]}`],
      objectives: [`Win ${m.goal} battles${m.streak ? ' in a row' : ''} with ${who}.`],
      rewards: [spec.name], unlocks: [spec.id], image: face ? { ...face, kind: 'mission' } : undefined,
      madeRule: { type: m.streak ? 'streak' : 'wins', goal: m.goal, fighters: m.fighters.slice() },
    };
  }
  // Characters that need their made mission (missions.js treats them like the newest characters: mission only).
  const missionUnlocks = () => [...specs.values()].filter(spec => spec.mission).map(spec => spec.id);

  // A made character's kit for one battle: a move for each skill, or null where a Rework keeps the skill as the code
  // plays it (combat.js then uses the code's move for that slot).
  function kitFor(id, tk) {
    const spec = specs.get(id);
    return spec ? spec.skills.map(skill => (skill.keep ? null : move(skill, tk))) : null;
  }

  // The roster entry for a made character (as content files write them). For a Rework it starts from the character
  // as it was (`base`), so pictures, extra skills and anything else the maker doesn't change stay the same.
  function fighterOf(spec, base = null) {
    const { art } = globalThis.shinobiRoster;
    const asset = path => (art.indexOf(path) >= 0 ? art.indexOf(path) : art.push(path) - 1);
    const picture = path => ({ asset: asset(path), kind: 'pageborda', alt: '', title: '' });
    const energy = type => ({ asset: chakraIcons[type], kind: 'page-energy', alt: '', title: '' });
    const images = base ? base.images.map(ref => ({ ...ref })) : [];
    if (spec.face) {
      const at = images.findIndex(ref => ref.kind === 'pageborda');
      if (at >= 0) images[at] = picture(spec.face); else images.push(picture(spec.face));
    }
    const skills = base ? base.skills.map(skill => ({ ...skill, images: skill.images.map(ref => ({ ...ref })) })) : [];
    spec.skills.forEach((skill, index) => {
      const before = base?.skills[index];
      const look = skill.picture ? picture(skill.picture)
        : before?.images.find(ref => ref.kind !== 'page-energy') ?? picture('made-art/blank.png');
      skills[index] = {
        ...(before ?? {}),
        name: skill.name,
        description: skill.description,
        cooldown: String(Number(skill.cooldown) || 0),
        classes: (skill.classes || []).join(', ') + '.',
        chakra: '',
        images: [{ ...look }, ...(skill.cost || []).map(energy)],
      };
    });
    return {
      ...(base ?? {}),
      id: spec.id,
      name: spec.name,
      bio: spec.bio || '',
      unlock: spec.unlock || base?.unlock || 'No requirements',
      images,
      skills,
      made: true,
    };
  }

  // Put these launched characters in the roster (in place of the version in code, for a Rework). Each launch makes a
  // new roster entry, so a battle that already started keeps the version it started with. Returns the ids.
  const originals = new Map();
  const fighters = new Map();
  function register(list) {
    const { roster } = globalThis.shinobiRoster;
    const ids = [];
    for (const spec of list || []) {
      if (!spec || !spec.id || !spec.name || !Array.isArray(spec.skills)) continue;
      const at = roster.findIndex(f => f.id === spec.id);
      if (at >= 0 && !originals.has(spec.id) && !roster[at].made) originals.set(spec.id, roster[at]);
      const fighter = fighterOf(spec, originals.get(spec.id) ?? null);
      specs.set(spec.id, spec);
      fighters.set(spec.id, fighter);
      if (at >= 0) roster[at] = fighter;
      else roster.push(fighter);
      setMission(spec.id, missionOf(spec, fighter));
      ids.push(spec.id);
    }
    return ids;
  }
  // Take a made character out again (or put the code's version back after a Rework).
  function unregister(id) {
    const { roster } = globalThis.shinobiRoster;
    if (specs.has(id)) setMission(id, null);
    specs.delete(id);
    fighters.delete(id);
    const at = roster.findIndex(f => f.id === id);
    const original = originals.get(id);
    originals.delete(id);
    if (at < 0) return;
    if (original) roster[at] = original;
    else roster.splice(at, 1);
  }
  // Swap the made mission that unlocks this character in the mission list (none: just take it out).
  function setMission(id, mission) {
    const list = globalThis.shinobiMissions;
    if (!Array.isArray(list)) return;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].made && list[i].unlocks.includes(id)) list.splice(i, 1);
    if (mission) list.push(mission);
  }
  const isMade = id => specs.has(id);
  const fighter = id => fighters.get(id);
  const original = id => originals.get(id);

  return { CATALOG, missionUnlocks, missionOf, clean, describe, cleanEffect, chakraIcons, register, unregister, kitFor, isMade, fighter, original, fighterOf, markKey, specs };
})();
if (typeof module === 'object' && module.exports) module.exports = globalThis.ShinobiMade;
