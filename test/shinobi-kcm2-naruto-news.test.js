'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kcm2-naruto-news-test-secret';
require('../server');
const root = path.join(__dirname, '..');

test('Naruto (Kurama Chakra Mode II) news post shows all his skills, his mission and the Kyuubi hat', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kcm2-naruto-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000006b');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Naruto Uzumaki \(Kurama Chakra Mode II\) joins/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/kurama-chakra-mode-ii-naruto', allSkills: true, newDrop: true },
  ]);
  const image = blocks.find(block => block.type === 'image');
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', image.src.replace('/shinobi/', ''))));
  const text = paragraphs.join(' ');
  for (const name of ['Jinchuuriki', 'Naruto and Kurama', 'Tailed Beast Avatar Protection', 'Kurama Tailed Beast Bomb',
    'The Fox Unleashed', 'rank hat']) {
    assert.ok(text.includes(name), name);
  }
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  // The Kurama launch post no longer says he ignores stuns.
  assert.equal(queries[1]._id.id, '6a211c110000000000000068');
  assert.match(saved[1]['paragraphs.1'], /Stun effects on him last 1 less turn/);
  assert.equal(saved[1]['paragraphs.1'], saved[1]['blocks.1.text']);
  const launch = require('../shinobi-kurama-news.cjs');
  assert.equal(typeof launch, 'function');
  assert.ok(fs.readFileSync(path.join(root, 'shinobi-kurama-news.cjs'), 'utf8').includes(queries[1]['paragraphs.1']),
    'it replaces the launch text word for word');
});

test('server publishes the post at startup, no other post uses its id, and the Fox Unleashed hat is in place', () => {
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kcm2-naruto-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kcm2-naruto-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000006b'));
  assert.deepEqual(others, []);
  const hat = fs.readFileSync(path.join(root, '.shinobi-arena/art/rank-hats/kyuubi-unleashed.png'));
  assert.equal(hat.readUInt32BE(16), 320);
  assert.equal(hat.readUInt32BE(20), 320);
  const match = fs.readFileSync(path.join(root, '.shinobi-arena/match.js'), 'utf8');
  assert.ok(match.includes("const kyuubiUnleashedHat = 'art/rank-hats/kyuubi-unleashed.png';"));
  assert.ok(match.includes('hat.src = unit.kyuubiUnleashed ? kyuubiUnleashedHat'));
});
