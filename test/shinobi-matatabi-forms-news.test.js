'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-matatabi-forms-news-test-secret';
require('../server');

test('Matatabi forms news post explains both new skills and shows all of Matatabi\'s skills', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-matatabi-forms-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000072');
  const { blocks, paragraphs, title } = saved[0];
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [{ type: 'character', id: '/chars/matatabi', allSkills: true }]);
  const text = paragraphs.join(' ');
  for (const part of ['The Matatabi Sealed', 'The Matatabi Unleashed', '50 points of destructible defense', '1 extra random chakra',
    '15 points of unpierceable damage reduction', '1 less turn', 'Matatabi Two Tails is gone', 'cooldown of 4', 'her own hat']) assert.ok(text.includes(part), part);
  const picture = blocks.find(block => block.type === 'image');
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena', picture.src.replace('/shinobi/', ''))), picture.src);
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/matatabi');
  assert.match(fighter.skills[0].description, /50 points of destructible defense/);
  assert.ok(!/ [-–—] /.test(text + ' ' + title), 'no dashes');
});

test('server publishes the Matatabi forms post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-matatabi-forms-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-matatabi-forms-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000072'));
  assert.deepEqual(others, []);
});
