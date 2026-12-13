'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-isobu-news-test-secret';
require('../server');

test('Isobu news post shows all his skills, his mission and how Great Water Mass Bullet picks its two enemies', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-isobu-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000056');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Isobu/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/isobu', allSkills: true, newDrop: true },
  ]);
  const text = paragraphs.join(' ');
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/isobu');
  assert.equal(fighter.skills.length, 4);
  for (const skill of fighter.skills) assert.ok(text.includes(skill.name), skill.name);
  assert.ok(text.includes('win 6 battles in a row with Karatachi Yagura'));
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-three-tailed-turtle'));
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena/art/isobu/mission.webp')));
  assert.ok(text.includes('Click the first enemy, then click a different enemy as the second.'));
  assert.ok(text.includes('Its cooldown is 2.'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Isobu post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-isobu-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-isobu-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000056'));
  assert.deepEqual(others, []);
});
