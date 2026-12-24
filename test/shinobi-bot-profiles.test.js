'use strict';

// Shinobi's computer opponents have full accounts: a profile with a believable record and games played, and a
// place on the ladder by experience (kito, December 24: "Mixed in, no tag"). They never reach Kage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const block = server.slice(server.indexOf('const FAKE_BATTLE_PLAYER_ACCOUNTS = ['), server.indexOf('const POKEMON_BATTLE_PLAYER_ACCOUNTS'));
const accounts = [...block.matchAll(/\{ username: '([^']+)', avatarUrl: '([^']+)', level: (\d+), wins: (\d+), losses: (\d+), streak: (-?\d+) \}/g)]
    .map(([, username, avatarUrl, level, wins, losses]) => ({ username, avatarUrl, level: +level, wins: +wins, losses: +losses }));
const recordDay = Date.UTC(2026, 11, 24, 12);
const today = recordDay;
const router = require('../shinobi-router.cjs')(path.join(root, '.shinobi-arena'), (_req, _res, next) => next(), () => null,
    { queueDelay: 0, minTurnDelay: 0, maxTurnDelay: 0, name: () => accounts[0].username, profile: () => accounts[0], accounts,
        defaultAvatar: '/assets/images/external-mirror/i.postimg.cc/971bcdc8d3154d6d16a9.png' });
const bots = router.botPlayers;
// Shinobi's level table (shinobi-router.cjs).
const levelFor = experience => {
    const costs = [[3, 250], [5, 375], [11, 500], [15, 1000], [20, 1250], [25, 1500], [30, 1750], [35, 2000], [40, 2250], [45, 2500], [49, 2750]];
    let level = 1; let spent = 0;
    const cost = l => costs.find(([last]) => l <= last)[1];
    while (level < 50 && experience >= spent + cost(level)) spent += cost(level++);
    return level;
};

test('every bot on the shared list has a Shinobi account', () => {
    const list = bots.list();
    assert.equal(list.length, accounts.length);
    assert.deepEqual(list.map(bot => bot.username), accounts.map(account => account.username));
});

test('bot records fit their level and never reach Kage', () => {
    for (const bot of bots.list()) {
        const { wins, losses, experience } = bot.shinobiArena.ranked;
        const level = levelFor(experience);
        assert.ok(level >= 1 && level <= 45, `${bot.username}: level ${level}`);
        assert.ok(wins > 0 && losses > 0, bot.username);
        // About 47% to 72% wins, with enough games to have earned that experience.
        const rate = wins / (wins + losses);
        assert.ok(rate > 0.35 && rate < 0.8, `${bot.username}: ${rate}`);
        assert.ok(wins * 750 >= experience, `${bot.username}: ${wins} wins for ${experience} experience`);
        assert.ok(bot.createdAt.getTime() >= Date.UTC(2025, 2, 1) && bot.createdAt.getTime() <= recordDay, bot.username);
    }
    const levels = bots.list().map(bot => levelFor(bot.shinobiArena.ranked.experience));
    assert.ok(new Set(levels).size > 25, 'levels are spread out');
});

test('bots have a real squad, characters, missions and a picture', () => {
    const engine = globalThis.ShinobiCombat;
    for (const bot of bots.list()) {
        assert.equal(bot.shinobiArena.team.length, 3, bot.username);
        assert.ok(engine.validTeam(bot.shinobiArena.team), `${bot.username}: ${bot.shinobiArena.team}`);
        const avatar = bot.profile.avatarUrl;
        assert.ok(avatar === '/assets/images/external-mirror/i.postimg.cc/971bcdc8d3154d6d16a9.png' || /^\/shinobi\/catalog\/art\/\d+\?v=/.test(avatar),
            `${bot.username}: ${avatar}`);
    }
    // Like the real ladder: more than half keep the default avatar, the rest a character's face.
    const faces = bots.list().filter(bot => bot.profile.avatarUrl.startsWith('/shinobi/')).length;
    assert.ok(faces > bots.list().length * 0.3 && faces < bots.list().length * 0.6, `${faces} faces`);
});

test('bots look the same every time and can be found by name', () => {
    const first = JSON.stringify(bots.list());
    assert.equal(JSON.stringify(bots.list()), first);
    assert.ok(bots.find(accounts[3].username.toUpperCase()), 'found by name, any case');
    assert.equal(bots.find('nobody-like-this'), null);
});

test('the ladder and profiles use the bots, and Kage titles stay with real players', () => {
    const source = fs.readFileSync(path.join(root, 'shinobi-router.cjs'), 'utf8');
    assert.match(source, /const everyone = found\.concat\(botList\(\)/);
    assert.match(source, /!entry\.user\.bot && levelFor/);
    assert.match(source, /\?\? botPlayers\.find\(name\)/);
    assert.match(source, /\(await rankedPlayers\(\)\)\.slice\(0, 150\)/);
    const site = fs.readFileSync(path.join(root, 'scripts', 'shinobi-site.js'), 'utf8');
    assert.match(site, /\['Games played', String\(player\.ranked\.wins \+ player\.ranked\.losses\)\]/);
    // Read at startup, so it may only use names declared above it (Dec 24: DEFAULT_ARENA_MODE crashed the deploy).
    const accountsAt = server.indexOf('accounts: FAKE_BATTLE_PLAYER_ACCOUNTS,');
    assert.ok(accountsAt > server.indexOf('const FAKE_BATTLE_PLAYER_ACCOUNTS = ['), 'the list is declared first');
    assert.ok(accountsAt > server.indexOf('const DEFAULT_PROFILE_AVATAR ='), 'the default avatar is declared first');
    assert.match(server, /shinobi-bot-profiles-news\.cjs/);
});

test('a week later the bots have played more games', () => {
    const create = require('../shinobi-bot-players.cjs');
    const engine = globalThis.ShinobiCombat;
    const shared = { accounts, engine, roster: [], missions: [], offers: new Map(), characterUnlocks: new Map(),
        ranks: [['A', 1]], rankIndexFor: () => 0, levelFor, costOfLevel: level => (level <= 3 ? 250 : 2750),
        maxExperience: 151_500, progressKey: mission => mission.id, rankOf: () => 0, portraitOf: () => undefined, defaultAvatar: '/a.png' };
    const now = create({ ...shared, now: () => today }).list();
    const later = create({ ...shared, now: () => today + 7 * 86_400_000 }).list();
    let moved = 0;
    now.forEach((bot, index) => {
        const a = bot.shinobiArena.ranked; const b = later[index].shinobiArena.ranked;
        assert.ok(b.wins >= a.wins && b.losses >= a.losses, bot.username);
        if (b.wins + b.losses > a.wins + a.losses) moved += 1;
    });
    assert.ok(moved > now.length / 2, `${moved} bots played this week`);
});
