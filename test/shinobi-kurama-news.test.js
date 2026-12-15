'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kurama-news-test-secret';
require('../server');

test('Kurama news post shows all his skills, his two skill boxes and the New Releases fixes', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kurama-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000068');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Kurama joins/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/kurama', allSkills: true, newDrop: true },
  ]);
  const text = paragraphs.join(' ');
  for (const name of ['The Fox Unleashed', 'The Fox Sealed', 'The Kyuubi Unleashed', 'The Kyuubi sealed', 'cannot be revived', 'two boxes', 'Eight Trigrams Seal',
    'Uchiha Obito (S)', 'Rehabilitated Obito (S)', 'Ten-Tailed Obito (S)', 'Serious Tobi (S)', 'Ten Puppets Chiyo (S)']) {
    assert.ok(text.includes(name), name);
  }
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Kurama post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kurama-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kurama-news.cjs'
    && file !== 'shinobi-kurama-mission-news.cjs' && file !== 'shinobi-kcm2-naruto-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000068'));
  assert.deepEqual(others, []);
});
