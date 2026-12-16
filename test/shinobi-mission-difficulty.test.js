'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const test = require('node:test');
const express = require('express');

process.env.JWT_SECRET = 'shinobi-mission-difficulty-test-secret';
require('../server');
const makeRouter = require('../shinobi-router.cjs');

const goals = [[4, 'wins'], [4, 'wins'], [6, 'wins'], [6, 'wins'], [8, 'wins'], [8, 'wins'], [10, 'wins'],
    [6, 'streak'], [6, 'streak'], [8, 'streak']];

test('every unlock mission is one goal with 1 to 3 characters, scaled by its rank', () => {
    const { missions, rankOf } = globalThis.ShinobiMissions;
    const roster = new Map(globalThis.shinobiRoster.roster.map(fighter => [fighter.id, fighter]));
    const unlockRank = new Map();
    for (const mission of missions) for (const id of mission.unlocks) {
        unlockRank.set(id, Math.min(unlockRank.get(id) ?? Infinity, rankOf(mission)));
    }
    const unlockMissions = missions.filter(mission => mission.unlocks.length && !mission.borderReward);
    assert.ok(unlockMissions.length > 200);
    for (const mission of unlockMissions) {
        assert.equal(mission.available, true, mission.name);
        assert.equal(mission.rules.length, 1, mission.name);
        const [rule] = mission.rules;
        assert.deepEqual([rule.goal, rule.type], goals[rankOf(mission)], mission.name);
        assert.ok(rule.type === 'wins' ? rule.goal <= 10 : rule.goal <= 8, mission.name);
        assert.ok(rule.fighters.length >= 1 && rule.fighters.length <= 3, mission.name);
        assert.ok(rule.fighters.every(id => roster.has(id)), mission.name);
        assert.ok(!rule.fighters.some(id => mission.unlocks.includes(id)), `${mission.name} asks for its own reward`);
        assert.match(mission.displayObjectives[0], new RegExp(`^Win ${rule.goal} battles${rule.type === 'streak' ? ' in a row' : ''} with .+\\.$`));
        if (mission.custom) {
            // Picked characters are ones a player at that rank can already have.
            assert.ok(rule.fighters.every(id => !unlockRank.has(id) || unlockRank.get(id) < rankOf(mission)), mission.name);
        }
    }
    const byId = id => missions.find(mission => mission.id === id);
    assert.equal(byId('/mission/the-twin-dragons').displayObjectives[0],
        'Win 10 battles with Maito Gai or Might Guy (Shinobi War).');
    assert.equal(byId('/mission/the-hidden-lotus').displayObjectives[0], 'Win 4 battles with Rock Lee.');
    assert.equal(rankOf(byId('/mission/the-blue-beast-of-the-leaf')), 6, 'Shinobi War Might Guy is a Sannin mission');
    // Missions are ranked by who their reward is, never lower than their category.
    const rankOfReward = name => rankOf(missions.find(mission => mission.unlocks.includes(
        globalThis.shinobiRoster.roster.find(fighter => fighter.name === name).id)));
    assert.equal(rankOfReward('Kisame Hoshigaki (Shark Form)'), 6);
    // No mission goes above Sannin unless the mission itself sets a higher rank (only Jinchuuriki ones do).
    assert.equal(rankOfReward('Hoshigaki Kisame (S)'), 6);
    assert.equal(rankOfReward('Senju Hashirama'), 6);
    assert.equal(rankOfReward('Killer Bee (S)'), 6);
    assert.equal(rankOfReward('Uchiha Itachi'), 3, 'Itachi is a Missing-Nin mission');
    assert.equal(rankOf(byId('/mission/the-forest-reborn')), 7);
    assert.ok(unlockMissions.every(mission => rankOf(mission) <= 7), 'no Akatsuki or Kage missions');
    assert.equal(rankOfReward('Hatake Kakashi (S)'), 5);
    assert.equal(rankOfReward('Inuzuka Kiba (S)'), 2);
    assert.equal(byId('/mission/the-blue-beast-of-the-leaf').displayObjectives[0], 'Win 10 battles with Rock Lee or Maito Gai.');
});

test('characters cost 100 points plus 25 for every rank above Genin, and earlier purchases keep their price', async t => {
    const profiles = {
        // Kage level, with one purchase from before prices varied (no record of what it cost: 100).
        Kito: { username: 'Kito', shinobiArena: { ranked: { wins: 0, losses: 0, experience: 140000 },
            purchasedCharacters: ['/chars/hyuuga-hanabi'] } },
    };
    const users = {
        async findOne({ username }) { return structuredClone(profiles[username]); },
        find() { return { toArray: async () => [] }; },
        async updateOne(filter, update) {
            const arena = profiles[filter.username].shinobiArena;
            if (JSON.stringify(filter['shinobiArena.purchasedCharacters']) !== JSON.stringify(arena.purchasedCharacters)) {
                return { modifiedCount: 0 };
            }
            arena.purchasedCharacters.push(update.$addToSet['shinobiArena.purchasedCharacters']);
            (arena.purchaseLog ??= []).push(update.$push['shinobiArena.purchaseLog']);
            return { modifiedCount: 1 };
        },
    };
    const app = express();
    app.use(express.json());
    app.use(makeRouter(path.resolve(__dirname, '../.shinobi-arena'), (req, _res, next) => {
        req.authUser = { username: 'Kito' };
        next();
    }, () => users, null, 60_000, () => null));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const request = async (endpoint, options = {}) => {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/${endpoint}`, {
            method: options.method ?? 'GET', headers: { 'Content-Type': 'application/json' },
            body: options.body && JSON.stringify(options.body),
        });
        const text = await response.text();
        assert.equal(response.status, options.status ?? 200, text);
        return endpoint === 'account.js' ? JSON.parse(text.slice('globalThis.shinobiAccount = '.length, -1)) : JSON.parse(text);
    };

    const account = await request('account.js');
    assert.equal(account.points, 900, 'the old purchase still cost 100');
    const prices = { 'Academy Student': 100, Genin: 100, Chuunin: 125, 'Missing-Nin': 150, ANBU: 175, Jounin: 200,
        Sannin: 225, Jinchuuriki: 250, Akatsuki: 275, Kage: 300 };
    // Paired fighters (Fukasaku (S) and Shima (S)) are sold together for twice the price.
    for (const [id, offer] of Object.entries(account.offers)) assert.equal(offer.price, prices[offer.rank] * (offer.pair ? 2 : 1), id);
    // Mission-only characters (both Might Guys among them) are not for sale.
    assert.equal(account.offers['/chars/twin-dragons-might-guy'], undefined);
    assert.equal(account.offers['/chars/shinobi-war-might-guy-(s)'], undefined);
    const [sannin] = Object.entries(account.offers).find(([, offer]) => offer.rank === 'Sannin' && !offer.pair) ?? [];
    assert.ok(sannin, 'a Sannin character is for sale');
    assert.equal(account.offers[sannin].price, 225);

    const store = await request('api/store');
    assert.equal(store.characters[sannin].price, 225);
    const after = await request('api/characters/purchase', { method: 'POST', body: { characterId: sannin } });
    assert.equal(after.points, 900 - 225);
    assert.deepEqual(profiles.Kito.shinobiArena.purchaseLog, [{ id: sannin, price: 225 }]);
    assert.equal((await request('account.js')).points, 675);

    const roster = await request('catalog/roster.json');
    assert.equal(roster.characters.find(fighter => fighter.id === sannin).price, 225);
    assert.equal(roster.characters.find(fighter => fighter.id === '/chars/twin-dragons-might-guy').price, null, 'mission only');
});
