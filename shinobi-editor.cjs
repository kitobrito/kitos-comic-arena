'use strict';

// The Shinobi Arena character editor's server side (admins only). Edits are stored in the database and laid on
// top of the characters in code by .shinobi-arena/character-edits.js, on the server and in the game client,
// so a saved change reaches new battles and the website straight away, without a deploy.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const EDITS = 'shinobi_character_edits';
// Texts the code has had since the editor arrived (Dec 2026), per character and field (see load()).
const retired = require('./shinobi-editor-retired.json');
const ART = 'shinobi_character_edit_art';
// The order admins arranged the Characters & Skills page in: one document, { _id: 'order', ids: [...] }.
const ORDER = 'shinobi_character_order';
const chakraTypes = ['taijutsu', 'bloodline', 'ninjutsu', 'genjutsu', 'random'];
const pictureTypes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const ART_PATH = /^character-edits\/art\/[a-f0-9]{24}\.(png|jpg|webp|gif)$/;

function text(value, max) {
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : undefined;
}

// Keep only well-formed fields that differ from the character as the code wrote it.
function cleanEdit(fighter, base, body, kinds) {
    const edit = { id: fighter.id, skills: {} };
    const name = text(body.name, 80);
    if (name && name !== base.name) edit.name = name;
    const bio = text(body.bio, 2000);
    if (bio !== undefined && bio !== base.bio) edit.bio = bio;
    if (typeof body.face === 'string' && ART_PATH.test(body.face)) edit.face = body.face;
    // Any role the admin types (the usual role names are only suggestions); empty goes back to the code's role.
    const roles = globalThis.ShinobiRoles;
    const role = text(body.role, 40)?.replace(/\s+/g, ' ');
    if (roles && role && role !== roles.codeRole(fighter.id)) edit.role = role;
    for (const [key, change] of Object.entries(body.skills ?? {})) {
        const index = Number(key);
        const original = base.skills[index];
        if (!Number.isInteger(index) || !original || !change || typeof change !== 'object') continue;
        const out = {};
        const skillName = text(change.name, 80);
        if (skillName && skillName !== original.name) out.name = skillName;
        const description = text(change.description, 3000);
        if (description !== undefined && description !== original.description) out.description = description;
        const classes = text(change.classes, 200);
        if (classes !== undefined && classes !== (original.classes ?? '')) out.classes = classes;
        if (change.cooldown !== undefined && change.cooldown !== '') {
            const cooldown = Math.round(Number(change.cooldown));
            const before = Number(original.cooldown) || 0;
            if (Number.isFinite(cooldown) && cooldown >= 0 && cooldown <= 20 && cooldown !== before) out.cooldown = String(cooldown);
        }
        if (Array.isArray(change.cost)) {
            const cost = change.cost.filter(type => chakraTypes.includes(type)).slice(0, 6);
            const beforeTypes = original.images.filter(ref => ref.kind === 'page-energy')
                .map(ref => ({ 11: 'taijutsu', 24: 'bloodline', 5: 'ninjutsu', 40: 'genjutsu', 3: 'random' })[ref.asset]);
            if (beforeTypes.length !== cost.length || cost.some((type, i) => type !== beforeTypes[i])) out.cost = cost;
        }
        if (typeof change.picture === 'string' && ART_PATH.test(change.picture)) out.picture = change.picture;
        const numbers = (Array.isArray(change.numbers) ? change.numbers : [])
            .map(entry => ({ kind: entry?.kind, from: Math.round(Number(entry?.from)), to: Math.round(Number(entry?.to)) }))
            .filter(entry => kinds.includes(entry.kind) && Number.isFinite(entry.from) && Number.isFinite(entry.to) &&
                entry.from >= 0 && entry.to >= 0 && entry.to <= 999 && entry.from !== entry.to)
            .filter((entry, i, all) => all.findIndex(other => other.kind === entry.kind && other.from === entry.from) === i)
            .slice(0, 20);
        if (numbers.length) out.numbers = numbers;
        if (Object.keys(out).length) edit.skills[index] = out;
    }
    if (!Object.keys(edit.skills).length) delete edit.skills;
    return edit;
}
const isEmpty = edit => Object.keys(edit).every(key => key === 'id' || key === 'from');

module.exports = function mountShinobiEditor(router, { directory, engine, requireSession, getCollection, onChange = () => {} }) {
    const tools = globalThis.ShinobiCharacterEdits;
    const { roster } = globalThis.shinobiRoster;
    const byId = () => new Map(roster.map(fighter => [fighter.id, fighter]));
    const collection = name => getCollection?.(name) ?? null;
    let version = 'none';
    let loaded = false;
    let order = [];

    function laidOn(edits) {
        tools.apply(edits);
        version = createHash('sha1').update(JSON.stringify(tools.edits())).digest('base64url').slice(0, 16);
        onChange();
    }

    async function load() {
        const edits = collection(EDITS);
        if (!edits) return false;
        const list = await edits.find({}, { projection: { _id: 0, updatedAt: 0, updatedBy: 0 } }).toArray();
        // Edits saved before edits remembered the code's text: record what the code says now, so from here on a
        // later code change to one of those fields wins.
        // A field that only repeats text the code itself used to have is not a real edit (it was saved from a form
        // showing the code's text at the time), so it is dropped and the code's current text shows instead.
        for (const [index, edit] of list.entries()) {
            if (edit.from || !tools.original(edit.id)) continue;
            const old = retired[edit.id] ?? {};
            const was = (key, value) => typeof value === 'string' && (old[key] ?? []).includes(value);
            for (const field of ['name', 'bio']) if (was(field, edit[field])) delete edit[field];
            for (const [key, change] of Object.entries(edit.skills ?? {})) {
                for (const field of ['name', 'description', 'classes']) if (was(`${key}.${field}`, change[field])) delete change[field];
                if (!Object.keys(change).length) delete edit.skills[key];
            }
            if (edit.skills && !Object.keys(edit.skills).length) delete edit.skills;
            list[index] = tools.stamp(edit);
            if (isEmpty(list[index])) await edits.deleteOne({ id: edit.id }).catch(() => {});
            else {
                const saved = await edits.findOne({ id: edit.id }).catch(() => null);
                await edits.replaceOne({ id: edit.id },
                    { ...list[index], updatedBy: saved?.updatedBy, updatedAt: saved?.updatedAt }).catch(() => {});
            }
        }
        const saved = await collection(ORDER)?.findOne({ _id: 'order' }).catch(() => null);
        order = Array.isArray(saved?.ids) ? saved.ids.filter(id => typeof id === 'string') : [];
        laidOn(list.filter(edit => !isEmpty(edit)));
        loaded = true;
        return true;
    }

    const requireAdmin = (req, res, next) => requireSession(req, res, () => {
        if (String(req.authUser?.role ?? '').trim().toLowerCase() !== 'admin') {
            return res.status(403).json({ error: 'Only admins can edit characters.' });
        }
        return next();
    });
    const handle = fn => (req, res) => Promise.resolve(fn(req, res)).catch(error => {
        console.error('Shinobi editor error:', error);
        res.status(500).json({ error: 'Something went wrong saving the character. Please try again.' });
    });

    // The game client loads this after the character files: the editor's changes, laid on the same way.
    const moduleText = fs.readFileSync(path.join(directory, 'character-edits.js'), 'utf8');
    // Part of the ETag, so a new version of the module itself also reaches players.
    const moduleVersion = createHash('sha1').update(moduleText).digest('base64url').slice(0, 8);
    router.get('/character-edits.js', (req, res) => {
        const etag = `"${moduleVersion}-${version}"`;
        res.set({ 'Cache-Control': 'private, no-cache', ETag: etag });
        if (req.fresh) return res.sendStatus(304);
        res.type('js').send(`${moduleText}\nglobalThis.ShinobiCharacterEdits.apply(${JSON.stringify(tools.edits())});\n`);
    });

    router.get('/character-edits/art/:file', handle(async (req, res) => {
        const match = /^([a-f0-9]{24})\.(png|jpg|webp|gif)$/.exec(req.params.file);
        const art = collection(ART);
        if (!match || !art) return res.sendStatus(404);
        const picture = await art.findOne({ _id: match[1] });
        if (!picture) return res.sendStatus(404);
        res.set('Cache-Control', 'public, max-age=31536000, immutable').type(picture.type)
            .send(Buffer.from(picture.data.buffer ?? picture.data));
    }));

    function describe(fighter, edit) {
        const base = tools.original(fighter.id);
        const art = globalThis.shinobiRoster.art;
        const url = ref => {
            const value = ref ? art[ref.asset] : undefined;
            if (typeof value !== 'string') return null;
            return value.startsWith('data:') ? `/shinobi/catalog/art/${ref.asset}` : `/shinobi/${value.replace(/^\/+/, '')}`;
        };
        const costOf = skill => skill.images.filter(ref => ref.kind === 'page-energy')
            .map(ref => ({ 11: 'taijutsu', 24: 'bloodline', 5: 'ninjutsu', 40: 'genjutsu', 3: 'random' })[ref.asset]).filter(Boolean);
        const picture = images => images.find(ref => ref.kind !== 'page-energy');
        return {
            id: fighter.id, slug: fighter.id.replace(/^\/chars\//, ''), battleReady: engine.ready.has(fighter.id),
            edited: Boolean(edit), edit: edit ?? null,
            roles: globalThis.ShinobiRoles?.names ?? [],
            original: {
                name: base.name, bio: base.bio, role: globalThis.ShinobiRoles?.codeRole(fighter.id) ?? null,
                face: url(base.images.find(ref => ref.kind === 'pageborda') ?? base.images[0]),
                skills: base.skills.map((skill, index) => ({
                    index, name: skill.name, description: skill.description, classes: skill.classes ?? '',
                    cooldown: Number(skill.cooldown) || 0, cost: costOf(skill), picture: url(picture(skill.images)),
                    numbers: tools.detect(skill.description),
                })),
            },
            current: {
                name: fighter.name, bio: fighter.bio, role: globalThis.ShinobiRoles?.role(fighter) ?? null,
                face: url(fighter.images.find(ref => ref.kind === 'pageborda') ?? fighter.images[0]),
                skills: fighter.skills.map((skill, index) => ({
                    index, name: skill.name, description: skill.description, classes: skill.classes ?? '',
                    cooldown: Number(skill.cooldown) || 0, cost: costOf(skill), picture: url(picture(skill.images)),
                })),
            },
        };
    }

    router.get('/editor/characters', requireAdmin, handle(async (_req, res) => {
        if (!loaded) await load();
        const edits = new Map(tools.edits().map(edit => [edit.id, edit]));
        res.set('Cache-Control', 'no-store').json({
            ok: true, saving: Boolean(collection(EDITS)),
            characters: roster.map(fighter => ({
                id: fighter.id, slug: fighter.id.replace(/^\/chars\//, ''), name: fighter.name,
                battleReady: engine.ready.has(fighter.id), edited: edits.has(fighter.id),
                portrait: describe(fighter, null).current.face,
            })),
        });
    }));

    router.get('/editor/characters/:slug', requireAdmin, handle(async (req, res) => {
        if (!loaded) await load();
        const fighter = byId().get('/chars/' + req.params.slug);
        if (!fighter) return res.status(404).json({ error: 'Character not found.' });
        const edit = tools.edits().find(entry => entry.id === fighter.id);
        res.set('Cache-Control', 'no-store').json({ ok: true, character: describe(fighter, edit) });
    }));

    router.put('/editor/characters/:slug', requireAdmin, handle(async (req, res) => {
        const edits = collection(EDITS);
        if (!edits) return res.status(503).json({ error: 'The database is not connected, so edits cannot be saved.' });
        if (!loaded) await load();
        const fighter = byId().get('/chars/' + req.params.slug);
        if (!fighter) return res.status(404).json({ error: 'Character not found.' });
        // Remember what the code said for each changed field, so a later code change to that field wins.
        const edit = tools.stamp(cleanEdit(fighter, tools.original(fighter.id), req.body ?? {}, tools.kinds));
        if (isEmpty(edit)) await edits.deleteOne({ id: fighter.id });
        else {
            await edits.replaceOne({ id: fighter.id },
                { ...edit, updatedBy: req.authUser.username, updatedAt: new Date() }, { upsert: true });
        }
        const list = tools.edits().filter(entry => entry.id !== fighter.id);
        if (!isEmpty(edit)) list.push(edit);
        laidOn(list);
        const saved = tools.edits().find(entry => entry.id === fighter.id);
        res.json({ ok: true, character: describe(fighter, saved) });
    }));

    router.delete('/editor/characters/:slug', requireAdmin, handle(async (req, res) => {
        const edits = collection(EDITS);
        if (!edits) return res.status(503).json({ error: 'The database is not connected.' });
        if (!loaded) await load();
        const fighter = byId().get('/chars/' + req.params.slug);
        if (!fighter) return res.status(404).json({ error: 'Character not found.' });
        await edits.deleteOne({ id: fighter.id });
        laidOn(tools.edits().filter(entry => entry.id !== fighter.id));
        res.json({ ok: true, character: describe(fighter, null) });
    }));

    // Pictures arrive as the raw file (the site-wide JSON parser only takes small bodies).
    router.post('/editor/art', requireAdmin, express.raw({ type: () => true, limit: '4mb' }), handle(async (req, res) => {
        const art = collection(ART);
        if (!art) return res.status(503).json({ error: 'The database is not connected.' });
        const type = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const extension = pictureTypes[type];
        if (!extension) return res.status(415).json({ error: 'Pictures must be PNG, JPG, WEBP or GIF.' });
        if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'The picture was empty.' });
        const id = createHash('sha1').update(req.body).digest('hex').slice(0, 24);
        await art.updateOne({ _id: id }, { $setOnInsert: { type, data: req.body, uploadedBy: req.authUser.username, uploadedAt: new Date() } }, { upsert: true });
        const file = `character-edits/art/${id}.${extension}`;
        res.json({ ok: true, path: file, url: `/shinobi/${file}` });
    }));

    // Try a skill in a practice battle with the edits on screen (saved or not) and report what happened.
    router.post('/editor/test', requireAdmin, handle(async (req, res) => {
        if (!loaded) await load();
        const fighter = byId().get('/chars/' + String(req.body?.slug ?? ''));
        if (!fighter) return res.status(404).json({ error: 'Character not found.' });
        if (!engine.ready.has(fighter.id)) return res.status(400).json({ error: 'This character is not playable in battles yet.' });
        const index = Number(req.body?.index);
        if (!Number.isInteger(index) || index < 0 || index > 3) {
            return res.status(400).json({ error: 'Only the four main skills can be tried in a practice battle.' });
        }
        const draft = cleanEdit(fighter, tools.original(fighter.id), req.body?.draft ?? {}, tools.kinds);
        const saved = tools.edits();
        // Everything below runs without waiting, so no real battle can run while the draft is laid on.
        try {
            tools.apply(saved.filter(entry => entry.id !== fighter.id).concat(isEmpty(draft) ? [] : [draft]));
            res.json({ ok: true, ...practice(fighter.id, index) });
        } finally {
            tools.apply(saved);
        }
    }));

    function practice(id, index) {
        const fillers = [...engine.ready.keys()].filter(other => other !== id && /\/chars\/(uzumaki-naruto|haruno-sakura|uchiha-sasuke|inuzuka-kiba|aburame-shino|hyuuga-hinata|nara-shikamaru)$/.test(other));
        const fresh = () => {
            const game = engine.create([[id, fillers[0], fillers[1]], [fillers[2], fillers[3], fillers[4]]], () => 0.5);
            game.chakra[0] = Object.fromEntries(engine.chakraTypes.map(type => [type, 9]));
            // Allies start hurt so healing shows; enemies start at full health.
            game.teams[0].forEach(unit => { unit.hp = 50; });
            return game;
        };
        const pick = targets => targets.find(option => option?.side === 1) ?? targets[0];
        const refill = game => {
            game.chakra[0] = Object.fromEntries(engine.chakraTypes.map(type => [type, 9]));
        };
        // Some skills need another skill first (Naruto's Rasengan needs Shadow Clones): try each other skill
        // as a set-up, with a turn in between, when the skill cannot be used at the start.
        let game = fresh();
        let setup = null;
        if (!engine.options(game, game.teams[0][0], index).length) {
            game = null;
            for (let other = 0; other < 4 && !game; other++) {
                if (other === index) continue;
                const trial = fresh();
                const unit = trial.teams[0][0];
                const targets = engine.options(trial, unit, other);
                if (!targets.length) continue;
                engine.cast(trial, unit, other, pick(targets));
                engine.end(trial);
                engine.end(trial);
                refill(trial);
                if (engine.options(trial, unit, index).length) {
                    game = trial;
                    setup = engine.skillName(unit, other, trial);
                }
            }
        }
        if (!game) {
            return { used: false, log: ['This skill could not be used in a practice battle, even after trying each other skill first (it may need something special to happen, or it may only appear in place of another skill).'] };
        }
        const unit = game.teams[0][0];
        const options = engine.options(game, unit, index);
        // A healing or helpful skill goes on a hurt ally (not the user), anything else on an enemy.
        const target = options.find(option => option?.side === 1) ?? options.find(option => option?.side === 0 && option !== unit) ?? options[0];
        const start = game.log.length;
        const hpBefore = game.teams.flat().map(entry => entry.hp);
        engine.cast(game, unit, index, target);
        const shields = game.teams.flat().map(entry => entry.shields);
        engine.end(game);
        engine.end(game);
        engine.end(game);
        const fighters = game.teams.flat();
        return {
            used: true, setup,
            target: typeof target === 'string' ? target : target.fighter.name,
            log: game.log.slice(start),
            health: fighters.map((entry, i) => ({ name: entry.fighter.name, side: entry.side === 0 ? 'ally' : 'enemy',
                before: hpBefore[i], after: entry.hp, defense: shields[i] || 0 }))
                .filter(entry => entry.before !== entry.after || entry.defense),
        };
    }

    // The website's character order (admins drag the faces on Characters & Skills). Only the website's list
    // follows it: the game's own roster keeps its code order, which battles rely on.
    router.put('/editor/order', requireAdmin, handle(async (req, res) => {
        const store = collection(ORDER);
        if (!store) return res.status(503).json({ error: 'The database is not connected, so the order cannot be saved.' });
        if (!loaded) await load();
        const known = byId();
        const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).filter(id => known.has(id)))];
        if (!ids.length) return res.status(400).json({ error: 'Send the characters in the order to show them.' });
        await store.replaceOne({ _id: 'order' }, { _id: 'order', ids, updatedBy: req.authUser.username, updatedAt: new Date() },
            { upsert: true });
        order = ids;
        onChange();
        res.json({ ok: true, ids });
    }));
    router.delete('/editor/order', requireAdmin, handle(async (_req, res) => {
        const store = collection(ORDER);
        if (!store) return res.status(503).json({ error: 'The database is not connected.' });
        await store.deleteOne({ _id: 'order' });
        order = [];
        onChange();
        res.json({ ok: true, ids: [] });
    }));

    // Arranged characters first, in the saved order; any not in it (added since) follow in code order.
    function arrange(list) {
        if (!order.length) return list;
        const place = new Map(order.map((id, index) => [id, index]));
        return list.map((fighter, index) => ({ fighter, index }))
            .sort((a, b) => (place.get(a.fighter.id) ?? order.length + a.index) - (place.get(b.fighter.id) ?? order.length + b.index))
            .map(entry => entry.fighter);
    }

    return { load, arrange };
};
