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
const id = '/chars/saiken';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/aburame-shino']) {
  const game = create([[id, '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'], enemies], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[saiken, naruto, kiba], [first, second, third]] = game.teams;
  return { game, saiken, naruto, kiba, first, second, third };
}

const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }));
const nextRound = game => { engine.end(game); engine.end(game); };
const enemyTurn = (game, action) => { engine.end(game); action(); engine.end(game); };
const hps = units => units.map(unit => unit.hp);

test('Saiken follows Kokuo and has a Jinchuuriki unlock mission with Utakata (S)', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/kokuo');
  assert.deepEqual(roster[index].skills.slice(2).map(skill => skill.cooldown), ['3', 'None', '3', '5']);
  assert.equal(engine.ready.has(id), true);
  const { game, saiken } = battle();
  assert.deepEqual([0, 1, 2, 3].map(skill => engine.skillCosts(game, saiken, skill)),
    [['ninjutsu', 'random'], ['genjutsu', 'random'], ['bloodline', 'ninjutsu'], ['random', 'random']]);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-six-tailed-slug');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters: ['/chars/utakata-(s)'] }]);
  assert.equal(owned(id), false);
});

test('Slug Goo deals 5 per turn for 3 turns and halves enemy physical and affliction skills', () => {
  const { game, saiken, naruto, kiba, first, second, third } = battle();
  cast(game, saiken, 0, 'all enemies');
  assert.deepEqual(hps([first, second, third]), [95, 95, 95]);
  enemyTurn(game, () => {
    cast(game, second, 0, naruto);
    assert.equal(naruto.hp, 90, 'KO Punch (physical) deals 10 instead of 20');
    cast(game, third, 0, kiba);
    assert.equal(kiba.hp, 90, 'Chakra Leach (affliction) deals 10 instead of 20');
  });
  assert.deepEqual(hps([first, second, third]), [90, 90, 95], 'Shino stole back the 5 health Chakra Leach dealt as damage');
  nextRound(game);
  assert.deepEqual(hps([first, second, third]), [85, 85, 90]);
  nextRound(game);
  assert.deepEqual(hps([first, second, third]), [85, 85, 90], 'over after 3 turns');
  assert.equal(engine.effect(game, first, 'saikenGoo'), undefined);
});

test('Wisdom Wolf Decay hits through invulnerability, deals 5 more in Slug Goo and heals Saiken for half', () => {
  const { game, saiken, first, second, third } = battle();
  cast(game, saiken, 1, 'all enemies');
  assert.deepEqual(hps([first, second, third]), [80, 80, 80]);
  assert.equal(saiken.hp, 100);
  nextRound(game);
  first.effects.invulnerable = { until: game.turn + 1, value: true };
  cast(game, saiken, 1, 'all enemies');
  assert.equal(first.hp, 60, 'ignores invulnerability');
  nextRound(game);
  cast(game, saiken, 0, 'all enemies');
  nextRound(game);
  saiken.hp = 50;
  const before = hps([first, second, third]);
  cast(game, saiken, 1, 'all enemies');
  assert.deepEqual(hps([first, second, third]), before.map(hp => hp - 25), '20 plus 5 from Slug Goo');
  assert.equal(saiken.hp, 88, 'heals half of the 75 dealt');
});

test('Saiken Tailed Beast Bomb deals 25 to the enemy team and permanently adds 3 per stack to affliction-only skills', () => {
  const { game, saiken, naruto, first, second, third } = battle();
  cast(game, saiken, 2, 'all enemies');
  assert.deepEqual(hps([first, second, third]), [75, 75, 75]);
  assert.equal(engine.effect(game, first, 'saikenBomb'), 1);
  nextRound(game);
  cast(game, saiken, 1, 'all enemies');
  assert.deepEqual(hps([first, second, third]), [52, 52, 52], 'Wisdom Wolf Decay deals 23');
  enemyTurn(game, () => cast(game, third, 0, naruto));
  assert.equal(naruto.hp, 80, 'it does not change damage enemies deal');
  for (let round = 0; round < 3; round++) nextRound(game);
  cast(game, saiken, 2, 'all enemies');
  assert.equal(engine.effect(game, first, 'saikenBomb'), 2);
  assert.deepEqual(first.effects.saikenBomb.lines, ['Takes 6 additional damage from affliction-only skills.']);
  nextRound(game);
  const before = first.hp;
  cast(game, saiken, 1, 'all enemies');
  assert.equal(first.hp, before - 26, 'two stacks add 6');
});

test('Saiken Six Tails heals 25% of missing health each turn with 10 unpierceable reduction, and a stun ends it', () => {
  const { game, saiken, first, second } = battle(['/chars/son-goku', '/chars/haruno-sakura', '/chars/aburame-shino']);
  saiken.hp = 40;
  cast(game, saiken, 3, saiken);
  assert.equal(saiken.hp, 55, 'heals 15 of the 60 missing');
  enemyTurn(game, () => {
    cast(game, second, 0, saiken);
    assert.equal(saiken.hp, 45, 'KO Punch 20 reduced by 10');
    assert.deepEqual(engine.effect(game, saiken, 'stun'), ['physical', 'mental']);
  });
  assert.equal(saiken.hp, 59, 'a physical stun does not end it; heals 14 of the 55 missing');
  assert.ok(engine.effect(game, saiken, 'saikenSixTails'));
  enemyTurn(game, () => {
    cast(game, first, 2, saiken);
    assert.equal(saiken.hp, 49, 'Son Goku Tailed Beast Bomb 20 reduced by 10');
  });
  assert.equal(saiken.hp, 49, 'the non-affliction stun ended it');
  assert.equal(engine.effect(game, saiken, 'saikenSixTails'), undefined);
});

test('Saiken Six Tails reduction also works against piercing damage', () => {
  const game = create([[id, '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'], ['/chars/kokuo', '/chars/haruno-sakura', '/chars/aburame-shino']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[saiken], [kokuo]] = game.teams;
  cast(game, saiken, 3, saiken);
  engine.end(game);
  cast(game, kokuo, 0, saiken);
  assert.equal(saiken.hp, 80, 'Breaking Horns 30 piercing reduced by 10');
});
