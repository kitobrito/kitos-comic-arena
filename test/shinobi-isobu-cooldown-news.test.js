'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-isobu-cooldown-news-test-secret';
require('../server');

test('Isobu cooldown news post shows his skills and the new cooldown', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-isobu-cooldown-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000058');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Isobu/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/isobu', allSkills: true },
  ]);
  const text = paragraphs.join(' ');
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/isobu');
  const defense = fighter.skills.find(skill => skill.name === 'Three Tailed Defense');
  assert.equal(Number(defense.cooldown), 2);
  assert.ok(text.includes('Three Tailed Defense'));
  assert.ok(text.includes('cooldown of 2'));
  assert.ok(!/ [-–—] /.test(text + ' ' + title), 'no dashes');
});

test('server publishes the Isobu cooldown post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-isobu-cooldown-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-isobu-cooldown-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000058'));
  assert.deepEqual(others, []);
});
