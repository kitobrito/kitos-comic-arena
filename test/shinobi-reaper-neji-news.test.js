'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-reaper-neji-news-test-secret';
require('../server');

test('Reaper and Neji news post shows both characters with all their skills and links the mission', async () => {
  const saved = [];
  const news = { updateOne: async (_query, update) => saved.push(update.$set) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-reaper-neji-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  const { blocks, paragraphs } = saved[0];
  const characters = blocks.filter(block => block.type === 'character');
  assert.deepEqual(characters, [
    { type: 'character', id: '/chars/the-reaper-of-death', allSkills: true, newDrop: true },
    { type: 'character', id: '/chars/hyuuga-neji', allSkills: true },
  ]);
  const roster = globalThis.shinobiRoster.roster;
  for (const { id } of characters) assert.ok(roster.find(entry => entry.id === id), id);
  const image = blocks.find(block => block.type === 'image');
  assert.equal(image.href, '/shinobi-missions?mission=the-dead-demon-consuming-seal');
  assert.ok(fs.existsSync(path.join(__dirname, '..', '.shinobi-arena', 'art', 'reaper-of-death', 'mission.webp')));
  assert.ok(globalThis.ShinobiMissions.missions.some(mission => mission.id === '/mission/the-dead-demon-consuming-seal'));
  assert.ok(paragraphs.join(' ').includes('Jinchuuriki'));
});

test('server publishes the Reaper and Neji post at startup', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.ok(server.includes("require('./shinobi-reaper-neji-news.cjs')"));
});

test('Reaper and Neji post was updated in place to say three Reaper skills are affliction skills', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-reaper-neji-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000043');
  assert.ok(saved[0].paragraphs[0].includes('Soul Snatch, Reaper Sealing and Reaper\'s Hand are affliction skills.'));
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'shinobi-reaper-neji-news.cjs'), 'utf8').includes("'shinobi-reaper-neji-news-v2'"));
});
