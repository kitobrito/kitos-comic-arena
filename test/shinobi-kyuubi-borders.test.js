'use strict';

// The One-Tail and Six-Tail borders belong to the Kyuubi: new names, Naruto and Kurama objectives, same ids.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);

test('the two borders keep their ids and art, with Kyuubi names and objectives', () => {
  const missions = Object.fromEntries(globalThis.shinobiMissions.map(mission => [mission.id, mission]));
  const one = missions['/mission/1-tailed-border'];
  const six = missions['/mission/six-tailed-3-border'];
  assert.equal(one.name, 'One-Tail Kyuubi Border');
  assert.equal(one.streakGoal, 8);
  assert.deepEqual(one.streakFighters, ['/chars/kyuubi-naruto', '/chars/uzumaki-naruto']);
  assert.equal(one.borderReward, 'art/borders/1-tailed.webp');
  assert.equal(six.name, 'Six-Tail Kyuubi Border');
  assert.equal(six.streakGoal, 9);
  assert.deepEqual(six.streakFighters, ['/chars/kurama', '/chars/sennin-naruto-(s)']);
  assert.equal(six.borderReward, 'art/borders/six-tailed-3.webp');
  const roster = new Map(globalThis.shinobiRoster.roster.map(fighter => [fighter.id, fighter.name]));
  assert.deepEqual([...one.streakFighters, ...six.streakFighters].map(id => roster.get(id)),
    ['Naruto Uzumaki (One-Tailed)', 'Uzumaki Naruto', 'Kurama', 'Naruto Uzumaki (Sage Mode)']);
  assert.ok(!globalThis.shinobiMissions.some(mission => /Shukaku Border|Saiken Border/.test(mission.name)));
});

test('the news post covers the new names and objectives', async () => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kyuubi-borders-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000078');
  const text = saved[0][1].paragraphs.join(' ');
  for (const part of ['One-Tail Kyuubi Border', 'Six-Tail Kyuubi Border', 'Naruto Uzumaki (One-Tailed)', 'Uzumaki Naruto', 'Kurama',
    'Naruto Uzumaki (Sage Mode)', 'keep it']) assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + saved[0][1].title), 'no dashes');
  assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes("require('./shinobi-kyuubi-borders-news.cjs')"));
});
