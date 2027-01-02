'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');

const app = fs.readFileSync(path.join(__dirname, '../prototypes/final-fantasy-arena/app.js'), 'utf8');
const startTurnCode = app.slice(app.indexOf('  async function startTurn()'), app.indexOf('  async function botTurn()'));
const resyncCode = app.slice(app.indexOf('  async function resync(view)'), app.indexOf('  // After a Ranked battle:'));

test('resyncing the same turn does not replay the Aether animation or grant more Aether', async () => {
  const teams = [roster.slice(0, 3), roster.slice(3, 6)].map(team => team.map(fighter => fighter.id));
  const view = { id: 'match-1', teams, seed: 17, firstSide: 0, actions: [], turnEndsIn: 60000 };
  const battle = {
    mode: 'quick', side: 0, lastAetherAnimationTurn: -1,
    game: E.replay({ ...view, roster }),
    online: { id: view.id, roster, endsAt: Date.now() + view.turnEndsIn },
  };
  const animations = [];
  const sounds = [];
  let timerStarts = 0;
  const noop = () => {};
  const { startTurn, resync } = vm.runInNewContext(`${startTurnCode}\n${resyncCode}\n({ startTurn, resync });`, {
    battle, E, isOnline: () => true, untimedPractice: () => battle.mode === 'practice',
    turnDeadline: view => view.turnEndsIn == null ? null : Date.now() + view.turnEndsIn, TURN_SECONDS: 60,
    renderBattle: noop, defaultInfo: noop, stopTimer: noop, closeConfirm: noop,
    Scene: { reset: noop }, watchMyTurn: noop, sfx: name => sounds.push(name),
    startTimer: () => { timerStarts++; },
    fx: play => play(),
    FX_TYPE: { wisdom: 'genjutsu', vitality: 'taijutsu', intelligence: 'ninjutsu', strength: 'bloodline' },
    window: { EnergyFX: { play: ({ gains }) => animations.push(gains.length) } },
  });

  await startTurn();
  const firstGame = battle.game;
  const initialPool = structuredClone(firstGame.aether);
  const firstGain = firstGame.lastGain[0].length;
  assert.ok(firstGain > 0);
  await resync(view);
  assert.notEqual(battle.game, firstGame);
  assert.deepEqual(battle.game.aether, initialPool);
  assert.deepEqual(animations, [firstGain]);
  assert.deepEqual(sounds, ['yourTurn']);
  assert.equal(timerStarts, 2);

  const nextView = { ...view, actions: [{ plan: [], payment: [] }, { plan: [], payment: [] }] };
  await resync(nextView);
  assert.equal(battle.game.turn, 2);
  assert.deepEqual(animations, [firstGain, battle.game.lastGain[0].length]);

  await resync(view);
  assert.equal(animations.length, 2, 'an older turn cannot replay the animation');
});
