'use strict';

// Killer Bee (Hachibi Cloak), December 23: Lightning-Infused Pencil (code name Sting Pierce) no longer nullifies the next
// physical or chakra skill used on Bee. It limits the target's non-affliction damage to 25 for 1 turn instead, the
// same kind of limit as Version 2 Lariat (code name Fatal Sting). Everything else about the skill stays the same.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const bee = '/chars/shinobi-alliance-bee-(s)';
const fighter = id => globalThis.shinobiRoster.roster.find(entry => entry.id === id);

function battle() {
  const game = engine.create([[bee, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return game;
}

test('the skill text says 25 damage limit, not nullify, and keeps the rest', () => {
  const pencil = fighter(bee).skills[0];
  assert.equal(pencil.description, 'Bee deals 15 piercing damage to one enemy, marking them for 3 turns, and reduces their '
    + 'non-affliction damage to a maximum of 25 for 1 turn. This skill cannot be used on an already marked enemy.');
  assert.doesNotMatch(pencil.description, /nullif/i);
  assert.equal(pencil.classes, 'Physical, Instant, Melee.');
  assert.equal(pencil.cooldown, 'None');
  const tips = globalThis.shinobiEffectTips[bee]['Sting Pierce'];
  assert.equal(tips.self, undefined);
  assert.ok(tips.enemy.includes('Their non-affliction damage is capped at 25.'));
});

test('the target deals at most 25 non-affliction damage for 1 turn, and Bee is no longer nullified', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  assert.ok(engine.cast(game, unit, 0, sasuke, { prepaid: true }));
  assert.equal(sasuke.hp, 85, '15 piercing damage, unchanged');
  engine.end(game);
  assert.ok(engine.cast(game, sasuke, 0, unit, { prepaid: true }));
  assert.equal(unit.hp, 75, 'Lion Combo (30) is held to 25 and is not nullified');
  engine.end(game);
  engine.end(game);
  const before = unit.hp;
  assert.ok(engine.cast(game, sasuke, 0, unit, { prepaid: true }));
  assert.equal(unit.hp, before - 30, 'the limit lasts 1 turn');
});

test('it still marks for Samehada and cannot be used on a marked enemy', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  assert.ok(engine.cast(game, unit, 0, sasuke, { prepaid: true }));
  engine.end(game);
  engine.end(game);
  assert.equal(engine.cast(game, unit, 0, sasuke, { prepaid: true }), false, 'already marked');
  assert.ok(engine.cast(game, unit, 1, 'all enemies', { prepaid: true }), 'Samehada can hit the marked enemy');
});

test('the news post has its own id, shows Lightning-Infused Pencil, and is published at startup', async () => {
  const fs = require('node:fs');
  const root = path.join(__dirname, '..');
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push({ query, update }) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-bee-pencil-cap-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0].query._id.id, '6a211c1100000000000000ac');
  const { blocks } = saved[0].update.$set;
  assert.deepEqual(blocks.at(-1), { type: 'character', id: bee, skills: ['Lightning-Infused Pencil'] });
  const ids = fs.readdirSync(root).filter(file => /^shinobi-.*-news\.cjs$/.test(file))
    .map(file => fs.readFileSync(path.join(root, file), 'utf8').match(/const id = '([0-9a-f]{24})'/)?.[1]);
  assert.equal(ids.filter(value => value === '6a211c1100000000000000ac').length, 1);
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-bee-pencil-cap-news.cjs')"));
});
