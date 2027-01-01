'use strict';

/* Fantasy Arena: character win rates (kito, Dec 29), served at /fantasy-arena/winrates/.
 *
 * Every finished battle is saved in ff_battle_results, one document per battle:
 *   { mode, endedAt, winner, sides: [{ name, bot, team: [ids] }, ...] }
 * Ranked, Quick and Private battles come from matchmaking.cjs when they end (a stand-in player from the shared bot
 * list is saved with bot: true). Practice battles against the computer run in the browser, so the page sends them
 * here when they end (POST practice). Local two-player games aren't saved: both players are the same person.
 *
 * The page shows two views:
 *   players  battles where both sides were real players (Ranked, Quick, Private). Both teams count.
 *   all      every saved battle, bots included: the real players' teams count, a stand-in's or the computer's don't,
 *            so a character's numbers always mean "how often a player wins with them".
 * A character on both teams (a mirror match) gets that battle's win and its loss.
 *
 *   GET  data       { since, battles: { players, all }, characters: [{ id, players: {battles, wins, losses}, all: {...} }] }
 *   POST practice   { team: [3 ids], enemy: [3 ids], won: true|false, turns }
 *
 * Administrators and invited testers only, like the rest of the arena. No Express: a plain (req, res) handler. */
const { roster } = require('./roster.js');
const { isAdmin, isTester } = require('./permissions.cjs');

const RESULTS = 'ff_battle_results';
const MODES = ['ranked', 'quick', 'private', 'practice'];
// One practice result per player this often at most: a battle takes longer than this to play.
const PRACTICE_GAP_MS = 15_000;

const fighterIds = () => roster.map(fighter => fighter.id);
const validTeam = team => Array.isArray(team) && team.length === 3 && new Set(team).size === 3 && team.every(id => typeof id === 'string' && fighterIds().includes(id));

/** The saved form of a finished battle (or null if it can't be counted). */
function resultOf({ mode, winner, sides, endedAt }) {
    if (!MODES.includes(mode) || ![0, 1].includes(winner) || !Array.isArray(sides) || sides.length !== 2) return null;
    if (!sides.every(side => side && typeof side.name === 'string' && Array.isArray(side.team) && side.team.length === 3)) return null;
    return { mode, winner, endedAt: endedAt instanceof Date ? endedAt : new Date(endedAt || Date.now()),
        sides: sides.map(side => ({ name: side.name, bot: side.bot === true, team: side.team.map(String) })) };
}

/** Win and loss counts per character for both views, from saved results. */
function tally(results) {
    const counts = new Map();
    const row = id => {
        if (!counts.has(id)) counts.set(id, { id, players: { battles: 0, wins: 0, losses: 0 }, all: { battles: 0, wins: 0, losses: 0 } });
        return counts.get(id);
    };
    const battles = { players: 0, all: 0 };
    let since = null;
    for (const result of results) {
        if (!result || ![0, 1].includes(result.winner) || !Array.isArray(result.sides) || result.sides.length !== 2) continue;
        const vsPlayer = result.sides.every(side => !side.bot);
        battles.all += 1;
        if (vsPlayer) battles.players += 1;
        const at = result.endedAt ? new Date(result.endedAt) : null;
        if (at && !Number.isNaN(at.getTime()) && (!since || at < since)) since = at;
        result.sides.forEach((side, index) => {
            if (side.bot) return;
            const won = result.winner === index;
            for (const id of new Set(side.team || [])) {
                const entry = row(id);
                for (const view of vsPlayer ? ['players', 'all'] : ['all']) {
                    entry[view].battles += 1;
                    entry[view][won ? 'wins' : 'losses'] += 1;
                }
            }
        });
    }
    return { since, battles, counts };
}

module.exports = function createFinalFantasyWinRates({ resolveUser, getCollection = () => null, now = () => Date.now() } = {}) {
    const lastPractice = new Map(); // username -> when their last practice result was taken

    async function save(result) {
        const clean = resultOf(result);
        if (!clean) return false;
        const store = getCollection(RESULTS);
        if (!store?.insertOne) return false;
        try { await store.insertOne(clean); return true; } catch (error) {
            console.error('Final Fantasy win rates could not save a battle:', error.message);
            return false;
        }
    }

    async function data() {
        const store = getCollection(RESULTS);
        if (!store?.find) return { status: 503, body: { error: 'Win rates are unavailable right now.' } };
        const results = await store.find({}, { projection: { _id: 0, winner: 1, endedAt: 1, 'sides.bot': 1, 'sides.team': 1 } }).toArray();
        const { since, battles, counts } = tally(results);
        // Every character in the roster, also those with no battles yet; a character no longer in the roster
        // still shows if it has battles.
        const ids = [...new Set([...fighterIds(), ...counts.keys()])];
        const characters = ids.map(id => counts.get(id) || { id, players: { battles: 0, wins: 0, losses: 0 }, all: { battles: 0, wins: 0, losses: 0 } });
        return { status: 200, body: { since: since ? since.toISOString() : null, battles, characters } };
    }

    async function playerHistory(name) {
        const store = getCollection(RESULTS);
        if (!store?.find || !store?.aggregate) return null;
        const participant = { name, bot: { $ne: true } };
        const filter = { sides: { $elemMatch: participant }, mode: { $in: MODES }, winner: { $in: [0, 1] } };
        const [matches, totals] = await Promise.all([
            store.find(filter, { projection: { mode: 1, endedAt: 1, winner: 1, sides: 1 } })
                .sort({ endedAt: -1, _id: -1 }).limit(12).toArray(),
            store.aggregate([
                { $match: filter },
                { $unwind: { path: '$sides', includeArrayIndex: 'side' } },
                { $match: { 'sides.name': name, 'sides.bot': { $ne: true } } },
                { $group: { _id: '$mode', battles: { $sum: 1 },
                    wins: { $sum: { $cond: [{ $eq: ['$winner', '$side'] }, 1, 0] } } } },
            ]).toArray(),
        ]);
        return {
            matches: matches.flatMap(match => {
                const own = match.sides.findIndex(side => side.name === name && !side.bot);
                const opponent = match.sides[1 - own];
                return own < 0 || !opponent ? [] : [{
                    mode: match.mode, endedAt: match.endedAt, won: match.winner === own,
                    team: match.sides[own].team, opponent: opponent.name,
                    enemyTeam: opponent.team, computer: opponent.bot === true,
                }];
            }),
            records: Object.fromEntries(totals.map(row => [row._id, { wins: row.wins, losses: row.battles - row.wins }])),
        };
    }

    async function practice(user, body) {
        if (!validTeam(body?.team) || !validTeam(body?.enemy) || typeof body?.won !== 'boolean') {
            return { status: 400, body: { error: 'That battle can\'t be counted.' } };
        }
        if (now() - (lastPractice.get(user.username) || -Infinity) < PRACTICE_GAP_MS) return { status: 200, body: { saved: false } };
        lastPractice.set(user.username, now());
        const saved = await save({ mode: 'practice', winner: body.won ? 0 : 1, endedAt: new Date(now()),
            sides: [{ name: user.username, team: body.team }, { name: 'Computer', bot: true, team: body.enemy }] });
        return { status: 200, body: { saved } };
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

    async function handler(req, res) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
        try {
            const user = await resolveUser(req);
            if (!isAdmin(user) && !isTester(user)) return send(user ? 403 : 401, { error: 'Sign in with an account that can open Fantasy Arena.' });
            const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
            let result;
            if (req.method === 'GET' && path === '/data') result = await data();
            else if (req.method === 'POST' && path === '/practice') result = await practice(user, await readBody(req));
            else result = { status: 404, body: { error: 'Not found.' } };
            return send(result.status, result.body);
        } catch (error) {
            return send(503, { error: 'Win rates are unavailable right now.' });
        }
    }
    // matchmaking.cjs saves each finished online battle through this.
    handler.save = save;
    handler.playerHistory = playerHistory;
    return handler;
};
module.exports.tally = tally;
module.exports.resultOf = resultOf;
module.exports.RESULTS = RESULTS;
