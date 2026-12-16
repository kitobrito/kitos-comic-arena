'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kcm2-rasenshuriken-news-test-secret';
require('../server');

test('Repeated Rasenshuriken news post shows Naruto (KCM II) and his new skill text', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kcm2-rasenshuriken-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000006d');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Repeated Rasenshuriken/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/kurama-chakra-mode-ii-naruto', allSkills: true },
  ]);
  const text = paragraphs.join(' ');
  for (const part of ['20 piercing', '15 piercing', '25%', '50%', '1 genjutsu', 'no cooldown']) assert.ok(text.includes(part), part);
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/kurama-chakra-mode-ii-naruto');
  assert.match(fighter.skills.find(skill => skill.name === 'Repeated Rasenshuriken').description, /20 piercing/);
  assert.ok(!/ [-–—] /.test(text + ' ' + title), 'no dashes');
});

test('server publishes the Repeated Rasenshuriken post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kcm2-rasenshuriken-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kcm2-rasenshuriken-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000006d'));
  assert.deepEqual(others, []);
});
