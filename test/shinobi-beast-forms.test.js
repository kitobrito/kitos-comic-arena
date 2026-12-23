'use strict';

// Isobu, Son Goku, Kokuo, Saiken, Chomei and Gyuki: The X Unleashed brings out the beast's own skills with a lasting
// perk, and The X Sealed kills the beast for good and seals it into an ally, who gets defense, chakra and a perk.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function battle(beast) {
  const game = engine.create([[beast, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[unit, naruto, sakura], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, unit, naruto, sakura, sasuke, shikamaru, kiba };
}
const nextRound = game => { engine.end(game); engine.end(game); };
const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }));
const total = (game, side) => Object.values(game.chakra[side]).reduce((sum, n) => sum + n, 0);
// Sasuke's first skill deals 30 damage.
const sasukeHits = (game, sasuke, target) => { engine.end(game); cast(game, sasuke, 0, target); engine.end(game); };

const own = {
  '/chars/isobu': 'Spinning Razor Shell', '/chars/son-goku': 'Green Monkey Flame', '/chars/kokuo': 'Breaking Horns',
  '/chars/saiken': 'Slug Goo', '/chars/chomei': 'Spear Attack Shining Horn', '/chars/gyuki': 'Black Chakra Mass',
};

test('The X Unleashed brings out the beast\'s own four skills and shortens stuns on it', () => {
  for (const id of Object.keys(own)) {
    const { game, unit } = battle(id);
    cast(game, unit, 0, unit);
    assert.equal(engine.slotCount(game, unit), 4, id);
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === id);
    assert.deepEqual([0, 1, 2, 3].map(index => engine.skillFor(game, unit, index).name),
      fighter.skills.slice(2, 6).map(skill => skill.name), id);
    assert.equal(engine.skillFor(game, unit, 0).name, own[id]);
    assert.equal(unit.beastUnleashed, true);
    assert.ok(fighter.skills.slice(2).every(skill => skill.group === `The ${fighter.name} Unleashed`), 'folded on the Characters page');
  }
});

test('The X Unleashed perks: Isobu 15, Saiken 10 and Gyuki 10 unpierceable reduction', () => {
  for (const [id, hp] of [['/chars/isobu', 85], ['/chars/saiken', 80], ['/chars/gyuki', 80]]) {
    const { game, unit, sasuke } = battle(id);
    cast(game, unit, 0, unit);
    sasukeHits(game, sasuke, unit);
    assert.equal(unit.hp, hp, id);
  }
});

test('The Son Goku Unleashed: each new harmful skill deals 5 affliction damage to its target once', () => {
  const { game, unit, sasuke, shikamaru, kiba } = battle('/chars/son-goku');
  cast(game, unit, 0, unit);
  nextRound(game);
  cast(game, unit, 2, sasuke); // Son Goku Tailed Beast Bomb: 20
  assert.equal(sasuke.hp, 75);
  assert.deepEqual([shikamaru.hp, kiba.hp], [100, 100]);
});

test('The Kokuo Unleashed heals 5 every turn; The Chomei Unleashed gives 20% Evasion', () => {
  const kokuo = battle('/chars/kokuo');
  cast(kokuo.game, kokuo.unit, 0, kokuo.unit);
  kokuo.unit.hp = 50;
  nextRound(kokuo.game);
  assert.equal(kokuo.unit.hp, 55);
  const chomei = battle('/chars/chomei');
  assert.equal(engine.evasionChance(chomei.game, chomei.unit), 0);
  cast(chomei.game, chomei.unit, 0, chomei.unit);
  assert.equal(Math.round(engine.evasionChance(chomei.game, chomei.unit) * 100), 20);
});

test('using The Kokuo Unleashed does not count as using Breaking Horns the turn before', () => {
  const { game, unit, sasuke } = battle('/chars/kokuo');
  cast(game, unit, 0, unit);
  nextRound(game);
  cast(game, unit, 0, sasuke);
  assert.equal(engine.effect(game, sasuke, 'ignoreHelpful'), undefined);
});

test('The X Sealed kills the beast for good and gives the ally defense and 1 extra random chakra every turn', () => {
  const defense = { '/chars/isobu': 70, '/chars/son-goku': 50, '/chars/kokuo': 50, '/chars/saiken': 50, '/chars/chomei': 40, '/chars/gyuki': 55 };
  for (const [id, points] of Object.entries(defense)) {
    const sealed = battle(id);
    cast(sealed.game, sealed.unit, 1, sealed.naruto);
    assert.equal(sealed.unit.hp, 0, id);
    assert.equal(sealed.unit.noRevive, true);
    assert.equal(sealed.naruto.shields, points, id);
    assert.equal(sealed.naruto.beastHost, id);
    assert.equal(sealed.naruto.beastUnleashed, undefined, 'only the beast itself has shorter stuns');
    // The same team with the beast simply gone, for comparison.
    const plain = battle(id);
    plain.unit.hp = 0;
    for (const { game } of [sealed, plain]) game.chakra[0] = Object.fromEntries(engine.chakraTypes.map(type => [type, 0]));
    nextRound(sealed.game);
    nextRound(plain.game);
    assert.equal(total(sealed.game, 0) - total(plain.game, 0), 1, `${id}: 1 extra random chakra`);
  }
});

test('The X Sealed perks on the ally', () => {
  // Saiken: 10 unpierceable reduction.
  let b = battle('/chars/saiken');
  cast(b.game, b.unit, 1, b.naruto);
  b.naruto.shields = 0;
  sasukeHits(b.game, b.sasuke, b.naruto);
  assert.equal(b.naruto.hp, 80);
  // Kokuo: heals 5 every turn.
  b = battle('/chars/kokuo');
  cast(b.game, b.unit, 1, b.naruto);
  b.naruto.hp = 50;
  nextRound(b.game);
  assert.equal(b.naruto.hp, 55);
  // Gyuki: 5 more destructible defense every turn.
  b = battle('/chars/gyuki');
  cast(b.game, b.unit, 1, b.naruto);
  nextRound(b.game);
  assert.equal(b.naruto.shields, 60);
  // Chomei: 15% Evasion.
  b = battle('/chars/chomei');
  cast(b.game, b.unit, 1, b.naruto);
  assert.equal(Math.round(engine.evasionChance(b.game, b.naruto) * 100), 15);
  // Son Goku: the ally's new harmful skills deal 5 affliction damage to their target once; helpful ones don't.
  b = battle('/chars/son-goku');
  cast(b.game, b.unit, 1, b.naruto);
  nextRound(b.game);
  const before = b.sasuke.hp;
  cast(b.game, b.naruto, 0, b.sasuke);
  const naruto = before - b.sasuke.hp;
  const plain = battle('/chars/isobu');
  cast(plain.game, plain.naruto, 0, plain.sasuke);
  assert.equal(naruto, 100 - plain.sasuke.hp + 5);
  assert.deepEqual([b.shikamaru.hp, b.kiba.hp], [100, 100]);
  // The status on the ally says what it holds.
  assert.deepEqual(b.naruto.effects.beastSealed.lines,
    ['Son Goku is sealed in this character.', '1 extra random chakra every turn.', 'New harmful skills deal 5 affliction damage to their target once.']);
});

test('a character that holds one of the six can\'t take another beast', () => {
  const { game, unit, naruto } = battle('/chars/gyuki');
  cast(game, unit, 1, naruto);
  const other = battle('/chars/shukaku');
  other.naruto.beastHost = '/chars/gyuki';
  assert.ok(!engine.options(other.game, other.unit, 1).includes(other.naruto));
});

test('one news post covers all six and shows each beast the way the Characters & Skills page does', async () => {
  const fs = require('node:fs');
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-beast-forms-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000079');
  const characters = saved[0].blocks.filter(block => block.type === 'character');
  assert.deepEqual(characters.map(block => block.id), Object.keys(own));
  assert.ok(characters.every(block => block.allSkills));
  const text = saved[0].paragraphs.join(' ');
  for (const part of ['costs no chakra', '1 random chakra', '70 defense', '5 affliction damage to their target once',
    'heals 5 health every turn', '20% Evasion', '15% Evasion', '5 more defense every turn', 'only one tailed beast'])
    assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-beast-forms-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-beast-forms-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000079'));
  assert.deepEqual(others, []);
});
