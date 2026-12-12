'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kazekage-sasori-news-test-secret';
require('../server');

test('Kazekage Puppeteer Sasori news post shows his new skills and says he has to be unlocked again', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kazekage-sasori-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000050');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Kazekage Puppeteer Sasori/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/sasori-of-the-red-sand-(s)', allSkills: true },
  ]);
  const text = paragraphs.join(' ');
  for (const name of ['Thousand Hands', 'Chakra Overload', 'Five Sun Nails', 'Iron Sand Block', 'Poison Gas Trap',
    'Iron Sand World Method', 'Passive: Iron Sand']) assert.ok(text.includes(name), name);
  assert.ok(text.includes('paralyzes their cooldowns for 1 turn each turn'));
  assert.ok(text.includes('everyone has to complete it again'));
  assert.ok(text.includes('win 10 battles with Ten Puppets Chiyo (S)'));
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/sasori-of-the-red-sand-(s)');
  assert.equal(fighter.name, 'Kazekage Puppeteer Sasori (S)');
  assert.equal(fighter.skills.length, 7);
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=master-of-puppets'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Sasori post at startup, no other post uses its id, and he is in New Reworks', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kazekage-sasori-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kazekage-sasori-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000050'));
  assert.deepEqual(others, []);
  const site = fs.readFileSync(path.join(root, 'scripts', 'shinobi-site.js'), 'utf8');
  assert.ok(site.includes("var reworked = pick(['/chars/true-form-sasori', '/chars/sasori-of-the-red-sand-(s)'"));
});
