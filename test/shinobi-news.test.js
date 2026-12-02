'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-news-test-secret';
require('../server');
const publish = require('../shinobi-launch-news.cjs');

test('Shinobi news: every character change names a real character and real skills', async () => {
  const saved = [];
  const news = { updateOne: async (_query, update) => saved.push(update.$set) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await publish(news, appState, function ObjectId(id) { this.id = id; });
  const { blocks } = saved[0];
  const changes = blocks.filter(block => block.type === 'character');
  assert.ok(changes.length >= 11);
  const roster = globalThis.shinobiRoster.roster;
  for (const change of changes) {
    const fighter = roster.find(entry => entry.id === change.id);
    assert.ok(fighter, change.id);
    for (const name of change.skills) assert.ok(fighter.skills.some(skill => skill.name === name), `${fighter.name}: ${name}`);
  }
  const kisame = changes.find(change => change.id === '/chars/hoshigaki-kisame-(s)');
  assert.deepEqual(kisame.skills, ['1000 Hungry Sharks', 'Shark Bomb', 'Super Shark Bomb', 'Samehada Heal', 'Samehada Ravage']);
});
