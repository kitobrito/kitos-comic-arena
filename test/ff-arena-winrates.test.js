'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const createWinRates = require('../prototypes/final-fantasy-arena/winrates.cjs');
const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');
const createAccess = require('../prototypes/final-fantasy-arena/access.cjs');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const users = new Map([
  ['kito', { username: 'kito', role: 'admin' }],
  ['tess', { username: 'tess', role: 'player', finalFantasyArenaTester: true }],
  ['pat', { username: 'pat', role: 'player' }],
]);
const resolveUser = async req => users.get(req.user) || null;

// A tiny ff_battle_results collection.
function store() {
  const docs = [];
  return { docs, insertOne: async doc => { docs.push(JSON.parse(JSON.stringify(doc))); }, find: () => ({ toArray: async () => docs }) };
}
function setup() {
  const results = store();
  const clock = { now: 1_000_000 };
  const handler = createWinRates({ resolveUser, getCollection: name => (name === 'ff_battle_results' ? results : null), now: () => clock.now });
  async function call(user, method, url, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url, body });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { handler, results, clock, call };
}
const row = (body, id) => body.characters.find(entry => entry.id === id);

test('only administrators and invited testers can read the win rates or send a practice battle', async () => {
  const { call } = setup();
  assert.equal((await call(null, 'GET', '/data')).statusCode, 401);
  assert.equal((await call('pat', 'GET', '/data')).statusCode, 403);
  assert.equal((await call('pat', 'POST', '/practice', { team: ['warrior', 'monk', 'thief'], enemy: ['lich', 'tiamat', 'kraken'], won: true })).statusCode, 403);
  const admin = await call('kito', 'GET', '/data');
  assert.equal(admin.statusCode, 200);
  assert.equal(admin.headers['cache-control'], 'private, no-store');
  assert.equal((await call('tess', 'GET', '/data')).statusCode, 200);
  assert.deepEqual(admin.body.battles, { players: 0, all: 0 });
  assert.equal(admin.body.since, null);
  // Every character is listed, also with no battles yet.
  assert.deepEqual(admin.body.characters.map(entry => entry.id).sort(), roster.map(fighter => fighter.id).sort());
});

test('Against players counts both teams of battles between real players; Bots and players adds the bot battles, only the player side', async () => {
  const { handler, call } = setup();
  // kito beats tess in Ranked (both real), with the Thief on both teams (a mirror).
  await handler.save({ mode: 'ranked', winner: 0, endedAt: new Date('2026-12-30T10:00:00Z'),
    sides: [{ name: 'kito', team: ['warrior', 'monk', 'thief'] }, { name: 'tess', team: ['thief', 'lich', 'tiamat'] }] });
  // tess loses a Quick game to a stand-in player.
  await handler.save({ mode: 'quick', winner: 1, endedAt: new Date('2026-12-30T11:00:00Z'),
    sides: [{ name: 'tess', team: ['warrior', 'lich', 'kraken'] }, { name: 'Plastic', bot: true, team: ['monk', 'tiamat', 'thief'] }] });
  // kito wins a practice game.
  assert.deepEqual((await call('kito', 'POST', '/practice', { team: ['warrior', 'red-mage', 'white-mage'], enemy: ['monk', 'lich', 'thief'], won: true })).body, { saved: true });
  const { body } = await call('tess', 'GET', '/data');
  assert.deepEqual(body.battles, { players: 1, all: 3 });
  assert.equal(body.since, '1970-01-01T00:16:40.000Z', 'the oldest battle saved (the practice game, on the test clock)');
  assert.deepEqual(row(body, 'thief').players, { battles: 2, wins: 1, losses: 1 }, 'a mirror gives the win and the loss');
  assert.deepEqual(row(body, 'thief').all, { battles: 2, wins: 1, losses: 1 }, 'the stand-in\'s and the computer\'s Thief don\'t count');
  assert.deepEqual(row(body, 'warrior').players, { battles: 1, wins: 1, losses: 0 });
  assert.deepEqual(row(body, 'warrior').all, { battles: 3, wins: 2, losses: 1 });
  assert.deepEqual(row(body, 'lich').players, { battles: 1, wins: 0, losses: 1 });
  assert.deepEqual(row(body, 'lich').all, { battles: 2, wins: 0, losses: 2 });
  assert.deepEqual(row(body, 'kraken').players, { battles: 0, wins: 0, losses: 0 });
  assert.deepEqual(row(body, 'kraken').all, { battles: 1, wins: 0, losses: 1 });
  assert.deepEqual(row(body, 'red-mage').all, { battles: 1, wins: 1, losses: 0 });
  assert.deepEqual(row(body, 'monk').all, { battles: 1, wins: 1, losses: 0 }, 'kito\'s Black Belt only, not the bots\'');
});

test('a practice battle must name two real teams and a result, and comes at most once every 15 seconds', async () => {
  const { call, clock, results } = setup();
  const team = ['warrior', 'monk', 'thief'];
  const enemy = ['lich', 'tiamat', 'kraken'];
  for (const bad of [{ team, enemy }, { team: ['warrior', 'warrior', 'thief'], enemy, won: true }, { team: ['warrior', 'nobody', 'thief'], enemy, won: true },
    { team, enemy: ['lich'], won: false }, { team, enemy, won: 'yes' }]) {
    assert.equal((await call('kito', 'POST', '/practice', bad)).statusCode, 400);
  }
  assert.equal((await call('kito', 'POST', '/practice', { team, enemy, won: false })).body.saved, true);
  clock.now += 5_000;
  assert.equal((await call('kito', 'POST', '/practice', { team, enemy, won: true })).body.saved, false);
  assert.equal((await call('tess', 'POST', '/practice', { team, enemy, won: true })).body.saved, true, 'each player has their own wait');
  clock.now += 15_000;
  assert.equal((await call('kito', 'POST', '/practice', { team, enemy, won: true })).body.saved, true);
  assert.equal(results.docs.length, 3);
  assert.deepEqual(results.docs[0].sides, [{ name: 'kito', bot: false, team }, { name: 'Computer', bot: true, team: enemy }]);
  assert.equal(results.docs[0].mode, 'practice');
  assert.equal(results.docs[0].winner, 1);
});

test('the win rates say so when the database is down', async () => {
  const handler = createWinRates({ resolveUser, getCollection: () => null });
  const req = Object.assign(new EventEmitter(), { user: 'kito', method: 'GET', url: '/data' });
  const res = { setHeader() {}, end(text) { this.body = JSON.parse(text); } };
  await handler(req, res);
  assert.equal(res.statusCode, 503);
  assert.equal(await handler.save({ mode: 'quick', winner: 0, sides: [{ name: 'a', team: ['warrior', 'monk', 'thief'] }, { name: 'b', team: ['lich', 'tiamat', 'kraken'] }] }), false);
});

test('a finished online battle is saved with whether each side was a stand-in player', async () => {
  const saved = [];
  const clock = { now: 1_000_000 };
  const accounts = new Map([['kito', { username: 'kito', role: 'admin' }], ['tess', { username: 'tess', finalFantasyArenaTester: true }]]);
  const handler = createMatchmaking({
    resolveUser: async req => accounts.get(req.user) || null,
    getUsers: () => ({ findOne: async ({ username }) => accounts.get(username) || null, updateOne: async () => {} }),
    bots: { accounts: [{ username: 'Plastic', level: 7 }], queueDelay: 20_000, minTurnDelay: 15_000, maxTurnDelay: 15_000 },
    now: () => clock.now, saveResult: async result => { saved.push(result); },
  });
  async function call(user, method, url, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url, body });
    const res = { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  // Two real players in Ranked: kito surrenders.
  await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'monk', 'thief'] });
  const ranked = (await call('tess', 'POST', '/queue', { mode: 'ranked', team: ['lich', 'tiamat', 'kraken'] })).body.match;
  await call('kito', 'POST', '/surrender', { match: ranked.id });
  await call('tess', 'GET', '/state');
  assert.equal(saved.length, 1, 'saved once');
  assert.equal(saved[0].mode, 'ranked');
  assert.equal(saved[0].winner, 1);
  assert.deepEqual(saved[0].sides, [{ name: 'kito', bot: false, team: ['warrior', 'monk', 'thief'] }, { name: 'tess', bot: false, team: ['lich', 'tiamat', 'kraken'] }]);
  // A Quick game against a stand-in.
  await call('kito', 'POST', '/queue', { mode: 'quick', team: ['warrior', 'red-mage', 'white-mage'] });
  clock.now += 20_000;
  const quick = (await call('kito', 'GET', '/state')).body.match;
  await call('kito', 'POST', '/surrender', { match: quick.id });
  assert.equal(saved.length, 2);
  assert.equal(saved[1].mode, 'quick');
  assert.deepEqual(saved[1].sides.map(side => [side.name, side.bot]), [['kito', false], ['Plastic', true]]);
  assert.equal(saved[1].sides[1].team.length, 3);
});

test('the Win Rates page is served to administrators and testers only, and linked from every page of the site', async () => {
  const handler = createAccess.homePage(createAccess({ resolveUser, repositoryRoot: path.join(__dirname, '..') }), 'winrates.html');
  async function open(user) {
    const req = { user, method: 'GET', url: '/', originalUrl: '/fantasy/win-rates' };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(body) { this.body = String(body || ''); } };
    await handler(req, res);
    return res;
  }
  assert.equal((await open(null)).statusCode, 401);
  assert.equal((await open('pat')).statusCode, 403);
  assert.match((await open('tess')).body, /Character Win Rates/);
  const page = (await open('kito')).body;
  assert.match(page, /winrates-page\.js\?v=\d+/);
  assert.match(page, /ff-winrates\.css\?v=\d+/);
  assert.match(page, /Against players/);
  for (const name of ['home.html', 'characters.html', 'maker.html', 'winrates.html']) {
    const html = fs.readFileSync(path.join(folder, name), 'utf8');
    assert.match(html, /href="\/fantasy\/win-rates"( aria-current="page")?><span>Win Rates<\/span>/, name);
    assert.match(html, /href="\/fantasy\/win-rates"( aria-current="page")?>Character Win Rates<\/a>/, name);
  }
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(server, /app\.use\('\/fantasy-arena\/winrates', finalFantasyWinRates\)/);
  assert.match(server, /saveResult: finalFantasyWinRates\.save/);
  assert.ok(server.indexOf("'/fantasy-arena/winrates'") < server.indexOf("app.use('/fantasy-arena', require("), 'mounted before the file handler');
});

test('practice battles are sent from the arena, and the news post explains the page', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /fetch\('winrates\/practice'/);
  assert.match(app, /if \(battle\.mode === 'bot' && !privateBattle\) \{[^\n]*reportPractice\(game, won\)/);
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-win-rates');
  assert.ok(post);
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
  assert.match(post.paragraphs.join(' '), /Against players counts only Ranked, Quick and Private battles/);
  assert.equal(post.link.href, '/fantasy/win-rates');
});

test('the personal profile shows only your saved matches, recent first, and suggests arena players by level', async () => {
  const account = { username: 'kito', role: 'admin', finalFantasyArena: { ranked: { wins: 4, losses: 2 } } };
  const close = { username: 'tess', finalFantasyArenaTester: true, finalFantasyArena: { ranked: { wins: 1 } } };
  const far = { username: 'champ', finalFantasyArenaTester: true, finalFantasyArena: { ranked: { experience: 50_000, wins: 1 } } };
  const guest = { username: 'pat', role: 'player' };
  const team = ['warrior', 'monk', 'thief'];
  const sides = (a, b) => [a, b].map(name => ({ name, bot: name === 'Computer', team }));
  const docs = [
    { mode: 'ranked', endedAt: new Date(1), winner: 0, sides: sides('kito', 'champ') },
    { mode: 'private', endedAt: new Date(2), winner: 1, sides: sides('champ', 'tess') },
    { mode: 'quick', endedAt: new Date(3), winner: 0, sides: sides('tess', 'kito') },
    { mode: 'practice', endedAt: new Date(4), winner: 0, sides: sides('kito', 'Computer') },
  ];
  const records = {
    find(filter) {
      assert.equal(filter.sides.$elemMatch.name, 'kito');
      assert.deepEqual(filter.sides.$elemMatch.bot, { $ne: true });
      return {
        sort(order) { assert.deepEqual(order, { endedAt: -1, _id: -1 }); return this; },
        limit(count) { assert.equal(count, 12); return this; },
        async toArray() { return docs.filter(doc => doc.sides.some(side => side.name === 'kito')).reverse(); },
      };
    },
    aggregate(stages) {
      assert.equal(stages[0].$match.sides.$elemMatch.name, 'kito');
      assert.equal(stages[2].$match['sides.name'], 'kito');
      return { toArray: async () => [{ _id: 'quick', battles: 1, wins: 0 }, { _id: 'practice', battles: 1, wins: 1 }] };
    },
  };
  const winRates = createWinRates({ getCollection: () => records });
  const directory = {
    findOne: async ({ username }) => [account, close, far, guest].find(user => user.username === username),
    find: query => ({
      sort() { return this; }, limit() { return this; },
      toArray: async () => query.username?.$nin ? [guest] : [account, close, far, guest],
    }),
  };
  const profiles = createMatchmaking({ resolveUser: req => req.user, getUsers: () => directory, getPlayerHistory: winRates.playerHistory });
  async function view(user) {
    const res = { setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await profiles({ user, method: 'GET', url: '/profile?username=tess' }, res);
    return res;
  }
  assert.equal((await view(null)).statusCode, 401);
  assert.equal((await view(guest)).statusCode, 403);
  const response = await view(account);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.me.name, 'kito');
  assert.equal(response.body.me.wins, 4);
  assert.deepEqual(response.body.similar.map(player => player.name), ['tess', 'champ']);
  assert.deepEqual(response.body.history.matches.map(match => [match.opponent, match.won, match.mode]),
    [['Computer', true, 'practice'], ['tess', false, 'quick'], ['champ', true, 'ranked']]);
  assert.deepEqual(response.body.history.records.quick, { wins: 0, losses: 1 });
});
