'use strict';

// Reset my stats (kito, Dec 30): a player can put their Final Fantasy Arena wins, losses and win streak back to 0
// whenever they like. Experience, level, missions and unlocked characters stay.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');

function setup() {
  const users = new Map([
    ['kito', { username: 'kito', role: 'admin', finalFantasyArena: { ranked: { wins: 12, losses: 4, experience: 7175, streak: 3, bestStreak: 5 } } }],
    ['tess', { username: 'tess', role: 'player', finalFantasyArenaTester: true, unlocked: ['lich'], finalFantasyArena: { ranked: { wins: 2, losses: 0, experience: 1500 } } }],
    ['ash', { username: 'ash', role: 'admin' }],
  ]);
  const collection = {
    findOne: async ({ username }) => users.get(username) || null,
    updateOne: async ({ username }, { $set }) => {
      const user = users.get(username);
      for (const [key, value] of Object.entries($set)) {
        const parts = key.split('.');
        let node = user;
        while (parts.length > 1) { const part = parts.shift(); node = node[part] ??= {}; }
        node[parts[0]] = value;
      }
    },
  };
  const clock = { now: Date.parse('2026-12-30T02:00:00Z') };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection, now: () => clock.now });
  async function call(user, method, url, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url, body });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { users, call };
}

test('Reset my stats puts wins, losses and streak back to 0 and keeps experience', async () => {
  const { users, call } = setup();
  assert.equal((await call('kito', 'POST', '/reset-stats', {})).statusCode, 400, 'needs the confirm step');
  assert.equal(users.get('kito').finalFantasyArena.ranked.wins, 12);
  const done = await call('kito', 'POST', '/reset-stats', { confirm: true });
  assert.equal(done.statusCode, 200);
  assert.deepEqual(users.get('kito').finalFantasyArena.ranked, { wins: 0, losses: 0, experience: 7175, streak: 0, bestStreak: 0 });
  assert.equal(done.body.me.wins, 0);
  assert.equal(done.body.me.losses, 0);
  assert.equal(done.body.me.experience, 7175);
  assert.equal(done.body.me.level, 14, 'level stays');
  assert.equal(done.body.me.statsResetAt, '2026-12-30T02:00:00.000Z');
  // Only your own account changes.
  assert.deepEqual(users.get('tess').finalFantasyArena.ranked, { wins: 2, losses: 0, experience: 1500 });
});

test('a tester keeps their tester access and everything else when they reset', async () => {
  const { users, call } = setup();
  await call('tess', 'POST', '/reset-stats', { confirm: true });
  const tess = users.get('tess');
  assert.equal(tess.finalFantasyArenaTester, true);
  assert.deepEqual(tess.unlocked, ['lich']);
  assert.deepEqual(tess.finalFantasyArena.ranked, { wins: 0, losses: 0, experience: 1500, streak: 0, bestStreak: 0 });
});

test('no reset while searching for an opponent', async () => {
  const { users, call } = setup();
  await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'monk', 'thief'] });
  const refused = await call('kito', 'POST', '/reset-stats', { confirm: true });
  assert.equal(refused.statusCode, 409);
  assert.equal(users.get('kito').finalFantasyArena.ranked.wins, 12);
  await call('kito', 'POST', '/leave', {});
  assert.equal((await call('kito', 'POST', '/reset-stats', { confirm: true })).statusCode, 200);
});

test('no reset in the middle of a battle', async () => {
  const { users, call } = setup();
  await call('kito', 'POST', '/queue', { mode: 'quick', team: ['warrior', 'monk', 'thief'] });
  await call('ash', 'POST', '/queue', { mode: 'quick', team: ['red-mage', 'white-mage', 'black-mage'] });
  const refused = await call('kito', 'POST', '/reset-stats', { confirm: true });
  assert.equal(refused.statusCode, 409);
  assert.equal(users.get('kito').finalFantasyArena.ranked.wins, 12);
});

test('the select screen has the button, the confirm step, and missions are never touched', () => {
  const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
  assert.match(html, /id="reset-stats-open"[^>]*>Reset my stats</);
  assert.match(html, /id="reset-stats-yes"/);
  assert.match(html, /missions and unlocked characters stay/);
  const follow = app.slice(app.indexOf('function followStatsReset'), app.indexOf('function followStatsReset') + 400);
  const reset = app.slice(app.indexOf('function renderResetStats'), app.indexOf('// ---- Private battles'));
  for (const block of [follow, reset]) assert.doesNotMatch(block, /M\.save|missionState|ff-arena-missions/);
});
