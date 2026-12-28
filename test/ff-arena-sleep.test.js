'use strict';

// Sleep (kito, Dec 27): "when a character is put to sleep it means their skills are stunned and their cooldowns are paralyzed".
// While asleep, their cooldowns don't count down; they pick up where they stopped once the character wakes.
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const catalog = require('../prototypes/final-fantasy-arena/maker-catalog.js');

const all = { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 };
const byId = id => roster.find(fighter => fighter.id === id);
const skill = (id, name) => byId(id).skills.findIndex(entry => entry.name === name);

function setup() {
  const game = engine.create({ teams: [['black-mage', 'warrior', 'thief'], ['warrior', 'thief', 'red-mage']], roster, random: () => 0 });
  game.aether = [{ ...all }, { ...all }];
  return game;
}
function use(game, slot, name, target) {
  const unit = game.teams[engine.active(game)][slot];
  const index = skill(unit.id, name);
  const pay = engine.autoPayment(game.aether[unit.side], engine.effectiveSkill(game, unit, index).cost);
  return engine.execute(game, [{ slot, skill: index, target }], pay);
}
// The enemy Warrior's Dual Wield Mode has 3 turns of cooldown left; Sword Slash is ready.
function sleeping() {
  const game = setup();
  const warrior = game.teams[1][0];
  const dual = skill('warrior', 'Dual Wield Mode');
  warrior.readyAt[dual] = game.turn + 1 + 2 * 3;
  assert.equal(engine.cooldownLeft(game, warrior, dual), 3);
  use(game, 0, 'Sleep', { side: 1, slot: 0 });
  assert.equal(engine.stunned(game, warrior), true);
  return { game, warrior, dual, slash: skill('warrior', 'Sword Slash') };
}

test('a sleeping character\'s cooldowns are paralyzed for both turns, then count down again', () => {
  const { game, warrior, dual, slash } = sleeping();
  const left = () => engine.cooldownLeft(game, warrior, dual);
  engine.endTurn(game); // their first turn: asleep
  assert.equal(engine.active(game), 1);
  assert.equal(engine.stunned(game, warrior), true);
  assert.equal(left(), 3);
  engine.endTurn(game);
  assert.equal(left(), 3, 'the turn they slept through didn\'t count');
  engine.endTurn(game); // their second turn: still asleep
  assert.equal(engine.stunned(game, warrior), true);
  assert.equal(left(), 3);
  engine.endTurn(game);
  assert.equal(left(), 3, 'still paralyzed after the second turn asleep');
  engine.endTurn(game); // awake now
  assert.equal(engine.stunned(game, warrior), false);
  assert.equal(left(), 3);
  assert.equal(engine.cooldownLeft(game, warrior, slash), 0, 'a skill that was ready stays ready');
  engine.endTurn(game);
  assert.equal(left(), 2, 'counting down again once awake');
});

test('damage wakes them early and their cooldowns count down from where they stopped', () => {
  const { game, warrior, dual } = sleeping();
  const left = () => engine.cooldownLeft(game, warrior, dual);
  engine.endTurn(game); // asleep
  engine.endTurn(game);
  assert.equal(left(), 3);
  use(game, 1, 'Sword Slash', { side: 1, slot: 0 });
  assert.equal(engine.stunned(game, warrior), false, 'damage woke them');
  engine.endTurn(game); // their turn, awake
  assert.equal(left(), 3);
  engine.endTurn(game);
  assert.equal(left(), 2);
});

test('a stun alone doesn\'t paralyze cooldowns', () => {
  const game = setup();
  const warrior = game.teams[1][0];
  const dual = skill('warrior', 'Dual Wield Mode');
  warrior.readyAt[dual] = game.turn + 1 + 2 * 3;
  warrior.statuses.push({ kind: 'stun', until: game.turn + 4 });
  engine.endTurn(game);
  engine.endTurn(game);
  assert.equal(engine.cooldownLeft(game, warrior, dual), 2);
});

test('every text that explains sleep says skills are stunned and cooldowns are paralyzed', () => {
  const sleep = byId('black-mage').skills[skill('black-mage', 'Sleep')];
  assert.match(sleep.description, /skills are stunned, their cooldowns are paralyzed/);
  assert.match(catalog.EFFECTS.sleep.text, /skills are stunned and their cooldowns are paralyzed/);
});
