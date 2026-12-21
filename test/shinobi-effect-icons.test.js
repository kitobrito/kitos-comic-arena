'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const battle = () => engine.create([
  ['/chars/shigure', '/chars/edo-tensei-fuguki-(s)', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
], () => 0);
const status = (game, unit, name) => engine.statuses(game, unit).find(entry => entry.name === name);

test('Umbrella Toss shows on Shigure and all protected allies for the life of the protection', () => {
  const game = battle();
  const [shigure] = game.teams[0];
  assert.ok(engine.cast(game, shigure, 0, shigure, { prepaid: true }));
  for (const unit of game.teams[0]) assert.equal(status(game, unit, 'Umbrella Toss')?.until, 5);
  shigure.hp = 0;
  for (const unit of game.teams[0].slice(1)) assert.equal(status(game, unit, 'Umbrella Toss'), undefined);
});

test('Fuguki’s effects show timed protection and update the permanent Hair Spikes stack count', () => {
  const game = battle();
  const [shigure, fuguki] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  assert.ok(engine.cast(game, fuguki, 1, 'all enemies', { prepaid: true }));
  assert.equal(status(game, shigure, 'Hardened Spikes')?.until, 3);
  assert.equal(status(game, sasuke, 'Hair Spikes')?.until, Infinity);
  assert.deepEqual(status(game, sasuke, 'Hair Spikes')?.lines, ['Hair Spikes stacks: 1.']);
  engine.end(game);
  assert.ok(engine.cast(game, sasuke, 0, shigure, { prepaid: true }));
  assert.equal(status(game, shigure, 'Hardened Spikes'), undefined, 'the broken shield has no icon');
  assert.deepEqual(status(game, sasuke, 'Hair Spikes')?.lines, ['Hair Spikes stacks: 2.']);
  assert.deepEqual(status(game, hinata, 'Hair Spikes')?.lines, ['Hair Spikes stacks: 1.']);
  engine.end(game);
  assert.ok(engine.cast(game, fuguki, 0, hinata, { prepaid: true }));
  assert.equal(status(game, fuguki, 'Hair Needle Senbon')?.until, 3);
  engine.end(game);
  engine.end(game);
  assert.equal(status(game, fuguki, 'Hair Needle Senbon'), undefined);
});

test('Bug Wall shows on allies until their own shield is broken', () => {
  const game = engine.create([
    ['/chars/aburame-shino', '/chars/shigure', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
  ], () => 0);
  const [shino, shigure] = game.teams[0];
  const [sasuke] = game.teams[1];
  assert.ok(engine.cast(game, shino, 2, 'all allies', { prepaid: true }));
  assert.equal(status(game, shigure, 'Bug Wall')?.until, Infinity);
  assert.ok(status(game, shigure, 'Bug Wall')?.onlyLines);
  engine.end(game);
  assert.ok(engine.cast(game, sasuke, 0, shigure, { prepaid: true }));
  assert.equal(status(game, shigure, 'Bug Wall'), undefined);
  assert.equal(status(game, shino, 'Bug Wall')?.until, Infinity);
});

test('ongoing damage shows on its targets and concealed protection remains hidden', () => {
  const game = engine.create([
    ['/chars/edo-tensei-fuguki-(s)', '/chars/preta-path-pein-(s)', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
  ], () => 0);
  const [fuguki, preta] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  assert.ok(engine.cast(game, fuguki, 2, sasuke, { prepaid: true }));
  assert.equal(status(game, hinata, 'Ranged Supression')?.until >= 4, true);
  assert.ok(engine.cast(game, preta, 3, fuguki, { prepaid: true }));
  assert.equal(status(game, fuguki, 'Energy Reversal'), undefined);
});

const withFighter = id => engine.create([
  ['/chars/' + id, '/chars/shigure', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
], () => .75);
const cast = (game, unit, index, target, randomPayment) =>
  assert.ok(engine.cast(game, unit, index, target, { prepaid: true, randomPayment }));
const round = game => { engine.end(game); engine.end(game); };

test('Tayuya and Jinin show the stun only when their combo requirements are met', () => {
  const tayuyaGame = withFighter('tayuya');
  const [tayuya] = tayuyaGame.teams[0];
  const [, enemy] = tayuyaGame.teams[1];
  cast(tayuyaGame, tayuya, 2, 'all enemies');
  round(tayuyaGame);
  cast(tayuyaGame, tayuya, 1, enemy);
  assert.ok(status(tayuyaGame, enemy, 'Doki Ghosts'));
  round(tayuyaGame);
  assert.equal(status(tayuyaGame, enemy, 'Doki Ghosts'), undefined);

  const jininGame = withFighter('edo-tensei-jinin-(s)');
  const [jinin] = jininGame.teams[0];
  const [, target] = jininGame.teams[1];
  target.marks.set(jinin, { jininAxe: 1, jininHammer: 1 });
  cast(jininGame, jinin, 2, target);
  assert.ok(status(jininGame, target, 'Axe & Hammer Smash'));
  round(jininGame);
  assert.equal(status(jininGame, target, 'Axe & Hammer Smash'), undefined);
});

test('Frilled-Neck Lizard shows the cost penalty for the selected chakra color', () => {
  const game = withFighter('goofy-tobi-(s)');
  const [tobi] = game.teams[0];
  const [, target] = game.teams[1];
  cast(game, tobi, 2, target, ['ninjutsu']);
  assert.ok(status(game, target, 'Frilled-Neck Lizard'));
  assert.equal(engine.effect(game, target, 'goofyLizardTax'), 'ninjutsu');
  round(game);
  assert.equal(status(game, target, 'Frilled-Neck Lizard'), undefined);
});

test('Planetary Rasengan shows its two-turn buff after defeating the target', () => {
  const game = withFighter('shinobi-alliance-naruto-(s)');
  const [naruto] = game.teams[0];
  const [, target] = game.teams[1];
  cast(game, naruto, 0, target);
  round(game);
  target.hp = 25;
  cast(game, naruto, 0, target);
  assert.equal(target.hp, 0);
  assert.equal(status(game, naruto, 'Planetary Rasengan').until, 5);
  round(game);
  round(game);
  assert.equal(status(game, naruto, 'Planetary Rasengan'), undefined);
});

test('the concealed part of Raging Fist stays hidden', () => {
  const game = withFighter('chiriku-(s)');
  const [chiriku] = game.teams[0];
  const [, target] = game.teams[1];
  cast(game, chiriku, 0, target);
  assert.ok(status(game, chiriku, 'Face of Rage'));
  assert.equal(status(game, target, 'Raging Fist'), undefined);
});

test('a next-turn bonus has its own icon and expires even if the caster skips the combo', () => {
  const game = withFighter('tsuchi-kin');
  const [kin] = game.teams[0];
  const [, target] = game.teams[1];
  cast(game, kin, 2, target);
  assert.equal(status(game, kin, 'Unnerving Bells'), undefined);
  round(game);
  assert.ok(status(game, kin, 'Unnerving Bells'));
  round(game);
  assert.equal(status(game, kin, 'Unnerving Bells'), undefined);
});
