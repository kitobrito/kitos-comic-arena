'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-tenten-short-text-news-test-secret';
require('../server');

const skill = name => globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/tenten')
  .skills.find(entry => entry.name === name);

test('Tenten skill text is short and keeps every number', () => {
  const arsenal = skill('Weapon Scroll: Endless Arsenal').description;
  for (const part of ['Shuriken 4 (30%)', 'Kunai 5 (25%)', 'Sword 6 with a 35% chance of 16 (15%)',
    'Hooked Sword 6 plus 4 affliction for 2 turns (15%)', 'Scythe 13 piercing (10%)', 'Mace 18 and a 1-turn stun (5%)']) {
    assert.ok(arsenal.includes(part), part);
  }
  assert.ok(arsenal.split(' ').length < 70);
  assert.equal(skill('Weapon Scroll: Single Volley').description,
    'Throws 1 random Endless Arsenal weapon at each enemy, adding 1 Trap stack (at most 1 per turn). Cannot be countered.');
  assert.equal(skill('Twin Rising Dragons Trap').description,
    'Deals 15 piercing damage to all enemies, plus 5 for each Trap stack on them, then removes their stacks. Cannot be countered.');
  assert.ok(skill('Twin Rising Dragons Full Release').description.startsWith('Endless Arsenal and Single Volley permanently throw 1 more weapon'));
});

test('news post shows Tenten with all her skills, and the server publishes it', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-tenten-short-text-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000048');
  assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id: '/chars/tenten', allSkills: true }]);
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-tenten-short-text-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-tenten-short-text-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000048'));
  assert.deepEqual(others, []);
});
