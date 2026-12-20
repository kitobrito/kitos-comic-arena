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
const id = '/chars/gyuki';

// Enemies: Sasuke, Shikamaru (Shadow Imitation stuns all enemies) and Kiba (Garouga deals 30 physical damage).
function battle(enemies = ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']) {
  const game = create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[gyuki, naruto, sakura], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, gyuki, naruto, sakura, sasuke, shikamaru, kiba };
}

const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }));
const nextRound = game => { engine.end(game); engine.end(game); };
const enemyTurn = (game, action) => { engine.end(game); action(); engine.end(game); };
const give = (game, unit, key, value = true) => { unit.effects[key] = { until: game.turn + 3, value }; };
const targets = (game, unit, skill) => engine.options(game, unit, skill).filter(target => typeof target === 'object');

test('Gyuki follows Chomei and comes before Kurama at the end of the roster and has a Jinchuuriki mission with any version of Killer Bee', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/chomei');
  assert.equal(roster[index + 1].id, '/chars/kurama');
  // Gedo Mazo, Juubi - Ten-Tails and the Ten-Tails Fission follow Kurama (December 20).
  assert.equal(roster.at(-4).id, '/chars/kurama');
  assert.equal(index, roster.length - 5);
  assert.deepEqual(roster[index].skills.slice(2).map(skill => skill.name),
    ['Black Chakra Mass', 'Tailed Beast Lariat', 'Gyuki Tailed Beast Bomb', 'Gyuki Eight Tails']);
  assert.deepEqual(roster[index].skills.slice(2).map(skill => skill.cooldown), ['2', 'None', '1', '4']);
  assert.match(roster[index].skills[5].description, /^Gyuki gains 10 unpierceable damage reduction/);
  assert.equal(engine.ready.has(id), true);
  const { game, gyuki } = battle();
  assert.deepEqual([0, 1, 2, 3].map(skill => engine.skillCosts(game, gyuki, skill)),
    [['random'], ['taijutsu', 'random'], ['bloodline', 'ninjutsu'], ['random']]);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-eight-tailed-ox');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6,
    fighters: ['/chars/killer-bee-(s)', '/chars/hachibi-bee-(s)', '/chars/shinobi-alliance-bee-(s)'] }]);
  assert.equal(owned(id), false);
});

test('Gyuki Tailed Beast Bomb deals 35 affliction and silences the target\'s harmful skills for 2 turns', () => {
  const { game, gyuki, naruto, shikamaru } = battle();
  cast(game, gyuki, 2, shikamaru);
  assert.equal(shikamaru.hp, 65);
  assert.ok(engine.effect(game, shikamaru, 'gyukiSilence'));
  enemyTurn(game, () => cast(game, shikamaru, 2, 'all enemies'));
  assert.ok(engine.options(game, gyuki, 0).length, 'Shadow Imitation did no damage and its stun did not happen');
  assert.ok(engine.options(game, naruto, 0).length);
  const plain = battle();
  enemyTurn(plain.game, () => cast(plain.game, plain.shikamaru, 2, 'all enemies'));
  assert.deepEqual(engine.options(plain.game, plain.gyuki, 0), [], 'without the Bomb, Shadow Imitation stuns');
  nextRound(game);
  assert.equal(engine.effect(game, shikamaru, 'gyukiSilence'), undefined, 'over after 2 turns');
});

test('Gyuki Tailed Beast Bomb cannot be reflected', () => {
  const { game, gyuki, sasuke } = battle();
  give(game, sasuke, 'reflectAll');
  cast(game, gyuki, 2, sasuke);
  assert.equal(sasuke.hp, 65);
  assert.equal(gyuki.hp, 100);
  nextRound(game);
  cast(game, gyuki, 1, sasuke);
  assert.deepEqual([sasuke.hp, gyuki.hp], [65, 65], 'Lariat can be reflected, so the reflect was real');
});

test('Tailed Beast Lariat only targets silenced enemies, deals 35 and executes at 10 health or below', () => {
  const { game, gyuki, sasuke, kiba } = battle();
  assert.deepEqual(targets(game, gyuki, 1), [], 'nobody is silenced yet');
  give(game, kiba, 'windShear');
  assert.deepEqual(targets(game, gyuki, 1), [kiba], 'another silence counts too');
  cast(game, gyuki, 2, sasuke);
  nextRound(game);
  assert.deepEqual(new Set(targets(game, gyuki, 1)), new Set([sasuke, kiba]));
  sasuke.hp = 45;
  cast(game, gyuki, 1, sasuke);
  assert.equal(sasuke.hp, 0, '45 - 35 = 10, so Sasuke is executed');
  const second = battle();
  second.kiba.hp = 80;
  give(second.game, second.kiba, 'gyukiSilence');
  cast(second.game, second.gyuki, 1, second.kiba);
  assert.equal(second.kiba.hp, 45, 'above 10 health, no execute');
});

test('Black Chakra Mass makes Gyuki Tailed Beast Bomb free and leaves no cooldown on Gyuki\'s next turn', () => {
  const { game, gyuki, sasuke } = battle();
  cast(game, gyuki, 0, gyuki);
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, gyuki, 2), []);
  for (const type of engine.chakraTypes) game.chakra[0][type] = 0;
  assert.ok(engine.cast(game, gyuki, 2, sasuke), 'cast with no chakra at all');
  assert.equal(sasuke.hp, 65);
  assert.ok(engine.effect(game, sasuke, 'gyukiSilence'));
  assert.equal(engine.effect(game, gyuki, 'gyukiBlackMass'), undefined, 'used up');
  assert.equal(engine.cooldownRemaining(game, gyuki, 2), 0, 'no cooldown');
  assert.deepEqual(engine.skillCosts(game, gyuki, 2), ['bloodline', 'ninjutsu'], 'normal cost again');
  const late = battle();
  cast(late.game, late.gyuki, 0, late.gyuki);
  nextRound(late.game);
  nextRound(late.game);
  assert.deepEqual(engine.skillCosts(late.game, late.gyuki, 2), ['bloodline', 'ninjutsu'], 'unused, it ends after 1 turn');
});

test('Gyuki Eight Tails gives 10 unpierceable reduction and 10 healing per turn for 3 turns, and frees Lariat', () => {
  const { game, gyuki, sasuke, kiba } = battle();
  gyuki.hp = 50;
  cast(game, gyuki, 3, gyuki);
  assert.equal(gyuki.hp, 60);
  enemyTurn(game, () => {
    cast(game, kiba, 0, gyuki);
    assert.equal(gyuki.hp, 40, 'Garouga deals 30 - 10');
  });
  assert.equal(gyuki.hp, 50);
  assert.deepEqual(new Set(targets(game, gyuki, 1)), new Set(game.teams[1]), 'Lariat can hit anyone');
  cast(game, gyuki, 1, sasuke);
  assert.equal(sasuke.hp, 65);
  nextRound(game);
  assert.equal(gyuki.hp, 60, 'third heal');
  nextRound(game);
  assert.equal(gyuki.hp, 60, 'no fourth heal');
  assert.equal(engine.effect(game, gyuki, 'hardGuard'), undefined);
  assert.deepEqual(targets(game, gyuki, 1), [], 'Lariat needs a silenced enemy again');
});
