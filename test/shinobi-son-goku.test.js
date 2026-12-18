'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
// These tests cover the beasts' own skills, so every tailed beast starts the match with them (as after The X Unleashed, without
// its shorter stuns and lasting perk, which shinobi-beast-forms.test.js covers).
const create = (...args) => {
  const game = engine.create(...args);
  for (const unit of game.teams.flat()) {
    if (/^\/chars\/(isobu|son-goku|kokuo|saiken|chomei|gyuki)$/.test(unit.fighter.id)) unit.beastFormUnleashed = true;
  }
  return game;
};
const id = '/chars/son-goku';

function battle() {
  const game = create([
    [id, '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'],
    ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/aburame-shino'],
  ], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[goku, naruto], [sasuke, sakura, shino]] = game.teams;
  return { game, goku, naruto, sasuke, sakura, shino };
}

const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }));
const nextRound = game => { engine.end(game); engine.end(game); };

test('Son Goku follows Isobu and has a Jinchuuriki unlock mission', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/isobu');
  assert.equal(engine.ready.has(id), true);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-four-tailed-monkey');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters: ['/chars/edo-tensei-roshi-(s)'] }]);
  assert.equal(owned(id), false);
});

test('Green Monkey Flame applies one mark, refreshes it, and subsequent damage adds a two-turn burn', () => {
  const { game, goku, sasuke } = battle();
  cast(game, goku, 0, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.equal(sasuke.marks.get(goku).sonGokuFlameMark, 3);
  nextRound(game);
  cast(game, goku, 0, sasuke);
  assert.equal(sasuke.hp, 55);
  assert.equal(sasuke.marks.get(goku).sonGokuFlameMark, 5);
  nextRound(game);
  assert.equal(sasuke.hp, 50);
  nextRound(game);
  assert.equal(sasuke.hp, 50, 'burn ticks do not recursively start new burns');
});

test('Monkey Bite and Flower-Fruit Mountain share their cooldown and alternate', () => {
  const { game, goku, sasuke } = battle();
  assert.deepEqual(engine.skillCosts(game, goku, 1), ['bloodline', 'random']);
  cast(game, goku, 1, sasuke);
  assert.equal(sasuke.hp, 75);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['physical', 'affliction']);
  assert.equal(engine.skillName(goku, 1, game), 'Flower-Fruit Mountain');
  assert.deepEqual(engine.skillCosts(game, goku, 1), ['bloodline']);
  assert.deepEqual(engine.options(game, goku, 1), []);
  nextRound(game);
  assert.deepEqual(engine.options(game, goku, 1), []);
  nextRound(game);
  nextRound(game);
  cast(game, goku, 1, sasuke);
  assert.equal(sasuke.hp, 65);
  assert.equal(engine.skillName(goku, 1, game), 'Monkey Bite');
  nextRound(game);
  assert.equal(sasuke.hp, 40, 'skipping a turn adds 15 affliction to the 10 tick');
  engine.end(game);
  cast(game, sasuke, 3, sasuke);
  engine.end(game);
  assert.equal(sasuke.hp, 40, 'using a helpful skill avoids the idle penalty');
});

test('Four Tails applies two-turn affliction, can trigger Flame and only adds one Flame stack per turn', () => {
  const { game, goku, naruto, sasuke } = battle();
  cast(game, goku, 3, naruto);
  nextRound(game);
  cast(game, goku, 0, sasuke);
  cast(game, naruto, 0, sasuke);
  assert.equal(sasuke.hp, 50);
  nextRound(game);
  assert.equal(sasuke.hp, 35, 'both burns tick, and the Four Tails tick adds one new Flame stack');
  nextRound(game);
  assert.equal(sasuke.hp, 30);
});

test('Four Tails stacks permanently on one ally and helpful casts do not apply its burn', () => {
  const { game, goku, naruto, sasuke } = battle();
  cast(game, goku, 3, naruto);
  for (let i = 0; i < 5; i++) nextRound(game);
  cast(game, goku, 3, naruto);
  assert.equal(engine.effect(game, naruto, 'sonGokuFourTails').stacks, 2);
  cast(game, naruto, 2, naruto);
  assert.equal(sasuke.hp, 100);
  nextRound(game);
  cast(game, naruto, 0, sasuke);
  assert.equal(sasuke.hp, 60, '30 from Combo with clones, plus 10 affliction from the two stacks');
  nextRound(game);
  assert.equal(sasuke.hp, 50);
});

test('Tailed Beast Bomb deals 20 damage and stuns non-affliction skills for two turns', () => {
  const { game, goku, shino } = battle();
  assert.deepEqual(engine.skillCosts(game, goku, 2), ['bloodline', 'ninjutsu']);
  cast(game, goku, 2, shino);
  assert.equal(shino.hp, 80);
  assert.deepEqual(engine.effect(game, shino, 'stun'), ['non-affliction']);
  nextRound(game);
  assert.deepEqual(engine.effect(game, shino, 'stun'), ['non-affliction']);
  nextRound(game);
  assert.equal(engine.effect(game, shino, 'stun'), undefined);
});
