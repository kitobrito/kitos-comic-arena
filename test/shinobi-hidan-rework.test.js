'use strict';

// Hidan (S) rework: Jashin is pleased, Gift of Immortality and Blood Curse Ritual.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function battle() {
  const game = engine.create([['/chars/hidan-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return game;
}
const names = (game, unit) => [0, 1, 2, 3].map(index => engine.skillFor(game, unit, index).name);
const cast = (game, unit, index, target) => assert.ok(engine.cast(game, unit, index, target, { prepaid: true }),
  `${unit.fighter.name} uses ${engine.skillFor(game, unit, index).name}`);
const round = game => { engine.end(game); engine.end(game); };
// Blood Symbol, Bloodletting on Sasuke, then Blood Curse Ritual on Sasuke the next turn.
function linked() {
  const game = battle();
  const [hidan] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, hidan, 0, hidan);
  round(game);
  cast(game, hidan, 1, sasuke);
  round(game);
  cast(game, hidan, 0, sasuke);
  return { game, hidan, sasuke };
}

test('the kit lists the seven skills in order with the sheet costs', () => {
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/hidan-(s)');
  assert.deepEqual(fighter.skills.map(skill => skill.name), ['Blood Symbol', 'Bloodletting', 'Self-Mutilate', 'Prayer',
    'Blood Curse Ritual', "Jashin's Sacrifice", 'Passive: Gift of Immortality']);
  const game = battle();
  const hidan = game.teams[0][0];
  assert.deepEqual(names(game, hidan), ['Blood Symbol', 'Bloodletting', 'Self-Mutilate', 'Prayer']);
  assert.deepEqual([0, 1, 2, 3].map(index => engine.skillCosts(game, hidan, index)),
    [['random'], ['taijutsu'], ['taijutsu', 'random'], ['random']]);
});

test('Blood Symbol heals 15 and becomes Blood Curse Ritual, which needs a Bloodletting target', () => {
  const game = battle();
  const [hidan] = game.teams[0];
  const [sasuke] = game.teams[1];
  hidan.hp = 80;
  cast(game, hidan, 0, hidan);
  assert.equal(hidan.hp, 95);
  assert.equal(names(game, hidan)[0], 'Blood Curse Ritual');
  round(game);
  assert.deepEqual(engine.options(game, hidan, 0), [], 'nobody is bleeding yet');
  cast(game, hidan, 1, sasuke);
  assert.equal(sasuke.hp, 80, '10 piercing and the first 10 of the bleed');
  round(game);
  assert.equal(sasuke.hp, 70, 'the bleed hits again the next turn');
  assert.deepEqual(engine.options(game, hidan, 0).map(unit => unit.fighter.id), ['/chars/uchiha-sasuke']);
});

test('Blood Curse Ritual shares damage both ways, turns self damage into healing and shares stuns', () => {
  const { game, hidan, sasuke } = linked();
  assert.equal(names(game, hidan)[0], "Jashin's Sacrifice");
  engine.end(game);
  const before = [hidan.hp, sasuke.hp];
  cast(game, sasuke, 0, hidan);
  const lost = before[0] - hidan.hp;
  assert.ok(lost > 0);
  assert.equal(before[1] - sasuke.hp, lost, 'Sasuke takes the same damage Hidan took');
  engine.end(game);
  const [h, s] = [hidan.hp, sasuke.hp];
  cast(game, hidan, 2, hidan);
  assert.equal(hidan.hp, Math.min(100, h + 30), 'Self-Mutilate heals Hidan instead');
  assert.equal(sasuke.hp, Math.max(0, s - 30), 'and the cursed enemy takes the 30');
  assert.ok(engine.effect(game, sasuke, 'stun'), 'the self stun is shared');
});

test('shared effects do not bounce back', () => {
  const { game, hidan, sasuke } = linked();
  engine.end(game);
  const before = hidan.hp;
  cast(game, sasuke, 0, hidan);
  assert.ok(game.log.filter(line => line.includes('through Blood Curse Ritual')).length <= 1);
  assert.ok(hidan.hp < before);
});

test("Jashin's Sacrifice: killing the cursed enemy pleases Jashin four times and gives chakra, then swaps back", () => {
  const { game, hidan, sasuke } = linked();
  round(game);
  sasuke.hp = 40;
  const stacks = hidan.immortality ?? 0;
  cast(game, hidan, 0, hidan);
  assert.equal(sasuke.hp, 0);
  assert.equal(hidan.immortality, stacks + 2);
  assert.equal(names(game, hidan)[0], 'Blood Symbol');
});

test('Gift of Immortality: two pleased turns in a row give one stack, three give still one, and a stack leaves him at 1', () => {
  const game = battle();
  const hidan = game.teams[0][0];
  cast(game, hidan, 2, hidan);
  assert.equal(hidan.immortality ?? 0, 0);
  round(game);
  cast(game, hidan, 2, hidan);
  assert.equal(hidan.immortality, 1);
  round(game);
  cast(game, hidan, 2, hidan);
  assert.equal(hidan.immortality, 1, 'three turns in a row is still one stack');
  assert.equal(hidan.hp, 10);
  round(game);
  round(game);
  cast(game, hidan, 2, hidan);
  assert.equal(hidan.hp, 1, 'the stack stops Self-Mutilate from killing him');
  assert.equal(hidan.immortality, 0);
});

test('Prayer works while stunned, clears the stun and clears it from the cursed enemy too', () => {
  const { game, hidan, sasuke } = linked();
  round(game);
  cast(game, hidan, 2, hidan);
  assert.ok(engine.effect(game, hidan, 'stun') && engine.effect(game, sasuke, 'stun'));
  round(game);
  assert.ok(engine.options(game, hidan, 3).length, 'Prayer is usable while stunned');
  cast(game, hidan, 3, hidan);
  assert.ok(!engine.effect(game, hidan, 'stun'));
  assert.ok(!engine.effect(game, sasuke, 'stun'));
});

test('the ritual face shows while the ritual is active and the news post shows the new kit', async () => {
  const match = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/match.js'), 'utf8');
  assert.match(match, /blood-curse-ritual/);
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-hidan-rework-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000076');
  assert.deepEqual(saved[0][1].blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id: '/chars/hidan-(s)', allSkills: true }]);
  assert.ok(!/ [-–—] /.test(saved[0][1].paragraphs.join(' ') + saved[0][1].title), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-hidan-rework-news.cjs')"));
  for (const file of ['portrait.jpg', 'ritual-portrait-v2.jpg', 'blood-symbol.jpg', 'bloodletting.jpg', 'self-mutilate.jpg',
    'prayer.jpg', 'blood-curse-ritual.jpg', 'jashins-sacrifice.jpg', 'gift-of-immortality.jpg'])
    assert.ok(fs.existsSync(path.join(root, '.shinobi-arena/art/hidan-s', file)), file);
});

test('the new ritual face (December 20) is used and has its own news post', async () => {
  const root = path.join(__dirname, '..');
  const content = fs.readFileSync(path.join(root, '.shinobi-arena/hidan-rework-content.js'), 'utf8');
  assert.match(content, /picture\('ritual-portrait-v2\.jpg', 'blood-curse-ritual'\)/);
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-hidan-ritual-face-news.cjs')"));
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-hidan-ritual-face-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000095');
  const image = saved[0][1].blocks.find(block => block.type === 'image');
  assert.equal(image.src, '/shinobi/art/hidan-s/ritual-portrait-v2.jpg');
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena/art/hidan-s/ritual-portrait-v2.jpg')));
  assert.ok(!/ [-–—] /.test(saved[0][1].paragraphs.join(' ') + saved[0][1].title), 'no dashes');
});
