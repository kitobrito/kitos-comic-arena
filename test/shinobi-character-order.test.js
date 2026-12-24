'use strict';

// Admins arrange the Characters & Skills page by dragging faces; the saved order is what the website lists.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const test = require('node:test');
const express = require('express');
const { once } = require('node:events');

const directory = path.resolve(__dirname, '../.shinobi-arena');

function fakeOrder() {
    const rows = [];
    return {
        rows,
        findOne: async ({ _id }) => rows.find(row => row._id === _id) ?? null,
        replaceOne: async ({ _id }, doc) => {
            const at = rows.findIndex(row => row._id === _id);
            if (at >= 0) rows[at] = doc; else rows.push(doc);
        },
        deleteOne: async ({ _id }) => { const at = rows.findIndex(row => row._id === _id); if (at >= 0) rows.splice(at, 1); },
    };
}
const noEdits = { find: () => ({ toArray: async () => [] }), findOne: async () => null };

async function serve(t, role, order) {
    const app = express();
    app.use(express.json());
    const session = (req, _res, next) => { req.authUser = { username: 'kito', role }; next(); };
    const router = require('../shinobi-router.cjs')(directory, session, () => null, null, undefined, () => null, session,
        name => ({ shinobi_character_order: order, shinobi_character_edits: noEdits })[name] ?? null);
    app.use('/shinobi', router);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = endpoint => `http://127.0.0.1:${server.address().port}/shinobi/${endpoint}`;
    return { router, url, send: (method, endpoint, body) => fetch(url(endpoint), { method,
        headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }) };
}

test('an admin’s saved order is the order the Characters & Skills page lists', async (t) => {
    const order = fakeOrder();
    const { url, send } = await serve(t, 'admin', order);
    const ids = async () => (await fetch(url('catalog/roster.json')).then(r => r.json())).characters.map(c => c.id);
    const code = await ids();
    const moved = [code[5], code[0], 'not-a-character', code[5]];

    const saved = await send('PUT', 'editor/order', { ids: moved });
    assert.equal(saved.status, 200);
    assert.deepEqual(order.rows[0].ids, [code[5], code[0]]);
    const after = await ids();
    assert.deepEqual(after.slice(0, 2), [code[5], code[0]]);
    // Everyone not placed keeps the code order after them, and nobody is lost.
    assert.deepEqual(after.slice(2), code.filter(id => id !== code[5] && id !== code[0]));
    assert.equal(after.length, code.length);

    assert.equal((await send('DELETE', 'editor/order')).status, 200);
    assert.deepEqual(await ids(), code);
});

test('the order is loaded from the database when the server starts', async (t) => {
    const order = fakeOrder();
    const { router, url } = await serve(t, 'admin', order);
    const code = (await fetch(url('catalog/roster.json')).then(r => r.json())).characters.map(c => c.id);
    order.rows.push({ _id: 'order', ids: [code[3]] });
    await router.loadCharacterEdits();
    const listed = (await fetch(url('catalog/roster.json')).then(r => r.json())).characters.map(c => c.id);
    assert.equal(listed[0], code[3]);
});

test('only admins can change the order', async (t) => {
    const order = fakeOrder();
    const { send } = await serve(t, 'player', order);
    assert.equal((await send('PUT', 'editor/order', { ids: ['/chars/uzumaki-naruto'] })).status, 403);
    assert.equal((await send('DELETE', 'editor/order')).status, 403);
    assert.equal(order.rows.length, 0);
});

test('the characters page offers admins an arrange mode', () => {
    const site = fs.readFileSync(path.resolve(__dirname, '../scripts/shinobi-site.js'), 'utf8');
    assert.match(site, /Arrange characters/);
    assert.match(site, /sendJson\('PUT', '\/shinobi\/editor\/order'/);
    assert.match(site, /if \(isAdmin\(user\)\) tools\.appendChild\(arrangeButton\)/);
});
