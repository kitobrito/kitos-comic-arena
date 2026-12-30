'use strict';

// Final Fantasy Arena: ranks every 5 levels, the player card on character select, and the home page's top tens (kito, Dec 30).
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const Ranks = require('../prototypes/final-fantasy-arena/ranks.js');
const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');

test('a new rank every 5 levels, and the Crystal Sovereign only for the number 1 at level 46 or higher', () => {
  const names = [1, 5, 6, 11, 16, 21, 26, 31, 36, 41, 45, 46, 50].map(level => Ranks.forLevel(level).name);
  assert.deepEqual(names, ['Adventurer', 'Adventurer', 'Thief', 'White Mage', 'Black Mage', 'Red Mage', 'Dragoon', 'Samurai', 'Summoner',
    'Dark Knight', 'Dark Knight', 'Holy Paladin', 'Holy Paladin']);
  assert.equal(Ranks.forLevel(46, true).name, 'Crystal Sovereign');
  assert.equal(Ranks.forLevel(45, true).name, 'Dark Knight');
  for (const rank of [...Ranks.bands, Ranks.top]) assert.ok(fs.existsSync(path.join(dir, 'art/rank-hats', `${rank.hat}.png`)), rank.hat);
});

function setup(accounts) {
  const users = new Map(accounts.map(user => [user.username, user]));
  const collection = {
    findOne: async ({ username }) => users.get(username) || null,
    // The ladder's query: anyone with a Ranked win, loss or experience.
    find: () => ({ toArray: async () => [...users.values()].filter(user => ['wins', 'losses', 'experience'].some(key => user.finalFantasyArena?.ranked?.[key] > 0)) }),
  };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection });
  return async (user, url) => {
    const req = Object.assign(new EventEmitter(), { user, method: 'GET', url });
    const res = { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  };
}
const player = (username, experience, wins, losses, streak, bestStreak, role = 'admin') =>
  ({ username, role, finalFantasyArena: { ranked: { experience, experienceVersion: 2, wins, losses, streak, bestStreak } } });

test('GET /ladder: the top ten by experience, the current win streaks and the best streaks, and your own card', async () => {
  const call = setup([
    player('ace', 46_000, 90, 20, 5, 12), player('bea', 12_000, 30, 30, -2, 4), player('cid', 900, 3, 1, 3, 3),
    player('dan', 0, 0, 0, 0, 0), { username: 'eve', role: 'admin' },
    player('outsider', 99_000, 500, 1, 99, 99, 'player'), // can't open the arena, so not on its ladder
  ]);
  const res = await call('cid', '/ladder');
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.ladder.map(entry => [entry.name, entry.level, entry.rank, entry.position]),
    [['ace', 47, 'Crystal Sovereign', 1], ['bea', 18, 'Black Mage', 2], ['cid', 3, 'Adventurer', 3]]);
  assert.deepEqual(res.body.streaks.map(entry => [entry.name, entry.streak]), [['ace', 5], ['cid', 3]]);
  assert.deepEqual(res.body.bestStreaks.map(entry => [entry.name, entry.bestStreak]), [['ace', 12], ['bea', 4], ['cid', 3]]);
  const me = res.body.me;
  assert.deepEqual([me.rank, me.hat, me.level, me.position, me.wins, me.losses, me.streak], ['Adventurer', 'adventurer', 3, 3, 3, 1, 3]);
  assert.deepEqual([me.levelStart, me.nextLevelAt, me.experience], [530, 950, 900]);
  assert.equal((await setup([{ username: 'x', role: 'player' }])('x', '/ladder')).statusCode, 403, 'players who can\'t open the arena get nothing');
});

test('character select has the player card, and the home page has the top tens', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  for (const id of ['player-card', 'player-hat', 'player-rank', 'player-ladder', 'player-level', 'player-exp-bar', 'player-exp', 'player-ratio', 'player-streak']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.ok(html.indexOf('ranks.js') < html.indexOf('app.js?v='), 'ranks.js loads before app.js');
  const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
  assert.match(app, /function renderPlayerCard\(\)/);
  const css = fs.readFileSync(path.join(dir, 'ff-arena.css'), 'utf8');
  assert.match(css, /"list detail pcard start"/, 'computers: the card beside Start Match');
  assert.match(css, /"pcard pcard"/, 'phones: a full-width card');
  const home = fs.readFileSync(path.join(dir, 'home.html'), 'utf8');
  for (const id of ['ff-top-ladder', 'ff-top-streaks', 'ff-top-best']) assert.match(home, new RegExp(`id="${id}"`), id);
  assert.match(fs.readFileSync(path.join(dir, 'home.js'), 'utf8'), /api\/ladder/);
});

test('the change has its news post, with its pictures', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-levels-ranks-ladder');
  assert.ok(post);
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
  for (const section of post.sections) if (section.image) assert.ok(fs.existsSync(path.join(dir, section.image.src)), section.image.src);
});
