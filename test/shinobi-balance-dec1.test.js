'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-balance-test-secret';
require('../server');

const engine = () => globalThis.ShinobiCombat;
const team = (...ids) => ids.map(id => '/chars/' + id);
const cast = (game, unit, index, target) =>
  assert.equal(engine().cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);

test('ET Mokuton Madara: Great Forest Fire deals 5 normal damage that cannot be increased', () => {
  const game = engine().create([
    team('et-mokuton-madara-(s)', 'uzumaki-naruto', 'haruno-sakura'),
    team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
  ], () => 0.5);
  const [madara] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  madara.effects.power = { until: game.turn + 9, value: 20 }; // would add damage to a normal hit
  sasuke.effects.poisonFragile = { until: game.turn + 9, value: 10 };
  hinata.modifiers.push({ until: game.turn + 9, reduction: 5 });
  kiba.effects.invulnerable = { until: game.turn + 9, value: true };
  cast(game, madara, 1, 'all enemies');
  assert.equal(sasuke.hp, 95, 'not increased by bonuses');
  assert.equal(hinata.hp, 100, 'reduced by damage reduction like normal damage');
  assert.equal(kiba.hp, 100, 'blocked by invulnerability like normal damage');
  assert.doesNotMatch(globalThis.shinobiRoster.roster.find(f => f.id === '/chars/et-mokuton-madara-(s)')
    .skills.find(s => s.name === 'Great Forest Fire').classes, /Affliction/);
});

test('SW Ohnoki: Skyscraper is cancelled if Ohnoki is stunned before the mark ends', () => {
  const game = engine().create([
    team('shinobi-alliance-ohnoki-(s)', 'uzumaki-naruto', 'haruno-sakura'),
    team('haruno-sakura', 'hyuuga-hinata', 'inuzuka-kiba'),
  ], () => 0.5);
  const [ohnoki] = game.teams[0];
  const [sakura] = game.teams[1];
  cast(game, ohnoki, 3, sakura);
  engine().end(game);
  game.teams[0][0].effects.stun = { until: game.turn + 1, value: ['chakra'] };
  engine().end(game);
  assert.equal(sakura.hp, 100, 'cancelled');
});

test('SW Ohnoki: a stun that does not cover Skyscraper\'s classes does not cancel it', () => {
  const game = engine().create([
    team('shinobi-alliance-ohnoki-(s)', 'uzumaki-naruto', 'haruno-sakura'),
    team('haruno-sakura', 'hyuuga-hinata', 'inuzuka-kiba'),
  ], () => 0.5);
  const [ohnoki] = game.teams[0];
  const [sakura] = game.teams[1];
  cast(game, ohnoki, 3, sakura);
  engine().end(game);
  cast(game, sakura, 0, ohnoki); // KO Punch stuns physical and mental skills only
  engine().end(game);
  assert.equal(sakura.hp, 35);
});

test('SW Ohnoki: invulnerability before the mark ends cancels Skyscraper', () => {
  for (const invulnerable of [false, true]) {
    const game = engine().create([
      team('shinobi-alliance-ohnoki-(s)', 'uzumaki-naruto', 'haruno-sakura'),
      team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [ohnoki] = game.teams[0];
    const [sasuke] = game.teams[1];
    cast(game, ohnoki, 3, sasuke);
    engine().end(game);
    if (invulnerable) cast(game, sasuke, 3, sasuke); // Swift Block
    engine().end(game);
    assert.equal(sasuke.hp, invulnerable ? 100 : 35, invulnerable ? 'blocked' : '65 damage lands');
  }
});

test('SW Darui: Panthers follow-up hits the neighbouring enemies (middle hits top and bottom)', () => {
  for (const [slot, expected] of [[0, [1]], [1, [0, 2]], [2, [1]]]) {
    const game = engine().create([
      team('shinobi-alliance-darui-(s)', 'uzumaki-naruto', 'haruno-sakura'),
      team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [darui] = game.teams[0];
    darui.panthersReady = true;
    const target = game.teams[1][slot];
    cast(game, darui, 3, target);
    engine().end(game);
    engine().end(game);
    const hit = game.teams[1].filter(enemy => enemy !== target && enemy.hp < 100).map(enemy => enemy.slot);
    assert.deepEqual(hit, expected, `target in slot ${slot}`);
  }
});

test('SW Darui: if the middle enemy is gone, the Panthers follow-up strikes the other enemy', () => {
  const game = engine().create([
    team('shinobi-alliance-darui-(s)', 'uzumaki-naruto', 'haruno-sakura'),
    team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
  ], () => 0.5);
  const [darui] = game.teams[0];
  const [top, middle, bottom] = game.teams[1];
  middle.hp = 0;
  darui.panthersReady = true;
  cast(game, darui, 3, top);
  engine().end(game);
  engine().end(game);
  assert.equal(bottom.hp, 85, 'bottom is struck when the middle is gone');
});
