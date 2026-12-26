'use strict';

/* Final Fantasy Arena character editor, server side (served at /final-fantasy-arena/editor/).
 *
 * Works like Shinobi Arena's editor (shinobi-editor.cjs): an administrator's changes to a character are saved in
 * the database (ff_character_edits, one document per character) and laid on top of roster.js by
 * character-edits.js, here for online battles and in every page that loads editor/edits.js. Uploaded pictures go in
 * ff_character_edit_art and are served at editor/art/<id>.<ext>. A saved change reaches new battles straight away,
 * without a deploy; a battle already under way keeps the characters it started with (matchmaking.cjs).
 *
 *   GET    edits.js           character-edits.js and the saved edits, for pages to load after roster.js
 *   GET    art/<file>         an uploaded picture
 *   GET    characters         { saving, edits }
 *   PUT    characters/<id>    save one character's edit (the whole form: unchanged fields are dropped)
 *   DELETE characters/<id>    put one character back as the code wrote them
 *   POST   art                upload a picture (the raw file, PNG, JPG, WEBP or GIF, up to 4 MB)
 *
 * Administrators only, like the rest of the arena for now: when the arena opens to everyone, edits.js and art/
 * have to open with it (the changes stay administrators only). No Express: a plain (req, res) handler, so it
 * runs in tests and before the site's body parser.
 */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const tools = require('./character-edits.js');
const { roster } = require('./roster.js');

const EDITS = 'ff_character_edits';
const ART = 'ff_character_edit_art';
const PICTURE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_PICTURE = 4 * 1024 * 1024;
const MAX_JSON = 256 * 1024;

function readBody(req, limit) {
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

module.exports = function createFinalFantasyEditor({ resolveUser, getCollection = () => null, retryMs = 5000 }) {
    const collection = (name) => getCollection(name) || null;
    const moduleText = fs.readFileSync(path.join(__dirname, 'character-edits.js'), 'utf8');
    const moduleVersion = createHash('sha1').update(moduleText).digest('base64url').slice(0, 8);
    let version = 'none';
    let loaded = false;
    let loading = null;

    let madeNews = [];
    // Every saved edit, also those set aside while a Rework of that character is live (a roll back brings them back).
    let stored = [];
    function layOn(list, launched) {
        stored = list;
        tools.apply(roster, list, launched);
        version = createHash('sha1').update(JSON.stringify([tools.edits(), tools.launched(), madeNews])).digest('base64url').slice(0, 16);
    }
    tools.apply(roster, []);

    // The saved edits, once the database is there. Tried at start-up and again until it works, so online battles
    // use them even before anyone opens the editor.
    function load() {
        if (loaded) return Promise.resolve(true);
        if (loading) return loading;
        const store = collection(EDITS);
        if (!store) return Promise.resolve(false);
        loading = store.find({}, { projection: { _id: 0, updatedAt: 0, updatedBy: 0 } }).toArray()
            .then((list) => { layOn(list); loaded = true; return true; })
            .catch((error) => { console.error('Final Fantasy editor could not load the saved edits:', error.message); return false; })
            .finally(() => { loading = null; });
        return loading;
    }
    if (retryMs) {
        const timer = setInterval(() => { load().then((done) => { if (done) clearInterval(timer); }); }, retryMs);
        timer.unref?.();
        load();
    }

    const send = (res, status, body, headers = {}) => {
        res.statusCode = status;
        for (const [key, value] of Object.entries({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })) {
            res.setHeader(key, value);
        }
        res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };

    async function handle(req, res) {
        const user = await resolveUser(req);
        if (!user || String(user.role || '').trim().toLowerCase() !== 'admin') {
            return send(res, user ? 403 : 401, { error: 'Only administrators can open the Final Fantasy Arena for now.' });
        }
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/').map((part) => decodeURIComponent(part));
        const method = req.method;
        if (!loaded) await load();

        if (method === 'GET' && parts[0] === 'edits.js' && parts.length === 1) {
            const etag = `"${moduleVersion}-${version}"`;
            if (req.headers['if-none-match'] === etag) { res.statusCode = 304; res.setHeader('ETag', etag); return res.end(); }
            return send(res, 200, `${moduleText}\nglobalThis.FFArenaMadeNews = ${JSON.stringify(madeNews)};\nglobalThis.FFArenaEdits.apply(globalThis.FFArenaRoster.roster, ${JSON.stringify(tools.edits())}, ${JSON.stringify(tools.launched())});\n`,
                { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'private, no-cache', ETag: etag });
        }
        if (method === 'GET' && parts[0] === 'art' && parts.length === 2) {
            const match = /^([a-f0-9]{24})\.(png|jpg|webp|gif)$/.exec(parts[1]);
            const art = collection(ART);
            if (!match || !art) return send(res, 404, { error: 'Not found.' });
            const picture = await art.findOne({ _id: match[1] });
            if (!picture) return send(res, 404, { error: 'Not found.' });
            // The database hands back a Binary (its bytes in .buffer); the test stand-in keeps the Buffer itself.
            const bytes = Buffer.isBuffer(picture.data) ? picture.data : Buffer.from(picture.data.buffer ?? picture.data);
            return send(res, 200, bytes,
                { 'Content-Type': picture.type, 'Cache-Control': 'private, max-age=31536000, immutable' });
        }
        if (method === 'GET' && parts[0] === 'characters' && parts.length === 1) {
            return send(res, 200, { ok: true, saving: Boolean(collection(EDITS)), edits: tools.edits() });
        }
        if ((method === 'PUT' || method === 'DELETE') && parts[0] === 'characters' && parts.length === 2) {
            const store = collection(EDITS);
            if (!store) return send(res, 503, { error: 'The database is not connected, so changes cannot be saved.' });
            const id = parts[1];
            if (!tools.original(id)) return send(res, 404, { error: 'Character not found.' });
            if (tools.launched().some((fighter) => fighter.id === id)) {
                return send(res, 409, { error: 'This character was reworked in the character maker. Change them there.' });
            }
            let edit = { id };
            if (method === 'PUT') {
                let body;
                try { body = JSON.parse((await readBody(req, MAX_JSON)).toString('utf8') || '{}'); } catch (error) {
                    return send(res, error.status || 400, { error: error.status ? 'That is too much to save at once.' : 'The changes could not be read.' });
                }
                edit = tools.clean(id, body);
            }
            if (tools.isEmpty(edit)) await store.deleteOne({ id });
            else await store.replaceOne({ id }, { ...edit, updatedBy: user.username, updatedAt: new Date() }, { upsert: true });
            layOn(stored.filter((entry) => entry.id !== id).concat(tools.isEmpty(edit) ? [] : [edit]));
            return send(res, 200, { ok: true, edit: tools.edits().find((entry) => entry.id === id) || null, edits: tools.edits() });
        }
        if (method === 'POST' && parts[0] === 'art' && parts.length === 1) {
            const art = collection(ART);
            if (!art) return send(res, 503, { error: 'The database is not connected, so pictures cannot be saved.' });
            const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
            const extension = PICTURE_TYPES[type];
            if (!extension) return send(res, 415, { error: 'Pictures must be PNG, JPG, WEBP or GIF.' });
            let data;
            try { data = await readBody(req, MAX_PICTURE); } catch (error) {
                return send(res, error.status || 400, { error: error.status ? 'Pictures can be up to 4 MB.' : 'The picture could not be read.' });
            }
            if (!data.length) return send(res, 400, { error: 'The picture was empty.' });
            const id = createHash('sha1').update(data).digest('hex').slice(0, 24);
            await art.updateOne({ _id: id }, { $setOnInsert: { type, data, uploadedBy: user.username, uploadedAt: new Date() } }, { upsert: true });
            return send(res, 200, { ok: true, path: `editor/art/${id}.${extension}` });
        }
        return send(res, 404, { error: 'Not found.' });
    }

    const handler = function finalFantasyEditor(req, res) {
        handle(req, res).catch((error) => {
            console.error('Final Fantasy editor error:', error);
            if (!res.headersSent) send(res, 500, { error: 'Something went wrong saving the character. Please try again.' });
        });
    };
    handler.load = load;
    // The character maker (maker.cjs) hands over the characters it has launched, to lay on the roster with the edits.
    // Their news posts (one per launch) go out with them, for news.js to show first.
    handler.setLaunched = (list, news = madeNews) => { madeNews = news; layOn(stored, list); };
    handler.reload = () => { loaded = false; return load(); };
    // Launching a Rework starts from the character as it was edited, so their saved edits are folded in and cleared.
    handler.clearEdit = async (id) => {
        const store = collection(EDITS);
        if (store) await store.deleteOne({ id });
        layOn(stored.filter((entry) => entry.id !== id));
    };
    return handler;
};
