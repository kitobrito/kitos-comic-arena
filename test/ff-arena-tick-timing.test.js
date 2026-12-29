'use strict';

// When effects from earlier turns act (kito, Dec 29): "Continuous moves like regen are activating at start of turn
// rather then end of turn." Every later hit, heal or steal now lands as its user ends a turn, the same moment as the
// first one, for both teams, and each effect still acts the same number of times.
const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const byId = id => roster.find(fighter => fighter.id === id);
const skillIndex = (id, name) => byId(id).skills.findIndex(skill => skill.name === name);

function setup(mine, theirs) {
  const game = engine.create({ teams: [mine, theirs], roster, random: () => 0 });
  for (const pool of game.aether) for (const type of engine.AETHER) pool[type] = 20;
  return game;
}
function use(game, slot, name, target) {
  const unit = game.teams[engine.active(game)][slot];
  const index = skillIndex(unit.id, name);
  const costs = engine.effectiveSkill(game, unit, index).cost;
  return engine.execute(game, [{ slot, skill: index, ...(target ? { target } : {}) }], engine.autoPayment(game.aether[unit.side], costs));
}
// A turn where the side whose turn it is uses nothing and presses End Turn.
const endEmpty = game => [...engine.execute(game, [], []), ...engine.endTurn(game)];
const hitsFrom = (events, skill) => events.filter(event => event.type === 'damage' && event.skill === skill).length;
const healsFrom = (events, skill) => events.filter(event => event.type === 'heal' && event.skill === skill).length;

test('Regen heals again as the White Mage ends her next turn, not as it starts', () => {
  const game = setup(['white-mage', 'black-mage', 'thief'], ['warrior', 'monk', 'red-mage']);
  for (const unit of game.teams[0]) unit.hp = 50;
  use(game, 0, 'Regen');
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [70, 70, 70], 'first heal as she uses it');
  engine.endTurn(game);
  // The other team's turn: nothing of hers acts when it starts or when it ends.
  assert.equal(healsFrom(endEmpty(game), 'Regen'), 0);
  assert.equal(engine.active(game), 0);
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [70, 70, 70], 'her turn starts with no heal');
  const ended = engine.execute(game, [], []);
  assert.equal(healsFrom(ended, 'Regen'), 3, 'the second heal lands as she ends her turn');
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [90, 90, 90]);
  assert.equal(healsFrom(engine.endTurn(game), 'Regen'), 0, 'and only once that turn');
  // Regen lasts 2 turns: no third heal on her turn after.
  endEmpty(game);
  for (const unit of game.teams[0]) unit.hp = 50;
  assert.equal(healsFrom(endEmpty(game), 'Regen'), 0);
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [50, 50, 50]);
});

test('a turn ended with no skills used (or a timed-out turn) still gets its effects, once', () => {
  const game = setup(['white-mage', 'black-mage', 'thief'], ['warrior', 'monk', 'red-mage']);
  for (const unit of game.teams[0]) unit.hp = 50;
  use(game, 0, 'Regen');
  engine.endTurn(game);
  engine.endTurn(game);
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [70, 70, 70]);
  const passed = engine.endTurn(game);
  assert.equal(healsFrom(passed, 'Regen'), 3);
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [90, 90, 90]);
});

test("the Lich's Drain hits as he ends each of his turns: 3 hits in all, none as his turn starts", () => {
  const game = setup(['warrior', 'monk', 'red-mage'], ['lich', 'marilith', 'tiamat']);
  const victim = game.teams[0][0];
  endEmpty(game); // our turn
  const hits = [];
  const first = use(game, 0, 'Lich Drain', { side: 0, slot: 0 });
  hits.push(hitsFrom(first, 'Lich Drain'));
  assert.equal(victim.hp, 90);
  const handOver = engine.endTurn(game);
  assert.equal(hitsFrom(handOver, 'Lich Drain'), 0);
  for (let round = 0; round < 3; round++) {
    // Our turn, then his: our End Turn hands him the turn without his Drain acting.
    const ours = endEmpty(game);
    assert.equal(hitsFrom(ours, 'Lich Drain'), 0, 'nothing of his acts when his turn starts');
    hits.push(hitsFrom(endEmpty(game), 'Lich Drain'));
  }
  assert.deepEqual(hits, [1, 1, 1, 0]);
  assert.equal(victim.hp, 70);
});

test('a Channeled effect still gets its hit on a turn its user uses a new skill, then ends', () => {
  const game = setup(['warrior', 'monk', 'red-mage'], ['lich', 'marilith', 'tiamat']);
  endEmpty(game);
  use(game, 0, 'Lich Drain', { side: 0, slot: 0 });
  engine.endTurn(game);
  endEmpty(game);
  const events = use(game, 0, 'Decay', { side: 0, slot: 1 });
  const drainHit = events.findIndex(event => event.type === 'damage' && event.skill === 'Lich Drain');
  const decayCast = events.findIndex(event => event.type === 'cast' && event.name === 'Decay');
  assert.ok(drainHit >= 0 && drainHit < decayCast, 'the Drain hits first, as he ends his turn');
  assert.ok(events.some(event => event.type === 'cancel' && event.skill === 'Lich Drain'));
  engine.endTurn(game);
  endEmpty(game);
  assert.equal(hitsFrom(endEmpty(game), 'Lich Drain'), 0);
});

test("Fire, Marilith's Coil, Dagger Stab's bleed and Swarm of Bats act at the end of their user's turns", () => {
  const game = setup(['black-mage', 'thief', 'vampire-lord'], ['marilith', 'warrior', 'monk']);
  game.teams[0][1].luck = 3;
  const events = [];
  const record = list => { events.push(...list); return list; };
  // Turn 0 (ours): Fire on their Warrior, Dagger Stab with a crit bleed, Swarm of Bats.
  const pay = plan => engine.autoPayment(game.aether[0], plan.flatMap(entry => engine.effectiveSkill(game, game.teams[0][entry.slot], entry.skill).cost));
  const plan = [
    { slot: 0, skill: skillIndex('black-mage', 'Fire'), target: { side: 1, slot: 1 } },
    { slot: 1, skill: skillIndex('thief', 'Dagger Stab'), target: { side: 1, slot: 1 } },
  ];
  record(engine.execute(game, plan, pay(plan)));
  record(engine.endTurn(game));
  // Turn 1 (theirs): Coil on our Black Mage.
  record(use(game, 0, 'Coil', { side: 0, slot: 0 }));
  const coilNow = hitsFrom(events, 'Coil');
  assert.equal(coilNow, 1);
  const handOver = record(engine.endTurn(game));
  for (const skill of ['Fire', 'Dagger Stab', 'Coil']) assert.equal(hitsFrom(handOver, skill), 0, `${skill} waits for its user's End Turn`);
  // Turn 2 (ours): Fire and the bleed act as we end it; Coil doesn't.
  const ours = record(endEmpty(game));
  assert.equal(hitsFrom(ours, 'Fire'), 1);
  assert.equal(hitsFrom(ours, 'Dagger Stab'), 1);
  assert.equal(hitsFrom(ours, 'Coil'), 0);
  // Turn 3 (theirs): Coil hits as Marilith ends her turn.
  const theirs = record(endEmpty(game));
  assert.equal(hitsFrom(theirs, 'Coil'), 1);
  assert.equal(hitsFrom(theirs, 'Fire'), 0);
  // Every effect keeps its length: Fire 2 rounds (the cast and the following turn), the bleed 2.
  for (let i = 0; i < 4; i++) record(endEmpty(game));
  assert.equal(hitsFrom(events, 'Fire'), 2);
  assert.equal(hitsFrom(events, 'Dagger Stab'), 1 + 2);
});

test('Swarm of Bats steals again as the Vampire Lord ends his next turn', () => {
  const game = setup(['vampire-lord', 'warrior', 'monk'], ['warrior', 'monk', 'red-mage']);
  const flee = skillIndex('vampire-lord', 'Flee');
  use(game, 0, 'Flee');
  engine.endTurn(game);
  endEmpty(game);
  // Flee's slot is Swarm of Bats while it cools down.
  const swarm = engine.effectiveSkill(game, game.teams[0][0], flee);
  assert.equal(swarm.name, 'Swarm of Bats');
  const costs = swarm.cost;
  const first = engine.execute(game, [{ slot: 0, skill: flee }], engine.autoPayment(game.aether[0], costs));
  const steals = list => list.filter(event => event.type === 'damage' && event.skill === 'Swarm of Bats').length;
  assert.equal(steals(first), 3);
  engine.endTurn(game);
  assert.equal(steals(endEmpty(game)), 0, 'none as his turn starts');
  assert.equal(steals(endEmpty(game)), 3, 'the second steal, as he ends his turn');
  endEmpty(game);
  assert.equal(steals(endEmpty(game)), 0);
});
