'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = 'shinobi-kokuo-news-test-secret';
require('../server');

test('Kokuo news post shows all his skills and his mission', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kokuo-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000059');
  const { blocks, paragraphs, title } = saved[0];
  assert.match(title, /Kokuo/);
  assert.deepEqual(blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: '/chars/kokuo', allSkills: true, newDrop: true },
  ]);
  const text = paragraphs.join(' ');
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/kokuo');
  // The launch post covers the beast's own four skills (The X Unleashed and The X Sealed came later, in their own post).
  const own = fighter.skills.filter(skill => skill.group);
  assert.equal(own.length, 4);
  for (const skill of own) assert.ok(text.includes(skill.name), skill.name);
  assert.ok(text.includes('win 6 battles in a row with Edo Tensei Yugito (S), Edo Tensei Yagura (S) or Edo Tensei Fuu (S)'));
  assert.ok(text.includes('whole team the stun immunity'), 'mentions the Steam Headbutt update');
  assert.ok(text.includes('triggers when enemies use new skills on him'), 'mentions the Five Tails update');
  assert.ok(text.includes('4 affliction damage to the enemy who used the skill and 2 to the other enemies'));
  assert.ok(fighter.skills[3].description.includes('damage reduction and stun immunity are given to Kokuo’s entire team'));
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-five-tailed-horse'));
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena/art/kokuo/mission.jpg')));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('server publishes the Kokuo post at startup and no other post uses its id', () => {
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-kokuo-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-kokuo-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000059'));
  assert.deepEqual(others, []);
});
