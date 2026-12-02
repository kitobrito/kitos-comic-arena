'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const test = require('node:test');
const express = require('express');

process.env.JWT_SECRET = 'shinobi-load-speed-test-secret';
require('../server');
const makeRouter = require('../shinobi-router.cjs');

test('the game gets a slim roster-data.js with picture links, and unchanged files come back as 304', async t => {
    const app = express();
    app.use(makeRouter(path.resolve(__dirname, '../.shinobi-arena'), (req, _res, next) => {
        req.authUser = { username: 'Kito' };
        next();
    }, () => ({ findOne: async () => null }), null, 60_000, () => null));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = endpoint => `http://127.0.0.1:${server.address().port}/${endpoint}`;

    const response = await fetch(url('roster-data.js'));
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.ok(text.length < 2_000_000, `roster-data.js is ${text.length} bytes`);
    assert.ok(!text.includes('data:image/'), 'no embedded pictures');
    const data = JSON.parse(text.slice('globalThis.shinobiRoster = '.length).trim().replace(/;$/, ''));
    assert.ok(data.roster.length > 200);
    const link = data.art.find(value => value.startsWith('/shinobi/catalog/art/'));
    assert.match(link, /^\/shinobi\/catalog\/art\/\d+\?v=[0-9a-f]{10}$/);

    // The linked picture is the real image, cacheable for a year under its fingerprint.
    const picture = await fetch(url(link.replace('/shinobi/', '')));
    assert.equal(picture.status, 200);
    assert.match(picture.headers.get('content-type'), /^image\//);
    assert.match(picture.headers.get('cache-control'), /immutable/);

    // Revalidating with the content ETag skips the download. (fetch adds Cache-Control: no-cache to conditional
    // requests, which forces a full response; browsers revalidating a cached file send max-age=0.)
    const revalidate = tag => ({ headers: { 'If-None-Match': tag, 'Cache-Control': 'max-age=0' } });
    const etag = response.headers.get('etag');
    assert.equal((await fetch(url('roster-data.js'), revalidate(etag))).status, 304);
    const app_js = await fetch(url('app.js'));
    assert.equal(app_js.headers.get('cache-control'), 'private, no-cache');
    assert.equal(app_js.headers.get('last-modified'), null, 'deploys change file times, so they must not decide caching');
    assert.equal((await fetch(url('app.js'), revalidate(app_js.headers.get('etag')))).status, 304);
});
