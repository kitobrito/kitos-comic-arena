'use strict';

// kito, Dec 26: while aiming a skill, pressing anywhere on a character's card (face, effect boxes, name, health bar)
// picks them as the target, not only the portrait. The effect boxes used to swallow the press to show the effect.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const E = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const app = fs.readFileSync(path.join(__dirname, '../prototypes/final-fantasy-arena/app.js'), 'utf8');

function harness() {
  const game = E.create({ teams: [['warrior', 'black-mage', 'white-mage'], ['thief', 'red-mage', 'monk']], roster, firstSide: 0 });
  const battle = { game, picking: null, queue: [] };
  const picked = [];
  const context = { battle, E, humanTurn: () => true, clickCard: fighterUnit => picked.push(fighterUnit) };
  const code = app.slice(app.indexOf('  // While a skill is being aimed'), app.indexOf('  function clickCard('));
  Object.assign(context, vm.runInNewContext(`${code}\n({ aimable, pickAnywhere });`, context));
  // A card that keeps its click listener, and a press on one of its parts.
  const card = () => {
    const node = { listeners: [], addEventListener(type, fn, capture) { this.listeners.push({ type, fn, capture }); } };
    return node;
  };
  const press = (node, part = 'effect box') => {
    const event = { stopped: false, prevented: false, target: { closest: selector => (selector.split(', ').includes(part) ? {} : null) },
      stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } };
    for (const { type, fn } of node.listeners) if (type === 'click') fn(event);
    return event;
  };
  return { game, battle, picked, context, card, press };
}

test('while aiming, a press anywhere on a target card picks them and keeps the effect box from opening', () => {
  const { game, battle, picked, context, card, press } = harness();
  const redMage = game.teams[1][1];
  const node = context.pickAnywhere(card(), redMage);
  assert.equal(node.listeners[0].capture, true, 'listens before the effect boxes do');
  battle.picking = { slot: 0, skill: 0 }; // the Warrior aims a skill at the enemies
  const event = press(node);
  assert.deepEqual(picked, [redMage]);
  assert.equal(event.stopped, true);
});

test('without a skill being aimed, the card and its effect boxes keep their own presses', () => {
  const { game, picked, context, card, press } = harness();
  const event = press(context.pickAnywhere(card(), game.teams[1][1]));
  assert.deepEqual(picked, []);
  assert.equal(event.stopped, false);
});

test('a character the skill cannot reach, or a fallen one, is not picked', () => {
  const { game, battle, picked, context, card, press } = harness();
  battle.picking = { slot: 0, skill: 0 };
  press(context.pickAnywhere(card(), game.teams[0][1])); // an ally, for a skill that hits enemies
  const thief = game.teams[1][0];
  thief.alive = false; thief.hp = 0;
  press(context.pickAnywhere(card(), thief));
  assert.deepEqual(picked, []);
});

test('parts that are left out, like a character\'s skill buttons, keep their own press', () => {
  const { game, battle, picked, context, card, press } = harness();
  battle.picking = { slot: 2, skill: 2 }; // the White Mage aims at an ally
  const blackMage = game.teams[0][1];
  const node = context.pickAnywhere(card(), blackMage, '.ff-skills, .ff-queued');
  press(node, '.ff-skills');
  assert.deepEqual(picked, []);
  press(node, 'effect box');
  assert.deepEqual(picked, [blackMage]);
});

test('the phone card and the computer rows all use it', () => {
  assert.match(app, /return withPortraitTip\(pickAnywhere\(el\('div', \{\n\s+class: `ff-card character-card pb-card/);
  assert.match(app, /if \(side === them\) return pickAnywhere\(/);
  assert.match(app, /effects\(fighterUnit\)\), fighterUnit, '\.ff-skills, \.ff-queued'\);/);
});
