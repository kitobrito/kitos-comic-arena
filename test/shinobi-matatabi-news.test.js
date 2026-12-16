'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-matatabi-news-test-secret';
require('../server');

test('Matatabi news post shows all her skills and her mission', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-matatabi-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000055');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Matatabi/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/matatabi', allSkills: true, newDrop: true },
  ]);
  const text = paragraphs.join(' ');
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/matatabi');
  // The launch post covers her four launch skills (now The Matatabi Unleashed alternates).
  const launch = fighter.skills.filter(skill => skill.group === 'The Matatabi Unleashed');
  assert.equal(launch.length, 3);
  for (const skill of launch) assert.ok(text.includes(skill.name), skill.name);
  assert.ok(text.includes('Matatabi Two Tails'), 'the launch post still names Matatabi Two Tails');
  assert.ok(text.includes('win 6 battles in a row with Nii Yugito (S)'));
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-two-tailed-cat'));
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena/art/matatabi/mission.webp')));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Matatabi post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-matatabi-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-matatabi-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000055'));
  assert.deepEqual(others, []);
});
