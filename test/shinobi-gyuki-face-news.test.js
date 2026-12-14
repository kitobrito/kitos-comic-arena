'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-gyuki-face-news-test-secret';
require('../server');

const root = path.join(__dirname, '..');

test('Gyuki uses his new face picture', () => {
  const content = fs.readFileSync(path.join(root, '.shinobi-arena/gyuki-content.js'), 'utf8');
  assert.match(content, /picture\('portrait-2', 'pageborda'\)/);
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena/art/gyuki/portrait-2.jpg')));
  assert.ok(!fs.existsSync(path.join(root, '.shinobi-arena/art/gyuki/portrait.jpg')));
  const { roster, art } = globalThis.shinobiRoster;
  const gyuki = roster.find(fighter => fighter.id === '/chars/gyuki');
  const face = gyuki.images.find(ref => ref.kind === 'pageborda');
  assert.equal(art[face.asset], 'art/gyuki/portrait-2.jpg');
});

test('the news post announces the new face and shows Gyuki', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-gyuki-face-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000067');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Gyuki/);
  assert.match(paragraphs.join(' '), /new face picture/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [{ type: 'character', id: '/chars/gyuki', skills: [] }]);
  assert.ok(!/ [-–—] /.test(paragraphs.join(' ')), 'no dashes');
});

test('server publishes the post at startup and no other post uses its id', () => {
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-gyuki-face-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-gyuki-face-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000067'));
  assert.deepEqual(others, []);
});
