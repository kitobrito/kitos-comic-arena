'use strict';

// Character Maker for Comic Arena and Pokémon Arena (admins only): drafts saved in the database, and Launch
// puts a character straight into the game through the same live layer the character editor uses (stored
// character overrides laid on characters.js, see server.js applyCharacterOverrides). Nothing is written to
// characters.js or pushed to GitHub. A Rework keeps the character as it was so it can be rolled back.
//
//   GET    /:arena/entries                 drafts, live characters and earlier versions
//   POST   /:arena/entries                 a new draft ({ kind: 'new' } or { kind: 'rework', of: id })
//   GET    /:arena/entries/:id             one entry with its draft
//   PUT    /:arena/entries/:id             save the draft
//   DELETE /:arena/entries/:id             throw a draft away
//   POST   /:arena/entries/:id/launch      put it in the game (owners) and post the news
//   POST   /:arena/entries/:id/rollback    put the version before a Rework back (owners)
//   POST   /:arena/entries/:id/retire      take a made character out of the game (owners)
//   POST   /art                            upload a picture (raw body); GET /art/:file serves it
//   GET    /:arena/roster                  the characters in the game, to rework or check names against
const express = require('express');
const { createHash, randomUUID } = require('node:crypto');
const Catalog = require('./scripts/arena-maker-catalog.js');

const ENTRIES = 'arena_made_characters';
const ART = 'arena_maker_art';
const pictureTypes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const ART_FILE = /^[a-f0-9]{24}\.(png|jpg|webp|gif)$/;
const clone = value => JSON.parse(JSON.stringify(value));

module.exports = function createArenaMaker(deps) {
    const {
        resolveUser, getCollection, getCharacters, getStoredOverride, saveOverride, removeOverride, rebuild,
        postNews, owners = process.env.ARENA_MAKER_OWNERS, now = () => new Date(),
    } = deps;
    const router = express.Router();
    const ownerList = String(owners || '').split(',').map(name => name.trim().toLowerCase()).filter(Boolean);
    const isAdmin = user => String(user?.role || '').trim().toLowerCase() === 'admin';
    const isOwner = user => isAdmin(user) && (!ownerList.length || ownerList.includes(String(user.username || '').toLowerCase()));
    const arenaOf = character => (String(character?.arena || character?.universe || '').toLowerCase() === 'pokemon' ? 'pokemon' : 'comic');
    const rosterOf = arena => (getCharacters() || []).filter(character => arenaOf(character) === arena && !character.hidden);

    router.use(async (req, res, next) => {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        if (req.method === 'GET' && /^\/art\//.test(req.path)) return next();
        try {
            const user = await resolveUser(req);
            if (!isAdmin(user)) return res.status(user ? 403 : 401).json({ error: 'Sign in with an administrator account.' });
            req.makerUser = user;
            return next();
        } catch (error) {
            return next(error);
        }
    });
    router.param('arena', (req, res, next, arena) => (Catalog.ARENAS[arena] ? next() : res.status(404).json({ error: 'No such arena.' })));

    const entries = () => getCollection(ENTRIES);
    const view = (entry, user) => ({
        id: entry._id, arena: entry.arena, kind: entry.kind, status: entry.status, of: entry.of || null, name: entry.draft?.name || entry.character?.name || '',
        facePicture: entry.draft?.facePicture || entry.character?.facePicture || '', problems: entry.problems || [],
        createdBy: entry.createdBy, updatedBy: entry.updatedBy, updatedAt: entry.updatedAt, launchedAt: entry.launchedAt || null,
        draft: entry.draft, newsText: entry.newsText || '', owner: isOwner(user),
    });
    function check(arena, body, entry) {
        const base = entry.kind === 'rework' ? (getCharacters() || []).find(c => (c.characterId || c.id) === entry.of) : null;
        if (entry.kind === 'rework' && !base) return { character: null, problems: ['The character being reworked is no longer in the game.'] };
        const ids = (getCharacters() || []).map(c => c.characterId || c.id);
        const own = entry.character && (entry.character.characterId || entry.character.id);
        return Catalog.cleanCharacter(body, { arena, base, ids: ids.filter(id => id !== own) });
    }

    router.get('/:arena/roster', (req, res) => {
        res.json({ roster: rosterOf(req.params.arena).map(c => ({ id: c.characterId || c.id, name: c.name, facePicture: c.facePicture, made: Boolean(c.made) })) });
    });

    router.get('/:arena/entries', async (req, res) => {
        const list = await entries().find({ arena: req.params.arena }).sort({ updatedAt: -1 }).toArray();
        res.json({ entries: list.map(entry => { const out = view(entry, req.makerUser); delete out.draft; return out; }), owner: isOwner(req.makerUser) });
    });

    router.post('/:arena/entries', async (req, res) => {
        const arena = req.params.arena;
        const kind = req.body?.kind === 'rework' ? 'rework' : 'new';
        let draft = { name: '', description: '', skills: [1, 2, 3, 4].map(n => ({ name: '', energy: ['Random'], target: n === 4 ? 'self' : 'single-enemy', cooldown: n === 4 ? 4 : 0,
            classes: n === 4 ? ['Strategic', 'Instant'] : [Catalog.ARENAS[arena].damage[0].name, 'Instant'], effects: n === 4 ? [{ type: 'invulnerable', duration: 1, scope: 'self' }] : [{ type: 'damage', amount: 20 }] })) };
        let of = null;
        if (kind === 'rework') {
            of = String(req.body?.of || '');
            const base = rosterOf(arena).find(c => (c.characterId || c.id) === of);
            if (!base) return res.status(404).json({ error: 'That character isn\'t in this arena.' });
            const open = await entries().findOne({ arena, of, status: 'draft' });
            if (open) return res.status(409).json({ error: `${base.name} already has a Rework in drafts.`, id: open._id });
            draft = Catalog.toBody(base, arena);
        }
        const entry = { _id: randomUUID(), arena, kind, of, status: 'draft', draft, problems: [], createdBy: req.makerUser.username, updatedBy: req.makerUser.username, createdAt: now(), updatedAt: now() };
        await entries().insertOne(entry);
        res.status(201).json({ entry: view(entry, req.makerUser) });
    });

    async function load(req, res) {
        const entry = await entries().findOne({ _id: req.params.id, arena: req.params.arena });
        if (!entry) { res.status(404).json({ error: 'Not found.' }); return null; }
        return entry;
    }

    router.get('/:arena/entries/:id', async (req, res) => {
        const entry = await load(req, res);
        if (!entry) return;
        const base = entry.kind === 'rework' ? (getCharacters() || []).find(c => (c.characterId || c.id) === entry.of) : null;
        res.json({ entry: view(entry, req.makerUser), base: base ? clone(base) : null });
    });

    router.put('/:arena/entries/:id', async (req, res) => {
        const entry = await load(req, res);
        if (!entry) return;
        if (entry.status !== 'draft') return res.status(409).json({ error: 'Only drafts can be changed. Start a Rework to change it again.' });
        const body = req.body?.draft && typeof req.body.draft === 'object' ? req.body.draft : {};
        const { character, problems } = check(entry.arena, body, entry);
        const draft = character ? Catalog.toBody(character, entry.arena) : body;
        const newsText = typeof req.body?.newsText === 'string' ? req.body.newsText.trim().slice(0, 600) : '';
        await entries().updateOne({ _id: entry._id }, { $set: { draft, problems, newsText, updatedBy: req.makerUser.username, updatedAt: now() } });
        res.json({ entry: view({ ...entry, draft, problems, newsText, updatedBy: req.makerUser.username }, req.makerUser) });
    });

    router.delete('/:arena/entries/:id', async (req, res) => {
        const entry = await load(req, res);
        if (!entry) return;
        if (entry.status !== 'draft') return res.status(409).json({ error: 'Only drafts can be thrown away.' });
        await entries().deleteOne({ _id: entry._id });
        res.json({ ok: true });
    });

    // Every change between two versions of a character, as skill ids, for the news post.
    const stable = value => JSON.stringify(value, (key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, k) => (o[k] = v[k], o), {}) : v));
    function changedSkills(before, after) {
        return (after.skills || []).filter(skill => {
            const old = (before?.skills || []).find(s => s.id === skill.id);
            const strip = s => { const c = clone(s); delete c.maker; return c; };
            return !old || stable(strip(old)) !== stable(strip(skill));
        });
    }

    router.post('/:arena/entries/:id/launch', async (req, res) => {
        if (!isOwner(req.makerUser)) return res.status(403).json({ error: 'Only kito can launch characters.' });
        const entry = await load(req, res);
        if (!entry) return;
        if (entry.status !== 'draft') return res.status(409).json({ error: 'This one is not a draft.' });
        const { character, problems } = check(entry.arena, entry.draft, entry);
        if (problems.length) return res.status(422).json({ error: 'Fix these first.', problems });
        const id = character.characterId;
        const base = entry.kind === 'rework' ? clone((getCharacters() || []).find(c => (c.characterId || c.id) === id)) : null;
        const previousOverride = entry.kind === 'rework' ? clone(getStoredOverride(id) || null) : null;
        try {
            await saveOverride({ character, updatedBy: req.makerUser.username });
            rebuild();
        } catch (error) {
            // The live roster could not be built with it: put things back as they were.
            if (previousOverride) await saveOverride({ character: previousOverride, updatedBy: req.makerUser.username }); else await removeOverride(id);
            rebuild();
            return res.status(422).json({ error: `The game could not load this character: ${String(error.message || error).slice(0, 300)}` });
        }
        const live = (getCharacters() || []).find(c => (c.characterId || c.id) === id) || character;
        // The live version this replaces becomes an earlier version.
        await entries().updateMany({ arena: entry.arena, status: 'live', 'character.characterId': id }, { $set: { status: 'replaced', updatedAt: now() } });
        const skills = entry.kind === 'rework' ? changedSkills(base, live) : (live.skills || []);
        const title = entry.kind === 'rework' ? `${live.name} reworked` : Catalog.ARENAS[entry.arena].newsTitle(live.name);
        const paragraphs = [entry.newsText || (entry.kind === 'rework'
            ? `${live.name} has been reworked. Here are the changed skills.`
            : `${live.name} joins the ${Catalog.ARENAS[entry.arena].name}! Here is their kit.`)];
        let newsId = null;
        try {
            newsId = await postNews({
                title, arena: entry.arena, paragraphs, author: req.makerUser.username,
                changes: skills.map(skill => ({ text: `${skill.name}: ${skill.skilldescription}`.slice(0, 500), characterId: id, characterName: live.name, facePicture: live.facePicture, skillId: skill.id, skillName: skill.name, skillimage: skill.skillimage })),
            });
        } catch (error) { console.error('Character Maker news post failed:', error); }
        await entries().updateOne({ _id: entry._id }, { $set: { status: 'live', character, before: base, previousOverride, newsId, launchedAt: now(), launchedBy: req.makerUser.username, updatedAt: now() } });
        res.json({ ok: true, newsId });
    });

    router.post('/:arena/entries/:id/rollback', async (req, res) => {
        if (!isOwner(req.makerUser)) return res.status(403).json({ error: 'Only kito can roll back.' });
        const entry = await load(req, res);
        if (!entry) return;
        if (entry.status !== 'live' || entry.kind !== 'rework') return res.status(409).json({ error: 'Only a live Rework can be rolled back.' });
        const id = entry.character.characterId;
        if (entry.previousOverride) await saveOverride({ character: entry.previousOverride, updatedBy: req.makerUser.username }); else await removeOverride(id);
        rebuild();
        await entries().updateOne({ _id: entry._id }, { $set: { status: 'rolled-back', updatedAt: now() } });
        const name = entry.character.name;
        try { await postNews({ title: `${name}'s Rework rolled back`, arena: entry.arena, author: req.makerUser.username, paragraphs: [`${name} is back to how they played before their latest Rework.`], changes: [] }); } catch (error) { console.error(error); }
        res.json({ ok: true });
    });

    router.post('/:arena/entries/:id/retire', async (req, res) => {
        if (!isOwner(req.makerUser)) return res.status(403).json({ error: 'Only kito can take characters out.' });
        const entry = await load(req, res);
        if (!entry) return;
        if (entry.status !== 'live' || entry.kind !== 'new') return res.status(409).json({ error: 'Only a live made character can be taken out.' });
        await removeOverride(entry.character.characterId);
        rebuild();
        await entries().updateOne({ _id: entry._id }, { $set: { status: 'retired', updatedAt: now() } });
        try { await postNews({ title: `${entry.character.name} taken out`, arena: entry.arena, author: req.makerUser.username, paragraphs: [`${entry.character.name} has been taken out of the game for now.`], changes: [] }); } catch (error) { console.error(error); }
        res.json({ ok: true });
    });

    router.post('/art', express.raw({ type: Object.keys(pictureTypes), limit: '4mb' }), async (req, res) => {
        const ext = pictureTypes[String(req.headers['content-type'] || '').split(';')[0].trim()];
        if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Send a PNG, JPEG, WebP or GIF picture up to 4 MB.' });
        const file = `${createHash('sha256').update(req.body).digest('hex').slice(0, 24)}.${ext}`;
        await getCollection(ART).updateOne({ _id: file }, { $setOnInsert: { _id: file, data: req.body, type: req.headers['content-type'], createdBy: req.makerUser.username, createdAt: now() } }, { upsert: true });
        res.json({ path: `/api/arena-maker/art/${file}` });
    });

    router.get('/art/:file', async (req, res) => {
        if (!ART_FILE.test(req.params.file)) return res.status(404).end();
        const doc = await getCollection(ART).findOne({ _id: req.params.file });
        if (!doc) return res.status(404).end();
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.type(doc.type || 'application/octet-stream');
        res.end(Buffer.from(doc.data.buffer || doc.data));
    });

    router.use((error, req, res, next) => {
        console.error('Character Maker error:', error);
        if (res.headersSent) return next(error);
        return res.status(500).json({ error: 'Something went wrong in the Character Maker.' });
    });
    return router;
};
