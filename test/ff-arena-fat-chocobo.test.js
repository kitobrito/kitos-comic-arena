'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');

test('The Fat Chocobo consumes Limit Break and hits and stuns only living enemies', () => {
  const game = E.create({ teams: [['barrett-wallace', 'monk', 'thief'], ['warrior', 'white-mage', 'red-mage']],
    roster, fatChocobo: [true, false] });
  const barrett = game.teams[0][0];
  const dead = game.teams[1][1];
  dead.hp = 0;
  dead.alive = false;
  assert.match(E.usable(game, barrett, 2).reason, /Limit Break/);
  barrett.limit = 50;
  barrett.limitOverflow = 30;
  for (const type of E.AETHER) game.aether[0][type] = 3;
  const events = E.execute(game, [{ slot: 0, skill: 2 }], []);
  const cast = events.find(event => event.type === 'cast');
  assert.equal(cast.cinematic, 'fat-chocobo');
  assert.equal(cast.name, 'The Fat Chocobo');
  assert.deepEqual(cast.targets.map(ref => ref.slot), [0, 2]);
  assert.deepEqual(events.filter(event => event.type === 'damage').map(event => [event.target.slot, event.amount]), [[0, 35], [2, 35]]);
  assert.deepEqual(events.filter(event => event.type === 'status' && event.kind === 'stun').map(event => event.target.slot), [0, 2]);
  assert.equal(barrett.limit, 0);
  assert.equal(E.limitBreak(barrett), false);
});
