'use strict';

// Bots in the Comic, Pokemon and Shinobi queues borrow a name (and, in Comic and Pokemon, an avatar and record)
// from one shared list. A long list makes the same few names come up less often.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const block = server.slice(server.indexOf('const FAKE_BATTLE_PLAYER_ACCOUNTS = ['), server.indexOf('const POKEMON_BATTLE_PLAYER_ACCOUNTS'));
const accounts = [...block.matchAll(/\{ username: '([^']+)', avatarUrl: '([^']+)', level: (\d+), wins: (\d+), losses: (\d+), streak: (-?\d+) \}/g)]
    .map(([, username, avatarUrl, level, wins, losses, streak]) => ({ username, avatarUrl, level: +level, wins: +wins, losses: +losses, streak: +streak }));

test('there are at least 100 different bot names', () => {
    assert.equal(accounts.length, (block.match(/username:/g) ?? []).length, 'every entry is read');
    assert.ok(accounts.length >= 100, `${accounts.length} names`);
    const names = accounts.map(account => account.username.toLowerCase());
    assert.equal(new Set(names).size, names.length, 'no name repeats');
});

test('bot names never match a character, and every bot looks like a real account', () => {
    const characters = require('../characters');
    require('../.shinobi-arena/roster-data.js');
    const taken = new Set([...characters.map(character => character.name), ...globalThis.shinobiRoster.roster.map(fighter => fighter.name)]
        .map(name => name.toLowerCase()));
    for (const account of accounts) {
        assert.ok(!taken.has(account.username.toLowerCase()), account.username);
        assert.match(account.username, /^[A-Za-z0-9_]{3,16}$/, account.username);
        assert.ok(fs.existsSync(path.join(root, account.avatarUrl.replace(/^\//, ''))), `${account.username}: ${account.avatarUrl}`);
        assert.ok(account.level >= 1 && account.level <= 50, account.username);
        assert.ok(account.wins > 0 && account.losses > 0, account.username);
    }
    const pictures = accounts.map(account => account.avatarUrl.replace(/^\//, ''));
    assert.equal(new Set(pictures).size, pictures.length, 'no two bots share an avatar');
});
