'use strict';

// Tailed beasts: Unleashed first and free, Sealed second at 1 random, and one tailed beast per character per match.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function battle(beasts) {
  const team = [...beasts, '/chars/uzumaki-naruto', '/chars/haruno-sakura'].slice(0, 3);
  const game = engine.create([team, ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return game;
}
const six = ['/chars/isobu', '/chars/son-goku', '/chars/kokuo', '/chars/saiken', '/chars/chomei', '/chars/gyuki'];
const sealed = { '/chars/kurama': 1, '/chars/shukaku': 1, '/chars/matatabi': 1, ...Object.fromEntries(six.map(id => [id, 1])) };
const index = unit => sealed[unit.fighter.id];
const allies = (game, unit) => engine.options(game, unit, index(unit)).map(target => target.fighter.id);

test('Unleashed is always the first skill and free; Sealed is the second and costs 1 random', () => {
  const game = battle(['/chars/kurama', '/chars/shukaku', '/chars/matatabi']);
  const expected = [['The Fox Unleashed', 'The Fox Sealed'], ['The Shukaku Unleashed', 'The Shukaku Sealed'],
    ['The Matatabi Unleashed', 'The Matatabi Sealed']];
  for (const [slot, unit] of game.teams[0].entries()) {
    assert.deepEqual([0, 1].map(index => engine.skillFor(game, unit, index).name), expected[slot]);
    assert.deepEqual(engine.skillCosts(game, unit, 0), [], `${unit.fighter.name} Unleashed is free`);
    assert.deepEqual(engine.skillCosts(game, unit, 1), ['random'], `${unit.fighter.name} Sealed costs 1 random`);
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === unit.fighter.id);
    assert.deepEqual(fighter.skills.slice(0, 2).map(skill => skill.name), expected[slot], 'the character page lists them in the same order');
  }
  game.chakra[0] = Object.fromEntries(engine.chakraTypes.map(type => [type, 0]));
  for (const unit of game.teams[0]) assert.ok(engine.cast(game, unit, 0, unit), `${unit.fighter.name} unleashes with no chakra`);
});

test('the other six beasts also start with Unleashed (free) and Sealed (1 random), and nothing else', () => {
  for (const ids of [six.slice(0, 3), six.slice(3)]) {
    const game = battle(ids);
    game.chakra[0] = Object.fromEntries(engine.chakraTypes.map(type => [type, 0]));
    for (const unit of game.teams[0]) {
      const name = unit.fighter.name;
      assert.deepEqual([0, 1].map(index => engine.skillFor(game, unit, index).name), [`The ${name} Unleashed`, `The ${name} Sealed`]);
      assert.equal(engine.slotCount(game, unit), 2, `${name} has two boxes before using one`);
      assert.deepEqual(engine.skillCosts(game, unit, 0), []);
      assert.deepEqual(engine.skillCosts(game, unit, 1), ['random']);
      assert.ok(engine.cast(game, unit, 0, unit), `${name} unleashes with no chakra`);
    }
  }
});

test('each Sealed skill can still pick any living ally with no tailed beast', () => {
  for (const id of Object.keys(sealed)) {
    const game = battle([id]);
    const unit = game.teams[0][0];
    assert.deepEqual(allies(game, unit).sort(), ['/chars/haruno-sakura', '/chars/uzumaki-naruto'], id);
  }
});

test('an ally who already holds a tailed beast cannot be picked by any other Sealed skill', () => {
  const ids = Object.keys(sealed);
  for (const first of ids) {
    for (const second of ids.filter(id => id !== first)) {
      const game = battle([first, second]);
      const [a, b, naruto] = game.teams[0];
      assert.ok(engine.cast(game, a, index(a), naruto, { prepaid: true }), `${first} seals into Naruto`);
      assert.equal(a.hp, 0);
      engine.end(game);
      engine.end(game);
      assert.ok(!allies(game, b).includes('/chars/uzumaki-naruto'), `${second} cannot pick Naruto after ${first}`);
      assert.equal(engine.cast(game, b, index(b), naruto, { prepaid: true }), false, `${second} into Naruto fails`);
      assert.equal(b.hp, 100, `${second} is still alive`);
    }
  }
});

test('two Sealed skills queued on the same ally in one turn: the second fails and the first holds', () => {
  const game = battle(['/chars/shukaku', '/chars/matatabi']);
  const [shukaku, matatabi, naruto] = game.teams[0];
  assert.ok(engine.cast(game, shukaku, 1, naruto, { prepaid: true }));
  assert.equal(engine.cast(game, matatabi, 1, naruto, { prepaid: true }), false);
  assert.equal(naruto.shukakuHost, true);
  assert.equal(naruto.matatabiHost, undefined);
  assert.equal(naruto.shields, 80);
  assert.equal(matatabi.hp, 100);
});

test('the Glossary explains the rule and the news post covers all three changes and shows all three beasts', async () => {
  const glossary = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/glossary.js'), 'utf8');
  assert.match(glossary, /\['Sealed tailed beast', '.*only one tailed beast per match/);
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-beast-rules-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000073');
  assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character').map(block => block.id),
    ['/chars/kurama', '/chars/shukaku', '/chars/matatabi']);
  assert.ok(saved[0].blocks.filter(block => block.type === 'character').every(block => block.allSkills));
  const text = saved[0].paragraphs.join(' ');
  for (const part of ['only one tailed beast per match', 'The Fox Sealed', 'The Shukaku Sealed', 'The Matatabi Sealed', 'chakra is given back',
    'always the first skill', 'always the second', 'no longer cost any chakra', 'still cost 1 random chakra'])
    assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-beast-rules-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-beast-rules-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000073'));
  assert.deepEqual(others, []);
});
