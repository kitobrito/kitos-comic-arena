'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kyuubi-sealed-hats-news-test-secret';
require('../server');
const root = path.join(__dirname, '..');

test('Kyuubi Sealed hats news post shows the six hats and Kurama', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kyuubi-sealed-hats-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000006f');
  const { blocks, paragraphs, title } = saved[0];
  const text = paragraphs.join(' ');
  for (const form of ['Three-Tailed Kyuubi', 'Four-Tailed Kyuubi', 'Six-Tailed Kyuubi', 'Kurama Chakra Mode Level I',
    'Kurama Chakra Mode Level II', 'Kurama Tailed Beast Mode', 'The Fox Sealed']) assert.ok(text.includes(form), form);
  const picture = blocks.find(block => block.type === 'image');
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', picture.src.replace('/shinobi/', ''))), picture.src);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [{ type: 'character', id: '/chars/kurama', allSkills: true }]);
  assert.ok(!/ [-–—] /.test(text + ' ' + title), 'no dashes');
});

test('server publishes the Kyuubi Sealed hats post at startup and no other post uses its id', () => {
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kyuubi-sealed-hats-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kyuubi-sealed-hats-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000006f'));
  assert.deepEqual(others, []);
});
