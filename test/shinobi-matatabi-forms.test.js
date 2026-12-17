'use strict';

// Matatabi starts with only The Matatabi Sealed and The Matatabi Unleashed, like Kurama and Shukaku.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
require('../.shinobi-arena/effect-tips.js');
const engine = globalThis.ShinobiCombat;

function battle() {
  const game = engine.create([['/chars/matatabi', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[matatabi, naruto, sakura], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, matatabi, naruto, sakura, sasuke, shikamaru, kiba };
}
const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }), `${unit.fighter.name} ${skill}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const names = (game, unit) => Array.from({ length: engine.slotCount(game, unit) }, (_, index) => engine.skillFor(game, unit, index).name);
const total = (game, side) => Object.values(game.chakra[side]).reduce((sum, count) => sum + count, 0);
const match = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/match.js'), 'utf8');
const beastHat = new Function(`${match.slice(match.indexOf('  const kyuubiSealedHats = {'),
  match.indexOf(';\n', match.indexOf('  const beastHat = unit =>')) + 1)}\nreturn beastHat;`)();

test('Matatabi starts with only The Matatabi Unleashed (free) and The Matatabi Sealed (1 random)', () => {
  const { game, matatabi } = battle();
  assert.deepEqual(names(game, matatabi), ['The Matatabi Unleashed', 'The Matatabi Sealed']);
  assert.deepEqual(engine.skillCosts(game, matatabi, 0), []);
  assert.deepEqual(engine.skillCosts(game, matatabi, 1), ['random']);
  const tips = globalThis.shinobiEffectTips['/chars/matatabi'];
  assert.ok(tips['The Matatabi Sealed'].ally);
  assert.ok(tips['The Matatabi Unleashed'].self);
});

test('The Matatabi Unleashed swaps in her skills, gives 15 unpierceable reduction and shortens stuns', () => {
  const { game, matatabi, sasuke, shikamaru } = battle();
  cast(game, matatabi, 0, matatabi);
  assert.deepEqual(names(game, matatabi), ['Matatabi Fire', 'Matatabi Claw', 'Matatabi Tailed Beast Bomb', 'The Matatabi Unleashed']);
  assert.equal(globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/matatabi').skills
    .some(skill => skill.name === 'Matatabi Two Tails'), false, 'Matatabi Two Tails is gone');
  assert.equal(beastHat(matatabi), 'art/rank-hats/matatabi.png');
  engine.end(game);
  cast(game, shikamaru, 0, engine.options(game, shikamaru, 0)[0]);
  assert.equal(engine.effect(game, matatabi, 'stun'), undefined, 'the stun is 1 turn shorter');
  engine.end(game);
  engine.end(game);
  // Chidori is piercing: the reduction still applies.
  const before = matatabi.hp;
  cast(game, sasuke, 0, matatabi);
  assert.equal(before - matatabi.hp, 30 - 15);
});

test('The Matatabi Sealed kills Matatabi for good; the ally gets 50 defense, 15 unpierceable reduction and 1 chakra a turn', () => {
  const { game, matatabi, naruto, sakura, sasuke } = battle();
  assert.equal(beastHat(naruto), undefined);
  cast(game, matatabi, 1, naruto);
  assert.equal(matatabi.hp, 0);
  assert.equal(matatabi.noRevive, true);
  assert.equal(naruto.shields, 50);
  assert.equal(sakura.shields, 0);
  assert.equal(beastHat(naruto), 'art/rank-hats/matatabi.png');
  assert.equal(beastHat(sakura), undefined);
  const start = total(game, 0);
  nextRound(game);
  assert.equal(total(game, 0) - start, 3, 'two living characters plus the extra chakra');
  engine.end(game);
  naruto.shields = 0;
  cast(game, sasuke, 0, naruto);
  assert.equal(naruto.hp, 100 - (30 - 15), 'Lion Combo loses 15');
});

test('a silenced Matatabi Sealed or Matatabi Unleashed does nothing', () => {
  for (const index of [0, 1]) {
    const { game, matatabi, naruto } = battle();
    matatabi.effects.granite = { until: game.turn + 2, value: true };
    cast(game, matatabi, index, index ? naruto : matatabi);
    assert.equal(matatabi.hp, 100);
    assert.equal(naruto.shields, 0);
    assert.deepEqual(names(game, matatabi), ['The Matatabi Unleashed', 'The Matatabi Sealed']);
  }
});

test('the Matatabi hat is a 320 by 320 picture with see-through parts', () => {
  const file = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/art/rank-hats/matatabi.png'));
  assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20), file[25]], [320, 320, 6]);
});
