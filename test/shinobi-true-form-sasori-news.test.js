'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-true-form-sasori-news-test-secret';
require('../server');

test('True Form Sasori news post shows his new skills and says he has to be unlocked again', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-true-form-sasori-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000051');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /True Form Sasori/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/true-form-sasori', allSkills: true },
  ]);
  const text = paragraphs.join(' ');
  for (const name of ['Flamethrower Jets', 'Poison-Drenched Wire', 'Core Shift', 'Dance of 100 Puppets',
    'High-Pressure Water Jets']) assert.ok(text.includes(name), name);
  assert.ok(text.includes('everyone has to complete it again'));
  assert.ok(text.includes('win 10 battles with Kinuta Dosu'));
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/true-form-sasori');
  assert.equal(fighter.name, 'True Form Sasori (S)');
  assert.equal(fighter.skills.length, 5);
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=perfection-achieved'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the True Form Sasori post at startup, no other post uses its id, and he leads New Reworks', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-true-form-sasori-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-true-form-sasori-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000051'));
  assert.deepEqual(others, []);
  const site = fs.readFileSync(path.join(root, 'scripts', 'shinobi-site.js'), 'utf8');
  assert.ok(site.includes("var reworked = pick(['/chars/true-form-sasori'"));
});
