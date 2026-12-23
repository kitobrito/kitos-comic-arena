'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-gyuki-news-test-secret';
require('../server');

test('Gyuki news post shows all four skills and his mission', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-gyuki-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000066');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Gyuki/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/gyuki', allSkills: true, newDrop: true },
  ]);
  const text = paragraphs.join(' ');
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/gyuki');
  // The launch post covers the beast's own four skills (The X Unleashed and The X Sealed came later, in their own post).
  const own = fighter.skills.filter(skill => skill.group);
  assert.equal(own.length, 4);
  for (const skill of own) assert.ok(text.includes(skill.name), skill.name);
  assert.ok(text.includes('win 6 battles in a row with Killer Bee (S), Hachibi Bee (S) or Shinobi War Bee (S)'));
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-eight-tailed-ox'));
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena/art/gyuki/mission.jpg')));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Gyuki post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-gyuki-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-gyuki-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000066'));
  assert.deepEqual(others, []);
});
