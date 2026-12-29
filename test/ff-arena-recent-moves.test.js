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
  const game = E.create({ teams: [['black-mage', 'warrior', 'thief'], ['red-mage', 'warrior', 'monk']],
    roster, random: () => random });
  const battle = { game, recent: [] };
  const noop = () => {};
  const dom = { querySelector: () => null, classList: { add: noop } };
  const context = {
    battle, unit: ref => E.unitAt(game, ref), viewSide: () => 0, renderRecent: noop, renderBattle: noop,
    allSkills: fighter => fighter.skills,
    info: noop, el: noop, rich: noop, itemsLine: noop, $: () => dom, cardOf: () => dom, cardsOf: () => [dom],
    Scene: { cast: noop, play: noop }, window: {}, fx: noop, within: noop, wait: noop, fxProfile: noop,
    setHp: noop, setShown: noop, shownKey: ref => `${ref.side}-${ref.slot}`, number: noop, ITEM_INFO: { health: { name: 'Health Potion', text: '' } },
    hasDrink: () => false, sameRef: (a, b) => a && b && a.side === b.side && a.slot === b.slot, AETHER_WORD: {},
  };
  const recorder = app.slice(app.indexOf('  function recordHit('), app.indexOf('  // ---- Phone battle'));
  const playback = app.slice(app.indexOf('  async function playEvents('), app.indexOf('  function endMatch()'));
  assert.ok(recorder.includes('recordHit(') && playback.includes('playEvents('));
  const play = vm.runInNewContext(recorder + '\n' + playback + '\nplayEvents;', context);
  for (const pool of game.aether) for (const type of E.AETHER) pool[type] = 10;
  const hits = move => JSON.parse(JSON.stringify(move.hits));
  return { game, battle, play, hits };
}

test('Fire ticks cannot alter another player’s previous Sword Slash recap', async () => {
  const { game, battle, play, hits } = harness();
  await play(E.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }]));
  const fire = battle.recent[0];
  assert.equal(fire.skill, 'Fire');
  assert.deepEqual(hits(fire).map(h => [h.name, h.before, h.after]), [['Red Mage (FFI)', 100, 85]]);
  await play(E.endTurn(game));
  await play(E.execute(game, [{ slot: 1, skill: 0, target: { side: 0, slot: 2 } }]));
  const attack = battle.recent.at(-1);
  // Fire burns again as the Black Mage ends his next turn (kito, Dec 29), not as it starts.
  const handOver = E.endTurn(game);
  assert.equal(handOver.filter(e => e.type === 'damage').length, 0);
  await play(handOver);
  const tick = E.execute(game, []);
  assert.equal(tick.filter(e => e.type === 'damage').length, 1);
  await play(tick);
  assert.equal(attack.skill, 'Sword Slash');
  assert.deepEqual(hits(attack).map(h => [h.name, h.before, h.after]), [['Thief (FFI)', 100, 80]]);
  assert.deepEqual(game.teams[1].map(u => u.hp), [80, 100, 100]);
  assert.equal(battle.recent.length, 3);
  assert.equal(battle.recent.at(-1).skill, 'Fire');
  assert.deepEqual(hits(battle.recent.at(-1)).map(h => [h.name, h.before, h.after]), [['Red Mage (FFI)', 85, 80]]);
  assert.deepEqual(hits(fire).map(h => [h.before, h.after]), [[100, 85]]);
});

test('a Thunder chain is recorded, and later Fire ticks have their own row', async () => {
  const { game, battle, play, hits } = harness();
  // Thunder first; Fire (one enemy, 5 more the following turn) a round later, so both act as he ends turn 4.
  await play(E.execute(game, [{ slot: 0, skill: 2, target: { side: 1, slot: 0 } }]));
  await play(E.endTurn(game));
  await play(E.endTurn(game));
  await play(E.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 1 } }]));
  await play(E.endTurn(game));
  await play(E.endTurn(game));
  const tick = E.execute(game, []);
  const chainIndex = tick.findIndex(e => e.type === 'cast' && e.chained);
  assert.ok(chainIndex >= 0);
  assert.equal(tick[chainIndex + 1].skill, 'Thunder');
  assert.ok(tick.slice(chainIndex + 2).some(e => e.type === 'damage' && e.skill === 'Fire'));
  await play(tick);
  const fireTick = battle.recent.at(-1);
  const chained = battle.recent.findLast(move => move.skill === 'Thunder');
  assert.equal(fireTick.skill, 'Fire');
  assert.ok(hits(fireTick).every(hit => hit.before - hit.after === 5));
  assert.equal(chained.skill, 'Thunder');
  assert.equal(chained.hits.length, 1);
  assert.equal(chained.hits[0].before - chained.hits[0].after, 15);
  assert.equal(hits(chained)[0].name, chained.targets[0]);
});

test('direct damage and Pickpocket healing belong to their own casts', async () => {
  const { game, battle, play, hits } = harness(0);
  game.teams[0][2].hp = 70;
  game.teams[0][2].luck = 0; // one item, so the note reads Stole 1
  await play(E.execute(game, [
    { slot: 1, skill: 0, target: { side: 1, slot: 0 } },
    { slot: 2, skill: 1, target: { side: 1, slot: 1 } },
  ]));
  assert.equal(battle.recent[0].skill, 'Sword Slash');
  assert.deepEqual(hits(battle.recent[0]).map(h => [h.name, h.before, h.after]), [['Red Mage (FFI)', 100, 80]]);
  assert.equal(battle.recent[1].skill, 'Pickpocket');
  assert.equal(battle.recent[1].note, 'Stole 1');
  assert.deepEqual(hits(battle.recent[1]).map(h => [h.name, h.before, h.after, h.heal]), [['Thief (FFI)', 70, 85, true]]);
});
