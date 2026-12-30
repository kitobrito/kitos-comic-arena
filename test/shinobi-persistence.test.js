'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const express = require('express');
const makeRouter = require('../shinobi-router.cjs');

test('Shinobi purchases and ranked results persist across a server restart', async t => {
    const documents = new Map();
    const profiles = { Alice: { username: 'Alice' }, Bob: { username: 'Bob' } };
    let collection = {
        async insertOne(match) { documents.set(match._id, structuredClone(match)); },
        async updateOne({ _id, storageVersion }, { $set }) {
            const match = documents.get(_id);
            if (match.storageVersion !== storageVersion) return { matchedCount: 0 };
            Object.assign(match, structuredClone($set));
            return { matchedCount: 1 };
        },
        async findOne({ players, departed, expiresAt }) {
            const match = [...documents.values()].reverse().find(entry =>
                entry.players.includes(players) && !entry.departed.includes(departed.$ne) &&
                entry.expiresAt > expiresAt.$gt);
            return structuredClone(match);
        },
    };
    let users = {
        async findOne({ username }) {
            return structuredClone(profiles[username]);
        },
        find() {
            return { toArray: async () => structuredClone(Object.values(profiles).filter(user => user.shinobiArena?.ranked)) };
        },
        async updateOne(filter, update) {
            const profile = profiles[filter.username];
            const arena = profile.shinobiArena ??= {};
            if (filter['shinobiArena.purchasedCharacters']) {
                const expected = filter['shinobiArena.purchasedCharacters'];
                if (expected.$exists === false ? arena.purchasedCharacters !== undefined :
                    JSON.stringify(expected) !== JSON.stringify(arena.purchasedCharacters)) return { modifiedCount: 0 };
                if (filter['shinobiArena.missions.completed'].$nin.some(id =>
                    arena.missions?.completed?.includes(id))) return { modifiedCount: 0 };
                (arena.purchasedCharacters ??= []).push(update.$addToSet['shinobiArena.purchasedCharacters']);
                const logged = update.$push?.['shinobiArena.purchaseLog'];
                if (logged) (arena.purchaseLog ??= []).push(logged);
                return { modifiedCount: 1 };
            }
            // Match results and rank resets: dotted paths, the way the database applies them.
            const read = key => key.split('.').reduce((value, part) => value?.[part], profile);
            const write = (key, value) => {
                const parts = key.split('.');
                const parent = parts.slice(0, -1).reduce((value, part) => value[part] ??= {}, profile);
                parent[parts.at(-1)] = value;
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
        const database = client.db(`shinobi_test_${randomUUID()}`);
        collection = database.collection('matches');
        users = database.collection('users');
        t.after(async () => {
            await database.dropDatabase();
            await client.close();
        });
        await users.insertMany(Object.values(profiles));
        await collection.createIndex({ players: 1, createdAt: -1 });
        await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    }
    let server;
    async function stop() {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
    }
    t.after(stop);
    async function start() {
        const app = express();
        app.use(express.json());
        app.use(makeRouter(path.resolve(__dirname, '../.shinobi-arena'), (req, _res, next) => {
            req.authUser = { username: req.get('X-Player') };
            next();
        }, () => users, null, 60_000, () => collection));
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
    }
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
    const team = ['/chars/uzumaki-naruto', '/chars/haruno-sakura', '/chars/uchiha-sasuke'];
    const queue = (username, body) => request(username, 'api/queue', { method: 'POST', body: { team, ...body } });
    const buy = (username, characterId, status = 200) =>
        request(username, 'api/characters/purchase', { method: 'POST', body: { characterId }, status });
    const turn = (username, { id, revision }, status = 200) => request(username, 'api/action', {
        method: 'POST', status, body: { match: id, revision, action: { type: 'turn', moves: [], exchanges: [], random: {} } },
    });

    await start();
    const initial = await request('Alice', 'account.js');
    assert.equal(initial.points, 1000);
    assert.equal(initial.rank, 'Academy Student');
    // Only the newest characters still need unlocking; everyone already has the rest.
    assert.equal(initial.offers['/chars/5th-gate-rock-lee'].rank, 'Genin');
    assert.equal(initial.offers['/chars/jiroubou'], undefined);
    // Characters from a higher rank can be bought, for 75 more points per rank above the player's: a Genin
    // character costs an Academy Student 100 + 75.
    assert.equal(initial.offers['/chars/5th-gate-rock-lee'].price, 175);
    assert.equal(initial.offers['/chars/5th-gate-rock-lee'].basePrice, 100);
    await buy('Alice', '/chars/hyuuga-hanabi', 409);
    // A total saved under the old table (before Dec 30), or under the new one (experienceVersion 2).
    const setExperience = (username, experience, version = undefined) =>
        users.updateOne({ username }, { $set: { 'shinobiArena.ranked.experience': experience, 'shinobiArena.ranked.experienceVersion': version } });
    await users.updateOne({ username: 'Bob' }, { $set: { 'shinobiArena.ranked.wins': 4 } });
    await setExperience('Bob', 1450);

    assert.equal((await queue('Alice', { mode: 'private', targetUsername: 'bob' })).waiting, true);
    assert.equal((await queue('Bob', { mode: 'private', targetUsername: 'other' })).waiting, true);
    const privateMatch = await queue('Bob', { mode: 'private', targetUsername: ' ALICE ' });
    assert.deepEqual(privateMatch.players, ['Alice', 'Bob']);
    // Bob surrenders the private game: a private win pays 5 and a loss 1.
    await request('Bob', 'api/queue', { method: 'DELETE', status: 204 });
    await request('Alice', 'api/queue');
    assert.equal((await request('Bob', 'account.js')).points, 1001);
    assert.equal((await request('Alice', 'account.js')).points, 1005);
    await request('Alice', 'api/queue', { method: 'DELETE', status: 204 });
    assert.equal((await request('Alice', 'account.js')).points, 1005, 'leaving the finished game pays nothing more');

    await queue('Alice', { mode: 'ranked' });
    const ranked = await queue('Bob', { mode: 'ranked' });
    const played = await turn('Alice', ranked);
    const postChat = (username, match, text, status = 200) =>
        request(username, 'api/chat', { method: 'POST', body: { match, text }, status });
    await postChat('Alice', { $ne: null }, 'hello', 400);
    await postChat('Alice', ranked.id, { $ne: null }, 400);
    await postChat('Other', ranked.id, 'hello', 404);
    const sent = await postChat('Alice', ranked.id, "Don't forget your chakra");
    assert.equal(sent.chat[0].sender, 'Alice');
    await postChat('Alice', ranked.id, 'too soon', 429);
    await stop();
    await start();
    for (const [side, username] of ['Alice', 'Bob'].entries()) {
        const loaded = await request(username, 'api/resume');
        assert.equal(loaded.id, ranked.id);
        assert.equal(loaded.seed, ranked.seed);
        assert.equal(loaded.side, side);
        assert.equal(loaded.turnExpiresAt, played.turnExpiresAt);
        assert.deepEqual(loaded.actions, played.actions);
        assert.deepEqual(loaded.chat, sent.chat);
    }
    await turn('Bob', ranked, 409);
    const continued = await turn('Bob', played);
    assert.equal(continued.revision, 2);
    await request('Alice', 'api/queue', { method: 'DELETE', status: 204 });
    assert.equal((await request('Bob', 'api/queue')).winner, 1);
    await stop();
    await start();
    await request('Alice', 'api/resume', { status: 204 });
    await request('Bob', 'api/resume', { status: 204 });
    // Alice and Bob's last game against each other (the private one) also ended in a surrender, so this one pays
    // both of them only 1 point, even across the restart. The ranked result itself still counts.
    const alice = await request('Alice', 'account.js');
    assert.equal(alice.points, 1006);
    assert.deepEqual(alice.purchased, []);
    const bob = await request('Bob', 'account.js');
    assert.equal(bob.points, 1002);
    // Bob's 1450 old-table experience is level 5, 80% of the way to level 6: 1889 on the new table. He beat level-1
    // Alice: +104 experience reaches level 6 (1960), Genin.
    assert.equal(bob.level, 6);
    assert.equal(bob.rank, 'Genin');
    assert.equal(bob.ranked.experience, 1993);
    assert.equal(alice.ranked.experience, 0, 'experience never drops below 0');
    assert.equal((await buy('Bob', '/chars/5th-gate-rock-lee')).points, 902);
    const reset = await request('Bob', 'api/rank/reset', { method: 'POST' });
    assert.equal(reset.rank, 'Academy Student');
    assert.deepEqual(reset.ranked, { wins: 0, losses: 0, experience: 0 });
    assert.equal(reset.level, 1);
    assert.equal(reset.points, 902);
    assert.deepEqual(reset.purchased, ['/chars/5th-gate-rock-lee']);
    // Back at Academy Student, a Sannin character (225 at Sannin) costs 225 + 6 × 75 = 675.
    assert.equal(reset.offers['/chars/shinobi-alliance-darui-(s)'].price, 675);
    assert.equal((await buy('Bob', '/chars/shinobi-alliance-darui-(s)')).points, 227);
    await buy('Bob', '/chars/uchiha-itachi', 409);
    assert.deepEqual((await users.findOne({ username: 'Bob' })).shinobiArena.ranked.matches, [ranked.id]);
    for (const [experience, level, rank] of [
        [199, 1, 'Academy Student'], [200, 2, 'Academy Student'],
        [1959, 5, 'Academy Student'], [1960, 6, 'Genin'],
        [14019, 20, 'Missing-Nin'], [14020, 21, 'ANBU'], [44309, 45, 'Akatsuki'],
        [49999, 49, 'Ten-Tails Jinchuuriki'], [50000, 50, 'Ten-Tails Jinchuuriki'],
    ]) {
        await setExperience('Alice', experience, 2);
        const profile = await request('Alice', 'account.js');
        assert.deepEqual([profile.level, profile.rank, profile.ranked.experience], [level, rank, experience]);
    }
    // Old-table totals keep their level: 64,750 was the start of level 46 and is 44,310 now. A veteran's experience
    // past level 50 shrinks by the same amount, and still separates ladder placements.
    await setExperience('Alice', 64750);
    await setExperience('Bob', 140000);
    const nextKage = await request('Alice', 'account.js');
    const topKage = await request('Bob', 'account.js');
    assert.deepEqual([nextKage.level, nextKage.rank, nextKage.ranked.experience], [46, 'Hokage', 44310]);
    assert.deepEqual([topKage.level, topKage.rank, topKage.ranked.experience], [50, 'Ten-Tails Jinchuuriki', 92409]);
});
