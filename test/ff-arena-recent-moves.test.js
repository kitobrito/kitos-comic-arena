'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const E = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const app = fs.readFileSync(path.join(__dirname, '../prototypes/final-fantasy-arena/app.js'), 'utf8');

// Exercise the actual browser recorder and event playback, stubbing only rendering/animation.
function harness(random = 0.6) {
  const game = E.create({ teams: [['black-mage', 'white-mage', 'thief'], ['red-mage', 'warrior', 'monk']],
    roster, random: () => random });
  const battle = { game, recent: [] };
  const noop = () => {};
  const dom = { querySelector: () => null, classList: { add: noop } };
  const context = {
    battle, unit: ref => E.unitAt(game, ref), viewSide: () => 0, renderRecent: noop, renderBattle: noop,
    info: noop, el: noop, rich: noop, $: () => dom, cardOf: () => dom, cardsOf: () => [dom],
    Scene: { cast: noop, play: noop }, window: {}, fx: noop, within: noop, wait: noop, fxProfile: noop,
    setHp: noop, number: noop, ITEM_INFO: { health: { name: 'Health Potion', text: '' } },
  };
  const recorder = app.slice(app.indexOf('  function recordHit('), app.indexOf('  // ---- Phone battle'));
  const playback = app.slice(app.indexOf('  async function playEvents('), app.indexOf('  function endMatch()'));
  assert.ok(recorder.includes('recordHit(') && playback.includes('playEvents('));
  const play = vm.runInNewContext(recorder + '\n' + playback + '\nplayEvents;', context);
  for (const pool of game.aether) for (const type of E.AETHER) pool[type] = 10;
  const hits = move => JSON.parse(JSON.stringify(move.hits));
  return { game, battle, play, hits };
}

test('Fire ticks cannot alter another player’s previous Attack recap', async () => {
  const { game, battle, play, hits } = harness();
  await play(E.execute(game, [{ slot: 0, skill: 0 }]));
  const fire = battle.recent[0];
  assert.equal(fire.skill, 'Fire');
  assert.deepEqual(hits(fire).map(h => [h.name, h.before, h.after]), [
    ['Red Mage', 100, 95], ['Warrior', 100, 95], ['Monk', 100, 95],
  ]);
  await play(E.endTurn(game));
  await play(E.execute(game, [{ slot: 0, skill: 0, target: { side: 0, slot: 2 } }]));
  const attack = battle.recent.at(-1);
  const tick = E.endTurn(game);
  assert.equal(tick.filter(e => e.type === 'damage').length, 3);
  await play(tick);
  assert.equal(attack.skill, 'Attack');
  assert.deepEqual(hits(attack).map(h => [h.name, h.before, h.after]), [['Thief', 100, 80]]);
  assert.deepEqual(game.teams[1].map(u => u.hp), [90, 90, 90]);
  assert.equal(battle.recent.length, 2);
});

test('a Thunder chain is recorded, but later Fire ticks in the same batch are not', async () => {
  const { game, battle, play, hits } = harness();
  await play(E.execute(game, [{ slot: 0, skill: 0 }]));
  await play(E.endTurn(game));
  await play(E.endTurn(game));
  await play(E.execute(game, [{ slot: 0, skill: 2, target: { side: 1, slot: 0 } }]));
  await play(E.endTurn(game));
  const tick = E.endTurn(game);
  const chainIndex = tick.findIndex(e => e.type === 'cast' && e.chained);
  assert.ok(chainIndex >= 0);
  assert.equal(tick[chainIndex + 1].skill, 'Thunder');
  assert.ok(tick.slice(chainIndex + 2).some(e => e.type === 'damage' && e.skill === 'Fire'));
  await play(tick);
  const chained = battle.recent.at(-1);
  assert.equal(chained.skill, 'Thunder');
  assert.equal(chained.hits.length, 1);
  assert.equal(chained.hits[0].before - chained.hits[0].after, 15);
  assert.equal(hits(chained)[0].name, chained.targets[0]);
});

test('direct damage and Pickpocket healing belong to their own casts', async () => {
  const { game, battle, play, hits } = harness(0);
  game.teams[0][2].hp = 70;
  await play(E.execute(game, [
    { slot: 1, skill: 0, target: { side: 1, slot: 0 } },
    { slot: 2, skill: 1, target: { side: 1, slot: 1 } },
  ]));
  assert.equal(battle.recent[0].skill, 'Attack');
  assert.deepEqual(hits(battle.recent[0]).map(h => [h.name, h.before, h.after]), [['Red Mage', 100, 80]]);
  assert.equal(battle.recent[1].skill, 'Pickpocket');
  assert.equal(battle.recent[1].note, 'Stole 1');
  assert.deepEqual(hits(battle.recent[1]).map(h => [h.name, h.before, h.after, h.heal]), [['Thief', 70, 85, true]]);
});
