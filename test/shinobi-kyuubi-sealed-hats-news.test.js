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
  assert.equal(picture.src, '/shinobi/art/rank-hats/kurama-hats.jpg');
  assert.match(picture.alt, /Kurama with The Fox Unleashed hat/);
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', picture.src.replace('/shinobi/', ''))), picture.src);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [{ type: 'character', id: '/chars/kurama', allSkills: true }]);
  assert.ok(!/ [-–—] /.test(text + ' ' + title), 'no dashes');
});

test('the already published hats post gets the new picture once, and keeps when it was posted', async () => {
  const updates = [];
  const seen = new Set(['shinobi-kyuubi-sealed-hats-news-v1']);
  const news = { updateOne: async (query, update, options) => updates.push({ query, update, options }) };
  const appState = { findOne: async ({ key }) => seen.has(key) ? { key } : null,
    updateOne: async ({ key }) => { seen.add(key); } };
  const publish = require('../shinobi-kyuubi-sealed-hats-news.cjs');
  await publish(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(updates.length, 1);
  assert.equal(updates[0].query._id.id, '6a211c11000000000000006f');
  assert.deepEqual(Object.keys(updates[0].update.$set).sort(), ['blocks', 'updatedAt']);
  assert.equal(updates[0].update.$set.blocks.find(block => block.type === 'image').src, '/shinobi/art/rank-hats/kurama-hats.jpg');
  assert.equal(updates[0].options, undefined, 'never creates a second post');
  await publish(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(updates.length, 1, 'only once');
});

test('server publishes the Kyuubi Sealed hats post at startup and no other post uses its id', () => {
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kyuubi-sealed-hats-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kyuubi-sealed-hats-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000006f'));
  assert.deepEqual(others, []);
});
