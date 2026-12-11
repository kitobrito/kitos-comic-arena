'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-puppeteer-chiyo-news-test-secret';
require('../server');

test('Puppeteer Chiyo news post shows her with all her skills and links her mission', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-puppeteer-chiyo-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000047');
  const { blocks, paragraphs } = saved[0];
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/mother-and-father-puppeteer-chiyo-(s)', allSkills: true, newDrop: true },
    { type: 'character', id: '/chars/chiyo-(s)', allSkills: true },
  ]);
  assert.ok(paragraphs[3].includes('Chiyo (S) is now Ten Puppets Chiyo (S)'));
  assert.ok(paragraphs[1].includes('After Hug With Swords, String Mastery instead deals 20 piercing damage to one enemy'));
  assert.ok(paragraphs[0].includes('executed if their health falls to 10 or below'));
  assert.ok(paragraphs[0].includes("new skill on Chiyo's team takes 15 piercing damage (once per turn)"));
  assert.ok(globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/mother-and-father-puppeteer-chiyo-(s)'));
  const image = blocks.find(block => block.type === 'image');
  assert.equal(image.href, '/shinobi-missions?mission=mother-and-father');
  assert.ok(fs.existsSync(path.join(__dirname, '..', '.shinobi-arena', 'art', 'puppeteer-chiyo', 'mission.webp')));
  assert.ok(globalThis.ShinobiMissions.missions.some(mission => mission.id === '/mission/mother-and-father'));
  assert.ok(paragraphs.join(' ').includes('reach ANBU and win 8 battles'));
});

test('server publishes the Puppeteer Chiyo post at startup, and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-puppeteer-chiyo-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-puppeteer-chiyo-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000047'));
  assert.deepEqual(others, []);
});
