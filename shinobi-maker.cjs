'use strict';

// Shinobi Arena's Character Maker (admins only). Characters are made from the effects in
// .shinobi-arena/made-characters.js and saved in the database. Launch puts one straight into the game: the server
// lays it on the roster (ShinobiMade.register), battles started from then on play it, the website lists it, and
// players get it the next time the game loads (/shinobi/made-characters.js). Nothing is written to the code.
//
// A Rework starts from a character already in the game. Each skill can keep how it plays now (only its name, text,
// picture, classes, cost and cooldown change) or be rebuilt from effects. Rolling back puts the version before
// the Rework back.
//
//   GET    /maker/roster                 the characters in the game, to rework
//   GET    /maker/entries                drafts, live characters and earlier versions
//   POST   /maker/entries                a new draft ({ kind: 'new' } or { kind: 'rework', of: id })
//   GET    /maker/entries/:id            one entry with its draft
//   PUT    /maker/entries/:id            save the draft (it is checked and the problems come back)
//   DELETE /maker/entries/:id            throw a draft away
//   POST   /maker/entries/:id/launch     put it in the game and post the news (owners)
//   POST   /maker/entries/:id/rollback   put the version before a Rework back (owners)
//   POST   /maker/entries/:id/retire     take a made character out of the game (owners)
//   POST   /maker/art                    upload a picture (raw body); GET /made-art/:file serves it to everyone
//   GET    /maker/catalog.js             the effects, targets and classes, for the maker page
//   GET    /made-characters.js           the launched characters, for the game client
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const ENTRIES = 'shinobi_made_characters';
const ART = 'shinobi_maker_art';
const pictureTypes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const ART_FILE = /^[a-f0-9]{24}\.(png|jpg|webp|gif)$/;
const clone = value => JSON.parse(JSON.stringify(value));
const chakraOf = { 11: 'taijutsu', 24: 'bloodline', 5: 'ninjutsu', 40: 'genjutsu', 3: 'random' };
const slugOf = name => String(name).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9()]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'character';

module.exports = function shinobiMaker(router, deps) {
    const {
        directory, engine, requireSession, getCollection, onChange = () => {},
        owners = process.env.ARENA_MAKER_OWNERS, now = () => new Date(),
        newsCollection = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts',
    } = deps;
    const Made = globalThis.ShinobiMade;
    const { roster } = globalThis.shinobiRoster;
    const ownerList = String(owners || '').split(',').map(name => name.trim().toLowerCase()).filter(Boolean);
    const isAdmin = user => String(user?.role ?? '').trim().toLowerCase() === 'admin';
    const isOwner = user => isAdmin(user) && (!ownerList.length || ownerList.includes(String(user.username || '').toLowerCase()));
    const collection = name => getCollection(name);
    const entries = () => collection(ENTRIES);
    let version = 0;
    let loaded = false;

    const requireAdmin = (req, res, next) => requireSession(req, res, () => {
        if (!isAdmin(req.authUser)) return res.status(403).json({ error: 'Only admins can use the Character Maker.' });
        if (!entries()) return res.status(503).json({ error: 'The database is not available right now. Please try again soon.' });
        return next();
    });
    const handle = fn => (req, res) => Promise.resolve(fn(req, res)).catch(error => {
        console.error('Shinobi Character Maker error:', error);
        if (!res.headersSent) res.status(500).json({ error: 'Something went wrong in the Character Maker. Please try again.' });
    });

    // ---- The live layer: every launched character, laid on the roster in the order they were launched.
    function lay(list) {
        for (const id of [...Made.specs.keys()]) Made.unregister(id);
        Made.register(list);
        engine.syncMade();
        version++;
        onChange();
    }
    async function liveSpecs() {
        const live = await entries().find({ status: 'live' }).sort({ launchedAt: 1 }).toArray();
        return live.map(entry => entry.spec).filter(Boolean);
    }
    async function relay() { lay(await liveSpecs()); }
    async function load() {
        if (!entries()) return false;
        lay(await liveSpecs());
        loaded = true;
        return true;
    }
    async function ensureLoaded() { if (!loaded) await load(); }

    // The character a Rework starts from: as it plays now (the code's version, or the made one if it is made).
    const current = id => roster.find(fighter => fighter.id === id) ?? null;
    const codeVersion = id => Made.original(id) ?? (Made.isMade(id) ? null : current(id));
    const costOf = skill => skill.images.filter(ref => ref.kind === 'page-energy').map(ref => chakraOf[ref.asset]).filter(Boolean);
    const classesOf = skill => String(skill.classes || '').replace(/[.*]/g, '').split(',').map(c => c.trim()).filter(Boolean)
        .map(c => c[0].toUpperCase() + c.slice(1));
    // A draft for a Rework: a made character's own effects, or a code character's skills kept as they play.
    function reworkDraft(fighter) {
        if (Made.isMade(fighter.id)) {
            const spec = clone(Made.specs.get(fighter.id));
            delete spec.id;
            return spec;
        }
        return {
            name: fighter.name, bio: fighter.bio || '', face: '',
            skills: fighter.skills.slice(0, 4).map(skill => ({
                name: skill.name, description: skill.description || '', classes: classesOf(skill), cost: costOf(skill),
                cooldown: Number(skill.cooldown) || 0, target: 'enemy', picture: '', keep: true, effects: [],
            })),
        };
    }
    function check(entry, body) {
        // A Rework of a character in code keeps the code's version as its base (pictures, skills it keeps, extra skills).
        const base = entry.kind === 'rework' ? codeVersion(entry.of) : null;
        if (entry.kind === 'rework' && !current(entry.of)) return { spec: null, problems: ['The character being reworked is no longer in the game.'] };
        const own = entry.kind === 'rework' ? entry.of : entry.characterId;
        const names = roster.filter(fighter => fighter.id !== own).map(fighter => fighter.name);
        const fighterIds = roster.filter(fighter => fighter.id !== own && !fighter.retired && !fighter.squadOf).map(fighter => fighter.id);
        // A character in the code keeps the mission the code gives it; only characters made here get one from the maker.
        const result = Made.clean(base ? { ...body, mission: null } : body, { base, names, fighterIds });
        // Classes the code wrote on a kept skill (Unique and the like) stay as they were.
        if (base) {
            result.spec.skills.forEach((skill, index) => {
                if (!skill.keep) return;
                const raw = body.skills?.[index]?.classes;
                const extra = classesOf(base.skills[index] ?? {}).filter(c => Array.isArray(raw) && raw.includes(c) && !skill.classes.includes(c));
                skill.classes.push(...extra);
            });
        }
        return result;
    }
    const view = (entry, user) => ({
        id: entry._id, kind: entry.kind, status: entry.status, of: entry.of || null, characterId: entry.characterId || entry.of || null,
        name: entry.draft?.name || entry.spec?.name || '', face: entry.draft?.face || entry.spec?.face || '',
        problems: entry.problems || [], newsText: entry.newsText || '',
        createdBy: entry.createdBy, updatedBy: entry.updatedBy, updatedAt: entry.updatedAt, launchedAt: entry.launchedAt || null,
        draft: entry.draft, owner: isOwner(user),
    });
    const artUrl = value => {
        if (typeof value !== 'string') return null;
        return value.startsWith('data:') ? null : `/shinobi/${value.replace(/^\/+/, '')}`;
    };
    const faceOf = fighter => {
        const ref = fighter.images.find(r => r.kind === 'pageborda') ?? fighter.images[0];
        const art = globalThis.shinobiRoster.art;
        const value = ref ? art[ref.asset] : null;
        return typeof value === 'string' && value.startsWith('data:') ? `/shinobi/catalog/art/${ref.asset}` : artUrl(value);
    };

    router.get('/maker/catalog.js', (_req, res) => {
        res.set('Cache-Control', 'no-cache').type('js').send(fs.readFileSync(path.join(directory, 'made-characters.js'), 'utf8'));
    });

    router.get('/made-characters.js', handle(async (req, res) => {
        await ensureLoaded();
        const etag = `"made-${moduleVersion}-${version}"`;
        res.set({ 'Cache-Control': 'private, no-cache', ETag: etag });
        if (req.fresh) return res.sendStatus(304);
        const list = [...Made.specs.values()];
        return res.type('js').send(`${moduleText}\nglobalThis.ShinobiMade.register(${JSON.stringify(list)});\n`);
    }));
    const moduleText = fs.readFileSync(path.join(directory, 'made-characters.js'), 'utf8');
    const moduleVersion = createHash('sha1').update(moduleText).digest('base64url').slice(0, 8);

    router.get('/made-art/:file', handle(async (req, res) => {
        if (!ART_FILE.test(req.params.file) || !collection(ART)) return res.sendStatus(404);
        const picture = await collection(ART).findOne({ _id: req.params.file });
        if (!picture) return res.sendStatus(404);
        res.set('Cache-Control', 'public, max-age=31536000, immutable').type(picture.type)
            .send(Buffer.from(picture.data.buffer ?? picture.data));
    }));

    router.get('/maker/roster', requireAdmin, handle(async (_req, res) => {
        await ensureLoaded();
        res.set('Cache-Control', 'no-store').json({
            roster: roster.filter(fighter => !fighter.retired && !fighter.squadOf).map(fighter => ({
                id: fighter.id, name: fighter.name, face: faceOf(fighter), made: Boolean(fighter.made),
                playable: engine.ready.has(fighter.id),
            })),
        });
    }));

    router.get('/maker/entries', requireAdmin, handle(async (req, res) => {
        const list = await entries().find({}).sort({ updatedAt: -1 }).toArray();
        res.set('Cache-Control', 'no-store').json({
            owner: isOwner(req.authUser),
            entries: list.map(entry => { const out = view(entry, req.authUser); delete out.draft; return out; }),
        });
    }));

    router.post('/maker/entries', requireAdmin, express.json({ limit: '64kb' }), handle(async (req, res) => {
        await ensureLoaded();
        const kind = req.body?.kind === 'rework' ? 'rework' : 'new';
        const blank = n => ({
            name: '', description: '', classes: n === 3 ? ['Instant'] : ['Chakra', 'Ranged', 'Instant'], cost: n === 3 ? ['random'] : ['ninjutsu'],
            cooldown: n === 3 ? 4 : 0, target: n === 3 ? 'self' : 'enemy', picture: '', keep: false,
            effects: n === 3 ? [{ type: 'invulnerable', turns: 1, scope: 'target' }] : [{ type: 'damage', amount: 20, kind: 'normal', scope: 'target' }],
        });
        let draft = { name: '', bio: '', face: '', skills: [0, 1, 2, 3].map(blank) };
        let of = null;
        if (kind === 'rework') {
            of = String(req.body?.of || '');
            const fighter = current(of);
            if (!fighter || fighter.retired) return res.status(404).json({ error: 'That character isn\'t in the game.' });
            const open = await entries().findOne({ kind: 'rework', of, status: 'draft' });
            if (open) return res.status(409).json({ error: `${fighter.name} already has a Rework in drafts.`, id: open._id });
            draft = reworkDraft(fighter);
        }
        const user = req.authUser.username;
        const entry = { _id: randomUUID(), kind, of, status: 'draft', draft, problems: [], createdBy: user, updatedBy: user, createdAt: now(), updatedAt: now() };
        await entries().insertOne(entry);
        res.status(201).json({ entry: view(entry, req.authUser) });
    }));

    async function find(req, res) {
        const entry = await entries().findOne({ _id: req.params.id });
        if (!entry) res.status(404).json({ error: 'Not found.' });
        return entry;
    }
    // What the reworked character looks like now, for the page (so it can show what each kept skill does today).
    function baseView(entry) {
        if (entry.kind !== 'rework') return null;
        const fighter = current(entry.of);
        if (!fighter) return null;
        const art = globalThis.shinobiRoster.art;
        const picture = skill => {
            const ref = skill.images.find(r => r.kind !== 'page-energy');
            const value = ref ? art[ref.asset] : null;
            return typeof value === 'string' && value.startsWith('data:') ? `/shinobi/catalog/art/${ref.asset}` : artUrl(value);
        };
        return {
            id: fighter.id, name: fighter.name, face: faceOf(fighter), made: Boolean(Made.isMade(fighter.id)),
            canKeep: !Made.isMade(fighter.id) || Boolean(Made.original(fighter.id)),
            skills: fighter.skills.slice(0, 4).map(skill => ({ name: skill.name, description: skill.description, classes: skill.classes,
                cost: costOf(skill), cooldown: Number(skill.cooldown) || 0, picture: picture(skill) })),
        };
    }

    router.get('/maker/entries/:id', requireAdmin, handle(async (req, res) => {
        await ensureLoaded();
        const entry = await find(req, res);
        if (!entry) return;
        res.set('Cache-Control', 'no-store').json({ entry: view(entry, req.authUser), base: baseView(entry) });
    }));

    router.put('/maker/entries/:id', requireAdmin, express.json({ limit: '256kb' }), handle(async (req, res) => {
        await ensureLoaded();
        const entry = await find(req, res);
        if (!entry) return;
        if (entry.status !== 'draft') return res.status(409).json({ error: 'Only drafts can be changed. Start a Rework to change it again.' });
        const body = req.body?.draft && typeof req.body.draft === 'object' ? req.body.draft : {};
        const { spec, problems } = check(entry, body);
        const draft = spec ?? body;
        const newsText = typeof req.body?.newsText === 'string' ? req.body.newsText.trim().slice(0, 600) : '';
        const user = req.authUser.username;
        await entries().updateOne({ _id: entry._id }, { $set: { draft, problems, newsText, updatedBy: user, updatedAt: now() } });
        res.json({ entry: view({ ...entry, draft, problems, newsText, updatedBy: user, updatedAt: now() }, req.authUser) });
    }));

    router.delete('/maker/entries/:id', requireAdmin, handle(async (req, res) => {
        const entry = await find(req, res);
        if (!entry) return;
        if (entry.status !== 'draft') return res.status(409).json({ error: 'Only drafts can be thrown away.' });
        await entries().deleteOne({ _id: entry._id });
        res.json({ ok: true });
    }));

    // ---- News: Shinobi posts show the character's skills the way the Characters & Skills page does.
    async function postNews({ title, paragraphs, block, author }) {
        const news = collection(newsCollection);
        if (!news) return null;
        const at = now();
        const blocks = [...paragraphs.map(text => ({ type: 'paragraph', text })), ...(block ? [block] : [])];
        const result = await news.insertOne({ title, arena: 'shinobi', paragraphs, blocks, changes: [], author: author || 'Arena Team', createdAt: at, updatedAt: at });
        return result?.insertedId ? String(result.insertedId) : null;
    }
    // A skill changed if anything a player sees or plays did (class order and a kept skill's unused fields don't count).
    const skillKey = skill => JSON.stringify({ name: skill.name, description: skill.description, classes: [...(skill.classes || [])].sort(),
        cost: skill.cost, cooldown: Number(skill.cooldown) || 0, picture: skill.picture || '', keep: Boolean(skill.keep),
        ...(skill.keep ? {} : { target: skill.target, effects: skill.effects }) });
    // How players get a new character, for its launch post.
    function unlockWords(spec) {
        const mission = Made.missionOf(spec, Made.fighter(spec.id) ?? current(spec.id));
        if (!mission) return ' and is available to everyone';
        return `. To unlock them, reach ${Made.CATALOG.ranks[spec.mission.rank]} and finish the mission ${mission.name}: ${mission.objectives[0].replace(/\.$/, '')}`;
    }
    const changedSkillNames = (before, after) => after.skills.filter((skill, index) => {
        const old = before?.skills?.[index];
        return !old || skillKey(old) !== skillKey(skill);
    }).map(skill => skill.name);

    router.post('/maker/entries/:id/launch', requireAdmin, handle(async (req, res) => {
        if (!isOwner(req.authUser)) return res.status(403).json({ error: 'Only kito can launch characters.' });
        await ensureLoaded();
        const entry = await find(req, res);
        if (!entry) return;
        if (entry.status !== 'draft') return res.status(409).json({ error: 'This one is not a draft.' });
        const { spec, problems } = check(entry, entry.draft);
        if (problems.length) return res.status(422).json({ error: 'Fix these first.', problems });
        let id = entry.of;
        if (entry.kind === 'new') {
            const taken = new Set(roster.map(fighter => fighter.id));
            const stem = '/chars/made-' + slugOf(spec.name);
            id = stem;
            for (let n = 2; taken.has(id); n++) id = `${stem}-${n}`;
        }
        spec.id = id;
        const before = entry.kind === 'rework' ? (Made.isMade(id) ? clone(Made.specs.get(id)) : reworkDraft(current(id))) : null;
        const previous = await entries().findOne({ status: 'live', characterId: id });
        // Try it in a real battle first: if the game can't build or play it, nothing changes.
        try {
            Made.register([spec]);
            engine.syncMade();
            const fillers = [...engine.ready.keys()].filter(other => other !== id && !engine.squadOf?.(other)).slice(0, 5);
            const game = engine.create([[id, fillers[0], fillers[1]], fillers.slice(2, 5)], () => 0.5);
            const unit = game.teams[0][0];
            if (!unit.fighter || unit.fighter.name !== spec.name) throw new Error('the character did not load');
            for (let index = 0; index < 4; index++) engine.options(game, unit, index);
        } catch (error) {
            await relay();
            return res.status(422).json({ error: `The game could not load this character: ${String(error.message || error).slice(0, 300)}` });
        }
        const user = req.authUser.username;
        if (previous) await entries().updateOne({ _id: previous._id }, { $set: { status: 'replaced', updatedAt: now() } });
        await entries().updateOne({ _id: entry._id }, { $set: {
            status: 'live', characterId: id, spec, before, previousEntry: previous?._id ?? null, launchedAt: now(), launchedBy: user, updatedAt: now(),
        } });
        await relay();
        let newsId = null;
        try {
            const name = spec.name;
            const changed = entry.kind === 'rework' ? changedSkillNames(before, spec) : [];
            newsId = await postNews({
                author: user,
                title: entry.kind === 'rework' ? `Shinobi Arena: ${name} reworked` : `Shinobi Arena: ${name} joins the battle`,
                paragraphs: [entry.newsText || (entry.kind === 'rework'
                    ? `${name} has been reworked.${changed.length ? ' Here are the changed skills.' : ''}`
                    : `${name} joins Shinobi Arena${unlockWords(spec)}. Here is the full kit.`)],
                block: entry.kind === 'rework'
                    ? (changed.length ? { type: 'character', id, skills: changed } : { type: 'character', id, allSkills: true })
                    : { type: 'character', id, allSkills: true },
            });
            if (newsId) await entries().updateOne({ _id: entry._id }, { $set: { newsId } });
        } catch (error) { console.error('Shinobi Character Maker news post failed:', error); }
        res.json({ ok: true, characterId: id, newsId });
    }));

    router.post('/maker/entries/:id/rollback', requireAdmin, handle(async (req, res) => {
        if (!isOwner(req.authUser)) return res.status(403).json({ error: 'Only kito can roll back.' });
        await ensureLoaded();
        const entry = await find(req, res);
        if (!entry) return;
        if (entry.status !== 'live' || entry.kind !== 'rework') return res.status(409).json({ error: 'Only a live Rework can be rolled back.' });
        await entries().updateOne({ _id: entry._id }, { $set: { status: 'rolled-back', updatedAt: now() } });
        // The version before: an earlier made version comes back live; otherwise the character goes back to the code.
        if (entry.previousEntry) await entries().updateOne({ _id: entry.previousEntry, status: 'replaced' }, { $set: { status: 'live', updatedAt: now() } });
        await relay();
        const name = current(entry.characterId)?.name ?? entry.spec.name;
        try {
            await postNews({ author: req.authUser.username, title: `Shinobi Arena: ${name}'s Rework rolled back`,
                paragraphs: [`${name} is back to how they played before their latest Rework.`],
                block: { type: 'character', id: entry.characterId, allSkills: true } });
        } catch (error) { console.error(error); }
        res.json({ ok: true });
    }));

    router.post('/maker/entries/:id/retire', requireAdmin, handle(async (req, res) => {
        if (!isOwner(req.authUser)) return res.status(403).json({ error: 'Only kito can take characters out.' });
        await ensureLoaded();
        const entry = await find(req, res);
        if (!entry) return;
        if (entry.status !== 'live' || Made.original(entry.characterId) || !Made.isMade(entry.characterId)) {
            return res.status(409).json({ error: 'Only a live character made here (not a Rework of one in the code) can be taken out.' });
        }
        await entries().updateMany({ characterId: entry.characterId, status: { $in: ['live', 'replaced'] } }, { $set: { status: 'retired', updatedAt: now() } });
        await relay();
        try {
            await postNews({ author: req.authUser.username, title: `Shinobi Arena: ${entry.spec.name} taken out`,
                paragraphs: [`${entry.spec.name} has been taken out of Shinobi Arena for now.`] });
        } catch (error) { console.error(error); }
        res.json({ ok: true });
    }));

    router.post('/maker/art', requireAdmin, express.raw({ type: () => true, limit: '4mb' }), handle(async (req, res) => {
        const type = String(req.headers['content-type'] || '').split(';')[0].trim();
        const ext = pictureTypes[type];
        if (!ext || !Buffer.isBuffer(req.body) || !req.body.length || !collection(ART)) {
            return res.status(400).json({ error: 'Send a PNG, JPEG, WebP or GIF picture up to 4 MB.' });
        }
        const file = `${createHash('sha256').update(req.body).digest('hex').slice(0, 24)}.${ext}`;
        await collection(ART).updateOne({ _id: file }, { $setOnInsert: { _id: file, data: req.body, type, createdBy: req.authUser.username, createdAt: now() } }, { upsert: true });
        res.json({ path: `made-art/${file}`, url: `/shinobi/made-art/${file}` });
    }));

    return { load, version: () => version };
};
