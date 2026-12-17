'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-shukaku-news-test-secret';
require('../server');

test('Shukaku news post shows all his skills, his mission and the banish win rule', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-shukaku-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000053');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Shukaku/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/shukaku', allSkills: true, newDrop: true },
  ]);
  const text = paragraphs.join(' ');
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/shukaku');
  // The launch post covers his five launch skills (now The Shukaku Unleashed alternates).
  const launch = fighter.skills.filter(skill => skill.group === 'The Shukaku Unleashed');
  assert.equal(launch.length, 5);
  for (const skill of launch) assert.ok(text.includes(skill.name), skill.name);
  assert.ok(text.includes('win 6 battles in a row with Shukaku Gaara or Gaara of the Desert'));
  assert.ok(text.includes('the game is won'));
  assert.ok(text.includes('when it reaches 0 the skill is cancelled and ends'));
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-one-tailed-beast'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Shukaku post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-shukaku-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-shukaku-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000053'));
  assert.deepEqual(others, []);
});
