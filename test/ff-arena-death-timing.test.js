'use strict';

// kito, Dec 26: a character's death animation sometimes played before the killing hit and the health drop.
// The engine works out the whole turn first, so while it plays the cards and sprites go by battle.shown.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const E = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const app = fs.readFileSync(path.join(__dirname, '../prototypes/final-fantasy-arena/app.js'), 'utf8');

function harness() {
  const game = E.create({ teams: [['warrior', 'black-mage', 'thief'], ['red-mage', 'warrior', 'monk']], roster, random: () => 0.6 });
  for (const pool of game.aether) for (const type of E.AETHER) pool[type] = 10;
  const battle = { game, recent: [], shown: null };
  const seen = []; // what the battle shows for the target at each step
  const noop = () => {};
  const dom = { querySelector: () => null, querySelectorAll: () => [], classList: { add: noop, remove: noop }, dataset: {} };
  const context = {
    E,
    battle, unit: ref => E.unitAt(game, ref), viewSide: () => 0, renderRecent: noop, renderBattle: noop,
    allSkills: fighter => fighter.skills, recordHit: noop,
    info: noop, el: noop, rich: noop, itemsLine: noop, $: () => dom, cardOf: () => dom, cardsOf: () => [dom],
    window: {}, fx: run => run(), within: promise => Promise.resolve(promise), wait: () => Promise.resolve(), fxProfile: noop,
    number: noop, ITEM_INFO: {}, AETHER_INFO: {},
  };
  const target = game.teams[1][0];
  const look = label => seen.push({ label, hp: context.hpOf(target), alive: context.standing(target) });
  context.setHp = () => look('health bar');
  context.Scene = {
    cast: async () => look('cast'),
    play: async (ref, name, options = {}) => { if (ref.side === 1 && ref.slot === 0) look(`${name}${options.afterCurrent ? ' after hurt' : ''}`); },
    announce: noop, // status effect names over heads (effect-labels.js)
  };
  const helpers = app.slice(app.indexOf('  const shownKey ='), app.indexOf('  function hpBox('));
  const playback = app.slice(app.indexOf('  async function playEvents('), app.indexOf('  function endMatch()'));
  Object.assign(context, vm.runInNewContext(`${helpers}\n${playback}\n({ shownKey, hpOf, standing, setShown, playStep, playEvents });`, context));
  return { game, battle, context, target, seen };
}

test('a fighter stays standing with their old health until the killing hit plays, then falls after the hurt animation', async () => {
  const { game, battle, context, target, seen } = harness();
  target.hp = 5;
  await context.playStep(game, () => E.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }], []));
  assert.equal(target.alive, false, 'the engine has them down');
  const cast = seen.find(step => step.label === 'cast');
  assert.deepEqual(cast, { label: 'cast', hp: 5, alive: true }, 'while the skill is used they still show 5 health and stand');
  const bar = seen.find(step => step.label === 'health bar');
  assert.equal(bar.hp, 0);
  assert.equal(bar.alive, true, 'the health drops before they fall');
  const labels = seen.map(step => step.label);
  assert.ok(labels.indexOf('hurt') > labels.indexOf('health bar'));
  assert.ok(labels.indexOf('ko after hurt') > labels.indexOf('hurt'), 'the fall waits for the hurt animation');
  assert.equal(battle.shown, null, 'after the turn the battle shows the real state again');
});

test('ongoing damage at the end of a turn shows the same way', async () => {
  const { game, context, target, seen } = harness();
  target.hp = 5;
  target.statuses.push({ kind: 'afflict', amount: 10, casterSide: 0, casterSlot: 1, until: game.turn + 6, skill: 'Test', skillId: 'test',
    classes: ['Affliction', 'Instant'], harmful: true, action: 'Instant' });
  await context.playStep(game, () => E.endTurn(game));
  await context.playStep(game, () => E.endTurn(game));
  const bar = seen.find(step => step.label === 'health bar');
  assert.ok(bar, 'the tick hit them');
  assert.equal(bar.alive, true);
  assert.ok(seen.some(step => step.label === 'ko after hurt'));
});
