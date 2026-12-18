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
const id = '/chars/chomei';

// Enemies: Sasuke (Lion Combo physical), Shino (Chakra Leach affliction ranged), Kiba (Garouga physical).
function battle(enemies = ['/chars/uchiha-sasuke', '/chars/aburame-shino', '/chars/inuzuka-kiba']) {
  const game = create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[chomei, naruto, sakura], [sasuke, shino, kiba]] = game.teams;
  return { game, chomei, naruto, sakura, sasuke, shino, kiba };
}

const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }));
const nextRound = game => { engine.end(game); engine.end(game); };
const enemyTurn = (game, action) => { engine.end(game); action(); engine.end(game); };
const hps = units => units.map(unit => unit.hp);
const chakraTotal = (game, side) => Object.values(game.chakra[side]).reduce((sum, n) => sum + n, 0);

test('Chomei follows Saiken near the end of the roster and has a Jinchuuriki mission with Edo Tensei Fuu (S)', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/saiken');
  assert.equal(roster[index + 1].id, '/chars/gyuki');
  assert.deepEqual(roster[index].skills.slice(2).map(skill => skill.cooldown), ['1', '4', '2', 'None']);
  assert.equal(engine.ready.has(id), true);
  const { game, chomei } = battle();
  assert.deepEqual([0, 1, 2, 3].map(skill => engine.skillCosts(game, chomei, skill)),
    [['genjutsu'], ['taijutsu', 'genjutsu'], ['bloodline', 'ninjutsu'], ['random', 'random']]);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-seven-tailed-beetle');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters: ['/chars/edo-tensei-fuu-(s)'] }]);
  assert.equal(owned(id), false);
});

test('Spear Attack Shining Horn deals 25, makes the target ignore helpful effects and paralyzes their cooldowns', () => {
  const { game, chomei, sasuke } = battle();
  cast(game, chomei, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  assert.ok(engine.effect(game, sasuke, 'ignoreHelpful'));
  assert.ok(engine.effect(game, sasuke, 'cooldownFreeze'));
  const plain = battle();
  engine.end(game);
  engine.end(plain.game);
  cast(game, sasuke, 2, chomei);
  cast(plain.game, plain.sasuke, 2, plain.chomei);
  engine.end(game);
  engine.end(plain.game);
  assert.equal(engine.cooldownRemaining(game, sasuke, 2), engine.cooldownRemaining(plain.game, plain.sasuke, 2) + 1,
    'Sharingan\'s cooldown was paralyzed for the turn');
  assert.equal(engine.effect(game, sasuke, 'ignoreHelpful'), undefined, 'lasts 1 turn');
});

test('Cocoon stuns Chomei, heals 25 and gains chakra each turn, and ignores physical, affliction and mental skills', () => {
  const { game, chomei, sasuke, shino } = battle();
  chomei.hp = 40;
  const before = chakraTotal(game, 0);
  cast(game, chomei, 1, chomei);
  assert.equal(chomei.hp, 65);
  assert.equal(chakraTotal(game, 0), before + 1);
  let afterEnemies;
  enemyTurn(game, () => {
    // Invulnerable to them: Lion Combo (physical) and Chakra Leach (affliction) can't be used on him at all.
    for (const [enemy, skill] of [[sasuke, 0], [shino, 0]]) {
      assert.equal(engine.options(game, enemy, skill, { ignoreCost: true }).includes(chomei), false);
      assert.equal(engine.cast(game, enemy, skill, chomei, { prepaid: true }), false);
    }
    assert.equal(chomei.hp, 65, 'Lion Combo and Chakra Leach are ignored');
    afterEnemies = chakraTotal(game, 0);
  });
  assert.equal(chomei.hp, 90, 'second heal');
  assert.equal(chakraTotal(game, 0), afterEnemies + 3 + 1, 'second random chakra on top of the usual 3');
  assert.deepEqual(engine.options(game, chomei, 0), [], 'fully stunned');
  nextRound(game);
  assert.equal(engine.effect(game, chomei, 'chomeiCocoon'), undefined, 'over after 2 turns');
  assert.ok(engine.options(game, chomei, 0).length, 'no longer stunned');
});

test('A new enemy chakra skill ends Cocoon and its stun', () => {
  const { game, chomei } = battle(['/chars/young-kakashi', '/chars/aburame-shino', '/chars/inuzuka-kiba']);
  const [kakashi] = game.teams[1];
  chomei.hp = 40;
  cast(game, chomei, 1, chomei);
  enemyTurn(game, () => {
    cast(game, kakashi, 1, chomei);
    assert.equal(chomei.hp, 40, 'Amateur Raikiri (chakra) lands for 25');
    assert.equal(engine.effect(game, chomei, 'chomeiCocoon'), undefined);
  });
  assert.equal(chomei.hp, 40, 'no more healing');
  assert.ok(engine.options(game, chomei, 0).length, 'stun ended with the Cocoon');
});

test('Chomei Tailed Beast Bomb deals 20 piercing to all enemies and stacks 1 turn of cooldown on them', () => {
  const { game, chomei, sasuke, shino, kiba } = battle();
  const plain = battle();
  cast(game, chomei, 2, 'all enemies');
  assert.deepEqual(hps([sasuke, shino, kiba]), [80, 80, 80]);
  assert.equal(engine.effect(game, sasuke, 'chomeiBomb'), 1);
  nextRound(game);
  nextRound(game);
  nextRound(game);
  cast(game, chomei, 2, 'all enemies');
  assert.equal(engine.effect(game, sasuke, 'chomeiBomb'), 2);
  engine.end(plain.game);
  engine.end(plain.game);
  engine.end(game);
  engine.end(plain.game);
  cast(game, shino, 1, chomei);
  cast(plain.game, plain.shino, 1, plain.chomei);
  assert.equal(engine.cooldownRemaining(game, shino, 1),
    engine.cooldownRemaining(plain.game, plain.shino, 1) + 2, 'Female Bug has 2 more turns of cooldown');
});

test('Chomei Seven Tails guards against enemy ranged skills, strikes the lowest health enemy and repeats every 2 turns', () => {
  const { game, chomei, naruto, sasuke, shino, kiba } = battle();
  shino.hp = 50;
  cast(game, chomei, 3, chomei);
  assert.equal(shino.hp, 25, 'Spear on the lowest health enemy');
  assert.ok(engine.effect(game, shino, 'ignoreHelpful'));
  enemyTurn(game, () => {
    assert.equal(engine.cast(game, shino, 0, chomei, { prepaid: true }), false, "Chakra Leach (ranged) can't be used on him");
    assert.equal(chomei.hp, 100, 'Chakra Leach (ranged) is ignored');
    cast(game, sasuke, 0, chomei);
    assert.equal(chomei.hp, 70, 'Lion Combo (melee) still lands');
    cast(game, kiba, 0, naruto);
  });
  assert.deepEqual(engine.options(game, chomei, 3), [], 'cannot be used while active');
  assert.equal(shino.hp, 25, 'no repeat on the next turn');
  assert.equal(engine.effect(game, chomei, 'chomeiRangedGuard'), undefined);
  assert.equal(engine.skillName(chomei, 2, game), 'Chomei Tailed Beast Bomb');
  nextRound(game);
  assert.equal(shino.hp, 0, 'repeats 2 turns later');
  assert.ok(engine.effect(game, chomei, 'chomeiRangedGuard'));
  // While invulnerable from Seven Tails, the Bomb hits one enemy for 40 and adds 2 turns of cooldown.
  cast(game, chomei, 2, kiba);
  assert.deepEqual(hps([sasuke, kiba]), [100, 60]);
  assert.equal(engine.effect(game, kiba, 'chomeiBomb'), 2);
  nextRound(game);
  nextRound(game);
  assert.equal(kiba.hp, 35, 'and again 2 turns after that, on the lowest health enemy');
});

test('Chomei Seven Tails ends when an enemy stuns Chomei but not from his own Cocoon', () => {
  const { game, chomei } = battle();
  cast(game, chomei, 3, chomei);
  nextRound(game);
  cast(game, chomei, 1, chomei);
  nextRound(game);
  assert.ok(engine.effect(game, chomei, 'chomeiSevenTails'), 'Cocoon does not end it');
  nextRound(game);
  engine.end(game);
  chomei.effects.stun = { until: game.turn + 1, value: ['physical'] };
  engine.end(game);
  assert.equal(engine.effect(game, chomei, 'chomeiSevenTails'), undefined);
  nextRound(game);
  assert.ok(engine.options(game, chomei, 3).length, 'can be used again');
});
