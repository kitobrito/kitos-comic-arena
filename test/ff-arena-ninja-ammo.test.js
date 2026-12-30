'use strict';

// Shuriken ammo (kito, Dec 30: "add ammo to ninjas shuriken and make it more obvious how many are left"): each throw tells
// the page how many are left, right after its cast, and the page shows it on her portrait, on the skill and over her head.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const SHURIKEN = 1;

function setup() {
  const game = engine.create({ teams: [['ninja', 'monk', 'thief'], ['warrior', 'black-mage', 'white-mage']], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, her: game.teams[0][0] };
}
function throwOne(game) {
  const costs = engine.effectiveSkill(game, game.teams[0][0], SHURIKEN).cost;
  const events = engine.execute(game, [{ slot: 0, skill: SHURIKEN, target: { side: 1, slot: 0 } }], engine.autoPayment(game.aether[0], costs));
  engine.endTurn(game); engine.endTurn(game);
  return events;
}

test('each Shuriken throw reports the ammo used, right after its cast, still 3 a battle', () => {
  const { game, her } = setup();
  assert.equal(roster.find(fighter => fighter.id === 'ninja').skills[SHURIKEN].uses, 3);
  for (const used of [1, 2, 3]) {
    const events = throwOne(game);
    const at = events.findIndex(event => event.type === 'ammo');
    assert.ok(at > 0, 'an ammo event');
    assert.equal(events[at - 1].type, 'cast');
    assert.deepEqual({ ...events[at], target: undefined }, { type: 'ammo', target: undefined, skillId: 'ninja-shuriken', name: 'Shuriken', used, uses: 3, next: 'Fukiya' });
    assert.equal(events[at].target.slot, 0);
  }
  assert.equal(engine.skillAt(game, her, SHURIKEN).name, 'Fukiya');
  // Fukiya has no ammo.
  assert.equal(throwOne(game).some(event => event.type === 'ammo'), false);
});

test('the page shows the ammo on her portrait, her skill and over her head, in every layout', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /counterBadge\('ammo', 'AMMO'/);
  for (const where of ['is-desk', 'is-phone', 'is-classic']) assert.match(app, new RegExp(`ammoTag\\([a-zA-Z]+, index, '${where}'\\)`));
  assert.match(app, /case 'ammo':/);
  assert.match(app, /used: \{ \.\.\.\(fighterUnit\.used \|\| \{\}\) \}/, 'the turn being played shows ammo as far as it has got');
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  assert.match(css, /\.pb \.pb-card \.ff-ammo > i, \.cl \.cl-card \.ff-ammo > i \{ display: inline-block;/);
});

test('the ammo has its news post', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-ninja-shuriken-ammo');
  assert.ok(post);
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
  assert.deepEqual(post.sections, [{ character: 'ninja', skills: ['ninja-shuriken'] }]);
});
