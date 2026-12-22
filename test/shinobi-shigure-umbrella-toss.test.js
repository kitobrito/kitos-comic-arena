'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const battle = () => engine.create([
  ['/chars/shigure', '/chars/haruno-sakura', '/chars/hyuuga-hinata'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-neji', '/chars/inuzuka-kiba'],
], () => 0);
const usable = (game, unit, index) => engine.options(game, unit, index).length > 0;
const nextShigureTurn = game => { engine.end(game); engine.end(game); };

test('Sprinkling Needles is locked until Umbrella Toss is used', () => {
  const game = battle();
  assert.equal(usable(game, game.teams[0][0], 1), false);
});

test('Sprinkling Needles can be used from the next turn until Umbrella Toss ends, not after', () => {
  const game = battle();
  const [shigure] = game.teams[0];
  assert.ok(engine.cast(game, shigure, 0, shigure, { prepaid: true }));
  const toss = () => engine.statuses(game, shigure).find(entry => entry.name === 'Umbrella Toss');
  nextShigureTurn(game);
  assert.ok(toss(), 'Umbrella Toss is still up');
  assert.ok(usable(game, shigure, 1), 'usable on the very next turn');
  nextShigureTurn(game);
  assert.ok(toss(), 'Umbrella Toss is on its last turn');
  assert.ok(usable(game, shigure, 1), 'usable on the last turn of Umbrella Toss');
  nextShigureTurn(game);
  assert.equal(toss(), undefined, 'Umbrella Toss has ended');
  assert.equal(usable(game, shigure, 1), false, 'locked again once Umbrella Toss ends');
});

test('Skill text and battle tooltip say Sprinkling Needles works during Umbrella Toss', () => {
  const roster = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/roster-data.js'), 'utf8');
  assert.match(roster, /During this time, 'Sprinkling Needles' may be used\. This skill ends when Shigure dies\./);
  assert.doesNotMatch(roster, /The following 3 turns, 'Sprinkling Needles' may be used/);
  const tips = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/effect-tips.js'), 'utf8');
  assert.match(tips, /"'Sprinkling Needles' can be used\."/);
  assert.doesNotMatch(tips, /Sprinkling Needles becomes available after 3 turns/);
});

test('News post for the Sprinkling Needles fix shows Shigure’s skill cards', async () => {
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(server, /require\('\.\/shinobi-shigure-umbrella-toss-news\.cjs'\)/);
  const publish = require('../shinobi-shigure-umbrella-toss-news.cjs');
  const saved = {};
  const news = { updateOne: async (filter, update) => { saved.post = update.$set; saved.id = String(filter._id); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await publish(news, appState, function ObjectId(value) { return { toString: () => value }; });
  assert.equal(saved.id, '6a211c1100000000000000a8');
  assert.match(saved.post.paragraphs.join(' '), /next turn until Umbrella Toss ends/);
  assert.deepEqual(saved.post.blocks.at(-1), { type: 'character', id: '/chars/shigure', skills: ['Umbrella Toss', 'Sprinkling Needles'] });
});
