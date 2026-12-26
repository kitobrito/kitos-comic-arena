'use strict';

// The Shinobi ladder marks the computer opponents for admins only (kito, December 26: "make it so admins can see
// which players are bots and which aren't ... on the community page"). Everyone else gets the same list as before,
// with no sign of which places are bots, not even in the data the page loads.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const express = require('express');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const block = server.slice(server.indexOf('const FAKE_BATTLE_PLAYER_ACCOUNTS = ['), server.indexOf('const POKEMON_BATTLE_PLAYER_ACCOUNTS'));
const accounts = [...block.matchAll(/\{ username: '([^']+)', avatarUrl: '([^']+)', level: (\d+), wins: (\d+), losses: (\d+), streak: (-?\d+) \}/g)]
    .map(([, username, avatarUrl, level, wins, losses]) => ({ username, avatarUrl, level: +level, wins: +wins, losses: +losses }));

const people = [
    { username: 'RealPlayerOne', usernameLower: 'realplayerone', role: 'player', shinobiArena: { ranked: { wins: 40, losses: 10, experience: 60_000 } } },
    { username: 'AdminKito', usernameLower: 'adminkito', role: 'admin', shinobiArena: { ranked: { wins: 3, losses: 1, experience: 900 } } },
];
const users = {
    find: () => ({ toArray: async () => people }),
    findOne: async () => null,
};
// The session cookie names who is looking: "admin", "player" or nobody.
const viewers = { admin: people[1], player: people[0] };
const router = require('../shinobi-router.cjs')(path.join(root, '.shinobi-arena'), (_req, _res, next) => next(), () => users,
    { queueDelay: 0, minTurnDelay: 0, maxTurnDelay: 0, name: () => accounts[0].username, profile: () => accounts[0], accounts,
        defaultAvatar: '/a.png' },
    undefined, () => null, undefined, () => null,
    async req => viewers[req.headers['x-viewer']] ?? null);

let base; let listener;
test.before(async () => {
    const app = express();
    app.use('/shinobi', router);
    await new Promise(resolve => { listener = app.listen(0, resolve); });
    base = `http://127.0.0.1:${listener.address().port}`;
});
test.after(() => listener.close());

async function ladder(viewer) {
    const response = await fetch(`${base}/shinobi/catalog/ladder.json`, { headers: viewer ? { 'x-viewer': viewer } : {} });
    assert.equal(response.status, 200);
    return (await response.json()).players;
}

test('an admin sees every bot on the ladder marked, and no real player', async () => {
    const players = await ladder('admin');
    const bots = new Set(accounts.map(account => account.username));
    const marked = players.filter(player => player.bot);
    assert.ok(marked.length > 50, `${marked.length} bots marked`);
    for (const player of players) {
        assert.equal(Boolean(player.bot), bots.has(player.username), player.username);
    }
    assert.ok(players.some(player => player.username === 'RealPlayerOne' && !player.bot));
});

test('players and visitors get the same ladder with no bot flag at all', async () => {
    const admin = await ladder('admin');
    for (const viewer of ['player', null]) {
        const players = await ladder(viewer);
        assert.ok(players.every(player => !('bot' in player)), `${viewer ?? 'visitor'} was sent a bot flag`);
        assert.deepEqual(players.map(player => player.username), admin.map(player => player.username));
    }
});

test('a failing session lookup keeps the ladder working, unmarked', async () => {
    const broken = require('../shinobi-router.cjs')(path.join(root, '.shinobi-arena'), (_req, _res, next) => next(), () => users,
        { queueDelay: 0, minTurnDelay: 0, maxTurnDelay: 0, name: () => accounts[0].username, profile: () => accounts[0], accounts, defaultAvatar: '/a.png' },
        undefined, () => null, undefined, () => null, async () => { throw new Error('database down'); });
    const app = express(); app.use('/shinobi', broken);
    const other = await new Promise(resolve => { const l = app.listen(0, () => resolve(l)); });
    try {
        const response = await fetch(`http://127.0.0.1:${other.address().port}/shinobi/catalog/ladder.json`);
        assert.equal(response.status, 200);
        assert.ok((await response.json()).players.every(player => !('bot' in player)));
    } finally { other.close(); }
});

test('the server passes the session lookup, the page shows the tag, and the news post is published', () => {
    assert.match(server, /\/\/ Who is looking \(or nobody\): the ladder marks the stand-in players for admins only\.\n\s+getSessionUserFromRequest\)\);/);
    const site = fs.readFileSync(path.join(root, 'scripts', 'shinobi-site.js'), 'utf8');
    assert.match(site, /if \(player\.bot\) \{\s+var tag = el\('span', 'shinobi-bot-tag', 'BOT'\);/);
    assert.match(fs.readFileSync(path.join(root, 'shinobi-community.html'), 'utf8'), /shinobi-site\.js\?v=bot-tags-1/);
    assert.match(server, /shinobi-admin-bot-tags-news\.cjs/);
    const post = fs.readFileSync(path.join(root, 'shinobi-admin-bot-tags-news.cjs'), 'utf8');
    assert.match(post, /const id = '6a211c1100000000000000ca';/);
    // The public post must not tell players that some opponents are computers.
    const words = post.slice(post.indexOf('const title'), post.indexOf('const key')) +
        post.slice(post.indexOf('const paragraphs'), post.indexOf('module.exports'));
    assert.doesNotMatch(words, /\bbots?\b|computer|stand-in/i);
});
