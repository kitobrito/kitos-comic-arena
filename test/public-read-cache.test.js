'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createPublicReadCache } = require('../public-read-cache.cjs');

test('public reads share a cold database request and serve a snapshot during a slow refresh', async () => {
    let stamp = 1;
    let reads = 0;
    let resolveRead;
    const cached = createPublicReadCache(() => {
        reads++;
        return new Promise(resolve => { resolveRead = resolve; });
    }, { freshMs: 100, now: () => stamp });
    const first = cached.read();
    assert.equal(first, cached.read());
    await Promise.resolve();
    resolveRead('first');
    assert.equal(await first, 'first');
    stamp += 101;
    assert.equal(await cached.read(), 'first');
    assert.equal(await cached.read(), 'first');
    assert.equal(reads, 2);
    resolveRead('second');
    await new Promise(setImmediate);
    assert.equal(await cached.read(), 'second');
});

test('an outage reuses a stale snapshot and retries after backoff', async () => {
    let stamp = 1;
    let reads = 0;
    let unavailable = false;
    const cached = createPublicReadCache(() => {
        reads++;
        if (unavailable) throw new Error('Database busy');
        return reads;
    }, { freshMs: 100, retryMs: 20, now: () => stamp });
    assert.equal(await cached.read(), 1);
    stamp += 101;
    unavailable = true;
    assert.equal(await cached.read(), 1);
    await new Promise(setImmediate);
    assert.equal(await cached.read(), 1);
    assert.equal(reads, 2);
    stamp += 21;
    unavailable = false;
    assert.equal(await cached.read(), 1);
    await new Promise(setImmediate);
    assert.equal(await cached.read(), 3);
});
