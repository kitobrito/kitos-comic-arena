'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { EventEmitter } = require('node:events');

const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const M = require('../prototypes/final-fantasy-arena/missions.js');

// A tiny users collection and a clock the test moves by hand.
function setup({ bots = null } = {}) {
  const users = new Map([['kito', { username: 'kito', role: 'admin' }], ['ash', { username: 'ash', role: 'admin' }], ['pat', { username: 'pat', role: 'player' }]]);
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
  const clock = { now: 1_000_000 };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection, bots, now: () => clock.now });
  async function call(user, method, path, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url: path, body });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { users, clock, call };
}

test('administrators and invited testers can use Ranked and Quick games', async () => {
  const { call, users } = setup();
  assert.equal((await call(null, 'GET', '/state')).statusCode, 401);
  assert.equal((await call('pat', 'GET', '/state')).statusCode, 403);
  const state = await call('kito', 'GET', '/state');
  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.body.me, { name: 'kito', wins: 0, losses: 0, experience: 0, level: 1 });
  assert.equal(state.headers['cache-control'], 'private, no-store');
  users.get('pat').finalFantasyArenaTester = true;
  assert.equal((await call('pat', 'GET', '/state')).statusCode, 200);
  const team = ['lich', 'vampire-lord', 'tiamat'];
  for (const mode of ['ranked', 'quick']) {
    assert.equal((await call('pat', 'POST', '/queue', { mode, team })).body.queue.mode, mode);
  }
  users.get('pat').finalFantasyArenaTester = false;
  assert.equal((await call('pat', 'GET', '/state')).statusCode, 403);
});

test('two players queued for the same mode are matched and play the same battle', async () => {
  const { call } = setup();
  assert.equal((await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'warrior', 'thief'] })).statusCode, 400);
  assert.equal((await call('kito', 'POST', '/queue', { mode: 'private', team: ['warrior', 'monk', 'thief'] })).statusCode, 400);
  const waiting = await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'monk', 'thief'] });
  assert.equal(waiting.body.queue.mode, 'ranked');
  assert.equal(waiting.body.match, null);
  // Someone looking for a Quick game isn't matched with a Ranked one.
  const quick = await call('ash', 'POST', '/queue', { mode: 'quick', team: ['red-mage', 'white-mage', 'black-mage'] });
  assert.equal(quick.body.match, null);
  const joined = await call('ash', 'POST', '/queue', { mode: 'ranked', team: ['red-mage', 'white-mage', 'black-mage'] });
  const view = joined.body.match;
  assert.equal(view.mode, 'ranked');
  assert.equal(view.side, 1);
  assert.deepEqual(view.players.map(player => player.name), ['kito', 'ash']);
  assert.ok(!('bot' in view.players[0]), 'who is a stand-in stays hidden');
  const first = (await call('kito', 'GET', '/state')).body.match;
  assert.equal(first.id, view.id);
  assert.equal(first.side, 0);

  // Both pages build the same battle from the seed; the side whose turn it is sends a turn.
  const game = E.replay({ ...view, roster });
  const mover = E.active(game) === 0 ? 'kito' : 'ash';
  const waiter = mover === 'kito' ? 'ash' : 'kito';
  assert.equal((await call(waiter, 'POST', '/turn', { match: view.id, revision: 0, action: { exchanges: [], plan: [], payment: [] } })).statusCode, 409);
  const bad = await call(mover, 'POST', '/turn', { match: view.id, revision: 0, action: { exchanges: [], plan: [{ slot: 0, skill: 0, target: { side: E.active(game), slot: 0 } }], payment: [] } });
  assert.equal(bad.statusCode, 400, 'a turn the rules refuse changes nothing');
  const { plan, payment } = E.botPlan(game);
  const sent = await call(mover, 'POST', '/turn', { match: view.id, revision: 0, action: { exchanges: [], plan, payment } });
  assert.equal(sent.statusCode, 200);
  assert.equal(sent.body.match.actions.length, 1);
  const seen = (await call(waiter, 'GET', '/state')).body.match;
  assert.equal(seen.actions.length, 1);
  E.applyTurn(game, seen.actions[0]);
  const again = E.replay({ ...seen, roster });
  assert.deepEqual(again.teams.map(team => team.map(unit => unit.hp)), game.teams.map(team => team.map(unit => unit.hp)));
  assert.deepEqual(again.aether, game.aether);
});

test('a turn that runs out of time passes, and surrendering ends a Ranked battle with experience', async () => {
  const { call, clock, users } = setup();
  await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'monk', 'thief'] });
  const view = (await call('ash', 'POST', '/queue', { mode: 'ranked', team: ['red-mage', 'white-mage', 'black-mage'] })).body.match;
  clock.now += 67_000;
  const passed = (await call('kito', 'GET', '/state')).body.match;
  assert.deepEqual(passed.actions, [{ exchanges: [], plan: [], payment: [] }]);
  const done = await call('ash', 'POST', '/surrender', { match: view.id });
  assert.equal(done.body.match.winner, 0);
  assert.deepEqual(done.body.match.result.change, { experience: 0, before: 1, after: 1, wins: 0, losses: 1 }, 'experience never drops below 0');
  assert.deepEqual(users.get('kito').finalFantasyArena.ranked, { wins: 1, losses: 0, experience: 250 });
  assert.deepEqual(users.get('ash').finalFantasyArena.ranked, { wins: 0, losses: 1, experience: 0 });
  // Leaving the finished battle frees you to queue again; your record shows on the select screen.
  const left = await call('kito', 'POST', '/leave', {});
  assert.equal(left.body.match, null);
  assert.deepEqual(left.body.me, { name: 'kito', wins: 1, losses: 0, experience: 250, level: 2 });
});

test('nobody else queued: a stand-in from the shared bot list takes the seat and plays its turns', async () => {
  const bots = { accounts: [{ username: 'Plastic', avatarUrl: 'assets/images/plastic.png', level: 7, wins: 18, losses: 12 }],
    queueDelay: 20_000, minTurnDelay: 15_000, maxTurnDelay: 15_000 };
  const { call, clock } = setup({ bots });
  await call('kito', 'POST', '/queue', { mode: 'quick', team: ['warrior', 'monk', 'thief'] });
  clock.now += 10_000;
  assert.equal((await call('kito', 'GET', '/state')).body.match, null, 'still waiting for a real player');
  clock.now += 10_000;
  const view = (await call('kito', 'GET', '/state')).body.match;
  assert.equal(view.mode, 'quick');
  assert.deepEqual(view.players[1], { name: 'Plastic', avatarUrl: '/assets/images/plastic.png', level: 7, wins: 18, losses: 12 });
  // Play it out: kito passes every turn, the stand-in plays its own when its delay is up.
  let state = view;
  for (let step = 0; step < 400 && state.winner === null; step++) {
    const game = E.replay({ ...state, roster });
    if (E.active(game) === 0) {
      const sent = await call('kito', 'POST', '/turn', { match: state.id, revision: state.actions.length, action: { exchanges: [], plan: [], payment: [] } });
      assert.equal(sent.statusCode, 200);
      state = sent.body.match;
    } else {
      clock.now += 15_000;
      state = (await call('kito', 'GET', '/state')).body.match;
    }
  }
  assert.equal(state.winner, 1, 'the stand-in wins against a player who never acts');
  assert.ok(state.actions.some(action => action.plan.length), 'the stand-in used skills');
  assert.equal(state.result.change, null, 'Quick games keep no record');
});

test('Quick and Ranked wins count toward missions, local games still don\'t', () => {
  for (const mode of ['bot', 'quick', 'ranked']) {
    const state = M.fresh();
    assert.equal(M.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode, won: true }).length, 1, mode);
  }
  assert.deepEqual(M.recordBattle(M.fresh(), { roster, team: ['warrior', 'monk', 'thief'], mode: 'local', won: true }), []);
});

test('the same seed always gives the same battle', () => {
  const setupGame = () => E.replay({ teams: [['warrior', 'monk', 'thief'], ['red-mage', 'white-mage', 'black-mage']], roster, seed: 12345, firstSide: 1 });
  const a = setupGame();
  const b = setupGame();
  for (let turn = 0; turn < 30 && a.winner === null; turn++) {
    const { plan, payment } = E.botPlan(a);
    E.applyTurn(a, { exchanges: [], plan, payment });
    E.applyTurn(b, { exchanges: [], plan, payment });
  }
  assert.deepEqual(a.teams.map(team => team.map(unit => [unit.hp, unit.statuses.length])), b.teams.map(team => team.map(unit => [unit.hp, unit.statuses.length])));
  assert.deepEqual(a.aether, b.aether);
});

test('a page opened before a character launched can still replay a battle with that character', async () => {
  const made = { ...JSON.parse(JSON.stringify(roster.find(fighter => fighter.id === 'warrior'))), id: 'made-knight', name: 'Knight' };
  roster.push(made);
  try {
    const { call } = setup();
    await call('kito', 'POST', '/queue', { mode: 'quick', team: ['made-knight', 'monk', 'thief'] });
    await call('ash', 'POST', '/queue', { mode: 'quick', team: ['warrior', 'monk', 'thief'] });
    const plain = (await call('kito', 'GET', '/state')).body.match;
    assert.ok(plain, 'the two were matched');
    assert.equal(plain.roster, undefined, 'the characters are not sent with every check');
    const full = (await call('kito', 'GET', '/state?roster=1')).body.match;
    assert.ok(full.roster.some(fighter => fighter.id === 'made-knight'));
    // The old page's copy has no Knight; the server's copy is enough to rebuild the battle.
    const oldPage = roster.filter(fighter => fighter.id !== 'made-knight');
    assert.throws(() => E.replay({ ...plain, roster: oldPage }));
    const game = E.replay({ ...full, roster: full.roster });
    assert.ok(game.teams.flat().some(unit => unit.fighter.id === 'made-knight'));
  } finally {
    roster.splice(roster.indexOf(made), 1);
  }
});
