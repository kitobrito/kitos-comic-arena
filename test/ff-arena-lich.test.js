'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../prototypes/final-fantasy-arena/engine');
// Passes the turn. Effects from earlier turns act as their user ends a turn (kito, Dec 29), so the new side's
// effects act here too, as if it ended its turn: these tests check what the effects do, and
// ff-arena-tick-timing.test.js checks when.
function nextTurn(game) {
  const events = engine.endTurn(game);
  return game.winner === null ? events.concat(engine.execute(game, [], [])) : events;
}
const missions = require('../prototypes/final-fantasy-arena/missions');
const { roster } = require('../prototypes/final-fantasy-arena/roster');
const lich = roster.find(fighter => fighter.id === 'lich');

function setup() {
  const game = engine.create({ teams: [['lich', 'warrior', 'monk'], ['warrior', 'white-mage', 'black-mage']], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 10;
  return { game, caster: game.teams[0][0], victim: game.teams[1][0] };
}

function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}

function round(game) {
  nextTurn(game);
  return nextTurn(game);
}
const target = { side: 1, slot: 0 };

test('Drain steals health twice, blocks heals, and permanently weakens non-affliction damage', () => {
  const { game, caster, victim } = setup();
  caster.hp = 40;
  cast(game, 0, 0, target);
  assert.equal(victim.hp, 90);
  assert.equal(caster.hp, 50);
  assert.equal(engine.has(game, victim, 'healBlock'), true);
  nextTurn(game);
  cast(game, 1, 1);
  assert.equal(victim.hp, 90, 'Regen cannot heal a target affected by Rotting Earth');
  const final = nextTurn(game);
  assert.equal(final.some(event => event.type === 'drain'), false);
  assert.equal(victim.hp, 80);
  assert.equal(caster.hp, 60);
  assert.equal(engine.statusesOf(game, victim, 'vulnerable')[0].amount, 5);
  assert.equal(engine.has(game, victim, 'channel'), false);
  const [penalty] = engine.statusesOf(game, victim, 'damageDown');
  assert.equal(penalty.amount, 5);
  assert.equal(penalty.permanent, true);
  nextTurn(game);
  cast(game, 0, 0, { side: 0, slot: 0 });
  assert.equal(caster.hp, 45, 'Sword Slash loses 5 damage');
});

test('each completed Lich Drain adds a permanent 5-point non-affliction damage penalty', () => {
  const { game, caster, victim } = setup();
  cast(game, 0, 0, target);
  round(game);
  round(game);
  cast(game, 0, 0, target);
  const finished = round(game);
  const [penalty] = engine.statusesOf(game, victim, 'damageDown');
  assert.equal(penalty.amount, 10);
  assert.equal(penalty.permanent, true);
  assert.equal(finished.some(event => event.type === 'drain'), false);
  nextTurn(game);
  cast(game, 0, 0, { side: 0, slot: 0 });
  assert.equal(caster.hp, 90, 'the target’s normal 20 damage is reduced by both stacks');
});

test('a stun interrupts Decay before its finisher or Rotting Earth is applied', () => {
  const { game, victim } = setup();
  cast(game, 0, 1, target);
  nextTurn(game);
  cast(game, 2, 1, { side: 0, slot: 0 });
  nextTurn(game);
  assert.equal(victim.hp, 90);
  assert.equal(engine.has(game, victim, 'afflict'), false);
  assert.equal(engine.has(game, victim, 'vulnerable'), false);
});

test('Decay leaves permanent 5-point affliction without Rotting Earth on its ticks', () => {
  const { game, victim } = setup();
  cast(game, 0, 1, target);
  round(game);
  assert.equal(victim.hp, 80);
  assert.equal(engine.statusesOf(game, victim, 'vulnerable')[0].amount, 5);
  assert.equal(engine.statusesOf(game, victim, 'afflict')[0].permanent, true);
  assert.equal(engine.has(game, victim, 'damageDown'), false);
  for (let count = 1; count <= 5; count++) {
    const ticks = round(game);
    assert.equal(victim.hp, 80 - count * 5);
    assert.equal(engine.has(game, victim, 'healBlock'), false);
    assert.ok(ticks.some(event => event.skill === 'Decay' && event.affliction && event.amount === 5));
  }
  cast(game, 0, 1, target);
  round(game);
  assert.equal(engine.statusesOf(game, victim, 'afflict').length, 1, 'reapplying does not stack');
});

test('Deathfrost deals its extra 15 piercing damage and stuns on the second turn', () => {
  const { game, victim } = setup();
  cast(game, 0, 2, target);
  assert.equal(victim.hp, 90);
  assert.equal(engine.stunned(game, victim), false);
  victim.statuses.push({ kind: 'reduce', amount: 20, until: 99 });
  round(game);
  assert.equal(victim.hp, 75);
  assert.equal(engine.stunned(game, victim), true);
  assert.equal(engine.has(game, victim, 'channel'), false);
});

test('Stop Time bypasses invulnerability and front-loads Deathfrost without a lingering channel', () => {
  const { game, caster, victim } = setup();
  victim.statuses.push({ kind: 'invulnerable', until: 10 });
  cast(game, 0, 3);
  assert.equal(engine.stunned(game, caster), false);
  for (const other of game.teams.flat().filter(unit => unit !== caster)) assert.equal(engine.stunned(game, other), true);
  assert.equal(engine.has(game, caster, 'fastChannel'), true);
  round(game);
  victim.statuses = [];
  const events = cast(game, 0, 2, target);
  assert.deepEqual(events.filter(event => event.type === 'damage').map(event => event.amount), [10, 10, 15]);
  assert.equal(victim.hp, 65);
  assert.equal(engine.stunned(game, victim), true);
  assert.equal(engine.has(game, victim, 'channel'), false);
  assert.equal(engine.has(game, victim, 'vulnerable'), false);
  assert.equal(engine.has(game, caster, 'fastChannel'), false);
});

test('Stop Time does not change Aether costs and the next skill can use the last Aether', () => {
  const { game, caster } = setup();
  cast(game, 0, 3);
  round(game);
  for (const index of [0, 1, 2, 3]) {
    assert.deepEqual(engine.effectiveSkill(game, caster, index).cost, lich.skills[index].cost);
  }
  for (const color of engine.AETHER) game.aether[0][color] = 0;
  game.aether[0].wisdom = 1;
  assert.equal(engine.usable(game, caster, 2).ok, true);
  cast(game, 0, 2, target);
  assert.equal(game.aether[0].wisdom, 0);
  assert.equal(engine.has(game, caster, 'fastChannel'), false);
});

test('Lich’s mission requires four consecutive Vampire Lord wins and ten in total', () => {
  const state = missions.fresh();
  const team = ['vampire-lord', 'warrior', 'monk'];
  const play = (won = true, party = team, mode = 'quick') => missions.recordBattle(state, { roster, team: party, mode, won });
  for (let count = 0; count < 3; count++) play();
  play(false, team, 'local');
  play(false, team, 'practice');
  play(true, team, 'practice');
  assert.equal(missions.progress(state, lich).count, 3);
  assert.equal(missions.progress(state, lich).streak.count, 3);
  play();
  play(false);
  assert.equal(missions.progress(state, lich).streak.count, 4, 'a completed streak is retained');
  for (let count = 0; count < 5; count++) play();
  assert.equal(missions.unlocked(state, lich), false);
  assert.equal(play().find(entry => entry.fighter === lich).justDone, true);
  assert.equal(missions.unlocked(state, lich), true);

  // A loss with the Vampire Lord breaks the streak.
  const withoutStreak = missions.fresh();
  for (let count = 0; count < 10; count++) {
    missions.recordBattle(withoutStreak, { roster, team, mode: 'quick', won: true });
    missions.recordBattle(withoutStreak, { roster, team, mode: 'ranked', won: false });
  }
  assert.equal(missions.progress(withoutStreak, lich).count, 10);
  assert.equal(missions.unlocked(withoutStreak, lich), false);
  // kito, Dec 29: battles without the Vampire Lord don't touch the mission at all, wins or losses.
  const between = missions.fresh();
  for (let count = 0; count < 10; count++) {
    missions.recordBattle(between, { roster, team, mode: 'quick', won: true });
    missions.recordBattle(between, { roster, team: ['warrior', 'monk', 'thief'], mode: 'ranked', won: count % 2 === 0 });
  }
  assert.deepEqual(missions.progress(between, lich), { count: 10, goal: 10, streak: { count: 4, goal: 4 }, done: true });
});
