'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../prototypes/final-fantasy-arena/engine.js');
const { roster, aether } = require('../prototypes/final-fantasy-arena/roster.js');

// A fixed "random" so aether gains are predictable: cycles strength, intelligence, vitality, wisdom.
const cycle = () => { let i = 0; return () => ((i++ % 4) + 0.5) / 4; };
const starters = ['warrior', 'black-belt', 'thief', 'red-mage', 'white-mage', 'black-mage'];

test('the six blank starters are in the roster with an attack, two empty slots and a guard', () => {
  assert.deepEqual(roster.map(f => f.id), starters);
  for (const fighter of roster) {
    assert.equal(fighter.blank, true);
    assert.equal(fighter.skills.length, 4);
    assert.equal(fighter.skills[0].name, 'Attack');
    assert.equal(fighter.skills[1].empty, true);
    assert.equal(fighter.skills[2].empty, true);
    assert.equal(fighter.skills[3].name, 'Guard');
    assert.ok(engine.AETHER.includes(fighter.mainAether));
  }
});

test('aether is Strength red, Intelligence blue, Vitality green, Wisdom white', () => {
  assert.deepEqual(engine.AETHER, ['strength', 'intelligence', 'vitality', 'wisdom']);
  assert.equal(aether.strength.name, 'Strength');
  assert.match(aether.strength.colour, /^#e/i);
  assert.match(aether.intelligence.colour, /^#2f7/i);
  assert.match(aether.vitality.colour, /^#2fbf/i);
  assert.match(aether.wisdom.colour, /^#f4/i);
});

test('the first player starts with 1 aether, then each side gains 1 per living character', () => {
  const game = engine.create({ teams: [starters.slice(0, 3), starters.slice(3)], roster, random: cycle() });
  assert.equal(engine.active(game), 0);
  assert.equal(engine.total(game.aether[0]), 1);
  assert.equal(engine.total(game.aether[1]), 0);
  const events = engine.endTurn(game);
  assert.equal(engine.active(game), 1);
  assert.equal(engine.total(game.aether[1]), 3);
  assert.deepEqual(events.find(e => e.type === 'gain').types.length, 3);
});

test('attack deals 20, guard blocks targeting for one turn, and a team that falls loses', () => {
  const game = engine.create({ teams: [starters.slice(0, 3), starters.slice(3)], roster, random: () => 0 });
  game.aether[0] = { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 };
  const events = engine.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }], []);
  assert.equal(game.teams[1][0].hp, 80);
  assert.ok(events.some(e => e.type === 'cast' && e.characterId === 'warrior'));
  assert.ok(events.some(e => e.type === 'damage' && e.amount === 20));
  assert.equal(game.aether[0].strength, 8);
  engine.endTurn(game);
  // Side 1 guards its Red Mage (random cost paid with the aether picked).
  game.aether[1] = { strength: 0, intelligence: 2, vitality: 0, wisdom: 0 };
  engine.execute(game, [{ slot: 0, skill: 3, target: { side: 1, slot: 0 } }], ['intelligence']);
  assert.equal(game.aether[1].intelligence, 1);
  assert.equal(engine.has(game, game.teams[1][0], 'invulnerable'), true);
  engine.endTurn(game);
  const warrior = game.teams[0][0];
  assert.equal(engine.targets(game, warrior, 0).candidates.includes(game.teams[1][0]), false);
  engine.endTurn(game); engine.endTurn(game);
  assert.equal(engine.has(game, game.teams[1][0], 'invulnerable'), false, 'guard ends at the caster\'s next turn');
  // Guard has a 4-turn cooldown.
  assert.equal(engine.usable(game, game.teams[1][0], 3).ok, false);
  game.teams[1].forEach(unit => { unit.hp = 20; });
  game.turn = 0;
  game.teams[0].forEach(unit => { unit.readyAt = [0, 0, 0, 0]; });
  game.aether[0] = { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 };
  engine.execute(game, [0, 1, 2].map(slot => ({ slot, skill: 0, target: { side: 1, slot } })), []);
  assert.equal(game.winner, 0);
});

test('empty slots, missing aether, stuns and cooldowns stop a skill', () => {
  const game = engine.create({ teams: [starters.slice(0, 3), starters.slice(3)], roster, random: () => 0 });
  const warrior = game.teams[0][0];
  assert.equal(engine.usable(game, warrior, 1).ok, false);
  game.aether[0] = { strength: 0, intelligence: 1, vitality: 0, wisdom: 0 };
  assert.equal(engine.usable(game, warrior, 0).ok, false, 'Attack needs strength');
  game.aether[0].strength = 2;
  assert.equal(engine.usable(game, warrior, 0).ok, true);
  assert.throws(() => engine.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }, { slot: 0, skill: 0, target: { side: 1, slot: 1 } }], []));
  warrior.statuses.push({ kind: 'stun', until: 1, left: 0, amount: 0 });
  assert.equal(engine.usable(game, warrior, 0).ok, false);
});

test('effects for future kits: defense, reduction, afflictions, heals and stuns', () => {
  const kit = (id, effects, target = 'enemy') => ({ id, name: id, portrait: '', skills: [
    { id: `${id}-1`, name: 'One', cost: ['random'], cooldown: 0, classes: [], target, effects },
    { id: `${id}-2`, name: 'Two', empty: true, cost: [], cooldown: 0, classes: [], target: 'self', effects: [] },
    { id: `${id}-3`, name: 'Three', empty: true, cost: [], cooldown: 0, classes: [], target: 'self', effects: [] },
    { id: `${id}-4`, name: 'Four', empty: true, cost: [], cooldown: 0, classes: [], target: 'self', effects: [] },
  ] });
  const testRoster = [
    kit('shield', [{ type: 'defense', amount: 15, turns: 1 }, { type: 'reduce', amount: 5, turns: 1 }], 'allies'),
    kit('poison', [{ type: 'afflict', amount: 10, turns: 2 }]),
    kit('cure', [{ type: 'heal', amount: 25 }], 'ally'),
    kit('hit', [{ type: 'damage', amount: 30 }]),
    kit('stop', [{ type: 'stun', amount: 0, turns: 1 }]),
    kit('pierce', [{ type: 'damage', amount: 10, piercing: true }]),
  ];
  const game = engine.create({ teams: [['shield', 'poison', 'cure'], ['hit', 'stop', 'pierce']], roster: testRoster, random: () => 0 });
  game.aether[0] = { strength: 9, intelligence: 0, vitality: 0, wisdom: 0 };
  engine.execute(game, [
    { slot: 0, skill: 0, target: { side: 0, slot: 0 } },
    { slot: 1, skill: 0, target: { side: 1, slot: 0 } },
  ], ['strength', 'strength']);
  assert.equal(game.teams[1][0].hp, 90, 'affliction hits at once');
  engine.endTurn(game);
  game.aether[1] = { strength: 9, intelligence: 0, vitality: 0, wisdom: 0 };
  engine.execute(game, [
    { slot: 0, skill: 0, target: { side: 0, slot: 0 } },
    { slot: 1, skill: 0, target: { side: 0, slot: 1 } },
    { slot: 2, skill: 0, target: { side: 0, slot: 0 } },
  ], ['strength', 'strength', 'strength']);
  // 30 damage - 5 reduction = 25, 15 absorbed by defense -> 10; piercing 10 skips reduction, defense is gone -> 10.
  assert.equal(game.teams[0][0].hp, 80);
  assert.equal(engine.has(game, game.teams[0][1], 'stun'), true);
  engine.endTurn(game);
  assert.equal(game.teams[1][0].hp, 80, 'affliction ticks on the caster\'s next turn');
  assert.equal(engine.usable(game, game.teams[0][1], 0).ok, false, 'stunned');
  engine.execute(game, [{ slot: 2, skill: 0, target: { side: 0, slot: 0 } }], ['strength']);
  assert.equal(game.teams[0][0].hp, 100);
  engine.endTurn(game); engine.endTurn(game);
  assert.equal(game.teams[1][0].hp, 80, 'a 2-turn affliction hits twice in all');
});

test('exchange trades 2 of one aether for 1 of another', () => {
  const game = engine.create({ teams: [starters.slice(0, 3), starters.slice(3)], roster, random: () => 0 });
  game.aether[0] = { strength: 2, intelligence: 0, vitality: 0, wisdom: 0 };
  assert.equal(engine.exchange(game, 0, 'strength', 'wisdom'), true);
  assert.deepEqual(game.aether[0], { strength: 0, intelligence: 0, vitality: 0, wisdom: 1 });
  assert.equal(engine.exchange(game, 0, 'wisdom', 'strength'), false);
});

test('the practice bot plays legal turns until someone wins', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const game = engine.create({ teams: [starters.slice(0, 3), starters.slice(3)], roster, random });
  for (let turn = 0; turn < 400 && game.winner === null; turn++) {
    const { plan, payment } = engine.botPlan(game);
    assert.equal(engine.checkPlan(game, engine.active(game), plan), null);
    engine.execute(game, plan, payment);
    engine.endTurn(game);
  }
  assert.notEqual(game.winner, null);
});
