'use strict';

// Final Fantasy Arena's three tiers of classes (kito, Dec 25): every rule is checked in real battles.
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../prototypes/final-fantasy-arena/engine.js');
// Passes the turn. Effects from earlier turns act as their user ends a turn (kito, Dec 29), so the new side's
// effects act here too, as if it ended its turn: these tests check what the effects do, and
// ff-arena-tick-timing.test.js checks when.
function nextTurn(game) {
  const events = engine.endTurn(game);
  return game.winner === null ? events.concat(engine.execute(game, [], [])) : events;
}
const { roster, classes } = require('../prototypes/final-fantasy-arena/roster.js');

const all = { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 };
const byId = id => roster.find(fighter => fighter.id === id);
const enemy = slot => ({ side: 1, slot });
const ally = slot => ({ side: 0, slot });

// A test character whose four skills are whatever a test needs.
function tester(id, skills) {
  return { id, name: id, portrait: '', skills: skills.map((skill, i) => ({
    id: `${id}-${i}`, name: skill.name || `${id} ${i}`, icon: '', cost: [], cooldown: 0, target: 'enemy', ...skill })) };
}
function setup(mine, theirs, extra = []) {
  const game = engine.create({ teams: [mine, theirs], roster: [...roster, ...extra], random: () => 0 });
  game.aether = [{ ...all }, { ...all }];
  return game;
}
function use(game, slot, index, target) {
  const unit = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, unit, index).cost;
  return engine.execute(game, [{ slot, skill: index, target }], engine.autoPayment(game.aether[unit.side], costs));
}
const named = (id, name) => byId(id).skills.findIndex(s => s.name === name || s.swap?.name === name);
const pass = game => nextTurn(game);
const round = game => { pass(game); pass(game); };

const stunner = tester('stunner', [
  { name: 'Bypassing Stun', classes: ['Tactical', 'Instant', 'Bypassing'], effects: [{ type: 'stun', turns: 1 }] },
  { name: 'Guard', classes: ['Tactical', 'Instant'], target: 'self', effects: [{ type: 'invulnerable', turns: 1 }] },
  { name: 'Ally Guard', classes: ['Tactical', 'Instant'], target: 'ally', effects: [{ type: 'invulnerable', turns: 1 }] },
  { name: 'Poke', classes: ['Physical', 'Instant'], effects: [{ type: 'damage', amount: 5 }] },
]);

test('every class kito named is listed in its tier with a short explanation', () => {
  assert.deepEqual(Object.keys(classes.damage), ['Physical', 'Magical', 'Mental', 'Affliction', 'Tactical']);
  assert.deepEqual(Object.keys(classes.action), ['Instant', 'Ongoing', 'Control', 'Channeled']);
  assert.deepEqual(Object.keys(classes.tags), ['Soulbound', 'Bypassing', 'Uncounterable', 'Unreflectable', 'True', 'Invisible']);
  assert.deepEqual(engine.DAMAGE_CLASSES, Object.keys(classes.damage));
  assert.deepEqual(engine.ACTION_TYPES, Object.keys(classes.action));
  assert.deepEqual(engine.TAGS, Object.keys(classes.tags));
  for (const tier of Object.values(classes)) for (const text of Object.values(tier)) assert.ok(text.length > 10 && text.length < 140);
  // Ultimate Defense is classless apart from the Invisible tag on its sheet.
  const known = new Set([...engine.DAMAGE_CLASSES, ...engine.ACTION_TYPES, ...engine.TAGS]);
  for (const fighter of roster) {
    for (const skill of fighter.skills.flatMap(s => [s, ...Object.values(s.jack || {}), ...(s.swap ? [s.swap] : [])])) {
      const tierCount = skill.id === 'soldier-of-light-ultimate' ? 0 : 1;
      assert.equal(skill.classes.filter(c => engine.DAMAGE_CLASSES.includes(c)).length, tierCount, skill.name);
      assert.equal(skill.classes.filter(c => engine.ACTION_TYPES.includes(c)).length, tierCount, skill.name);
      assert.ok(skill.classes.every(c => known.has(c)), `${skill.name}: ${skill.classes}`);
      assert.equal(skill.ignoresInvulnerable, undefined, `${skill.name} uses the Bypassing class now`);
      for (const mode of Object.values(skill.modes || {})) assert.equal(mode.ignoresInvulnerable, undefined);
    }
  }
  assert.equal(engine.actionOf({ classes: ['Physical', 'Action'] }), 'Ongoing', 'Action is read as Ongoing');
});

test('Instant: Flurry of Punches keeps hitting an enemy who goes invulnerable, and keeps going while the Black Belt is stunned', () => {
  let game = setup(['monk', 'warrior', 'thief'], ['stunner', 'red-mage', 'white-mage'], [stunner]);
  engine.execute(game, [{ slot: 0, skill: named('monk', 'Flurry of Punches'), target: enemy(0) }], ['strength'].slice(0, 0));
  assert.equal(game.teams[1][0].hp, 90);
  pass(game);
  engine.execute(game, [{ slot: 0, skill: 1, target: enemy(0) }], []); // the stunner guards itself
  assert.ok(engine.invulnerable(game, game.teams[1][0]));
  pass(game); // the Black Belt's turn: Flurry's second hit
  assert.equal(game.teams[1][0].hp, 80, 'Instant effects keep hitting an invulnerable target until they end');

  game = setup(['monk', 'warrior', 'thief'], ['stunner', 'red-mage', 'white-mage'], [stunner]);
  engine.execute(game, [{ slot: 0, skill: named('monk', 'Flurry of Punches'), target: enemy(1) }], []);
  pass(game);
  engine.execute(game, [{ slot: 0, skill: 0, target: ally(0) }], []); // stun the Black Belt
  assert.ok(engine.stunned(game, game.teams[0][0]));
  pass(game);
  assert.equal(game.teams[1][1].hp, 80, 'and while the user is stunned');
});

test('Ongoing: Swarm of Bats pauses while the Vampire Lord is stunned, and carries on after', () => {
  const game = setup(['vampire-lord', 'warrior', 'thief'], ['stunner', 'red-mage', 'white-mage'], [stunner]);
  const vl = game.teams[0][0];
  vl.readyBy = { 'vampire-lord-flee': 99 }; // Flee cooling down: its slot is Swarm of Bats
  use(game, 0, 3, enemy(0));
  assert.deepEqual(game.teams[1].map(u => u.hp), [95, 95, 95]);
  pass(game);
  use(game, 0, 0, { side: 0, slot: 0 }); // Bypassing stun on the Vampire Lord
  assert.ok(engine.stunned(game, vl));
  assert.ok(!engine.invulnerable(game, vl), 'his own Ongoing invulnerability pauses while he is stunned');
  const effects = engine.effectsOn(game, game.teams[1][1]);
  assert.equal(effects.find(e => e.kind === 'leech').halted, 'stunned', 'the page shows the steal as paused');
  pass(game); // his turn: stunned, so the steal pauses
  assert.deepEqual(game.teams[1].map(u => u.hp), [95, 95, 95], 'no steal while stunned');
  assert.ok(engine.effectsOn(game, game.teams[1][1]).some(e => e.kind === 'leech'), 'paused, not cancelled');
});

test('Ongoing: a paused effect resumes when the stun ends', () => {
  const sap = tester('sap', [
    { name: 'Sap', classes: ['Affliction', 'Ongoing'], effects: [{ type: 'afflict', amount: 10, turns: 4 }] },
    { name: 'x', classes: ['Tactical', 'Instant'], target: 'self', effects: [] }, { name: 'y', classes: ['Tactical', 'Instant'], target: 'self', effects: [] },
    { name: 'z', classes: ['Tactical', 'Instant'], target: 'self', effects: [] },
  ]);
  const game = setup(['sap', 'warrior', 'thief'], ['stunner', 'red-mage', 'white-mage'], [sap, stunner]);
  use(game, 0, 0, enemy(1));
  assert.equal(game.teams[1][1].hp, 90);
  pass(game);
  use(game, 0, 0, { side: 0, slot: 0 }); // stun Sap for 1 turn
  pass(game); // Sap's turn: paused
  assert.equal(game.teams[1][1].hp, 90);
  pass(game); // stunner's turn: the stun ends at Sap's next turn start
  pass(game); // Sap's turn: works again
  assert.equal(game.teams[1][1].hp, 80, 'it carries on once the stun is over');
});

test('Control: Vampire Claw ends for good when its target becomes invulnerable', () => {
  const game = setup(['vampire-lord', 'warrior', 'thief'], ['stunner', 'red-mage', 'white-mage'], [stunner]);
  use(game, 0, named('vampire-lord', 'Vampire Claw'), enemy(0));
  assert.equal(game.teams[1][0].hp, 85);
  pass(game);
  const events = use(game, 0, 1, enemy(0)); // Guard
  assert.ok(events.some(e => e.type === 'cancel' && e.why === 'invulnerable'));
  assert.ok(!engine.effectsOn(game, game.teams[1][0]).some(e => e.kind === 'channel'), 'cancelled, not paused');
  pass(game);
  assert.equal(game.teams[1][0].hp, 85, 'no second hit');
});

test('Control: Regen ends when the White Mage is stunned; helpful Control effects ignore an ally\'s invulnerability', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['stunner', 'red-mage', 'black-mage'], [stunner]);
  game.teams[0].forEach(u => { u.hp = 50; });
  use(game, 0, named('white-mage', 'Regen'), ally(0));
  assert.deepEqual(game.teams[0].map(u => u.hp), [70, 70, 70]);
  pass(game);
  use(game, 0, 0, ally(0)); // stun the White Mage
  assert.ok(!engine.effectsOn(game, game.teams[0][1]).some(e => e.kind === 'regen'), 'Regen is cancelled on everyone');
  pass(game);
  assert.deepEqual(game.teams[0].map(u => u.hp), [70, 70, 70]);

  const second = setup(['white-mage', 'warrior', 'thief'], ['stunner', 'red-mage', 'black-mage'], [stunner]);
  second.teams[0].forEach(u => { u.hp = 50; });
  engine.execute(second, [{ slot: 0, skill: named('white-mage', 'Regen'), target: ally(0) }, { slot: 1, skill: 3, target: ally(1) }],
    engine.autoPayment(second.aether[0], ['random', 'random', 'random']));
  round(second);
  assert.equal(second.teams[0][1].hp, 90, 'the Warrior parried, and Regen on him still healed');
});

test('Channeled: ends when its user uses a new skill', () => {
  const channeler = tester('channeler', [
    { name: 'Beam', classes: ['Magical', 'Channeled'], effects: [{ type: 'channel', amount: 10, turns: 3 }] },
    { name: 'Wait', classes: ['Tactical', 'Instant'], target: 'self', effects: [{ type: 'reduce', amount: 5, turns: 1 }] },
    { name: 'a', classes: ['Tactical', 'Instant'], target: 'self', effects: [] }, { name: 'b', classes: ['Tactical', 'Instant'], target: 'self', effects: [] },
  ]);
  const game = setup(['channeler', 'warrior', 'thief'], ['red-mage', 'white-mage', 'black-mage'], [channeler]);
  use(game, 0, 0, enemy(0));
  round(game);
  assert.equal(game.teams[1][0].hp, 80, 'second hit');
  const events = use(game, 0, 1, { side: 0, slot: 0 });
  assert.ok(events.some(e => e.type === 'cancel' && e.why === 'new skill'));
  round(game);
  assert.equal(game.teams[1][0].hp, 80, 'no third hit after a new skill');
});

test('Soulbound: its effects end when the user dies; other Instant effects carry on', () => {
  const curse = tester('curse', [
    { name: 'Curse', classes: ['Affliction', 'Instant', 'Soulbound'], effects: [{ type: 'afflict', amount: 5, turns: 5 }] },
    { name: 'Burn', classes: ['Affliction', 'Instant'], effects: [{ type: 'afflict', amount: 5, turns: 5 }] },
    { name: 'a', classes: ['Tactical', 'Instant'], target: 'self', effects: [] }, { name: 'b', classes: ['Tactical', 'Instant'], target: 'self', effects: [] },
  ]);
  const game = setup(['curse', 'warrior', 'thief'], ['warrior', 'white-mage', 'black-mage'], [curse]);
  engine.execute(game, [{ slot: 0, skill: 0, target: enemy(1) }], []);
  round(game);
  engine.execute(game, [{ slot: 0, skill: 1, target: enemy(2) }], []);
  assert.equal(game.teams[1][1].hp, 90);
  assert.equal(game.teams[1][2].hp, 95);
  game.teams[0][0].hp = 10;
  pass(game);
  engine.execute(game, [{ slot: 0, skill: 0, target: ally(0) }], []); // their Warrior's Sword Slash kills Curse
  assert.equal(game.teams[0][0].alive, false);
  assert.ok(!engine.effectsOn(game, game.teams[1][1]).some(e => e.skill === 'Curse'), 'Soulbound curse ended');
  assert.ok(engine.effectsOn(game, game.teams[1][2]).some(e => e.skill === 'Burn'), 'the Instant burn goes on');
  pass(game);
  assert.equal(game.teams[1][1].hp, 90);
  assert.equal(game.teams[1][2].hp, 90, 'the burn still hits after its user died');
});

test('Bypassing: Sleep can target an invulnerable enemy; a skill without it can\'t', () => {
  const game = setup(['black-mage', 'warrior', 'thief'], ['stunner', 'red-mage', 'white-mage'], [stunner]);
  pass(game);
  engine.execute(game, [{ slot: 0, skill: 1, target: enemy(0) }], []);
  pass(game);
  const bm = game.teams[0][0];
  assert.ok(engine.targets(game, bm, named('black-mage', 'Sleep')).candidates.includes(game.teams[1][0]));
  assert.ok(!engine.targets(game, bm, named('black-mage', 'Ice')).candidates.includes(game.teams[1][0]));
});

const guards = tester('guards', [
  { name: 'Counter', classes: ['Tactical', 'Instant'], target: 'self', effects: [{ type: 'counter', turns: 1, amount: 10, stun: 1 }] },
  { name: 'Reflect', classes: ['Tactical', 'Instant'], target: 'self', effects: [{ type: 'reflect', turns: 1 }] },
  { name: 'Ignore Stuns', classes: ['Tactical', 'Instant'], target: 'self', effects: [{ type: 'ignore', what: 'stun', turns: 1 }] },
  { name: 'Magic Wall', classes: ['Tactical', 'Instant'], target: 'self',
    effects: [{ type: 'invulnerable', turns: 1, against: ['Magical'] }, { type: 'reduce', amount: 10, turns: 1, against: ['Physical'] }] },
]);
const attacker = tester('attacker', [
  { name: 'Slash', classes: ['Physical', 'Instant'], effects: [{ type: 'damage', amount: 20 }, { type: 'stun', turns: 1 }] },
  { name: 'True Slash', classes: ['Physical', 'Instant', 'Uncounterable', 'Unreflectable', 'True'], effects: [{ type: 'damage', amount: 20 }, { type: 'stun', turns: 1 }] },
  { name: 'Hex', classes: ['Affliction', 'Instant'], effects: [{ type: 'damage', amount: 20 }] },
  { name: 'Bolt', classes: ['Magical', 'Instant'], effects: [{ type: 'damage', amount: 20 }] },
]);
function duel(guard) {
  const game = setup(['guards', 'warrior', 'thief'], ['attacker', 'red-mage', 'white-mage'], [guards, attacker]);
  engine.execute(game, [{ slot: 0, skill: guard, target: { side: 0, slot: 0 } }], []);
  pass(game);
  return game;
}

test('Counter stops the first harmful skill and hurts and stuns its user; Uncounterable gets through', () => {
  let game = duel(0);
  const events = engine.execute(game, [{ slot: 0, skill: 0, target: enemy(0) }].map(e => ({ ...e, target: { side: 0, slot: 0 } })), []);
  assert.ok(events.some(e => e.type === 'countered'));
  // kito, Dec 29: "a counter should stop a skill in its tracks, cancel it from working, then do something retaliatory".
  assert.deepEqual(events.map(e => e.type), ['cast', 'countered', 'damage', 'status'], 'nothing of the skill, then the counter\'s damage and stun');
  assert.equal(game.teams[0][0].hp, 100, 'the countered skill did nothing');
  assert.equal(game.teams[1][0].hp, 90, 'its user took the counter\'s damage');
  assert.ok(engine.stunned(game, game.teams[1][0]), 'and is stunned');
  game = duel(0);
  engine.execute(game, [{ slot: 0, skill: 1, target: { side: 0, slot: 0 } }], []);
  assert.equal(game.teams[0][0].hp, 80, 'Uncounterable hits');
});

test('Reflect sends a harmful skill back; Unreflectable gets through', () => {
  let game = duel(1);
  const events = engine.execute(game, [{ slot: 0, skill: 0, target: { side: 0, slot: 0 } }], []);
  assert.ok(events.some(e => e.type === 'reflected'));
  assert.equal(game.teams[0][0].hp, 100);
  assert.equal(game.teams[1][0].hp, 80, 'its user took their own Slash');
  assert.ok(engine.stunned(game, game.teams[1][0]));
  game = duel(1);
  engine.execute(game, [{ slot: 0, skill: 1, target: { side: 0, slot: 0 } }], []);
  assert.equal(game.teams[0][0].hp, 80, 'Unreflectable hits');
});

test('Ignore: a stun is ignored, but a True skill\'s stun is not', () => {
  let game = duel(2);
  engine.execute(game, [{ slot: 0, skill: 0, target: { side: 0, slot: 0 } }], []);
  assert.equal(game.teams[0][0].hp, 80);
  assert.ok(!engine.stunned(game, game.teams[0][0]), 'stun ignored');
  game = duel(2);
  engine.execute(game, [{ slot: 0, skill: 1, target: { side: 0, slot: 0 } }], []);
  assert.ok(engine.stunned(game, game.teams[0][0]), 'True can\'t be ignored');
});

test('Damage classes: invulnerable to Magical only, reduction against Physical only, Affliction goes through reduction', () => {
  const game = duel(3);
  const foe = game.teams[1][0];
  const me = game.teams[0][0];
  assert.ok(!engine.targets(game, foe, 3).candidates.includes(me), 'Magical Bolt can\'t target');
  assert.ok(engine.targets(game, foe, 0).candidates.includes(me), 'Physical Slash can');
  engine.execute(game, [{ slot: 0, skill: 0, target: { side: 0, slot: 0 } }], []);
  assert.equal(me.hp, 90, '10 of the Physical 20 is reduced');
  pass(game); pass(game);
  const fresh = duel(3);
  engine.execute(fresh, [{ slot: 0, skill: 2, target: { side: 0, slot: 0 } }], []);
  assert.equal(fresh.teams[0][0].hp, 80, 'an Affliction skill\'s damage goes through reduction');
});

test('Invisible: its effects are hidden from the other team on the page, but still work', () => {
  const hidden = tester('hidden', [
    { name: 'Hidden Trap', classes: ['Tactical', 'Instant', 'Invisible'], effects: [{ type: 'stun', turns: 1 }] },
    { name: 'a', classes: ['Tactical', 'Instant'], target: 'self', effects: [] }, { name: 'b', classes: ['Tactical', 'Instant'], target: 'self', effects: [] },
    { name: 'c', classes: ['Tactical', 'Instant'], target: 'self', effects: [] },
  ]);
  const game = setup(['hidden', 'warrior', 'thief'], ['red-mage', 'white-mage', 'black-mage'], [hidden]);
  engine.execute(game, [{ slot: 0, skill: 0, target: enemy(0) }], []);
  const target = game.teams[1][0];
  assert.ok(engine.stunned(game, target));
  assert.equal(engine.effectsOn(game, target, 1).length, 0, 'the stunned team sees nothing');
  assert.equal(engine.effectsOn(game, target, 0).length, 1, 'its own team sees it');
});

test('Old skills still play the same where no class rule changes them', () => {
  // Thundera improved is Bypassing through its mode.
  const rm = byId('red-mage');
  const thundera = rm.skills[0].jack.intelligence;
  assert.ok(thundera.modes['red-mage-damage-up'].classes.includes('Bypassing'));
  assert.ok(rm.skills[0].modes['red-mage-damage-up'].classes.includes('Uncounterable'));
});

test('the editor keeps classes to kito\'s tiers: one damage class, one action type, then tags', () => {
  const tools = require('../prototypes/final-fantasy-arena/character-edits.js');
  assert.deepEqual(tools.DAMAGE_CLASSES, engine.DAMAGE_CLASSES);
  assert.deepEqual(tools.ACTION_TYPES, engine.ACTION_TYPES);
  assert.deepEqual(tools.TAGS, engine.TAGS);
  assert.deepEqual(tools.cleanClasses('bypassing, magical, action, Energy'), ['Magical', 'Ongoing', 'Bypassing']);
  assert.deepEqual(tools.cleanClasses(['Invisible'], ['Physical', 'Action']), ['Physical', 'Ongoing', 'Invisible']);
  assert.deepEqual(tools.cleanClasses([]), ['Physical', 'Instant']);
});

test('a class changed in the Characters & Skills editor changes how the skill plays (kito, Dec 25)', () => {
  const tools = require('../prototypes/final-fantasy-arena/character-edits.js');
  const fresh = JSON.parse(JSON.stringify(roster));
  tools.apply(fresh, []);
  // Ice made Bypassing and Affliction; Vampire Claw made Instant instead of Control.
  const edits = [
    tools.clean('black-mage', { skills: { 'black-mage-ice': { classes: ['Affliction', 'Instant', 'Bypassing'] } } }),
    tools.clean('vampire-lord', { skills: { 'vampire-lord-vampire-claw': { classes: ['Physical', 'Instant'] } } }),
  ];
  tools.apply(fresh, edits);
  const game = engine.create({ teams: [['black-mage', 'vampire-lord', 'thief'], ['stunner', 'red-mage', 'white-mage']], roster: [...fresh, stunner], random: () => 0 });
  game.aether = [{ ...all }, { ...all }];
  pass(game);
  engine.execute(game, [{ slot: 0, skill: 1, target: enemy(0) }], []); // stunner guards
  pass(game);
  const bm = game.teams[0][0];
  const ice = fresh.find(f => f.id === 'black-mage').skills.findIndex(s => s.name === 'Ice');
  assert.ok(engine.targets(game, bm, ice).candidates.includes(game.teams[1][0]), 'Bypassing from the editor lets Ice target an invulnerable enemy');
  game.teams[1][2].statuses.push({ kind: 'reduce', amount: 10, until: game.turn + 4, casterSide: 1, casterSlot: 2, action: 'Instant', harmful: false });
  const claw = fresh.find(f => f.id === 'vampire-lord').skills.findIndex(s => s.name === 'Vampire Claw');
  bm.affinity = 'fire'; // no Frost bonus on Ice here
  engine.execute(game, [{ slot: 0, skill: ice, target: enemy(2) }, { slot: 1, skill: claw, target: enemy(1) }], []);
  assert.equal(game.teams[1][2].hp, 85, 'Affliction from the editor makes Ice\'s damage go through reduction');
  pass(game);
  engine.execute(game, [{ slot: 1, skill: 3, target: enemy(1) }], ['strength']); // the Red Mage's Haste
  assert.ok(engine.invulnerable(game, game.teams[1][1]));
  assert.ok(engine.effectsOn(game, game.teams[1][1]).some(e => e.kind === 'channel'), 'an Instant Vampire Claw is not cancelled by invulnerability');
});
