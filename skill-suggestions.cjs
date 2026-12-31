'use strict';

// Balance suggestions (kito, Dec 31): on each character's page in all four arenas, a small button in the top-right
// corner of every skill lets a signed-in player who isn't an admin write a balance-change suggestion for that skill.
// Only admins can read them, on /skill-suggestions (one list per arena, new ones first, marked handled when done).
// Everything is checked here on the server: who is writing comes from the session cookie, every suggestion has a
// length limit, each player has a limit per hour and per day, and the text is kept as plain text (pages show it with
// textContent, never as HTML). Fantasy Arena is still private, so only its admins and testers can suggest there.
// Arena Chat mutes and bans don't cover suggestions: the two are kept apart.

const { randomUUID } = require('node:crypto');
const express = require('express');

const ARENAS = ['comic', 'pokemon', 'shinobi', 'fantasy'];
const MIN_TEXT = 10;
const MAX_TEXT = 1000;
const MAX_NAME = 80;
const MAX_ID = 120;
const PER_HOUR = 8;
const PER_DAY = 30;
const LIST_LIMIT = 300;

const keyOf = name => String(name || '').trim().toLowerCase();
const isAdmin = user => String(user?.role || '').trim().toLowerCase() === 'admin';
// Line breaks and tabs stay; other control characters (and the invisible direction marks) are dropped.
const clean = (value, max) => String(value ?? '')
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
const oneLine = (value, max) => clean(value, max).replace(/\s+/g, ' ');
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _./:'()&+-]*$/;
// The skill's key: its id where the page has one, otherwise its name made lowercase with dashes.
const skillKeyOf = (skillId, skillName) => keyOf(skillId) || keyOf(skillName).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const countKey = (characterId, skillKey) => `${keyOf(characterId)}::${skillKey}`;

function createMemoryStore() {
    const data = { suggestions: [] };
    const matches = (doc, query) => Object.entries(query).every(([field, value]) => value === undefined || doc[field] === value);
    return {
        data,
        async ensureIndexes() {},
        async insert(doc) { data.suggestions.push({ ...doc }); },
        async countByUserSince(userKey, since) {
            return data.suggestions.filter(doc => doc.userKey === userKey && doc.createdAt >= since).length;
        },
        async list(query, limit) {
            return data.suggestions.filter(doc => matches(doc, query))
                .sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map(doc => ({ ...doc }));
        },
        async openCounts(arena) {
            const counts = {};
            data.suggestions.filter(doc => doc.arena === arena && doc.status === 'open').forEach(doc => {
                const key = countKey(doc.characterId, doc.skillKey);
                counts[key] = (counts[key] || 0) + 1;
            });
            return counts;
        },
        async openTotals() {
            const totals = Object.fromEntries(ARENAS.map(arena => [arena, 0]));
            data.suggestions.filter(doc => doc.status === 'open').forEach(doc => { totals[doc.arena] += 1; });
            return totals;
        },
        async update(id, set) {
            const found = data.suggestions.find(doc => doc._id === id);
            if (!found) return false;
            Object.assign(found, set);
            return true;
        },
        async remove(id) {
            const before = data.suggestions.length;
            data.suggestions = data.suggestions.filter(doc => doc._id !== id);
            return data.suggestions.length !== before;
        },
    };
}

function createMongoStore(getCollection) {
    const col = () => {
        const collection = getCollection('skill_suggestions');
        if (!collection) throw new Error('Suggestions are unavailable right now.');
        return collection;
    };
    return {
        async ensureIndexes() {
            await col().createIndex({ arena: 1, status: 1, createdAt: -1 });
            await col().createIndex({ userKey: 1, createdAt: -1 });
        },
        async insert(doc) { await col().insertOne(doc); },
        async countByUserSince(userKey, since) { return col().countDocuments({ userKey, createdAt: { $gte: since } }); },
        async list(query, limit) {
            const filter = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined));
            return col().find(filter).sort({ createdAt: -1 }).limit(limit).toArray();
        },
        async openCounts(arena) {
            const rows = await col().aggregate([
                { $match: { arena, status: 'open' } },
                { $group: { _id: { characterId: '$characterId', skillKey: '$skillKey' }, count: { $sum: 1 } } },
            ]).toArray();
            return Object.fromEntries(rows.map(row => [countKey(row._id.characterId, row._id.skillKey), row.count]));
        },
        async openTotals() {
            const rows = await col().aggregate([{ $match: { status: 'open' } }, { $group: { _id: '$arena', count: { $sum: 1 } } }]).toArray();
            const totals = Object.fromEntries(ARENAS.map(arena => [arena, 0]));
            rows.forEach(row => { if (row._id in totals) totals[row._id] = row.count; });
            return totals;
        },
        async update(id, set) { return (await col().updateOne({ _id: id }, { $set: set })).matchedCount > 0; },
        async remove(id) { return (await col().deleteOne({ _id: id })).deletedCount > 0; },
    };
}

// The suggestion an admin sees: everything but the internal lowercase key.
const shown = doc => ({
    id: doc._id, arena: doc.arena, characterId: doc.characterId, characterName: doc.characterName,
    skillKey: doc.skillKey, skillName: doc.skillName, text: doc.text, username: doc.username,
    createdAt: new Date(doc.createdAt).toISOString(), status: doc.status,
    ...(doc.handledBy ? { handledBy: doc.handledBy, handledAt: new Date(doc.handledAt).toISOString() } : {}),
});

/**
 * options.store: createMongoStore(...) or createMemoryStore()
 * options.resolveUser(req): the signed-in user ({ username, role, finalFantasyArenaTester }) or null
 * options.canUseArena(user, arena): may this user see this arena's pages (Fantasy Arena: admins and testers)
 * options.now(): the time in milliseconds (tests)
 */
function createSkillSuggestions(options) {
    const { store, resolveUser } = options;
    const canUseArena = options.canUseArena || (() => true);
    const now = options.now || (() => Date.now());
    const router = express.Router();
    const json = express.json({ limit: '8kb' });

    // A request from another site can't post or change suggestions in the player's name.
    function sameSite(req) {
        const origin = req.get('origin');
        if (!origin) return true;
        try {
            return new URL(origin).host === req.get('host');
        } catch (error) {
            return false;
        }
    }
    const readArena = value => (ARENAS.includes(String(value || '').toLowerCase()) ? String(value).toLowerCase() : null);
    async function who(req) {
        try {
            return (await resolveUser(req)) || null;
        } catch (error) {
            return null;
        }
    }
    const fail = (res, status, error) => res.status(status).json({ error });
    const guard = handler => async (req, res) => {
        try {
            await handler(req, res);
        } catch (error) {
            console.error('Skill suggestions:', error?.message || error);
            if (!res.headersSent) fail(res, 503, 'Suggestions are unavailable right now. Please try again soon.');
        }
    };
    async function requireAdmin(req, res) {
        const user = await who(req);
        if (!user) { fail(res, 401, 'Please sign in.'); return null; }
        if (!isAdmin(user)) { fail(res, 403, 'Only admins can read balance suggestions.'); return null; }
        return user;
    }

    // What the page needs to draw the buttons: may this visitor suggest, and (admins) how many new ones each skill has.
    router.get('/api/skill-suggestions/me', guard(async (req, res) => {
        res.set('Cache-Control', 'no-store');
        const arena = readArena(req.query.arena);
        if (!arena) return fail(res, 400, 'Unknown arena.');
        const user = await who(req);
        if (!user) return res.json({ signedIn: false, admin: false, canSuggest: false, limit: MAX_TEXT });
        const admin = isAdmin(user);
        const body = { signedIn: true, admin, canSuggest: !admin && canUseArena(user, arena), limit: MAX_TEXT };
        if (admin) {
            body.counts = await store.openCounts(arena);
            body.openTotal = Object.values(body.counts).reduce((sum, count) => sum + count, 0);
        }
        res.json(body);
    }));

    router.post('/api/skill-suggestions', json, guard(async (req, res) => {
        if (!sameSite(req)) return fail(res, 403, 'This request has to come from the arena site.');
        const user = await who(req);
        if (!user) return fail(res, 401, 'Please sign in to send a suggestion.');
        if (isAdmin(user)) return fail(res, 403, 'Admins change skills in the editor, so the suggestion box is for players.');
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const arena = readArena(body.arena);
        if (!arena) return fail(res, 400, 'Unknown arena.');
        if (!canUseArena(user, arena)) return fail(res, 403, 'This arena is open to admins and testers only.');
        const characterId = oneLine(body.characterId, MAX_ID);
        const skillName = oneLine(body.skillName, MAX_NAME);
        const skillKey = skillKeyOf(oneLine(body.skillId, MAX_ID), skillName);
        if (!characterId || !ID_PATTERN.test(characterId) || !skillName || !skillKey) return fail(res, 400, 'That skill could not be found.');
        const text = clean(body.text, MAX_TEXT + 1);
        if (text.length < MIN_TEXT) return fail(res, 400, `Please write at least ${MIN_TEXT} characters.`);
        if (text.length > MAX_TEXT) return fail(res, 400, `Please keep it to ${MAX_TEXT} characters.`);
        const userKey = keyOf(user.username);
        const at = now();
        if (await store.countByUserSince(userKey, at - 3600_000) >= PER_HOUR) {
            return fail(res, 429, `You can send ${PER_HOUR} suggestions an hour. Please try again later.`);
        }
        if (await store.countByUserSince(userKey, at - 86_400_000) >= PER_DAY) {
            return fail(res, 429, `You can send ${PER_DAY} suggestions a day. Please try again tomorrow.`);
        }
        const doc = {
            _id: randomUUID(), arena, characterId, characterName: oneLine(body.characterName, MAX_NAME) || characterId,
            skillKey, skillName, text, username: String(user.username), userKey, createdAt: at, status: 'open',
        };
        await store.insert(doc);
        res.status(201).json({ ok: true, id: doc._id });
    }));

    // Admins: the list for one arena, newest first. status: open (default), handled or all.
    router.get('/api/skill-suggestions', guard(async (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!(await requireAdmin(req, res))) return;
        const arena = readArena(req.query.arena);
        if (!arena) return fail(res, 400, 'Unknown arena.');
        const status = ['open', 'handled', 'all'].includes(req.query.status) ? req.query.status : 'open';
        const characterId = req.query.character ? oneLine(req.query.character, MAX_ID) : undefined;
        const skillKey = req.query.skill ? oneLine(req.query.skill, MAX_ID).toLowerCase() : undefined;
        const docs = await store.list({ arena, status: status === 'all' ? undefined : status, characterId, skillKey }, LIST_LIMIT);
        res.json({ suggestions: docs.map(shown), totals: await store.openTotals() });
    }));

    router.get('/api/skill-suggestions/totals', guard(async (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!(await requireAdmin(req, res))) return;
        res.json({ totals: await store.openTotals() });
    }));

    router.patch('/api/skill-suggestions/:id', json, guard(async (req, res) => {
        if (!sameSite(req)) return fail(res, 403, 'This request has to come from the arena site.');
        const admin = await requireAdmin(req, res);
        if (!admin) return;
        const status = req.body?.status;
        if (status !== 'open' && status !== 'handled') return fail(res, 400, 'Choose handled or open.');
        const set = status === 'handled'
            ? { status, handledBy: String(admin.username), handledAt: now() }
            : { status, handledBy: null, handledAt: null };
        if (!(await store.update(String(req.params.id), set))) return fail(res, 404, 'That suggestion is gone.');
        res.json({ ok: true });
    }));

    router.delete('/api/skill-suggestions/:id', guard(async (req, res) => {
        if (!sameSite(req)) return fail(res, 403, 'This request has to come from the arena site.');
        if (!(await requireAdmin(req, res))) return;
        if (!(await store.remove(String(req.params.id)))) return fail(res, 404, 'That suggestion is gone.');
        res.json({ ok: true });
    }));

    return {
        router,
        async start() {
            try {
                await store.ensureIndexes();
            } catch (error) {
                console.warn('Skill suggestions: indexes not made:', error?.message || error);
            }
        },
    };
}

module.exports = {
    createSkillSuggestions, createMemoryStore, createMongoStore,
    ARENAS, MIN_TEXT, MAX_TEXT, PER_HOUR, PER_DAY,
};
