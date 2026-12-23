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
const protocol = globalThis.ShinobiMatchProtocol;
const id = '/chars/isobu';

function battle() {
  const game = create([
    [id, '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'],
    ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/aburame-shino'],
  ], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[isobu, naruto], [sasuke, sakura, shino]] = game.teams;
  return { game, isobu, naruto, sasuke, sakura, shino };
}

const nextRound = game => { engine.end(game); engine.end(game); };

test('Isobu joins after Matatabi and unlocks by completing a Jinchuuriki mission', () => {
  const { roster } = globalThis.shinobiRoster;
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/matatabi');
  assert.ok(engine.ready.has(id));
  assert.deepEqual(roster[index].skills.slice(2).map(skill => Number(skill.cooldown)), [2, 2, 3, 2]);
  const mission = missions.find(entry => entry.id === '/mission/the-three-tailed-turtle');
  assert.deepEqual(mission.unlocks, [id]);
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters: ['/chars/karatachi-yagura'] }]);
  assert.equal(owned(id), false);
});

test('Great Water Mass Bullet requires two different enemies and preserves their order through turn submission', () => {
  const { game, isobu, naruto, sasuke, sakura, shino } = battle();
  assert.equal(engine.options(game, isobu, 1).length, 6);
  const action = targets => ({ slot: 0, skill: 1, target: protocol.encodeTarget(targets) });
  assert.equal(protocol.plan(game, [action(sasuke)], []), null);
  assert.equal(protocol.plan(game, [action([sasuke, sasuke])], []), null);
  assert.equal(protocol.plan(game, [action([sakura, naruto])], []), null);
  assert.ok(protocol.plan(game, [action([sakura, sasuke])], []));
  assert.ok(protocol.apply(game, { type: 'turn', moves: [action([sakura, sasuke])], exchanges: [], random: { taijutsu: 1 } }));
  assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [80, 80, 100]);
  assert.equal(engine.effect(game, sakura, 'harmStun'), true);
  assert.equal(engine.effect(game, sakura, 'supportStun'), undefined);
  assert.equal(engine.effect(game, sasuke, 'supportStun'), true);
  assert.equal(engine.effect(game, sasuke, 'harmStun'), undefined);
  assert.equal(engine.options(game, sakura, 0).length, 0);
  assert.ok(engine.options(game, sakura, 1).includes(sakura));
  assert.ok(engine.options(game, sasuke, 0).includes(isobu));
  assert.equal(engine.options(game, sasuke, 3).length, 0);
});

test('A counter against the first target does not change the second target’s stun', () => {
  const { game, isobu, sasuke, sakura, shino } = battle();
  sasuke.traps.push({ owner: sasuke, until: game.turn + 1, counter: true, run: () => true });
  assert.ok(engine.cast(game, isobu, 1, [sasuke, sakura]));
  assert.deepEqual([sasuke.hp, sakura.hp, shino.hp], [100, 80, 100]);
  assert.equal(engine.effect(game, sakura, 'supportStun'), true);
  assert.equal(engine.effect(game, sakura, 'harmStun'), undefined);
});

test('Water Mass Bullet is unavailable with only one living enemy or a forced single target', () => {
  const { game, isobu, sasuke, sakura, shino } = battle();
  isobu.effects.monsterTaunt = { value: sasuke, until: game.turn };
  assert.deepEqual(engine.options(game, isobu, 1), []);
  delete isobu.effects.monsterTaunt;
  shino.hp = 0;
  assert.deepEqual(engine.options(game, isobu, 1), [[sasuke, sakura], [sakura, sasuke]]);
  sakura.hp = 0;
  assert.deepEqual(engine.options(game, isobu, 1), []);
});

test('Razor Shell reduces normal damage, retaliates, and combos with Water Mass Bullet in both directions', () => {
  let { game, isobu, sasuke, sakura, shino } = battle();
  assert.ok(engine.cast(game, isobu, 0, sasuke));
  assert.equal(sasuke.hp, 80);
  engine.end(game);
  assert.ok(engine.cast(game, sasuke, 0, isobu));
  assert.equal(isobu.hp, 90);
  assert.equal(sasuke.hp, 60);
  engine.end(game);
  assert.equal(sasuke.hp, 40);
  assert.deepEqual(engine.skillCosts(game, isobu, 1), ['ninjutsu']);
  assert.ok(engine.cast(game, isobu, 1, [sakura, shino]));
  nextRound(game);
  assert.equal(engine.effect(game, isobu, 'isobuRazorShell'), undefined);
  assert.deepEqual(engine.skillCosts(game, isobu, 1), ['ninjutsu', 'random']);

  ({ game, isobu, sasuke, sakura, shino } = battle());
  assert.ok(engine.cast(game, isobu, 1, [sakura, shino]));
  nextRound(game);
  assert.ok(engine.cast(game, isobu, 0, sasuke));
  assert.equal(sasuke.hp, 80);
  nextRound(game);
  assert.equal(sasuke.hp, 60);
  nextRound(game);
  assert.equal(sasuke.hp, 40);
  nextRound(game);
  assert.equal(engine.effect(game, isobu, 'isobuRazorShell'), undefined);
});

test('Tailed Beast Bomb builds defense twice and uses its remaining defense for the marked enemy', () => {
  const { game, isobu, sasuke } = battle();
  isobu.shields = 10;
  assert.ok(engine.cast(game, isobu, 2, sasuke));
  assert.equal(isobu.barriers[0].points, 20);
  engine.end(game);
  assert.ok(engine.cast(game, sasuke, 0, isobu));
  assert.equal(isobu.hp, 100);
  assert.equal(isobu.barriers[0].points, 0);
  engine.end(game);
  assert.equal(isobu.barriers[0].points, 20);
  assert.equal(sasuke.hp, 100);
  nextRound(game);
  assert.equal(sasuke.hp, 80);
  assert.ok(isobu.barriers[0].until < game.turn);
});

test('Three Tailed Defense forces harmful skills onto Isobu, then heals remaining defense and has cooldown 2', () => {
  const { game, isobu, naruto, sasuke, sakura } = battle();
  isobu.hp = 50;
  assert.ok(engine.cast(game, isobu, 3, isobu));
  engine.end(game);
  assert.deepEqual(engine.options(game, sasuke, 0), [isobu]);
  assert.equal(engine.cast(game, sasuke, 0, naruto), false);
  assert.ok(engine.options(game, sakura, 1).includes(sasuke));
  assert.ok(engine.cast(game, sakura, 0, isobu));
  const remaining = isobu.barriers[0].points;
  assert.ok(remaining > 0 && remaining < 25);
  assert.equal(isobu.hp, 50);
  engine.end(game);
  assert.equal(isobu.hp, 50 + remaining);
  assert.equal(engine.cooldownRemaining(game, isobu, 3), 2);
  assert.equal(engine.effect(game, sasuke, 'monsterTaunt'), undefined);
});
