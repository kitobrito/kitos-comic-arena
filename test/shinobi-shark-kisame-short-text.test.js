'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-shark-kisame-short-text-test-secret';
require('../server');
const terms = require('../scripts/shinobi-terms.js');

const fighter = () => globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/samehada-fusion-kisame-(s)');
const skill = name => fighter().skills.find(entry => entry.name === name);

test('Shark Form Kisame (S) skill text is short and keeps every number', () => {
  const words = fighter().skills.reduce((sum, entry) => sum + entry.description.split(/\s+/).length, 0);
  assert.ok(words <= 200, `${words} words`);
  for (const entry of fighter().skills) assert.ok(entry.description.split(/\s+/).length <= 42, entry.name);
  assert.match(skill('Predatory Bite').description, /20 piercing damage.*marks them for 2 turns.*heals 5 health.*1 random chakra next turn/);
  assert.match(skill('Shark Spines').description, /Steals 30 health and 1 helpful effect.*chakra drain and removal skills for 1 turn.*all helpful effects, 2-turn stun/);
  assert.match(skill('Super Explosive Water Shockwave').description, /5 affliction damage to all enemies.*1 turn.*2-turn delay, and marked again.*Predator Hunting/);
  assert.match(skill('Whirlwind Spin').description, /35% unpierceable damage reduction for 1 turn.*On an enemy.*for 1 turn.*On an ally/);
  assert.match(skill('Passive: Samehada Fusion').description, /^Marks enemies who use a new harmful skill on Kisame for 2 turns/);
  assert.match(skill('Passive: Samehada Fusion').description, /steals 5 health.*\*.*1 less chakra/);
  assert.match(skill('Predator Hunting').description, /random enemy for 2 turns.*15 health.*for 3 turns.*ignores enemy stuns.*Super Explosive Water Shockwave/);
});

test('new terms still class Predator Hunting as Bypassing and call the reduction Armor', () => {
  const hunting = terms.newSkill(skill('Predator Hunting'), fighter());
  assert.match(hunting.classes, /Bypassing/);
  assert.doesNotMatch(hunting.description, /invulnerab/i);
  assert.match(terms.newSkill(skill('Whirlwind Spin'), fighter()).description, /35% unpierceable Armor/);
});

test('news post shows Shark Form Kisame with all his skills, and the server publishes it', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-shark-kisame-short-text-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c1100000000000000a7');
  assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id: '/chars/samehada-fusion-kisame-(s)', allSkills: true }]);
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-shark-kisame-short-text-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-shark-kisame-short-text-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c1100000000000000a7'));
  assert.deepEqual(others, []);
});
