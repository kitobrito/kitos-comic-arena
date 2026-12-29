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
const catalog = require('../prototypes/final-fantasy-arena/maker-catalog');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const tiamat = roster.find(fighter => fighter.id === 'tiamat');
const enemy = slot => ({ side: 1, slot });
function setup() {
  const game = engine.create({
    teams: [['tiamat', 'monk', 'white-mage'], ['warrior', 'black-mage', 'white-mage']], roster, random: () => 0,
  });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return game;
}
function cast(game, slot, skill, target) {
  const fighter = game.teams[engine.active(game)][slot];
  const cost = engine.effectiveSkill(game, fighter, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[fighter.side], cost));
}
function round(game) {
  nextTurn(game);
  return nextTurn(game);
}
const damage = (events, name) => events.filter(event => event.type === 'damage' && event.skill === name).map(event => event.amount);

test('Tiamat is a Boss with a six-headed description and the requested skill costs', () => {
  assert.equal(tiamat.group, 'villain');
  assert.equal(tiamat.job, 'Boss');
  assert.match(tiamat.description, /six-headed/);
  assert.deepEqual(tiamat.skills.map(skill => [skill.name, skill.cost, skill.cooldown]), [
    ['Hydra Strike', ['strength'], 0], ['Tri-Attack', ['intelligence', 'random'], 1],
    ['Poison Gas', ['vitality', 'intelligence'], 4], ['Magic Resistance', ['random'], 6],
  ]);
});

test('Hydra Strike stacks independent rolls and tracks repeat hits only for the current turn', () => {
  const game = setup();
  const first = cast(game, 0, 0, enemy(0));
  assert.deepEqual(damage(first, 'Hydra Strike'), [10]);
  assert.deepEqual(damage(first, 'Wind Crystal'), [10]);
  assert.equal(engine.statusesOf(game, game.teams[1][0], 'damageDown')[0].allDamage, true);
  assert.deepEqual(damage(round(game), 'Hydra Strike'), [10]);
  const second = cast(game, 0, 0, enemy(0));
  assert.deepEqual(damage(second, 'Hydra Strike'), [15]);
  assert.deepEqual(damage(second, 'Wind Crystal'), [10]);
  assert.deepEqual(damage(round(game), 'Hydra Strike'), [10, 15]);
  assert.deepEqual(damage(round(game), 'Hydra Strike'), [10]);
  assert.deepEqual(damage(round(game), 'Hydra Strike'), []);
});

test('Tri-Attack stuns only the primary enemy’s harmful skills and applies its three damage parts', () => {
  const game = setup();
  const events = cast(game, 0, 1, enemy(1));
  assert.deepEqual(damage(events, 'Tri-Attack'), [10, 10, 10, 10, 10]);
  assert.deepEqual(game.teams[1].map(unit => unit.hp), [70, 80, 90]);
  assert.deepEqual(damage(events, 'Wind Crystal'), [10]);
  assert.equal(engine.statusesOf(game, game.teams[1][1], 'stun')[0].only, 'harmful');
  assert.equal(engine.has(game, game.teams[1][0], 'stun'), false);
  assert.deepEqual(damage(round(game), 'Tri-Attack'), [10]);
  assert.deepEqual(damage(round(game), 'Tri-Attack'), []);
});

// Poison Gas (kito, Dec 29): 5 affliction damage to every enemy each turn for 3 turns, and 5 more each time another of
// Tiamat's skills (Wind Crystal included) damages an affected enemy, up to 3 times per enemy each turn.
const extra = (events, slot) => events.filter(event => event.type === 'damage' && event.skill === 'Poison Gas' && event.linked &&
  (slot === undefined || event.target.slot === slot)).map(event => event.amount);
const ticks = events => events.filter(event => event.type === 'damage' && event.skill === 'Poison Gas' && !event.linked).map(event => event.amount);

test('Poison Gas uses kito\'s text and deals 5 affliction damage to the enemy team each turn for 3 turns', () => {
  const gas = tiamat.skills[2];
  assert.equal(gas.description, 'Tiamat envelops the enemy team in a toxic cloud, dealing 5 affliction damage each turn for 3 turns. Whenever an affected enemy takes damage from another of Tiamat\'s skills, they take 5 additional affliction damage. This additional damage can trigger up to 3 times per enemy each turn. Wind Crystal can trigger this effect.');
  const game = setup();
  const enemies = game.teams[1];
  const cast0 = cast(game, 0, 2);
  assert.deepEqual(ticks(cast0), [5, 5, 5]);
  assert.ok(cast0.filter(event => event.skill === 'Poison Gas' && event.type === 'damage').every(event => event.affliction));
  assert.equal(enemies.some(unit => engine.statusesOf(game, unit, 'damageDown').some(status => status.skillId === 'tiamat-poison-gas')), false,
    'the old damage penalty is gone');
  // Its own later hits don't add the extra damage.
  const first = round(game);
  assert.deepEqual(ticks(first), [5, 5, 5]);
  assert.deepEqual(extra(first), []);
  const second = round(game);
  assert.deepEqual(ticks(second), [5, 5, 5]);
  assert.deepEqual(extra(second), []);
  assert.deepEqual(ticks(round(game)), [], 'three hits in all');
  assert.ok(enemies.every(unit => !engine.has(game, unit, 'afflict')));
});

test('Wind Crystal triggers Poison Gas\'s extra damage, even on the turn Poison Gas is used', () => {
  const game = setup();
  const events = cast(game, 0, 2);
  const pulse = events.find(event => event.type === 'passivePulse');
  assert.ok(pulse);
  assert.deepEqual(extra(events), [5]);
  assert.deepEqual(extra(events, pulse.target.slot), [5]);
  // The extra damage comes right after Wind Crystal's hit.
  const windAt = events.findIndex(event => event.type === 'damage' && event.skill === 'Wind Crystal');
  const extraAt = events.findIndex(event => event.linked);
  assert.equal(extraAt, windAt + 1);
});

test('Hydra Strike, its later hits and Tri-Attack trigger the extra damage; the cap is 3 per enemy each turn', () => {
  const game = setup();
  cast(game, 0, 2);
  round(game);
  // Tri-Attack on the first enemy: its hit, its burn and its piercing hit trigger 3 times; Wind Crystal would be a 4th.
  const tri = cast(game, 0, 1, enemy(0));
  assert.deepEqual(extra(tri, 0), [5, 5, 5]);
  assert.deepEqual(extra(tri, 1), [5]);
  assert.deepEqual(extra(tri, 2), [5]);
  // Tiamat's next turn starts the count again: Tri-Attack's burn (another skill) triggers it, and so do Hydra Strike
  // and Wind Crystal.
  const turn = round(game).concat(cast(game, 0, 0, enemy(1)));
  assert.deepEqual(ticks(turn), [5, 5, 5]);
  assert.deepEqual(extra(turn, 0), [5], 'Tri-Attack\'s burn (the Warrior falls to it)');
  assert.equal(game.teams[1][0].alive, false);
  assert.deepEqual(extra(turn, 1), [5, 5], 'Hydra Strike and Wind Crystal');
  // Poison Gas has ended (3 turns), so Hydra Strike's later hit adds nothing.
  const later = round(game);
  assert.deepEqual(ticks(later), []);
  assert.ok(damage(later, 'Hydra Strike').length > 0);
  assert.deepEqual(extra(later), []);
});

test('Hydra Strike\'s later hits trigger the extra damage while Poison Gas lasts', () => {
  const game = setup();
  cast(game, 0, 0, enemy(1));
  round(game);
  cast(game, 0, 2);
  const events = round(game);
  const hydra = events.filter(event => event.type === 'damage' && event.skill === 'Hydra Strike');
  assert.equal(hydra.length, 1);
  assert.deepEqual(extra(events, hydra[0].target.slot), [5]);
});

test('Allies\' skills and enemy skills don\'t trigger Poison Gas\'s extra damage', () => {
  const game = setup();
  cast(game, 0, 2);
  const enemyTurn = nextTurn(game);
  assert.deepEqual(extra(enemyTurn), []);
  // An enemy's own skill on their poisoned ally doesn't either (White Mage's Regen heals, so use Sword Slash on Tiamat).
  assert.deepEqual(extra(cast(game, 0, 0, { side: 0, slot: 0 })), []);
  nextTurn(game);
  // The Black Belt (Tiamat's ally) punches a poisoned enemy: no extra damage.
  const punch = cast(game, 1, 0, enemy(2));
  assert.ok(punch.some(event => event.type === 'damage' && event.target.side === 1 && event.target.slot === 2 && event.skill !== 'Poison Gas'));
  assert.deepEqual(extra(punch), []);
});

test('A hit that destructible defense soaks up completely doesn\'t trigger the extra damage', () => {
  const game = setup();
  cast(game, 0, 2);
  round(game);
  const target = game.teams[1][1];
  target.statuses.push({ kind: 'defense', amount: 50, left: 50, until: game.turn + 10, casterSide: 1, casterSlot: 1, skill: 'Test', harmful: false });
  const before = target.hp;
  const events = cast(game, 0, 0, enemy(1));
  assert.deepEqual(damage(events, 'Hydra Strike'), [0]);
  assert.deepEqual(extra(events, 1), []);
  assert.equal(target.hp, before);
});

test('Magic Resistance protects from piercing Magical damage, but lets Physical damage through', () => {
  const game = setup();
  const caster = game.teams[0][0];
  const events = cast(game, 0, 3);
  assert.deepEqual(damage(events, 'Wind Crystal'), [5], 'a helpful skill still triggers Wind Crystal');
  assert.equal(engine.statusesOf(game, caster, 'reduce')[0].percent, 75);
  nextTurn(game);
  assert.deepEqual(damage(cast(game, 1, 2, { side: 0, slot: 0 }), 'Thunder'), [4]);
  assert.deepEqual(damage(cast(game, 0, 0, { side: 0, slot: 0 }), 'Sword Slash'), [20]);
  nextTurn(game);
  round(game);
  round(game);
  assert.equal(engine.has(game, caster, 'reduce'), false);
});

test('Tiamat unlocks after 10 counted Kraken wins including four in a row (Kraken unlocks Tiamat, kito Dec 28)', () => {
  const state = missions.fresh();
  const play = (id, won = true, mode = 'quick') =>
    missions.recordBattle(state, { roster, team: [id, 'warrior', 'monk'], mode, won });
  assert.equal(missions.unlocked(state, tiamat), false);
  for (let i = 0; i < 3; i++) play('kraken');
  play('kraken', false);
  assert.deepEqual(missions.progress(state, tiamat).streak, { count: 0, goal: 4 });
  play('marilith');
  play('vampire-lord');
  assert.deepEqual(missions.progress(state, tiamat).streak, { count: 0, goal: 4 });
  for (let i = 0; i < 4; i++) play('kraken', true, 'ranked');
  play('kraken', false);
  play('kraken', true, 'local');
  for (let i = 0; i < 2; i++) play('kraken', true, 'bot');
  assert.deepEqual(missions.progress(state, tiamat), { count: 9, goal: 10, streak: { count: 4, goal: 4 }, done: false });
  assert.equal(play('kraken').find(entry => entry.fighter === tiamat).justDone, true);
  assert.equal(missions.unlocked(state, tiamat), true);
});

test('reworking Tiamat keeps the mission requirements, even naming a character the roster doesn\'t have', () => {
  const body = catalog.toBody(tiamat);
  body.mission.characters = [];
  // Leave Kraken out of the roster to stand for a character that isn't there.
  const result = catalog.cleanCharacter(body, { base: tiamat, rosterIds: roster.map(fighter => fighter.id).filter(id => id !== 'kraken') });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.fighter.mission.characters, tiamat.mission.characters);
  assert.equal(result.fighter.mission.streak, 4);
});
