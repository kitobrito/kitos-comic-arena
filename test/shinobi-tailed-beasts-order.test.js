'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-tailed-beasts-test-secret';
require('../server');

const beasts = ['/chars/shukaku', '/chars/matatabi', '/chars/isobu', '/chars/son-goku', '/chars/kokuo', '/chars/saiken'];

// Every tailed beast in the game, in order; Chomei, Gyuki and then Kurama joined after the original six.
const roster = [...beasts, '/chars/chomei', '/chars/gyuki', '/chars/kurama'];

test('the tailed beasts are the last fighters, in tailed-beast order', () => {
  const ids = globalThis.shinobiRoster.roster.map(fighter => fighter.id);
  assert.deepEqual(ids.slice(-roster.length), roster);
  for (const beast of roster) assert.equal(ids.filter(entry => entry === beast).length, 1, beast);
});

test('news post names each tailed beast and shows them all', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-tailed-beasts-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000061');
  const { blocks, paragraphs } = saved[0];
  assert.deepEqual(blocks.filter(block => block.type === 'character').map(block => block.id), beasts);
  const text = paragraphs.join(' ');
  for (const name of ['Shukaku', 'Matatabi', 'Isobu', 'Son Goku', 'Kokuo', 'Saiken']) assert.ok(text.includes(name), name);
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-tailed-beasts-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-tailed-beasts-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000061'));
  assert.deepEqual(others, []);
});
