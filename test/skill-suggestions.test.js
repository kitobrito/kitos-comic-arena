'use strict';

// Balance suggestions (skill-suggestions.cjs): who can send and read them, and the limits the server keeps.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { createSkillSuggestions, createMemoryStore, MAX_TEXT, PER_HOUR } = require('../skill-suggestions.cjs');

const USERS = {
    mog: { username: 'Mog', role: 'player' },
    admin: { username: 'ArenaAdmin', role: 'admin' },
    tester: { username: 'Rydia', role: 'player', finalFantasyArenaTester: true },
};

async function setup() {
    let clock = Date.parse('2026-12-31T05:00:00Z');
    const store = createMemoryStore();
    const suggestions = createSkillSuggestions({
        store,
        resolveUser: async req => USERS[req.headers['x-user']] || null,
        canUseArena: (user, arena) => arena !== 'fantasy' || user.role === 'admin' || user.finalFantasyArenaTester === true,
        now: () => clock,
    });
    const app = express();
    app.use(suggestions.router);
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = async (method, path, { user, body, origin } = {}) => {
        const headers = {};
        if (user) headers['x-user'] = user;
        if (body) headers['content-type'] = 'application/json';
        if (origin) headers.origin = origin;
        const response = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
        return { status: response.status, json: await response.json().catch(() => ({})) };
    };
    return { store, call, close: () => new Promise(resolve => server.close(resolve)), tick: ms => { clock += ms; } };
}

const sample = (extra = {}) => ({ arena: 'comic', characterId: 'iron-man', characterName: 'Iron Man', skillId: 'repulsor-blast',
    skillName: 'Repulsor Blast', text: 'Lower the cooldown to 1, it is too slow.', ...extra });

test('a signed-in player sends a suggestion and only admins can read it', async () => {
    const t = await setup();
    try {
        assert.equal((await t.call('POST', '/api/skill-suggestions', { body: sample() })).status, 401);
        const sent = await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample() });
        assert.equal(sent.status, 201);
        assert.equal((await t.call('GET', '/api/skill-suggestions?arena=comic', { user: 'mog' })).status, 403);
        assert.equal((await t.call('GET', '/api/skill-suggestions?arena=comic')).status, 401);
        const list = await t.call('GET', '/api/skill-suggestions?arena=comic', { user: 'admin' });
        assert.equal(list.status, 200);
        assert.equal(list.json.suggestions.length, 1);
        assert.equal(list.json.suggestions[0].username, 'Mog');
        assert.equal(list.json.suggestions[0].skillKey, 'repulsor-blast');
        assert.equal(list.json.totals.comic, 1);
        assert.equal(list.json.suggestions[0].userKey, undefined);
    } finally { await t.close(); }
});

test('the page learns who may suggest, and admins get new counts per skill', async () => {
    const t = await setup();
    try {
        assert.deepEqual((await t.call('GET', '/api/skill-suggestions/me?arena=shinobi')).json,
            { signedIn: false, admin: false, canSuggest: false, limit: MAX_TEXT });
        assert.equal((await t.call('GET', '/api/skill-suggestions/me?arena=shinobi', { user: 'mog' })).json.canSuggest, true);
        assert.equal((await t.call('GET', '/api/skill-suggestions/me?arena=fantasy', { user: 'mog' })).json.canSuggest, false);
        assert.equal((await t.call('GET', '/api/skill-suggestions/me?arena=fantasy', { user: 'tester' })).json.canSuggest, true);
        assert.equal((await t.call('GET', '/api/skill-suggestions/me?arena=nope', { user: 'mog' })).status, 400);
        // Shinobi skills have no id: the name is the key.
        await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ arena: 'shinobi', characterId: 'kakashi', skillId: '', skillName: 'Lightning Blade!' }) });
        const me = (await t.call('GET', '/api/skill-suggestions/me?arena=shinobi', { user: 'admin' })).json;
        assert.equal(me.admin, true);
        assert.equal(me.canSuggest, false);
        assert.deepEqual(me.counts, { 'kakashi::lightning-blade': 1 });
        assert.equal(me.openTotal, 1);
    } finally { await t.close(); }
});

test('Fantasy Arena takes suggestions from testers only, and admins use the editor instead', async () => {
    const t = await setup();
    try {
        const ff = sample({ arena: 'fantasy', characterId: 'warrior', skillName: 'Cleave' });
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: ff })).status, 403);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'tester', body: ff })).status, 201);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'admin', body: sample() })).status, 403);
    } finally { await t.close(); }
});

test('length, skill and arena are checked, and text is kept as plain text', async () => {
    const t = await setup();
    try {
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ text: 'too short' }) })).status, 400);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ text: 'x'.repeat(MAX_TEXT + 1) }) })).status, 400);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ arena: 'marvel' }) })).status, 400);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ characterId: '<script>' }) })).status, 400);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ skillName: '' }) })).status, 400);
        const html = '<img src=x onerror=alert(1)> make it\u0000 stronger\u202E';
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample({ text: html }) })).status, 201);
        const saved = t.store.data.suggestions[0];
        assert.equal(saved.text, '<img src=x onerror=alert(1)> make it stronger');
    } finally { await t.close(); }
});

test('each player can send a few an hour', async () => {
    const t = await setup();
    try {
        for (let i = 0; i < PER_HOUR; i++) {
            assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample() })).status, 201);
        }
        const limited = await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample() });
        assert.equal(limited.status, 429);
        assert.match(limited.json.error, /an hour/);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'tester', body: sample() })).status, 201);
        t.tick(3600_001);
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample() })).status, 201);
    } finally { await t.close(); }
});

test('admins mark suggestions handled, reopen and delete them; other sites cannot', async () => {
    const t = await setup();
    try {
        const { json } = await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample() });
        assert.equal((await t.call('POST', '/api/skill-suggestions', { user: 'mog', body: sample(), origin: 'https://evil.example' })).status, 403);
        assert.equal((await t.call('PATCH', `/api/skill-suggestions/${json.id}`, { user: 'mog', body: { status: 'handled' } })).status, 403);
        assert.equal((await t.call('PATCH', `/api/skill-suggestions/${json.id}`, { user: 'admin', body: { status: 'handled' }, origin: 'https://evil.example' })).status, 403);
        assert.equal((await t.call('PATCH', `/api/skill-suggestions/${json.id}`, { user: 'admin', body: { status: 'handled' } })).status, 200);
        assert.equal((await t.call('GET', '/api/skill-suggestions?arena=comic', { user: 'admin' })).json.suggestions.length, 0);
        const handled = (await t.call('GET', '/api/skill-suggestions?arena=comic&status=handled', { user: 'admin' })).json.suggestions;
        assert.equal(handled[0].handledBy, 'ArenaAdmin');
        assert.equal((await t.call('PATCH', `/api/skill-suggestions/${json.id}`, { user: 'admin', body: { status: 'open' } })).status, 200);
        const filtered = await t.call('GET', '/api/skill-suggestions?arena=comic&character=iron-man&skill=repulsor-blast', { user: 'admin' });
        assert.equal(filtered.json.suggestions.length, 1);
        assert.equal((await t.call('GET', '/api/skill-suggestions?arena=comic&character=hulk', { user: 'admin' })).json.suggestions.length, 0);
        assert.equal((await t.call('DELETE', `/api/skill-suggestions/${json.id}`, { user: 'mog' })).status, 403);
        assert.equal((await t.call('DELETE', `/api/skill-suggestions/${json.id}`, { user: 'admin' })).status, 200);
        assert.equal((await t.call('DELETE', `/api/skill-suggestions/${json.id}`, { user: 'admin' })).status, 404);
    } finally { await t.close(); }
});

test('the site serves the admins page and the suggestion routes, and keeps the server file private', async () => {
    const { app, isPrivateStaticSourcePath } = require('../server');
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        const page = await fetch(`${base}/skill-suggestions`);
        assert.equal(page.status, 200);
        assert.match(await page.text(), /Balance Suggestions/);
        const me = await fetch(`${base}/api/skill-suggestions/me?arena=comic`);
        assert.deepEqual(await me.json(), { signedIn: false, admin: false, canSuggest: false, limit: MAX_TEXT });
        const sent = await fetch(`${base}/api/skill-suggestions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sample()) });
        assert.equal(sent.status, 401);
        assert.equal((await fetch(`${base}/api/skill-suggestions?arena=comic`)).status, 401);
        assert.equal(isPrivateStaticSourcePath('/skill-suggestions.cjs'), true);
        assert.equal(isPrivateStaticSourcePath('/scripts/skill-suggest.js'), false);
        assert.equal((await fetch(`${base}/scripts/skill-suggest.js`)).status, 200);
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});
