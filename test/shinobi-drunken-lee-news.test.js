'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-drunken-lee-news-test-secret';
require('../server');

test('Drunken Lee news post shows him with all his new skills', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-drunken-lee-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000044');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Drunken Lee/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id: '/chars/drunken-lee', allSkills: true }]);
  const lee = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/drunken-lee');
  assert.equal(lee.skills.length, 5);
  for (const name of ['Unpredictable Assault', 'Drunken Fist', 'Lee\'n Back', 'Sippin\' on Gin and Juice', 'Drunken Frenzy']) {
    assert.ok(paragraphs.join(' ').includes(name), name);
  }
});

test('server publishes the Drunken Lee post at startup', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.ok(server.includes("require('./shinobi-drunken-lee-news.cjs')"));
});
