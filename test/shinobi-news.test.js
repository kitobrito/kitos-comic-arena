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

test('Character announcements and skill updates request the appropriate skills and linked portrait', async () => {
  for (const [publisher, id, skillSelection] of [
    ['shinobi-goofy-tobi-news.cjs', '/chars/goofy-tobi-(s)', { allSkills: true, newDrop: true }],
    ['shinobi-lizard-color-news.cjs', '/chars/goofy-tobi-(s)', { skills: ['Frilled-Neck Lizard'] }],
    ['shinobi-brain-plunder-news.cjs', '/chars/human-path-pein-(s)', { skills: ['Brain Plunder'] }],
  ]) {
    const saved = [];
    const news = { updateOne: async (_query, update) => saved.push(update.$set) };
    const appState = { findOne: async () => null, updateOne: async () => {} };
    await require('../' + publisher)(news, appState, function ObjectId(value) { this.id = value; });
    assert.deepEqual(saved[0].blocks.find(block => block.type === 'character'),
      { type: 'character', id, ...skillSelection });
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === id);
    assert.ok(fighter?.images.some(image => image.kind === 'pageborda'));
    assert.ok(fighter.skills.length > 4);
    for (const name of skillSelection.skills ?? []) assert.ok(fighter.skills.some(skill => skill.name === name));
  }
});

test('Shinobi mission artwork links to the exact mission featured in each news post', async () => {
  const missions = globalThis.ShinobiMissions.missions;
  for (const [publisher, slugs] of [
    ['shinobi-launch-news.cjs', ['the-hidden-lotus']],
    ['shinobi-obito-news.cjs', ['obitos-redemption', 'the-man-behind-the-mask']],
    ['shinobi-twin-dragons-news.cjs', ['the-twin-dragons']],
    ['shinobi-goofy-tobi-news.cjs', ['tobi-is-a-good-boy']],
  ]) {
    const saved = [];
    const news = { updateOne: async (_query, update) => saved.push(update.$set) };
    const appState = { findOne: async () => null, updateOne: async () => {} };
    await require('../' + publisher)(news, appState, function ObjectId(value) { this.id = value; });
    const links = saved[0].blocks.filter(block => block.type === 'image' && block.href);
    assert.deepEqual(links.map(block => block.href), slugs.map(slug => '/shinobi-missions?mission=' + slug));
    assert.ok(slugs.every(slug => missions.some(mission => mission.id === '/mission/' + slug)));
  }
});
