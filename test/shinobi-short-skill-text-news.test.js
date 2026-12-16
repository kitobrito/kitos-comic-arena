'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-short-skill-text-news-test-secret';
require('../server');

const ids = ['/chars/shukaku', '/chars/true-form-sasori', '/chars/sasori-of-the-red-sand-(s)', '/chars/the-reaper-of-death',
  '/chars/edo-tensei-pakura-(s)', '/chars/mother-and-father-puppeteer-chiyo-(s)', '/chars/drunken-lee', '/chars/hyuuga-neji'];
const fighter = id => globalThis.shinobiRoster.roster.find(entry => entry.id === id);
const text = (id, name) => fighter(id).skills.find(entry => entry.name === name).description;

test('the eight characters have short skill text', () => {
  for (const id of ids) {
    for (const skill of fighter(id).skills) {
      assert.ok(skill.description.split(/\s+/).length <= 45, `${skill.name}: ${skill.description}`);
    }
  }
});

test('shorter text keeps every number and the editor changes', () => {
  assert.match(text('/chars/shukaku', 'Shukaku Tail Defense'), /35 damage reduction.*lowers it by 5.*refreshes it to 35.*Every 3 turns/);
  assert.match(text('/chars/true-form-sasori', 'Core Shift'), /^Gives Flamethrower Jets\/High-Pressure Water Jets 2 charges/);
  assert.match(text('/chars/true-form-sasori', 'Red Secret Technique: Dance of 100 Puppets'),
    /100 destructible defense for 4 turns, losing 25 each turn.*15 physical and 10 affliction damage/);
  assert.match(text('/chars/the-reaper-of-death', 'Soul Snatch'), /Stolen health and removed chakra are stored for Reaper Sealing/);
  assert.match(text('/chars/edo-tensei-pakura-(s)', 'Incinerate'), /1-turn damage-on-self of her current Orb Conjuration/);
  assert.match(text('/chars/edo-tensei-pakura-(s)', 'Orb Conjuration (3)'), /heals 15 health.*take 15 affliction damage\. Becomes Orb Conjuration \(4\)\./);
  assert.match(text('/chars/edo-tensei-pakura-(s)', 'Extremely Steaming Murder'), /40 affliction damage.*5 health or less \(5 more per orb/);
  assert.match(text('/chars/drunken-lee', 'Unpredictable Assault'), /^Deals 15 damage/);
  // 30, as Drunken Fist has always dealt (the shorter text said 25 by mistake).
  assert.match(text('/chars/drunken-lee', 'Drunken Fist'), /^Deals 30 damage.*If Sippin’ on Gin and Juice was used last turn, this also casts Lee’n Back on Lee\./);
  assert.doesNotMatch(text('/chars/drunken-lee', 'Sippin’ on Gin and Juice'), /Drunken Fist/);
  assert.match(text('/chars/sasori-of-the-red-sand-(s)', 'Iron Sand Block'), /becomes Iron Sand: World Method\./);
  assert.match(text('/chars/hyuuga-neji', '8-Trigrams 64-Palms'), /\(2, 4, 8, 16, 32\)/);
  assert.match(text('/chars/mother-and-father-puppeteer-chiyo-(s)', 'Hug With Swords'), /40 piercing damage and is executed at 10 health or less/);
});

test('news post shows all eight characters with all their skills, and the server publishes it', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-short-skill-text-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000054');
  assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character'),
    ids.map(id => ({ type: 'character', id, allSkills: true })));
  for (const id of ids) assert.ok(fighter(id), id);
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-short-skill-text-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-short-skill-text-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000054'));
  assert.deepEqual(others, []);
});
