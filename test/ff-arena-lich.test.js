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

test('Lich Drain steals health three times, blocks heals, and steals Aether on completion', () => {
  const { game, caster, victim } = setup();
  caster.hp = 40;
  cast(game, 0, 0, target);
  assert.equal(victim.hp, 90);
  assert.equal(caster.hp, 50);
  assert.equal(engine.has(game, victim, 'healBlock'), true);
  nextTurn(game);
  cast(game, 1, 1);
  assert.equal(victim.hp, 90, 'Regen cannot heal a target affected by Rotting Earth');
  assert.equal(nextTurn(game).some(event => event.type === 'drain'), false);
  assert.equal(victim.hp, 80);
  assert.equal(round(game).filter(event => event.type === 'drain').length, 1);
  assert.equal(victim.hp, 70);
  assert.equal(caster.hp, 70);
  assert.equal(engine.statusesOf(game, victim, 'vulnerable')[0].amount, 5);
  assert.equal(engine.has(game, victim, 'channel'), false);
});

test('a new skill interrupts a channel without awarding Rotting Earth or its finisher', () => {
  const { game, victim } = setup();
  cast(game, 0, 1, target);
  round(game);
  cast(game, 0, 2, { side: 1, slot: 1 });
  round(game);
  assert.equal(victim.hp, 80);
  assert.equal(engine.has(game, victim, 'damageDown'), false);
  assert.equal(engine.has(game, victim, 'vulnerable'), false);
});

test('completed Decays stack permanent damage changes, and only Lich benefits from Rotting Earth', () => {
  const { game, caster, victim } = setup();
  cast(game, 0, 1, target);
  round(game);
  round(game);
  assert.equal(victim.hp, 70);
  cast(game, 0, 1, target);
  round(game);
  round(game);
  assert.equal(victim.hp, 25);
  assert.equal(engine.statusesOf(game, victim, 'damageDown')[0].amount, 20);
  assert.equal(engine.statusesOf(game, victim, 'vulnerable')[0].amount, 10);
  cast(game, 1, 0, target);
  assert.equal(victim.hp, 5, 'Lich’s teammate still deals 20');
  nextTurn(game);
  cast(game, 0, 0, { side: 0, slot: 0 });
  assert.equal(caster.hp, 100, 'Decay reduces outgoing non-affliction damage');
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
  assert.deepEqual(events.filter(event => event.type === 'damage').map(event => event.amount), [10, 10, 10, 25]);
  assert.equal(victim.hp, 45);
  assert.equal(engine.stunned(game, victim), true);
  assert.equal(engine.has(game, victim, 'channel'), false);
  assert.equal(engine.has(game, victim, 'vulnerable'), false);
  assert.equal(engine.has(game, caster, 'fastChannel'), false);
});

test('while Stop Time waits, Lich’s other skills cost 1 extra random Aether, and only his', () => {
  const { game, caster } = setup();
  const base = [0, 1, 2].map(index => lich.skills[index].cost);
  cast(game, 0, 3);
  for (const index of [0, 1, 2]) {
    assert.deepEqual(engine.effectiveSkill(game, caster, index).cost, [...base[index], 'random'], lich.skills[index].name);
  }
  assert.deepEqual(engine.effectiveSkill(game, caster, 3).cost, lich.skills[3].cost, 'Stop Time itself costs the same');
  const ally = game.teams[0][1];
  assert.deepEqual(engine.effectiveSkill(game, ally, 0).cost, ally.fighter.skills[0].cost, 'teammates pay their usual cost');
  round(game);
  // Still waiting on his next turn: the extra cost is paid out of the pool.
  assert.deepEqual(engine.effectiveSkill(game, caster, 2).cost, [...base[2], 'random']);
  const before = engine.AETHER.reduce((sum, color) => sum + game.aether[0][color], 0);
  cast(game, 0, 2, target);
  const after = engine.AETHER.reduce((sum, color) => sum + game.aether[0][color], 0);
  assert.equal(before - after, base[2].length + 1);
  // His next harmful skill used up Stop Time, so the costs go back to normal.
  round(game);
  for (const index of [0, 1, 2]) assert.deepEqual(engine.effectiveSkill(game, caster, index).cost, base[index]);
});

test('with too little Aether for the extra cost, Lich can’t use his other skills during Stop Time', () => {
  const { game, caster } = setup();
  cast(game, 0, 3);
  round(game);
  for (const color of engine.AETHER) game.aether[0][color] = 0;
  game.aether[0][lich.skills[2].cost[0]] = 1;
  assert.equal(engine.usable(game, caster, 2).ok, false);
  game.aether[0].strength += 1;
  assert.equal(engine.usable(game, caster, 2).ok, true);
});

test('Lich’s mission requires four consecutive Vampire Lord wins and ten in total', () => {
  const state = missions.fresh();
  const team = ['vampire-lord', 'warrior', 'monk'];
  const play = (won = true, party = team, mode = 'bot') => missions.recordBattle(state, { roster, team: party, mode, won });
  for (let count = 0; count < 3; count++) play();
  play(false, team, 'local');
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
