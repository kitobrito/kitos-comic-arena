'use strict';

// The website character editor can change a character's role to any typed text; a later role change in roles.js wins.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const express = require('express');
const { once } = require('node:events');

const directory = path.resolve(__dirname, '../.shinobi-arena');

function fakeCollection() {
    const rows = [];
    return {
        rows,
        find: () => ({ toArray: async () => rows.map(row => ({ ...row })) }),
        findOne: async ({ id }) => rows.find(row => row.id === id) ?? null,
        replaceOne: async ({ id }, doc) => {
            const at = rows.findIndex(row => row.id === id);
            if (at >= 0) rows[at] = doc; else rows.push(doc);
        },
        deleteOne: async ({ id }) => { const at = rows.findIndex(row => row.id === id); if (at >= 0) rows.splice(at, 1); },
    };
}

test('an admin can change a character’s role in the editor, and it shows everywhere', async (t) => {
    const edits = fakeCollection();
    const app = express();
    app.use(express.json());
    const session = (req, _res, next) => { req.authUser = { username: 'kito', role: 'admin' }; next(); };
    app.use('/shinobi', require('../shinobi-router.cjs')(directory, session, () => null, null, undefined,
        () => null, session, name => (name === 'shinobi_character_edits' ? edits : null)));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => { globalThis.ShinobiCharacterEdits.apply([]); return new Promise(resolve => server.close(resolve)); });
    const url = endpoint => `http://127.0.0.1:${server.address().port}/shinobi/${endpoint}`;
    const json = async (endpoint, options) => {
        const response = await fetch(url(endpoint), options);
        const data = await response.json();
        assert.ok(response.ok, JSON.stringify(data));
        return data;
    };
    const roles = globalThis.ShinobiRoles;
    const kiba = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/inuzuka-kiba');
    const code = roles.codeRole(kiba);
    const picked = code === 'Healer' ? 'Tank' : 'Healer';

    const before = await json('editor/characters/inuzuka-kiba');
    assert.equal(before.character.original.role, code);
    assert.equal(before.character.current.role, code);
    assert.ok(before.character.roles.includes(picked));

    const saved = await json('editor/characters/inuzuka-kiba', { method: 'PUT',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: picked }) });
    assert.equal(saved.character.edited, true);
    assert.equal(saved.character.edit.role, picked);
    assert.equal(saved.character.edit.from.role, code);
    assert.equal(saved.character.current.role, picked);
    assert.equal(roles.role(kiba), picked);
    assert.equal(edits.rows[0].role, picked);
    const roster = await json('catalog/roster.json');
    assert.equal(roster.characters.find(fighter => fighter.id === kiba.id).role, picked, 'Characters & Skills page');
    const client = await (await fetch(url('character-edits.js'))).text();
    assert.match(client, new RegExp(`"role":"${picked}"`), 'the game client gets the role too');

    // Picking the original role again (or leaving the box empty) is not an edit.
    const back = await json('editor/characters/inuzuka-kiba', { method: 'PUT',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: code }) });
    assert.equal(back.character.edited, false);
    assert.equal(roles.role(kiba), code);
    const empty = await json('editor/characters/inuzuka-kiba', { method: 'PUT',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: '   ' }) });
    assert.equal(empty.character.edited, false);
    assert.equal(roles.role(kiba), code);

    // Any typed role works, not only the usual names: spaces are tidied and it is cut at 40 characters.
    const typed = await json('editor/characters/inuzuka-kiba', { method: 'PUT',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: '  Beast   Tamer ' }) });
    assert.equal(typed.character.edited, true);
    assert.equal(typed.character.edit.role, 'Beast Tamer');
    assert.equal(typed.character.current.role, 'Beast Tamer');
    assert.equal(roles.role(kiba), 'Beast Tamer');
    const typedRoster = await json('catalog/roster.json');
    assert.equal(typedRoster.characters.find(fighter => fighter.id === kiba.id).role, 'Beast Tamer');
    const long = await json('editor/characters/inuzuka-kiba', { method: 'PUT',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'W'.repeat(60) }) });
    assert.equal(long.character.edit.role, 'W'.repeat(40));
    for (const junk of [42, null, { role: 'Tank' }]) {
        const result = await json('editor/characters/inuzuka-kiba', { method: 'PUT',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: junk }) });
        assert.equal(result.character.edited, false, JSON.stringify(junk));
    }
});

test('a role edit gives way when roles.js later gives that character a new role', (t) => {
    const tools = globalThis.ShinobiCharacterEdits;
    const roles = globalThis.ShinobiRoles;
    t.after(() => tools.apply([]));
    const kiba = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/inuzuka-kiba');
    const code = roles.codeRole(kiba);
    tools.apply([{ id: kiba.id, role: 'Counter', from: { role: code } }]);
    assert.equal(roles.role(kiba), 'Counter');
    tools.apply([{ id: kiba.id, role: 'Counter', from: { role: 'An older role' } }]);
    assert.equal(roles.role(kiba), code, 'the newer code role wins');
    tools.apply([{ id: kiba.id, role: 'Counter' }]);
    assert.equal(roles.role(kiba), 'Counter', 'edits saved without a record are kept');
    tools.apply([{ id: kiba.id, role: 'Beast Tamer', from: { role: code } }]);
    assert.equal(roles.role(kiba), 'Beast Tamer', 'a typed role that is not one of the usual names');
    tools.apply([{ id: kiba.id, role: '  ', from: { role: code } }]);
    assert.equal(roles.role(kiba), code, 'a blank role falls back to the code role');
});
