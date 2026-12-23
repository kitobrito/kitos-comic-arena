'use strict';

// Tailed beasts themselves can't become jinchuuriki: no Sealed skill can pick another tailed beast.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

const beasts = ['/chars/kurama', '/chars/shukaku', '/chars/matatabi', '/chars/isobu', '/chars/son-goku', '/chars/kokuo',
  '/chars/saiken', '/chars/chomei', '/chars/gyuki'];
function battle(team) {
  const game = engine.create([team, ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return game;
}

test('no Sealed skill can pick another tailed beast, and casting it on one fails', () => {
  for (const first of beasts) {
    for (const second of beasts.filter(id => id !== first)) {
      const game = battle([first, second, '/chars/uzumaki-naruto']);
      const [a, b, naruto] = game.teams[0];
      const options = engine.options(game, a, 1).map(target => target.fighter.id);
      assert.deepEqual(options, ['/chars/uzumaki-naruto'], `${first} can only pick Naruto, not ${second}`);
      assert.equal(engine.cast(game, a, 1, b, { prepaid: true }), false, `${first} into ${second} fails`);
      assert.equal(a.hp, 100, `${first} is still alive`);
      assert.ok(!b.kyuubi && !b.shukakuHost && !b.matatabiHost && !b.beastHost, `${second} holds no beast`);
      assert.ok(engine.cast(game, a, 1, naruto, { prepaid: true }), `${first} still seals into Naruto`);
    }
  }
});

test('a team of three tailed beasts has no one to seal into', () => {
  const game = battle(beasts.slice(0, 3));
  for (const unit of game.teams[0]) assert.deepEqual(engine.options(game, unit, 1), [], unit.fighter.name);
});

test('the Glossary explains the rule and the news post shows all nine tailed beasts', async () => {
  const glossary = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/glossary.js'), 'utf8');
  assert.match(glossary, /Tailed beasts themselves can\\'t become jinchuuriki/);
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-beast-hosts-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000007b');
  const characters = saved[0].blocks.filter(block => block.type === 'character');
  assert.deepEqual(characters.map(block => block.id).sort(), [...beasts].sort());
  assert.ok(characters.every(block => block.allSkills));
  const text = saved[0].paragraphs.join(' ');
  for (const part of ['can no longer become jinchuuriki', 'The Fox Sealed', 'The Gyuki Sealed', 'Glossary'])
    assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-beast-hosts-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-beast-hosts-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000007b'));
  assert.deepEqual(others, []);
});
