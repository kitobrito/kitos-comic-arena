'use strict';

// Points for every finished Shinobi match: ranked pays 10 for a win and 3 for a loss, quick and private games
// 5 and 1. Surrendering again right after surrendering your last match pays both players only 1.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const express = require('express');
const makeRouter = require('../shinobi-router.cjs');

const team = ['/chars/uzumaki-naruto', '/chars/haruno-sakura', '/chars/uchiha-sasuke'];

async function setup(t, names, bots = null) {
    const profiles = Object.fromEntries(names.map(username => [username, { username }]));
    const writes = [];
    const documents = new Map();
    let matches = {
        async insertOne(match) { documents.set(match._id, structuredClone(match)); },
        async updateOne({ _id, storageVersion }, { $set }) {
            const match = documents.get(_id);
            if (match.storageVersion !== storageVersion) return { matchedCount: 0 };
            Object.assign(match, structuredClone($set));
            return { matchedCount: 1 };
        },
        async findOne({ players, departed, expiresAt }) {
            return structuredClone([...documents.values()].reverse().find(entry =>
                entry.players.includes(players) && !entry.departed.includes(departed.$ne) && entry.expiresAt > expiresAt.$gt));
        },
    };
    let users = {
        async findOne({ username }) { return structuredClone(profiles[username] ?? null); },
        find() { return { toArray: async () => [] } },
        async updateOne(filter, update) {
            writes.push(filter.username);
            const profile = profiles[filter.username];
            const read = key => key.split('.').reduce((value, part) => value?.[part], profile);
            const write = (key, value) => {
                const parts = key.split('.');
                parts.slice(0, -1).reduce((value, part) => value[part] ??= {}, profile)[parts.at(-1)] = value;
            };
            for (const [key, condition] of Object.entries(filter)) {
                if (key !== 'username' && (read(key) ?? []).includes(condition.$ne)) return { modifiedCount: 0, matchedCount: 0 };
            }
            for (const [key, value] of Object.entries(update.$set ?? {})) write(key, structuredClone(value));
            for (const [key, value] of Object.entries(update.$inc ?? {})) write(key, (read(key) ?? 0) + value);
            for (const [key, value] of Object.entries(update.$addToSet ?? {})) {
                if (!(read(key) ?? []).includes(value)) write(key, [...(read(key) ?? []), value]);
            }
            for (const [key, { $each, $slice }] of Object.entries(update.$push ?? {})) write(key, [...(read(key) ?? []), ...$each].slice($slice));
            return { modifiedCount: 1, matchedCount: 1 };
        },
    };
    if (process.env.SHINOBI_TEST_MONGODB_URI) {
        const { MongoClient } = require('mongodb');
        const client = await new MongoClient(process.env.SHINOBI_TEST_MONGODB_URI).connect();
        const database = client.db(`shinobi_points_${randomUUID()}`);
        matches = database.collection('matches');
        users = database.collection('users');
        await users.insertMany(Object.values(profiles));
        t.after(async () => { await database.dropDatabase(); await client.close(); });
    }
    const app = express();
    app.use(express.json());
    app.use(makeRouter(path.resolve(__dirname, '../.shinobi-arena'), (req, _res, next) => {
        req.authUser = { username: req.get('X-Player') };
        next();
    }, () => users, bots, 60_000, () => matches));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    async function request(username, endpoint, { method = 'GET', body, status = 200 } = {}) {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/${endpoint}`, {
            method, headers: { 'X-Player': username, 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const data = await response.text();
        assert.equal(response.status, status, data);
        if (endpoint === 'account.js') return JSON.parse(data.slice('globalThis.shinobiAccount = '.length, -1));
        return data && JSON.parse(data);
    }
    const points = async username => (await request(username, 'account.js')).points - 1000;
    const stored = async username => (await users.findOne({ username })).shinobiArena ?? {};
    // A and B play a match of `mode`, and `quitter` surrenders it; both then leave the finished match.
    async function play(mode, [a, b], quitter) {
        const extra = mode === 'private' ? side => ({ targetUsername: side ? a : b }) : () => ({});
        assert.equal((await request(a, 'api/queue', { method: 'POST', body: { team, mode, ...extra(0) } })).waiting, true);
        const match = await request(b, 'api/queue', { method: 'POST', body: { team, mode, ...extra(1) } });
        assert.equal(match.mode, mode);
        await request(quitter, 'api/queue', { method: 'DELETE', status: 204 });
        const other = quitter === a ? b : a;
        assert.equal((await request(other, 'api/queue')).winner, quitter === a ? 1 : 0);
        await request(other, 'api/queue');
        await request(other, 'api/queue', { method: 'DELETE', status: 204 });
        return match.id;
    }
    return { request, points, stored, play, writes };
}

test('quick, private and ranked games pay their points, and repeated surrenders pay both players 1', async t => {
    const { points, stored, play } = await setup(t, ['Ann', 'Ben']);
    const total = async () => [await points('Ann'), await points('Ben')];

    // Ann's first surrender: the usual quick-game points.
    await play('quick', ['Ann', 'Ben'], 'Ann');
    assert.deepEqual(await total(), [1, 5]);
    assert.equal((await stored('Ann')).surrenderStreak, 1);
    assert.equal((await stored('Ben')).surrenderStreak, 0);

    // She surrenders the next one too: both players get 1.
    await play('quick', ['Ann', 'Ben'], 'Ann');
    assert.deepEqual(await total(), [2, 6]);
    // And a third time, in ranked: still 1 each, but the ranked result itself counts as usual.
    await play('ranked', ['Ann', 'Ben'], 'Ann');
    assert.deepEqual(await total(), [3, 7]);
    assert.equal((await stored('Ann')).surrenderStreak, 3);
    assert.equal((await stored('Ann')).ranked.losses, 1);
    assert.equal((await stored('Ben')).ranked.wins, 1);

    // Ben surrenders a private game: his first, so the usual private points. Ann didn't surrender, so her count
    // starts over.
    await play('private', ['Ann', 'Ben'], 'Ben');
    assert.deepEqual(await total(), [8, 8]);
    assert.equal((await stored('Ann')).surrenderStreak, 0);
    assert.equal((await stored('Ben')).surrenderStreak, 1);

    // Ann surrenders again: her first in a row now, so the full points.
    await play('ranked', ['Ann', 'Ben'], 'Ann');
    assert.deepEqual(await total(), [11, 18]);
    assert.equal((await stored('Ben')).surrenderStreak, 0);

    // Only the most recent quick and private games are remembered (enough to never pay one twice).
    assert.ok((await stored('Ann')).casualMatches.length <= 50);
    assert.equal((await stored('Ann')).casualMatches.length, 3);
});

test('a quick game against a bot pays only the player, and a settled match is never paid twice', async t => {
    const bots = { queueDelay: 0, minTurnDelay: 0, maxTurnDelay: 0, name: () => 'Kakashi' };
    const { request, points, stored, writes } = await setup(t, ['Cal'], bots);
    await request('Cal', 'api/queue', { method: 'POST', body: { team, mode: 'quick' } });
    const match = await request('Cal', 'api/queue');
    assert.equal(match.players[1], 'Kakashi');
    await request('Cal', 'api/queue', { method: 'DELETE', status: 204 });
    assert.equal(await points('Cal'), 1);
    assert.deepEqual(writes, process.env.SHINOBI_TEST_MONGODB_URI ? [] : ['Cal'], 'the bot has no account to pay');
    assert.equal((await stored('Cal')).surrenderStreak, 1);
    await request('Cal', 'api/resume', { status: 204 });
    assert.equal(await points('Cal'), 1);
});

test('the Manual, Missions and Store explain the new points, and the news post covers them', async () => {
    const site = fs.readFileSync(path.join(__dirname, '../scripts/shinobi-site.js'), 'utf8');
    assert.ok(!site.includes('a loss earns 1.') && !site.includes('ranked loss earns 1.'), 'no old amounts left');
    for (const part of ['A ranked win earns 10 points and a ranked loss earns 3', 'A quick or private game earns 5 points for a win and 1 for a loss',
        'both players only get 1 point'])
        assert.ok(site.includes(part), part);
    const saved = [];
    const queries = [];
    const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
    const appState = { findOne: async () => null, updateOne: async () => {} };
    await require('../shinobi-match-points-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
    assert.equal(queries[0]._id.id, '6a211c110000000000000075');
    const text = saved[0].paragraphs.join(' ');
    for (const part of ['10 points', '3 points', '5 points', '1 point', 'surrender', 'Quick', 'Private'])
        assert.ok(text.includes(part), part);
    assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
    const root = path.join(__dirname, '..');
    assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-match-points-news.cjs')"));
    const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-match-points-news.cjs')
        .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000075'));
    assert.deepEqual(others, []);
});
