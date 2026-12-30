'use strict';

/* Final Fantasy Arena: saved teams (Team Saver, kito's launch list, Dec 30), served at /final-fantasy-arena/teams/.
 *
 * A player keeps up to MAX_TEAMS teams of three, each with a name, and loads one on character select with a tap.
 * They are kept on the account (ff_saved_teams, one document per player), so they follow the player to any device:
 *   { username, teams: [{ name, team: [3 ids] }, ...], updatedAt }
 *
 *   GET  list     { teams: [{ name, team }] }
 *   POST save     { name, team: [3 ids] }   adds the team, or replaces the one with the same name (any case)
 *   POST delete   { name }
 *
 * The page checks whether a loaded team's characters are still unlocked for the player; the server only keeps the
 * ids, so a team saved before a character was renamed or retired still loads what it can.
 * Administrators and invited testers only, like the rest of the arena. No Express: a plain (req, res) handler. */
const { canPlay } = require('./permissions.cjs');

const SAVED = 'ff_saved_teams';
const MAX_TEAMS = 10;
const MAX_NAME = 24;

const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const cleanName = name => String(name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const validTeam = team => Array.isArray(team) && team.length === 3 && new Set(team).size === 3 && team.every(id => typeof id === 'string' && ID.test(id));
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

/** The saved teams in a stored document, cleaned (bad entries are dropped). */
function teamsOf(document) {
    const list = Array.isArray(document?.teams) ? document.teams : [];
    return list.map(entry => ({ name: cleanName(entry?.name), team: Array.isArray(entry?.team) ? entry.team.map(String) : [] }))
        .filter(entry => entry.name && validTeam(entry.team)).slice(0, MAX_TEAMS);
}

module.exports = function createFinalFantasySavedTeams({ resolveUser, getCollection = () => null, now = () => Date.now() } = {}) {
    async function load(store, username) {
        return teamsOf(await store.findOne({ username }, { projection: { _id: 0, teams: 1 } }));
    }
    async function store(username, teams) {
        const collection = getCollection(SAVED);
        await collection.updateOne({ username }, { $set: { username, teams, updatedAt: new Date(now()) } }, { upsert: true });
    }

    async function list(user) {
        const collection = getCollection(SAVED);
        if (!collection?.findOne) return { status: 503, body: { error: 'Saved teams are unavailable right now.' } };
        return { status: 200, body: { teams: await load(collection, user.username), max: MAX_TEAMS } };
    }

    async function save(user, body) {
        const collection = getCollection(SAVED);
        if (!collection?.findOne) return { status: 503, body: { error: 'Saved teams are unavailable right now.' } };
        const name = cleanName(body?.name);
        if (!name) return { status: 400, body: { error: 'Give the team a name.' } };
        if (!validTeam(body?.team)) return { status: 400, body: { error: 'Pick three characters to save a team.' } };
        const teams = await load(collection, user.username);
        const at = teams.findIndex(entry => sameName(entry.name, name));
        const replaced = at >= 0;
        if (replaced) teams[at] = { name, team: body.team.slice() };
        else if (teams.length >= MAX_TEAMS) return { status: 400, body: { error: `You can keep ${MAX_TEAMS} teams. Delete one to save another.`, teams } };
        else teams.push({ name, team: body.team.slice() });
        await store(user.username, teams);
        return { status: 200, body: { teams, replaced, max: MAX_TEAMS } };
    }

    async function remove(user, body) {
        const collection = getCollection(SAVED);
        if (!collection?.findOne) return { status: 503, body: { error: 'Saved teams are unavailable right now.' } };
        const name = cleanName(body?.name);
        const teams = (await load(collection, user.username)).filter(entry => !sameName(entry.name, name));
        await store(user.username, teams);
        return { status: 200, body: { teams, max: MAX_TEAMS } };
    }

    function readBody(req) {
        if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
        return new Promise(resolve => {
            let text = '';
            req.on('data', chunk => { text += chunk; if (text.length > 4_000) req.destroy(); });
            req.on('end', () => { try { resolve(JSON.parse(text || '{}')); } catch { resolve({}); } });
            req.on('error', () => resolve({}));
        });
    }

    return async function handler(req, res) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
        try {
            const user = await resolveUser(req);
            if (!canPlay(user)) return send(user ? 403 : 401, { error: 'Sign in with an account that can open Final Fantasy Arena.' });
            const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
            let result;
            if (req.method === 'GET' && path === '/list') result = await list(user);
            else if (req.method === 'POST' && path === '/save') result = await save(user, await readBody(req));
            else if (req.method === 'POST' && path === '/delete') result = await remove(user, await readBody(req));
            else result = { status: 404, body: { error: 'Not found.' } };
            return send(result.status, result.body);
        } catch (error) {
            console.error('Final Fantasy saved teams:', error.message);
            return send(503, { error: 'Saved teams are unavailable right now.' });
        }
    };
};
module.exports.SAVED = SAVED;
module.exports.MAX_TEAMS = MAX_TEAMS;
module.exports.teamsOf = teamsOf;
module.exports.cleanName = cleanName;
