'use strict';

// Shukaku starts with only The Shukaku Sealed and The Shukaku Unleashed, like Kurama.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
require('../.shinobi-arena/effect-tips.js');
const engine = globalThis.ShinobiCombat;

function battle() {
  const game = engine.create([['/chars/shukaku', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[shukaku, naruto, sakura], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, shukaku, naruto, sakura, sasuke, shikamaru, kiba };
}
const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }), `${unit.fighter.name} ${skill}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const names = (game, unit) => Array.from({ length: engine.slotCount(game, unit) }, (_, index) => engine.skillFor(game, unit, index).name);
const total = (game, side) => Object.values(game.chakra[side]).reduce((sum, count) => sum + count, 0);

test('Shukaku starts with only The Shukaku Unleashed (free) and The Shukaku Sealed (1 random)', () => {
  const { game, shukaku } = battle();
  assert.deepEqual(names(game, shukaku), ['The Shukaku Unleashed', 'The Shukaku Sealed']);
  assert.deepEqual(engine.skillCosts(game, shukaku, 0), []);
  assert.deepEqual(engine.skillCosts(game, shukaku, 1), ['random']);
  const tips = globalThis.shinobiEffectTips['/chars/shukaku'];
  assert.ok(tips['The Shukaku Sealed'].ally);
  assert.ok(tips['The Shukaku Unleashed'].self);
});

test('The Shukaku Unleashed swaps in his four skills, shortens stuns and adds 5 defense per new skill', () => {
  const { game, shukaku, sasuke, shikamaru } = battle();
  assert.deepEqual(engine.options(game, shukaku, 0).map(unit => unit.fighter.id), ['/chars/shukaku']);
  cast(game, shukaku, 0, shukaku);
  assert.deepEqual(names(game, shukaku),
    ['Sand Buckshot', 'Drilling Air Bullet', 'Shukaku Tailed Beast Bomb', 'Shukaku Tail Defense']);
  assert.equal(shukaku.shields, 0, 'no defense on the turn he unleashes');
  engine.end(game);
  // Shikamaru's Shadow Imitation stuns all enemies for 1 turn: on Shukaku it lasts 1 less, so not at all.
  cast(game, shikamaru, 0, engine.options(game, shikamaru, 0)[0]);
  assert.equal(engine.effect(game, shukaku, 'stun'), undefined, 'the stun is 1 turn shorter');
  engine.end(game);
  cast(game, shukaku, 0, sasuke);
  assert.equal(shukaku.shields, 5);
  nextRound(game);
  cast(game, shukaku, 1, sasuke);
  assert.equal(shukaku.shields, 10);
  nextRound(game);
  cast(game, shukaku, 2, engine.options(game, shukaku, 2)[0]);
  assert.equal(shukaku.shields, 15);
  nextRound(game);
  assert.equal(engine.skillFor(game, shukaku, 2).name, 'Grand Sand Mausoleum Seal', 'the bomb still swaps to the seal');
});

test('The Shukaku Sealed kills Shukaku for good and gives the ally 80 defense, then 5 defense and 1 chakra every turn', () => {
  const { game, shukaku, naruto, sakura } = battle();
  assert.deepEqual(engine.options(game, shukaku, 1).map(unit => unit.fighter.id), ['/chars/uzumaki-naruto', '/chars/haruno-sakura']);
  cast(game, shukaku, 1, naruto);
  assert.equal(shukaku.hp, 0);
  assert.equal(shukaku.noRevive, true, 'cannot be revived by other characters');
  assert.equal(naruto.shields, 80);
  assert.equal(sakura.shields, 0);
  assert.deepEqual(names(game, naruto), engine.ready.get('/chars/uzumaki-naruto').skills.slice(0, 4).map(skill => skill.name),
    'the ally keeps their own skills');
  const start = total(game, 0);
  nextRound(game);
  assert.equal(naruto.shields, 85);
  assert.equal(total(game, 0) - start, 3, 'two living characters plus the extra chakra');
  nextRound(game);
  assert.equal(naruto.shields, 90);
});

test('a silenced Shukaku Sealed or Shukaku Unleashed does nothing', () => {
  for (const index of [0, 1]) {
    const { game, shukaku, naruto } = battle();
    shukaku.effects.granite = { until: game.turn + 2, value: true };
    cast(game, shukaku, index, index ? naruto : shukaku);
    assert.equal(shukaku.hp, 100);
    assert.equal(naruto.shields, 0);
    assert.deepEqual(names(game, shukaku), ['The Shukaku Unleashed', 'The Shukaku Sealed']);
  }
});

test('Shukaku wears the Shukaku hat once unleashed, and so does the ally he is sealed inside', () => {
  const fs = require('node:fs');
  const match = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/match.js'), 'utf8');
  const start = match.indexOf('  const kyuubiSealedHats = {');
  const end = match.indexOf(';\n', match.indexOf('  const beastHat = unit =>')) + 1;
  const beastHat = new Function(`${match.slice(start, end)}\nreturn beastHat;`)();
  const file = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/art/rank-hats/shukaku.png'));
  assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20), file[25]], [320, 320, 6]);
  let { game, shukaku, naruto } = battle();
  assert.equal(beastHat(shukaku), undefined, 'the rank hat at first');
  cast(game, shukaku, 0, shukaku);
  assert.equal(beastHat(shukaku), 'art/rank-hats/shukaku.png');
  ({ game, shukaku, naruto } = battle());
  cast(game, shukaku, 1, naruto);
  assert.equal(beastHat(naruto), 'art/rank-hats/shukaku.png');
});
