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
