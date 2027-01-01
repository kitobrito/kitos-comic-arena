'use strict';

/* Fantasy Arena character editor, server side (served at /fantasy-arena/editor/).
 *
 * Works like Shinobi Arena's editor (shinobi-editor.cjs): an administrator's changes to a character are saved in
 * the database (ff_character_edits, one document per character) and laid on top of roster.js by
 * character-edits.js, here for online battles and in every page that loads editor/edits.js. Uploaded pictures go in
 * ff_character_edit_art or a persistent disk and are served at editor/art/<id>.<ext>. A saved change reaches new battles straight away,
 * without a deploy; a battle already under way keeps the characters it started with (matchmaking.cjs).
 *
 *   GET    edits.js           character-edits.js and the saved edits, for pages to load after roster.js
 *   GET    art/<file>         an uploaded picture
 *   GET    characters         { saving, edits }
 *   PUT    characters/<id>    save one character's edit (the whole form: unchanged fields are dropped)
 *   DELETE characters/<id>    put one character back as the code wrote them
 *   POST   art                upload a picture (the raw file, PNG, JPG, WEBP or GIF, up to 4 MB)
 *   PUT    unlocks/<id>       { on: true | false }: whether administrators can play this mission character without
 *                             doing the mission (kito, Dec 26). Saved in ff_admin_unlocks, one document per character.
 *                             The Vampire Lord starts switched on. Players who aren't administrators still need the mission.
 *   PUT    tester-unlocks/<id> { on: true | false }: the same switch for invited testers (kito, Dec 29). Saved in
 *                             ff_tester_unlocks. Every mission character starts switched on for testers, as before.
 *
 * Administrators only, like the rest of the arena for now: when the arena opens to everyone, edits.js and art/
 * have to open with it (the changes stay administrators only). No Express: a plain (req, res) handler, so it
 * runs in tests and before the site's body parser.
 */
const fs = require('node:fs');
const { mkdir, readFile, rename, unlink, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const tools = require('./character-edits.js');
const { roster } = require('./roster.js');
const balanceDraft = require('./balance-drafts.cjs');

const EDITS = 'ff_character_edits';
const ART = 'ff_character_edit_art';
const UNLOCKS = 'ff_admin_unlocks';
const TESTER_UNLOCKS = 'ff_tester_unlocks';
const NEWS_POSTS = 'ff_news_posts';
const TOURNAMENT_NEWS = [{
    key: 'ff-arena-tournament-host-rules',
    date: '2026-12-31',
    title: 'More control when you host a tournament',
    paragraphs: [
        'The tournament creator now explains each preset, entry rule, and timer. Open Character bans and team rules to exclude individual fighters, ban pairs or exact teams, or limit how many fighters can use area damage, stuns, or Aether stealing and removal.',
        'For example, set Stuns to Max 2 to prevent a full stun team. Players can review the host’s restrictions before entering.',
    ],
    link: { text: 'Open Fantasy Arena tournaments', href: '/fantasy/tournaments' },
}, {
    key: 'ff-arena-tournament-preview',
    date: '2026-12-31',
    title: 'Fantasy Arena tournaments are open',
    paragraphs: [
        'Open Tournaments from the Fantasy Arena home page or character selection. Quick Cup is a four-player bracket. Chunin Exams uses nine-character rosters and blind bans. Survival Exams uses nine-character rosters and requires a new team after each win.',
        'Host a community tournament or enter an official tournament for a chance to earn Tournament Points, a championship trophy, and cosmetics.',
    ],
    link: { text: 'Open Fantasy Arena tournaments', href: '/fantasy/tournaments' },
}];
// Mission characters administrators can play from the start until someone switches them off (kito, Dec 26).
const ADMIN_UNLOCKED_FROM_THE_START = ['soldier-of-light', 'vampire-lord', 'lich', 'marilith', 'kraken', 'tiamat', 'ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'warmech'];
const { launchState } = require('./launch.cjs');
const { canPlay, isAdmin, isTester, canPreviewRanger } = require('./permissions.cjs');
const rangerTemplate = require('./ranger.cjs');
const updateBarrageText = require('./ranger-barrage.cjs');
const arrowDetails = require('./arrow-details.js');
const PICTURE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const PICTURE_CONTENT_TYPES = Object.fromEntries(Object.entries(PICTURE_TYPES).map(([type, extension]) => [extension, type]));
const MAX_PICTURE = 4 * 1024 * 1024;
const PICTURE_TIMEOUT_MS = 15_000;
const PICTURE_STORE_ERRORS = new Set([
    'MongoOperationTimeoutError', 'MongoNetworkTimeoutError', 'MongoNetworkError', 'MongoServerSelectionError',
]);
const MAX_JSON = 256 * 1024;
const MAX_BALANCE_CONTENT = 240000;
const BALANCE_KEY = /^balance-[a-f0-9-]{36}$/;

function readBody(req, limit) {
    if (Buffer.isBuffer(req.body)) return req.body.length <= limit ? Promise.resolve(req.body)
        : Promise.reject(Object.assign(new Error('too large'), { status: 413 }));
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

async function writePicture(directory, filename, data) {
    await mkdir(directory, { recursive: true });
    const destination = path.join(directory, filename);
    const temporary = destination + '.' + randomUUID() + '.tmp';
    try {
        await writeFile(temporary, data, { flag: 'wx', flush: true });
        await rename(temporary, destination);
    } catch (error) {
        await unlink(temporary).catch(() => {});
        throw error;
    }
}

module.exports = function createFinalFantasyEditor({ resolveUser, getCollection = () => null, withTransaction, retryMs = 5000,
    tournamentPreview = false, pictureDirectory }) {
    const collection = (name) => getCollection(name) || null;
    const moduleText = fs.readFileSync(path.join(__dirname, 'character-edits.js'), 'utf8');
    const moduleVersion = createHash('sha1').update(moduleText).digest('base64url').slice(0, 8);
    let version = 'none';
    let loaded = false;
    let loading = null;
    let balanceWrites = Promise.resolve();
    let draftIndex;
    const pictureReads = new Map();

    function readLegacyPicture(art, filename, id, extension) {
        if (!pictureReads.has(filename)) {
            const read = (async () => {
                const picture = await art.findOne({ _id: id }, { timeoutMS: PICTURE_TIMEOUT_MS });
                if (!picture) return null;
                // Mongo returns a Binary; the test collection returns a Buffer.
                const bytes = Buffer.isBuffer(picture.data) ? picture.data : Buffer.from(picture.data.buffer ?? picture.data);
                if (pictureDirectory && PICTURE_TYPES[picture.type] === extension) {
                    await writePicture(pictureDirectory, filename, bytes).catch(error => {
                        console.warn('Fantasy Arena could not cache an older picture:', error.code || error.name);
                    });
                }
                return { bytes, type: picture.type };
            })().finally(() => pictureReads.delete(filename));
            pictureReads.set(filename, read);
        }
        return pictureReads.get(filename);
    }

    function inBalanceOrder(write) {
        const next = balanceWrites.then(write);
        balanceWrites = next.catch(() => {});
        return next;
    }

    function prepareBalanceDrafts(store) {
        // Keep a single unpublished draft even if more than one server is serving the editor.
        if (!draftIndex) {
            draftIndex = store.createIndex({ draft: 1 }, {
                unique: true, partialFilterExpression: { draft: true }, name: 'one_balance_draft',
            }).catch(error => { draftIndex = null; throw error; });
        }
        return draftIndex;
    }

    async function appendBalanceChange(store, change, session) {
        const key = 'balance-' + randomUUID();
        const append = () => store.updateOne({ draft: true }, {
            $setOnInsert: { _id: key, key }, $push: { changes: change },
        }, { upsert: true, session });
        try { await append(); }
        catch (error) {
            if (session || error.code !== 11000) throw error;
            await append();
        }
    }

    let madeNews = [];
    // Every saved edit, also those set aside while a Rework of that character is live (a roll back brings them back).
    let stored = [];
    // The saved admin switches: character id -> on (true) or off (false). A character with no switch saved uses
    // ADMIN_UNLOCKED_FROM_THE_START.
    let switches = new Map();
    // The same for invited testers. A mission character with no tester switch saved is on: testers had every
    // character before this switch existed (kito, Dec 29).
    let testerSwitches = new Map();
    function adminUnlocks() {
        if (launchState.released()) return [];
        return roster.filter((fighter) => fighter.mission && !fighter.mission.encounter && (switches.has(fighter.id)
            ? switches.get(fighter.id) : ADMIN_UNLOCKED_FROM_THE_START.includes(fighter.id))).map((fighter) => fighter.id);
    }
    function testerUnlocks() {
        if (launchState.released()) return [];
        return roster.filter((fighter) => fighter.mission && !fighter.mission.encounter && (testerSwitches.has(fighter.id) ? testerSwitches.get(fighter.id) : true))
            .map((fighter) => fighter.id);
    }
    function stamp() {
        version = createHash('sha1').update(JSON.stringify([tools.edits(), tools.launched(), madeNews, adminUnlocks(), testerUnlocks(), launchState.released()])).digest('base64url').slice(0, 16);
    }
    function layOn(list, launched) {
        stored = list;
        tools.apply(roster, list, launched);
        stamp();
    }
    tools.apply(roster, []);

    // The saved edits, once the database is there. Tried at start-up and again until it works, so online battles
    // use them even before anyone opens the editor.
    function load() {
        if (loaded) return Promise.resolve(true);
        if (loading) return loading;
        const store = collection(EDITS);
        if (!store) return Promise.resolve(false);
        const unlockStore = collection(UNLOCKS);
        const testerStore = collection(TESTER_UNLOCKS);
        const toMap = (saved) => new Map(saved.filter((entry) => typeof entry.id === 'string').map((entry) => [entry.id, entry.on === true]));
        loading = Promise.all([
            store.find({}, { projection: { _id: 0, updatedAt: 0, updatedBy: 0 } }).toArray(),
            unlockStore ? unlockStore.find({}, { projection: { _id: 0, updatedAt: 0, updatedBy: 0 } }).toArray() : [],
            testerStore ? testerStore.find({}, { projection: { _id: 0, updatedAt: 0, updatedBy: 0 } }).toArray() : [],
        ])
            .then(([list, saved, savedTesters]) => {
                switches = toMap(saved);
                testerSwitches = toMap(savedTesters);
                layOn(list); loaded = true; return true;
            })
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
        if (!canPlay(user)) {
            return send(res, user ? 403 : 401, { error: 'Sign in with an account that can play Fantasy Arena.' });
        }
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/').map((part) => decodeURIComponent(part));
        const method = req.method;
        const rosterScript = method === 'GET' && parts[0] === 'edits.js' && parts.length === 1;
        const rosterArt = method === 'GET' && parts[0] === 'art' && parts.length === 2;
        const pictureUpload = method === 'POST' && parts[0] === 'art' && parts.length === 1;
        const admin = isAdmin(user);
        const newsRoute = parts[0] === 'news' && parts.length === 1;
        const draftRoute = parts[0] === 'news' && parts[1] === 'draft' && parts.length === 2;
        if (newsRoute && !admin && method !== 'GET') return send(res, 403, { error: 'Only administrators can publish news.' });
        if (!admin && !rosterScript && !rosterArt && !newsRoute) {
            return send(res, 403, { error: 'Only administrators can use the character editor.' });
        }
        if (draftRoute) {
            const store = collection(NEWS_POSTS);
            if (!store) return send(res, 503, { error: 'News storage is unavailable right now.' });
            if (method === 'GET') {
                const draft = await store.findOne({ draft: true });
                return send(res, 200, { draft: draft ? balanceDraft.compose(draft) : null });
            }
            if (method !== 'DELETE') return send(res, 405, { error: 'Method not allowed.' });
            if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: 'Manage drafts from Fantasy Arena.' });
            const key = url.searchParams.get('key') || '';
            const revision = Number(url.searchParams.get('revision'));
            if (!BALANCE_KEY.test(key) || !Number.isSafeInteger(revision) || revision < 1) {
                return send(res, 400, { error: 'Select a balance draft to delete.' });
            }
            return inBalanceOrder(async () => {
                const removed = await store.deleteOne({ _id: key, draft: true, changes: { $size: revision } });
                return removed.deletedCount ? send(res, 200, { ok: true })
                    : send(res, 409, { error: 'The draft changed. Reopen it to review the latest version.' });
            });
        }
        if (newsRoute) {
            const store = collection(NEWS_POSTS);
            if (!store) return send(res, 503, { error: 'News storage is unavailable right now.' });
            if (method === 'GET') {
                const posts = await store.find({ draft: { $ne: true } }, { projection: { _id: 0, createdBy: 0 } }).sort({ createdAt: -1, key: -1 }).toArray();
                return send(res, 200, { posts: tournamentPreview ? [...TOURNAMENT_NEWS, ...posts] : posts });
            }
            if (method !== 'POST') return send(res, 405, { error: 'Method not allowed.' });
            if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: 'Publish news from Fantasy Arena.' });
            if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
                return send(res, 415, { error: 'News posts must be submitted as JSON.' });
            }
            let body;
            try {
                body = JSON.parse((await readBody(req, MAX_JSON * 4)).toString('utf8'));
            } catch (error) {
                return send(res, error.status || 400, { error: 'The news post could not be read.' });
            }
            const title = typeof body?.title === 'string' ? body.title.trim() : '';
            const content = typeof body?.content === 'string' ? body.content.trim() : '';
            const isBalance = typeof body?.balanceKey === 'string' && BALANCE_KEY.test(body.balanceKey);
            if (body?.balanceKey !== undefined && (!isBalance || !Number.isSafeInteger(body.revision) || body.revision < 1)) {
                return send(res, 400, { error: 'Select the current balance draft to publish.' });
            }
            const contentLimit = isBalance ? MAX_BALANCE_CONTENT : 6000;
            if (!title || (!content && (!isBalance || body.content !== undefined)) || title.length > 120 || content.length > contentLimit || /[\r\n]/.test(title)) {
                return send(res, 400, { error: `Enter a title up to 120 characters and a post up to ${contentLimit.toLocaleString('en-US')} characters.` });
            }
            const makePost = (key, text) => {
                const createdAt = new Date().toISOString();
                return { key, title, date: createdAt.slice(0, 10), createdAt,
                    paragraphs: text.split(/\r?\n\s*\r?\n/).map(line => line.trim()).filter(Boolean) };
            };
            if (isBalance) return inBalanceOrder(async () => {
                const key = body.balanceKey;
                const entry = await store.findOne({ _id: key });
                if (!entry || (entry.draft && entry.changes.length !== body.revision)) {
                    return send(res, 409, { error: 'The draft changed. Reopen it to review the latest version.' });
                }
                if (!entry.draft) {
                    const { _id, createdBy, ...post } = entry;
                    return send(res, 201, { post });
                }
                const draft = balanceDraft.compose(entry);
                const post = { ...makePost(key, content || draft.content), sections: draft.sections };
                const result = await store.replaceOne({ _id: key, draft: true, changes: { $size: draft.revision } },
                    { ...post, createdBy: user.username });
                return result.matchedCount ? send(res, 201, { post })
                    : send(res, 409, { error: 'The draft changed. Reopen it to review the latest version.' });
            });
            // The same submission can be safely retried if a response was lost.
            const request = typeof body.request === 'string' && /^[a-f0-9-]{36}$/.test(body.request) ? body.request : randomUUID();
            const key = 'admin-' + request;
            const post = makePost(key, content);
            await store.updateOne({ _id: key }, { $setOnInsert: { ...post, createdBy: user.username } }, { upsert: true });
            const stored = await store.findOne({ _id: key });
            if (stored?.createdBy !== user.username) return send(res, 409, { error: 'Start a new post and try again.' });
            const { _id, createdBy, ...published } = stored;
            return send(res, 201, { post: published });
        }
        if (!loaded && !rosterArt && !pictureUpload) await load();

        if (rosterScript) {
            const tester = isTester(user);
            const preview = canPreviewRanger(user);
            const etag = `"${moduleVersion}-${version}-${Number(admin)}${Number(tester)}${Number(launchState.released())}"`;
            if (!preview && req.headers['if-none-match'] === etag) { res.statusCode = 304; res.setHeader('ETag', etag); return res.end(); }
            let previewLine = '';
            if (preview) {
                const archived = await collection('ff_made_characters')?.findOne({ _id: 'approval-ranger' }, { timeoutMS: 1000 }).catch(() => null);
                const ranger = updateBarrageText(structuredClone(archived?.fighter?.id === 'ranger' ? archived.fighter : rangerTemplate));
                ranger.allowIron ??= true;
                ranger.immediateBounce ??= false;
                if (ranger.allowIron && ranger.passive.description === rangerTemplate.passive.description) {
                    ranger.passive.description = ranger.passive.description.replace('a random elemental arrow', 'a random arrow (including Iron)');
                }
                ranger.skills[0].ammunition = arrowDetails(ranger.skills[0].effects[0]);
                delete ranger.mission;
                delete ranger.unlock;
                previewLine = `globalThis.FFArenaPrivateFighter = ${JSON.stringify(ranger)};\n`;
            }
            // Both lists go to administrators and testers, so the mission box can say who a character is open to.
            const unlockLine = `globalThis.FFArenaReleased = ${launchState.released()};\nglobalThis.FFArenaAdminUnlock = ${JSON.stringify({ admin, ids: adminUnlocks(), tester, testerIds: testerUnlocks() })};`;
            return send(res, 200, `${moduleText}\nglobalThis.FFArenaMadeNews = ${JSON.stringify(madeNews)};\nglobalThis.FFArenaEdits.apply(globalThis.FFArenaRoster.roster, ${JSON.stringify(tools.edits())}, ${JSON.stringify(tools.launched())});\n${unlockLine}\n${previewLine}`,
                { 'Content-Type': 'text/javascript; charset=utf-8', Vary: 'Cookie', ...(preview ? {} : { 'Cache-Control': 'private, no-cache', ETag: etag }) });
        }
        if (rosterArt) {
            const match = /^([a-f0-9]{24})\.(png|jpg|webp|gif)$/.exec(parts[1]);
            if (!match) return send(res, 404, { error: 'Not found.' });
            const headers = { 'Content-Type': PICTURE_CONTENT_TYPES[match[2]],
                'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
            if (pictureDirectory) {
                try {
                    const bytes = await readFile(path.join(pictureDirectory, match[0]));
                    return send(res, 200, bytes, headers);
                } catch (error) {
                    if (error.code !== 'ENOENT') throw error;
                }
            }
            const art = collection(ART);
            if (!art) return send(res, 404, { error: 'Not found.' });
            const picture = await readLegacyPicture(art, match[0], match[1], match[2]);
            if (!picture) return send(res, 404, { error: 'Not found.' });
            return send(res, 200, picture.bytes, { ...headers, 'Content-Type': picture.type });
        }
        if (method === 'GET' && parts[0] === 'characters' && parts.length === 1) {
            return send(res, 200, { ok: true, saving: Boolean(collection(EDITS)), edits: tools.edits(), adminUnlocks: adminUnlocks(), testerUnlocks: testerUnlocks() });
        }
        if (method === 'PUT' && (parts[0] === 'unlocks' || parts[0] === 'tester-unlocks') && parts.length === 2) {
            const forTesters = parts[0] === 'tester-unlocks';
            const store = collection(forTesters ? TESTER_UNLOCKS : UNLOCKS);
            if (!store) return send(res, 503, { error: 'The database is not connected, so the switch cannot be saved.' });
            const id = parts[1];
            const fighter = roster.find((entry) => entry.id === id);
            if (!fighter) return send(res, 404, { error: 'Character not found.' });
            if (!fighter.mission) return send(res, 400, { error: 'This character is unlocked from the start already.' });
            if (fighter.mission.encounter) return send(res, 403, { error: 'Astos can only be unlocked by clearing his trial.' });
            let body;
            try { body = JSON.parse((await readBody(req, MAX_JSON)).toString('utf8') || '{}'); } catch (error) {
                return send(res, 400, { error: 'The switch could not be read.' });
            }
            if (typeof body.on !== 'boolean') return send(res, 400, { error: 'Say whether the switch is on or off.' });
            await store.replaceOne({ id }, { id, on: body.on, updatedBy: user.username, updatedAt: new Date() }, { upsert: true });
            (forTesters ? testerSwitches : switches).set(id, body.on);
            stamp();
            return send(res, 200, { ok: true, id, on: body.on, adminUnlocks: adminUnlocks(), testerUnlocks: testerUnlocks() });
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
                const problems = [];
                edit = tools.clean(id, body, problems);
                if (problems.length) return send(res, 400, { error: problems.join(' ') });
            }
            return inBalanceOrder(async () => {
                const empty = tools.isEmpty(edit);
                const news = collection(NEWS_POSTS);
                const after = tools.editedCharacter(id, edit);
                const changesFrom = previous => balanceDraft(tools.editedCharacter(id, previous), after);
                const save = async session => {
                    if (empty) await store.deleteOne({ id }, { session });
                    else await store.replaceOne({ id }, { ...edit, updatedBy: user.username, updatedAt: new Date() }, { upsert: true, session });
                };
                let change;
                let draftAdded = false;
                let savedTogether = false;
                if (news && withTransaction) {
                    await prepareBalanceDrafts(news);
                    const saveAndDraft = () => withTransaction(async session => {
                        const current = await store.findOne({ id }, { session });
                        change = changesFrom(current);
                        await save(session);
                        if (change) await appendBalanceChange(news, change, session);
                        return Boolean(change);
                    });
                    try {
                        try {
                            draftAdded = await saveAndDraft();
                        } catch (error) {
                            // Two admins can start the next draft at once. Reopen the transaction against the winning draft.
                            if (error.code !== 11000 || !error.message.includes('one_balance_draft')) throw error;
                            draftAdded = await saveAndDraft();
                        }
                        savedTogether = true;
                    } catch (error) {
                        // A standalone MongoDB instance cannot use transactions. Keep the editor usable there.
                        if (error.code !== 20 || !error.message.includes('Transaction numbers are only allowed')) throw error;
                    }
                }
                if (!savedTogether) {
                    change = changesFrom(await store.findOne({ id }));
                    if (change && news) await prepareBalanceDrafts(news);
                    await save();
                    if (change && news) {
                        try {
                            await appendBalanceChange(news, change);
                            draftAdded = true;
                        } catch (error) {
                            console.error('Fantasy Arena could not append to the balance draft:', error);
                        }
                    }
                }
                layOn(stored.filter((entry) => entry.id !== id).concat(empty ? [] : [edit]));
                const edits = tools.edits();
                return send(res, 200, { ok: true, edit: edits.find((entry) => entry.id === id) || null, edits,
                    balanceDraft: draftAdded, balanceDraftFailed: Boolean(change && !draftAdded) });
            });
        }
        if (pictureUpload) {
            const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
            const extension = PICTURE_TYPES[type];
            if (!extension) return send(res, 415, { error: 'Pictures must be PNG, JPG, WEBP or GIF.' });
            let data;
            try { data = await readBody(req, MAX_PICTURE); } catch (error) {
                return send(res, error.status || 400, { error: error.status ? 'Pictures can be up to 4 MB.' : 'The picture could not be read.' });
            }
            if (!data.length) return send(res, 400, { error: 'The picture was empty.' });
            const id = createHash('sha1').update(data).digest('hex').slice(0, 24);
            const filename = `${id}.${extension}`;
            const result = { ok: true, path: `editor/art/${filename}` };
            if (pictureDirectory) {
                try {
                    await writePicture(pictureDirectory, filename, data);
                } catch (error) {
                    console.error('Fantasy Arena picture disk write failed:', error);
                    return send(res, 503, { error: 'Picture storage is unavailable. Try uploading the picture again later.' });
                }
                return send(res, 200, result);
            }
            const art = collection(ART);
            if (!art) return send(res, 503, { error: 'The database is not connected, so pictures cannot be saved.' });
            const update = { $setOnInsert: { type, data, uploadedBy: user.username, uploadedAt: new Date() } };
            const savePicture = () => art.updateOne({ _id: id }, update, { upsert: true, timeoutMS: PICTURE_TIMEOUT_MS });
            try {
                await savePicture();
            } catch (error) {
                if (!PICTURE_STORE_ERRORS.has(error.name)) throw error;
                // The first write may already have succeeded. Retrying the same content ID is safe.
                try {
                    await savePicture();
                } catch (retryError) {
                    if (!PICTURE_STORE_ERRORS.has(retryError.name)) throw retryError;
                    console.warn('Fantasy Arena picture upload failed after retry:', retryError.message);
                    return send(res, 503, { error: 'The picture storage connection timed out. Try uploading the same picture again.' });
                }
            }
            return send(res, 200, result);
        }
        return send(res, 404, { error: 'Not found.' });
    }

    const handler = function finalFantasyEditor(req, res) {
        handle(req, res).catch((error) => {
            console.error('Final Fantasy editor error:', error);
            if (!res.headersSent && PICTURE_STORE_ERRORS.has(error.name)) {
                return send(res, 503, { error: 'The editor’s storage connection timed out. Please try again.' });
            }
            if (!res.headersSent) send(res, 500, { error: 'Something went wrong. Please try again.' });
        });
    };
    handler.load = load;
    handler.adminUnlocks = adminUnlocks;
    handler.testerUnlocks = testerUnlocks;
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
