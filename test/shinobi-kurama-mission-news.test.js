'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kurama-mission-news-test-secret';
require('../server');

test('Kurama mission post names the mission and its Narutos, and fixes the launch post', async () => {
  const calls = [];
  const news = { updateOne: async (query, update) => calls.push({ query, update }) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kurama-mission-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  const [post, fix] = calls;
  assert.equal(post.query._id.id, '6a211c110000000000000069');
  const { blocks, paragraphs, title } = post.update.$set;
  assert.match(title, /Kurama/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [{ type: 'character', id: '/chars/kurama', allSkills: true }]);
  const text = paragraphs.join(' ');
  assert.ok(text.includes('The Nine-Tailed Fox'));
  assert.ok(text.includes('stun effects on him last 1 less turn'), 'The Fox Unleashed change');
  assert.ok(text.includes('Kyuubi Devastation is now an Action skill'), 'Devastation change');
  assert.ok(text.includes('win 6 battles in a row with Kyuubi Naruto, Four Tail Kyuubi Naruto (S) or Shinobi War Naruto (S)'));
  const mission = globalThis.ShinobiMissions.missions.find(entry => entry.id === '/mission/the-nine-tailed-fox');
  assert.equal(mission.objectives[0], 'Win 6 battles in a row with Kyuubi Naruto, Four Tail Kyuubi Naruto (S) or Shinobi War Naruto (S).');
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-nine-tailed-fox'));
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena/art/kurama/mission.jpg')));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  // The launch post's first paragraph is swapped only while it still has the old wording.
  assert.equal(fix.query._id.id, '6a211c110000000000000068');
  const launch = fs.readFileSync(path.join(__dirname, '../shinobi-kurama-news.cjs'), 'utf8');
  assert.ok(launch.includes(fix.query['paragraphs.0']), 'old text matches the launch post');
  assert.match(fix.update.$set['paragraphs.0'], /Jinchuuriki mission, The Nine-Tailed Fox/);
  assert.equal(fix.update.$set['blocks.0.text'], fix.update.$set['paragraphs.0']);
});

test('server publishes the Kurama mission post after the launch post and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.ok(server.indexOf("require('./shinobi-kurama-news.cjs')") < server.indexOf("require('./shinobi-kurama-mission-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kurama-mission-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000069'));
  assert.deepEqual(others, []);
});
