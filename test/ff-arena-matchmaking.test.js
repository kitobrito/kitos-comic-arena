'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { EventEmitter } = require('node:events');

const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const M = require('../prototypes/final-fantasy-arena/missions.js');

// A tiny users collection and a clock the test moves by hand.
function setup({ bots = null, matchResults = null } = {}) {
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
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection, getMatchResults: () => matchResults, bots, now: () => clock.now });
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

test('character win rates require admin or tester access and are not cached', async () => {
  const results = { aggregate: () => ({ toArray: async () => [{ _id: 'warrior', wins: 3, games: 5, playerWins: 2, playerGames: 3 }] }) };
  const { call, users } = setup({ matchResults: results });
  assert.equal((await call(null, 'GET', '/win-rates')).statusCode, 401);
  assert.equal((await call('pat', 'GET', '/win-rates')).statusCode, 403);
  users.get('pat').finalFantasyArenaTester = true;
  for (const user of ['kito', 'pat']) {
    const res = await call(user, 'GET', '/win-rates');
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['cache-control'], 'private, no-store');
    assert.deepEqual(res.body, { characters: [{ id: 'warrior', all: { wins: 3, games: 5 }, players: { wins: 2, games: 3 } }] });
  }
  assert.equal((await setup().call('kito', 'GET', '/win-rates')).statusCode, 503);
});

test('finished Ranked and Quick matches save one anonymous result per match, including bot matches', async () => {
  const saved = new Map();
  let writes = 0;
  const matchResults = { updateOne: async ({ _id }, { $setOnInsert }, options) => {
    assert.deepEqual(options, { upsert: true });
    if (!saved.has(_id)) saved.set(_id, $setOnInsert);
    // Simulate an interrupted acknowledgement after an otherwise successful write.
    if (++writes === 1) throw new Error('Connection reset');
  } };
  const players = setup({ matchResults });
  const home = ['warrior', 'monk', 'thief'];
  const away = ['warrior', 'white-mage', 'black-mage'];
  for (const mode of ['ranked', 'quick']) {
    await players.call('kito', 'POST', '/queue', { mode, team: home });
    const { body: { match } } = await players.call('ash', 'POST', '/queue', { mode, team: away });
    assert.equal(saved.has(match.id), false, 'a live match does not count');
    await players.call('ash', 'POST', '/surrender', { match: match.id });
    await players.call('kito', 'GET', '/state');
    await players.call('ash', 'GET', '/state');
    assert.deepEqual(saved.get(match.id), { withBot: false, winningTeam: home, losingTeam: away });
    await players.call('kito', 'POST', '/leave', {});
    await players.call('ash', 'POST', '/leave', {});
  }
  assert.equal(saved.size, 2);
  assert.equal(writes, 3, 'the failed acknowledgement is retried, completed reads do not resave');

  const botGame = setup({ matchResults, bots: { accounts: [{ username: 'BotUser' }], queueDelay: 0 } });
  await botGame.call('kito', 'POST', '/queue', { mode: 'quick', team: home });
  const { body: { match } } = await botGame.call('kito', 'GET', '/state');
  await botGame.call('kito', 'POST', '/surrender', { match: match.id });
  assert.deepEqual(saved.get(match.id), { withBot: true, winningTeam: match.teams[1], losingTeam: home });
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
    // Astos's and the Vampire Lord's missions (job characters), the Ninja's (the Thief), the Master's (the Black Belt) and the Knight's
    // (the Warrior) all move.
    assert.equal(M.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode, won: true }).length, 5, mode);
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

// ---- Private battles (kito, Dec 29): find a player by name, invite them, they accept or say no. ----
function privateSetup({ matchResults = null } = {}) {
  const users = new Map([
    ['kito', { username: 'kito', role: 'admin' }], ['Lily', { username: 'Lily', role: 'Admin' }],
    ['AceHunterIce', { username: 'AceHunterIce', role: 'player', finalFantasyArenaTester: true }],
    ['zed', { username: 'zed', role: 'player' }],
  ]);
  const matchName = (condition, name) => {
    if (typeof condition === 'string') return condition === name;
    if (condition?.$regex !== undefined) return new RegExp(condition.$regex, condition.$options).test(name);
    if (condition?.$in) return condition.$in.includes(name);
    return true;
  };
  const matches = (user, filter) => Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return condition.some(part => matches(user, part));
    if (key === 'username') return matchName(condition, user.username);
    if (key === 'role') return matchName(condition, user.role || '');
    return user[key] === condition;
  });
  const collection = {
    findOne: async filter => [...users.values()].find(user => matches(user, filter)) || null,
    find: filter => { const list = [...users.values()].filter(user => matches(user, filter)); return { limit: () => ({ toArray: async () => list }), toArray: async () => list }; },
    updateOne: async () => { throw new Error('a private battle changes no record'); },
  };
  const clock = { now: 2_000_000 };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection, getMatchResults: () => matchResults, now: () => clock.now });
  async function call(user, method, path, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url: path, body });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { users, clock, call };
}

test('private battles: search finds administrators and invited testers by name, not other players', async () => {
  const { call } = privateSetup();
  const found = await call('kito', 'GET', '/players?q=ace');
  assert.equal(found.statusCode, 200);
  assert.deepEqual(found.body.players.map(player => player.name), ['AceHunterIce']);
  assert.equal(found.body.players[0].online, false);
  assert.deepEqual((await call('kito', 'GET', '/players?q=i')).body.players.map(player => player.name).sort(), ['AceHunterIce', 'Lily']);
  assert.deepEqual((await call('kito', 'GET', '/players?q=zed')).body.players, [], 'a player who can\'t open the arena isn\'t found');
  assert.deepEqual((await call('kito', 'GET', '/players?q=kito')).body.players, [], 'you don\'t find yourself');
  // Nothing typed: the players on the arena right now.
  assert.deepEqual((await call('kito', 'GET', '/players?q=')).body.players, []);
  await call('Lily', 'GET', '/state');
  const online = (await call('kito', 'GET', '/players')).body.players;
  assert.deepEqual(online.map(player => [player.name, player.online]), [['Lily', true]]);
  // Special characters in a name are searched as they are.
  assert.equal((await call('kito', 'GET', '/players?q=.*')).statusCode, 200);
  assert.deepEqual((await call('kito', 'GET', '/players?q=.*')).body.players, []);
});

test('private battles: an invite shows on the other page, and accepting starts the battle with no ranked change', async () => {
  let resultsSaved = 0;
  const { call } = privateSetup({ matchResults: { updateOne: async () => { resultsSaved += 1; } } });
  const kitoTeam = ['warrior', 'monk', 'thief'];
  const aceTeam = ['red-mage', 'white-mage', 'black-mage'];
  assert.equal((await call('kito', 'POST', '/invite', { to: 'zed', team: kitoTeam })).statusCode, 404);
  assert.equal((await call('kito', 'POST', '/invite', { to: 'kito', team: kitoTeam })).statusCode, 400);
  assert.equal((await call('kito', 'POST', '/invite', { to: 'AceHunterIce', team: ['warrior'] })).statusCode, 400);
  const sent = await call('kito', 'POST', '/invite', { to: 'acehunterice', team: kitoTeam });
  assert.equal(sent.statusCode, 200);
  assert.equal(sent.body.invite.to, 'AceHunterIce', 'found whatever the capitals');
  const theirs = (await call('AceHunterIce', 'GET', '/state')).body;
  assert.deepEqual(theirs.invites.map(invite => [invite.from, invite.level]), [['kito', 1]]);
  assert.equal(theirs.match, null);
  assert.equal((await call('AceHunterIce', 'POST', '/accept', { from: 'kito', team: ['warrior'] })).statusCode, 400);
  const accepted = await call('AceHunterIce', 'POST', '/accept', { from: 'kito', team: aceTeam });
  assert.equal(accepted.statusCode, 200);
  const view = accepted.body.match;
  assert.equal(view.mode, 'private');
  assert.deepEqual(view.players.map(player => player.name), ['kito', 'AceHunterIce']);
  assert.deepEqual(view.teams, [kitoTeam, aceTeam]);
  assert.equal(view.side, 1);
  const kitoView = (await call('kito', 'GET', '/state')).body;
  assert.equal(kitoView.match.id, view.id);
  assert.equal(kitoView.invite, null);
  // A second invite can't reach a player who's already in a battle.
  assert.equal((await call('Lily', 'POST', '/invite', { to: 'kito', team: aceTeam })).statusCode, 409);
  // The battle ends: no record or experience changes (updateOne would throw).
  const ended = await call('kito', 'POST', '/surrender', { match: view.id });
  assert.equal(ended.body.match.winner, 1);
  assert.equal(ended.body.match.result.change, null);
  assert.deepEqual(ended.body.me, { name: 'kito', wins: 0, losses: 0, experience: 0, level: 1 });
  // Private wins don't count toward missions (a friend could hand them out).
  assert.deepEqual(M.recordBattle(M.fresh(), { roster, team: kitoTeam, mode: 'private', won: true }), []);
  assert.equal(resultsSaved, 0, 'private matches do not count toward character win rates');
});

test('private battles: declining, cancelling, an unanswered invite and two players inviting each other', async () => {
  const { call, clock } = privateSetup();
  const team = ['warrior', 'monk', 'thief'];
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  await call('Lily', 'POST', '/decline', { from: 'kito' });
  const told = (await call('kito', 'GET', '/state')).body;
  assert.equal(told.invite, null);
  assert.equal(told.notice, 'Lily said no to a private battle.');
  assert.equal((await call('kito', 'GET', '/state')).body.notice, null, 'the notice shows once');

  // Cancelling takes the invite back.
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  await call('kito', 'POST', '/leave', {});
  assert.deepEqual((await call('Lily', 'GET', '/state')).body.invites, []);
  assert.equal((await call('Lily', 'POST', '/accept', { from: 'kito', team })).statusCode, 404);

  // Nobody answers for three minutes (the inviter's page keeps checking in).
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  const notices = [];
  for (let step = 0; step < 6; step += 1) { clock.now += 30_000; notices.push((await call('kito', 'GET', '/state')).body.notice); }
  assert.deepEqual(notices.filter(Boolean), [], 'still waiting at three minutes');
  assert.equal((await call('Lily', 'GET', '/state')).body.invites.length, 1);
  clock.now += 30_000;
  const timedOut = (await call('kito', 'GET', '/state')).body;
  assert.equal(timedOut.invite, null);
  assert.equal(timedOut.notice, 'Lily didn\'t answer your invite.');

  // The inviter closes their page: the invite ends.
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  clock.now += 60_000;
  assert.deepEqual((await call('Lily', 'GET', '/state')).body.invites, []);

  // Both invite each other: the battle starts right away. Private battles never get a stand-in player.
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  const both = await call('Lily', 'POST', '/invite', { to: 'kito', team: ['lich', 'tiamat', 'marilith'] });
  assert.equal(both.body.match.mode, 'private');
  assert.deepEqual(both.body.match.players.map(player => player.name), ['kito', 'Lily']);
});

test('private battles: the page offers Private Battle, the search sits under Your team, and the news post is held with the others', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(html, /data-mode="private"[^>]*>Private Battle</);
  const team = html.slice(html.indexOf('class="ff-panel ff-team"'), html.indexOf('class="ff-panel ff-options"'));
  assert.match(team, /id="private-search"/);
  assert.match(html, /id="invite-list"/);
  const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
  assert.match(app, /mode === 'private'/);
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-private-battles');
  assert.ok(post && post.sections[0].image.src === 'art/news-private-battles.jpg');
  assert.ok(fs.existsSync(path.join(dir, post.sections[0].image.src)));
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'every post has its own id');
});
