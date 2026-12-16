'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-battle-bugfix-news-test-secret';
require('../server');

test('battle bug fix news post names every fix', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-battle-bugfix-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000006e');
  const { paragraphs, title } = saved[0];
  const text = paragraphs.join(' ');
  for (const part of ['Hook Staff Tilt', 'Ino Yamanaka (Shinobi War)', 'Kotoamatsukami', 'Deidara (S)', 'C2', 'Fuu (Reanimated)',
    'Isobu', 'half a point', 'Sasori (True Form)', 'Dance of 100 Puppets', 'Killer Bee (Eight-Tailed)']) assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + ' ' + title), 'no dashes');
});

test('server publishes the battle bug fix post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-battle-bugfix-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-battle-bugfix-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000006e'));
  assert.deepEqual(others, []);
});
