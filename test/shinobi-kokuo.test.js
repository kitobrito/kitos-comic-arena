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
const id = '/chars/kokuo';

function battle() {
  const game = create([
    [id, '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'],
    ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/aburame-shino'],
  ], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[kokuo, naruto, kiba], [sasuke, sakura, shino]] = game.teams;
  return { game, kokuo, naruto, kiba, sasuke, sakura, shino };
}

const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }));
const nextRound = game => { engine.end(game); engine.end(game); };
const enemyTurn = (game, action) => { engine.end(game); action(); engine.end(game); };

test('Kokuo follows Son Goku and has a Jinchuuriki unlock mission', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/son-goku');
  assert.equal(roster[index].skills.length, 6);
  assert.deepEqual(roster[index].skills.slice(2).map(skill => skill.cooldown), ['None', 'None', 'None', '4']);
  assert.equal(engine.ready.has(id), true);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-five-tailed-horse');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters:
    ['/chars/edo-tensei-yugito-(s)', '/chars/edo-tensei-yagura-(s)', '/chars/edo-tensei-fuu-(s)'] }]);
  assert.equal(owned(id), false);
});

test('Breaking Horns deals 30 piercing, stops the target from using harmful skills on Kokuo, and adds ignore helpful when repeated', () => {
  const { game, kokuo, naruto, sasuke, sakura } = battle();
  assert.deepEqual(engine.skillCosts(game, kokuo, 0), ['taijutsu', 'random']);
  cast(game, kokuo, 0, sasuke);
  assert.equal(sasuke.hp, 70);
  engine.end(game);
  assert.ok(!engine.options(game, sasuke, 0).includes(kokuo), 'feared enemy cannot target Kokuo');
  assert.ok(engine.options(game, sasuke, 0).includes(naruto));
  assert.ok(engine.options(game, sakura, 0).includes(kokuo), 'other enemies still can');
  assert.equal(engine.effect(game, sasuke, 'ignoreHelpful'), undefined);
  engine.end(game);
  cast(game, kokuo, 0, sasuke);
  assert.equal(sasuke.hp, 40);
  assert.equal(engine.effect(game, sasuke, 'ignoreHelpful'), true);
  nextRound(game);
  engine.end(game);
  assert.ok(engine.options(game, sasuke, 0).includes(kokuo));
});

test('Steam Headbutt hits one enemy for 20 and all enemies for 10 affliction, with 20% unpierceable reduction', () => {
  const { game, kokuo, naruto, sasuke, sakura, shino } = battle();
  assert.deepEqual(engine.skillCosts(game, kokuo, 1), ['genjutsu', 'random']);
  cast(game, kokuo, 1, sasuke);
  assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [70, 90, 90]);
  assert.ok(engine.effect(game, kokuo, 'kokuoSteam'));
  assert.ok(engine.effect(game, kokuo, 'stunImmune'));
  assert.equal(engine.effect(game, naruto, 'kokuoSteam'), undefined);
  assert.equal(engine.effect(game, naruto, 'stunImmune'), undefined, 'first use: only Kokuo ignores stuns');
  enemyTurn(game, () => {
    cast(game, sakura, 0, kokuo);
    assert.equal(kokuo.hp, 84, '20 damage reduced by 20%');
    assert.deepEqual(engine.effect(game, kokuo, 'stun'), undefined, 'Kokuo ignores the stun');
  });
  cast(game, kokuo, 1, sasuke);
  assert.ok(engine.effect(game, naruto, 'kokuoSteam'), 'used again: the whole team gets the reduction');
  assert.ok(engine.effect(game, naruto, 'stunImmune'), 'used again: the whole team ignores stuns too');
  enemyTurn(game, () => {
    cast(game, sakura, 0, naruto);
    assert.deepEqual(engine.effect(game, naruto, 'stun'), undefined, 'Naruto ignores the stun');
  });
});

test('Steam Headbutt reduction also works against piercing damage', () => {
  const game = create([[id, '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'], [id, '/chars/haruno-sakura', '/chars/aburame-shino']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[kokuo], [rival]] = game.teams;
  cast(game, kokuo, 1, rival);
  engine.end(game);
  cast(game, rival, 0, kokuo);
  assert.equal(kokuo.hp, 76, '30 piercing reduced by 20%');
});

test('Tailed Beast Bomb has a cheaper area follow-up the next turn only', () => {
  const { game, kokuo, sasuke, sakura, shino } = battle();
  assert.deepEqual(engine.skillCosts(game, kokuo, 2), ['bloodline', 'ninjutsu']);
  cast(game, kokuo, 2, sasuke);
  assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [65, 85, 85]);
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, kokuo, 2), ['ninjutsu']);
  cast(game, kokuo, 2, 'all enemies');
  assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [50, 70, 70]);
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, kokuo, 2), ['bloodline', 'ninjutsu']);
});

test('Five Tails gives 10 defense, then each new enemy skill on Kokuo gives 4 defense, 4 affliction to that enemy and 2 to the others, per stack', () => {
  const { game, kokuo, naruto, sasuke, sakura, shino } = battle();
  assert.deepEqual(engine.skillCosts(game, kokuo, 3), ['random']);
  cast(game, kokuo, 3, kokuo);
  assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [100, 100, 100], 'casting it deals no damage');
  assert.equal(kokuo.barriers.at(-1).points, 10);
  assert.equal(engine.effect(game, kokuo, 'kokuoFiveTails'), 1);
  enemyTurn(game, () => {
    const before = kokuo.barriers.length;
    cast(game, sakura, 0, kokuo);
    assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [98, 96, 98], 'the attacker takes 4, the others 2');
    assert.equal(kokuo.barriers.at(-1).points, 4, 'and gives him 4 destructible defense');
    assert.ok(kokuo.barriers.length >= before);
    cast(game, shino, 0, naruto);
    assert.deepEqual([sasuke.hp, sakura.hp], [98, 96], 'an enemy skill on an ally does not trigger it');
  });
  nextRound(game); // KO Punch stunned Kokuo for his turn
  const hp = [sasuke.hp, sakura.hp, shino.hp];
  cast(game, kokuo, 0, sasuke);
  assert.deepEqual([sakura.hp, shino.hp], hp.slice(1), 'his own skills no longer trigger it');
  for (let i = 0; i < 4; i++) nextRound(game);
  cast(game, kokuo, 3, kokuo);
  assert.equal(engine.effect(game, kokuo, 'kokuoFiveTails'), 2);
  const stacked = [sakura.hp, shino.hp];
  enemyTurn(game, () => {
    cast(game, sakura, 0, kokuo);
    assert.deepEqual([sakura.hp, shino.hp], [stacked[0] - 8, stacked[1] - 4], 'two stacks deal 8 to the attacker and 4 to the others');
    assert.equal(kokuo.barriers.at(-1).points, 8, 'and give 8 defense');
  });
});
