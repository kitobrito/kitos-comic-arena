'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../prototypes/final-fantasy-arena/engine');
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
  engine.endTurn(game);
  return engine.endTurn(game);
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

test('Poison Gas damages the team and renews its damage penalty for three turns', () => {
  const game = setup();
  const enemies = game.teams[1];
  assert.deepEqual(damage(cast(game, 0, 2), 'Poison Gas'), [10, 10, 10]);
  const gasPenalty = unit => engine.statusesOf(game, unit, 'damageDown').find(status => status.skillId === 'tiamat-poison-gas');
  assert.ok(enemies.every(unit => gasPenalty(unit)?.amount === 5 && !gasPenalty(unit).allDamage));
  let attack = engine.endTurn(game);
  assert.equal(attack.some(event => event.skill === 'Poison Gas'), false);
  attack = cast(game, 0, 0, { side: 0, slot: 0 });
  assert.deepEqual(damage(attack, 'Sword Slash'), [10], 'Poison Gas and Wind Crystal stack');
  assert.deepEqual(damage(engine.endTurn(game), 'Poison Gas'), [10, 10, 10]);
  assert.ok(enemies.every(unit => gasPenalty(unit)?.amount === 5));
  assert.deepEqual(damage(round(game), 'Poison Gas'), [10, 10, 10]);
  assert.deepEqual(damage(round(game), 'Poison Gas'), []);
  assert.ok(enemies.every(unit => !gasPenalty(unit)));
});

test('Magic Resistance protects from piercing Magical damage, but lets Physical damage through', () => {
  const game = setup();
  const caster = game.teams[0][0];
  const events = cast(game, 0, 3);
  assert.deepEqual(damage(events, 'Wind Crystal'), [5], 'a helpful skill still triggers Wind Crystal');
  assert.equal(engine.statusesOf(game, caster, 'reduce')[0].percent, 75);
  engine.endTurn(game);
  assert.deepEqual(damage(cast(game, 1, 2, { side: 0, slot: 0 }), 'Thunder'), [4]);
  assert.deepEqual(damage(cast(game, 0, 0, { side: 0, slot: 0 }), 'Sword Slash'), [20]);
  engine.endTurn(game);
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
