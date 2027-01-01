'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { once } = require('node:events');
const express = require('express');
const { createLaunchState, createLaunchHandler } = require('../prototypes/final-fantasy-arena/launch.cjs');
const { isAdmin } = require('../prototypes/final-fantasy-arena/permissions.cjs');

function database() {
    let record;
    return {
        findOne: async () => record,
        async findOneAndUpdate(filter, update, options) {
            if (!record && !options.upsert) return null;
            record = { ...record, ...filter, ...update.$set, revision: (record?.revision || 0) + update.$inc.revision };
            return record;
        },
    };
}

test('launch and the maintenance notice persist and can be read by a new process', async () => {
    const store = database();
    const state = createLaunchState({ envPublic: () => false });
    assert.deepEqual(state.status(), { live: false, maintenance: false, revision: 0 });
    assert.deepEqual(await state.change(store, 'maintenance', 'admin'), { live: false, maintenance: true, revision: 1 });
    assert.deepEqual(await state.change(store, 'launch', 'admin'), { live: true, maintenance: false, revision: 2 });
    assert.deepEqual(await state.change(store, 'maintenance', 'another-admin'), { live: true, maintenance: true, revision: 3 });
    const restarted = createLaunchState({ envPublic: () => false });
    assert.deepEqual(await restarted.refresh(store), state.status());
    assert.equal((await store.findOne()).updatedBy, 'another-admin');
    assert.deepEqual(await restarted.change(store, 'launch', 'admin'), { live: true, maintenance: false, revision: 4 });
});

test('launch controls require an actual admin, confirmation, and a request from the Arena origin', async t => {
    const store = database();
    const state = createLaunchState({ envPublic: () => false });
    const app = express();
    let origin;
    app.all('/launch', express.json(), createLaunchHandler({
        getCollection: () => store,
        resolveUser: req => req.get('x-test-role') ? { username: 'tester', role: req.get('x-test-role') } : null,
        isAdmin, requestOrigin: () => origin, state,
    }));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    origin = 'http://127.0.0.1:' + server.address().port;
    const post = (role, body, from = origin) => fetch(origin + '/launch', {
        method: 'POST',
        headers: { Origin: from, 'Content-Type': 'application/json', ...(role ? { 'X-Test-Role': role } : {}) },
        body: JSON.stringify(body),
    });
    assert.equal((await post(null, { action: 'launch', confirm: true })).status, 401);
    assert.equal((await post('player', { action: 'launch', confirm: true })).status, 403);
    assert.equal((await post('admin', { action: 'launch', confirm: true }, 'https://other.example')).status, 403);
    assert.equal((await post('admin', { action: 'launch' })).status, 400);
    assert.equal((await post('admin', { action: 'other', confirm: true })).status, 400);
    assert.equal(await store.findOne(), undefined);
    const posted = await post('admin', { action: 'maintenance', confirm: true });
    assert.equal(posted.status, 200);
    assert.equal((await posted.json()).maintenance, true);
    const status = await fetch(origin + '/launch');
    assert.equal(status.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await status.json(), { live: false, maintenance: true, revision: 1 });
    assert.equal((await post('admin', { action: 'launch', confirm: true })).status, 200);
    assert.deepEqual(await (await fetch(origin + '/launch')).json(), { live: true, maintenance: false, revision: 2 });
});

test('a failed launch write leaves access as it was', async () => {
    const state = createLaunchState({ envPublic: () => false });
    await assert.rejects(state.change({ async findOneAndUpdate() { throw new Error('Offline'); } }, 'launch', 'admin'), /Offline/);
    assert.deepEqual(state.status(), { live: false, maintenance: false, revision: 0 });
});

test('a slow read cannot replace a launch that was just saved', async () => {
    const store = database();
    const initial = createLaunchState({ envPublic: () => false });
    await initial.change(store, 'maintenance', 'admin');
    const old = await store.findOne();
    let release;
    const read = new Promise(resolve => { release = resolve; });
    const state = createLaunchState({ envPublic: () => false });
    const refreshing = state.refresh({ findOne: () => read });
    const launched = await state.change(store, 'launch', 'admin');
    release(old);
    assert.deepEqual(await refreshing, launched);
    assert.deepEqual(state.status(), { live: true, maintenance: false, revision: 2 });
});
