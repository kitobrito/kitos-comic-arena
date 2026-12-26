'use strict';

/* Final Fantasy Arena: Ranked and Quick games against other players (served at /final-fantasy-arena/api/).
 *
 * Works like Shinobi Arena's queue (shinobi-router.cjs): a player picks a mode and a team and joins the queue.
 * Two players waiting for the same mode are matched. If nobody else is waiting by the time the shared bot wait
 * runs out (the same setting every arena uses), a stand-in player from the site's shared bot list takes the
 * other seat, with that name, picture, level and record, as in the other arenas.
 *
 * The server keeps every battle: its teams, a random seed, who goes first, and every turn. Both browsers
 * rebuild the same battle from those (engine.replay), so the server only stores turns and checks each one
 * before taking it. A turn that runs out of time passes with nothing used. Ranked wins and losses go on the
 * player's account (finalFantasyArena.ranked: wins, losses, experience) with Shinobi Arena's experience rules;
 * quick games keep no record. Battles live in this server's memory: a restart (each deploy) ends them.
 *
 * Administrators only, like the rest of the arena for now. No Express: a plain (req, res) handler, so it runs
 * in tests and before the site's body parser. */
const { randomUUID, randomBytes } = require('node:crypto');
const E = require('./engine.js');
const { roster } = require('./roster.js');

const MODES = ['ranked', 'quick'];
const TURN_MS = 60_000;
// Extra time the server waits past the 60 second clock before passing a turn, so a browser that sends its
// turn as its own clock runs out still gets it in.
const TURN_GRACE_MS = 6_000;
// A player who stops checking in while queued leaves the queue; one who stops checking in during a battle
// (closed the page) loses it after this long.
const QUEUE_IDLE_MS = 45_000;
const BATTLE_IDLE_MS = 5 * 60_000;
// Finished battles are forgotten after this long (the player has seen the result by then).
const FINISHED_MS = 10 * 60_000;

// Levels and experience: the same curve and the same win and loss amounts as Shinobi Arena (shinobi-router.cjs).
const MAX_LEVEL = 50;
const LEVEL_COSTS = [[3, 250], [5, 375], [11, 500], [15, 1000], [20, 1250], [25, 1500], [30, 1750], [35, 2000], [40, 2250], [45, 2500], [49, 2750]];
const MAX_EXPERIENCE = 151_500;
const costOfLevel = level => (level >= MAX_LEVEL ? 0 : LEVEL_COSTS.find(([last]) => level <= last)[1]);
function levelFor(experience) {
    let level = 1;
    let spent = 0;
    while (level < MAX_LEVEL && experience >= spent + costOfLevel(level)) spent += costOfLevel(level++);
    return level;
}
function experienceChange(level, opponentLevel, won) {
    const gap = opponentLevel - level;
    if (gap >= 11) return won ? 750 : 0;
    if (gap >= 6) return won ? 600 : 0;
    if (gap >= 3) return won ? 450 : -25;
    if (gap >= 1) return won ? 350 : -50;
    if (gap <= -6) return won ? 100 : -200;
    if (gap <= -3) return won ? 150 : -200;
    if (gap <= -1) return won ? 200 : -150;
    return won ? 250 : -75;
}
function rankedOf(user) {
    const ranked = user?.finalFantasyArena?.ranked || {};
    const wins = Math.max(0, Math.floor(Number(ranked.wins) || 0));
    const losses = Math.max(0, Math.floor(Number(ranked.losses) || 0));
    const experience = Math.min(MAX_EXPERIENCE, Math.max(0, Math.floor(Number(ranked.experience) || 0)));
    return { wins, losses, experience, level: levelFor(experience) };
}

const avatarOf = url => (typeof url === 'string' && /^(?:https?:\/\/|\/?assets\/)/i.test(url)
    ? (url.startsWith('assets/') ? `/${url}` : url) : null);

module.exports = function createFinalFantasyMatchmaking({ resolveUser, getUsers = () => null, bots = null, now = () => Date.now(), turnMs = TURN_MS } = {}) {
    // Read each time: characters launched from the character maker join the roster while the server runs.
    const fighterIds = () => roster.map(fighter => fighter.id);
    const botAccounts = (bots?.accounts || []).filter(account => /^[A-Za-z0-9_]{3,16}$/.test(String(account?.username || '')));
    const waiting = new Map(); // username -> { mode, team, queuedAt, seen, profile }
    const matches = new Map(); // id -> match
    const current = new Map(); // username -> match id

    const isAdmin = user => String(user?.role || '').trim().toLowerCase() === 'admin';

    function profileOf(user) {
        const ranked = rankedOf(user);
        return { name: user.username, avatarUrl: avatarOf(user?.profile?.avatarUrl), level: ranked.level, wins: ranked.wins, losses: ranked.losses, bot: false };
    }
    // The arena's number one: the real player with the most ranked experience. Their battles show the Crystal Sovereign
    // rank hat in the classic layout (kito, Dec 26). Players with no experience yet are never number one.
    async function isTopPlayer(user) {
        const mine = rankedOf(user).experience;
        if (!mine) return false;
        try {
            const cursor = getUsers()?.find?.({ 'finalFantasyArena.ranked.experience': { $gt: mine } }, { projection: { _id: 1 } });
            if (!cursor?.toArray) return false;
            const above = await (cursor.limit ? cursor.limit(1) : cursor).toArray();
            return above.length === 0;
        } catch { return false; }
    }
    function botProfile(account) {
        // The shared list goes up to level 50, like the ladders it comes from.
        return { name: account.username, avatarUrl: avatarOf(account.avatarUrl), level: Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(account.level) || 1))),
            wins: Math.max(0, Number(account.wins) || 0), losses: Math.max(0, Number(account.losses) || 0), bot: true };
    }
    function randomTeam() {
        const pool = fighterIds();
        const team = [];
        while (team.length < 3) team.push(pool.splice(randomBytes(4).readUInt32LE(0) % pool.length, 1)[0]);
        return team;
    }
    const validTeam = team => Array.isArray(team) && team.length === 3 && new Set(team).size === 3 && team.every(id => fighterIds().includes(id));

    function createMatch(mode, players, teams) {
        const id = randomUUID();
        const match = {
            id, mode, players, teams, seed: randomBytes(4).readUInt32LE(0), firstSide: randomBytes(1)[0] % 2,
            actions: [], createdAt: now(), turnStartedAt: now(), seen: players.map(() => now()), botPlaysAt: 0, result: null, finishedAt: 0,
        };
        // The characters as they are now (with the editor's changes, editor.cjs): a change saved mid-battle waits
        // for the next battle, so the server and both browsers keep replaying the same one.
        match.roster = JSON.parse(JSON.stringify(roster));
        match.game = E.replay(match);
        matches.set(id, match);
        players.forEach(player => { if (!player.bot) current.set(player.name, id); });
        scheduleBot(match);
        return match;
    }

    function scheduleBot(match) {
        const side = E.active(match.game);
        if (!match.players[side]?.bot || match.game.winner !== null) return;
        const min = bots?.minTurnDelay ?? 15_000;
        const max = Math.max(min, bots?.maxTurnDelay ?? 40_000);
        match.botPlaysAt = Math.min(now() + min + Math.floor(Math.random() * (max - min + 1)), match.turnStartedAt + turnMs);
    }

    function record(match, action) {
        E.applyTurn(match.game, action);
        match.actions.push(action);
        match.turnStartedAt = now();
        scheduleBot(match);
    }

    // Moves a battle on: the stand-in player's turn when it's due, a turn whose time ran out, a player who left.
    function advance(match) {
        if (match.game.winner === null) {
            const side = E.active(match.game);
            if (match.players[side].bot && now() >= match.botPlaysAt) {
                const { plan, payment } = E.botPlan(match.game, side);
                record(match, { exchanges: [], plan, payment });
            } else if (now() >= match.turnStartedAt + turnMs + TURN_GRACE_MS) {
                record(match, { exchanges: [], plan: [], payment: [] });
            }
            match.players.forEach((player, index) => {
                if (!player.bot && match.game.winner === null && now() - match.seen[index] > BATTLE_IDLE_MS) record(match, { surrender: index });
            });
        }
        return settle(match);
    }

    // A finished ranked battle: each real player's record and experience change once.
    async function settle(match) {
        if (match.game.winner === null || match.result) return;
        match.finishedAt = now();
        match.result = { winner: match.game.winner, changes: match.players.map(() => null) };
        if (match.mode !== 'ranked') return;
        const users = getUsers();
        await Promise.all(match.players.map(async (player, side) => {
            if (player.bot) return;
            const won = match.game.winner === side;
            const change = experienceChange(player.level, match.players[1 - side].level, won);
            const before = rankedOf(await users?.findOne?.({ username: player.name }));
            const after = { wins: before.wins + (won ? 1 : 0), losses: before.losses + (won ? 0 : 1),
                experience: Math.min(MAX_EXPERIENCE, Math.max(0, before.experience + change)) };
            try {
                await users?.updateOne?.({ username: player.name }, { $set: { 'finalFantasyArena.ranked': after } });
            } catch { /* the result still shows; the record catches up next time */ }
            match.result.changes[side] = { experience: after.experience - before.experience, before: before.level, after: levelFor(after.experience),
                wins: after.wins, losses: after.losses };
        }));
    }

    function tidy() {
        for (const [name, entry] of waiting) if (now() - entry.seen > QUEUE_IDLE_MS) waiting.delete(name);
        for (const [id, match] of matches) {
            if (!match.finishedAt || now() - match.finishedAt < FINISHED_MS) continue;
            matches.delete(id);
            for (const [name, matchId] of current) if (matchId === id) current.delete(name);
        }
    }

    // A waiting player whose bot wait has run out gets a stand-in player.
    function fillWithBot(name) {
        const entry = waiting.get(name);
        if (!entry || !botAccounts.length || now() - entry.queuedAt < (bots?.queueDelay ?? 20_000)) return;
        const account = botAccounts[randomBytes(4).readUInt32LE(0) % botAccounts.length];
        waiting.delete(name);
        createMatch(entry.mode, [entry.profile, botProfile(account)], [entry.team, randomTeam()]);
    }

    function view(name, match, withRoster = false) {
        const side = match.players.findIndex(player => !player.bot && player.name === name);
        return {
            id: match.id, mode: match.mode, side,
            // Who is a stand-in stays hidden, as in the other arenas.
            players: match.players.map(({ bot, ...player }) => player),
            teams: match.teams, seed: match.seed, firstSide: match.firstSide, actions: match.actions,
            // The characters as they were when the match began, sent only when asked, so a page
            // opened before a character launched or was reworked can still replay the battle.
            ...(withRoster ? { roster: match.roster } : {}),
            winner: match.game.winner, turnEndsIn: match.game.winner === null ? Math.max(0, match.turnStartedAt + turnMs - now()) : 0,
            result: match.result && { winner: match.result.winner, change: match.result.changes[side] },
        };
    }

    async function state(user, withRoster = false) {
        const name = user.username;
        fillWithBot(name);
        const entry = waiting.get(name);
        if (entry) entry.seen = now();
        const match = matches.get(current.get(name));
        if (match) {
            const side = match.players.findIndex(player => !player.bot && player.name === name);
            if (side >= 0) match.seen[side] = now();
            await advance(match);
        }
        return {
            me: { name, ...rankedOf(await getUsers()?.findOne?.({ username: name }) || user) },
            queue: entry ? { mode: entry.mode, waited: now() - entry.queuedAt } : null,
            match: match ? view(name, match, withRoster) : null,
        };
    }

    async function join(user, body) {
        const name = user.username;
        const existing = matches.get(current.get(name));
        if (existing && existing.game.winner === null) return { status: 409, body: { error: 'You are already in a battle.' } };
        if (!MODES.includes(body?.mode)) return { status: 400, body: { error: 'Pick Ranked or Quick.' } };
        if (!validTeam(body?.team)) return { status: 400, body: { error: 'Pick three different characters.' } };
        current.delete(name);
        waiting.delete(name);
        const fresh = await getUsers()?.findOne?.({ username: name }) || user;
        const profile = profileOf(fresh);
        if (await isTopPlayer(fresh)) profile.top = true;
        const other = [...waiting.entries()].find(([otherName, entry]) => otherName !== name && entry.mode === body.mode);
        if (other) {
            const [otherName, entry] = other;
            waiting.delete(otherName);
            createMatch(body.mode, [entry.profile, profile], [entry.team, body.team.slice()]);
        } else {
            waiting.set(name, { mode: body.mode, team: body.team.slice(), queuedAt: now(), seen: now(), profile });
        }
        return { status: 200, body: await state(user) };
    }

    const cleanTarget = target => (target && Number.isInteger(target.side) && Number.isInteger(target.slot) ? { side: target.side, slot: target.slot } : undefined);
    function cleanTurn(action) {
        if (!action || !Array.isArray(action.plan) || action.plan.length > 3 || !Array.isArray(action.payment) || action.payment.length > 20 ||
            !Array.isArray(action.exchanges || []) || (action.exchanges || []).length > 30) return null;
        return {
            exchanges: (action.exchanges || []).map(pair => [String(pair?.[0]), String(pair?.[1])]),
            plan: action.plan.map(entry => ({ slot: Number(entry?.slot), skill: Number(entry?.skill), target: cleanTarget(entry?.target), ...(cleanTarget(entry?.target2) ? { target2: cleanTarget(entry?.target2) } : {}) })),
            payment: action.payment.map(String),
        };
    }

    async function turn(user, body) {
        const name = user.username;
        const match = matches.get(current.get(name));
        if (!match || match.id !== body?.match) return { status: 404, body: { error: 'That battle is over.' } };
        await advance(match);
        const side = match.players.findIndex(player => !player.bot && player.name === name);
        if (match.game.winner !== null || E.active(match.game) !== side || match.actions.length !== body.revision) {
            return { status: 409, body: { error: 'The turn has moved on.', state: await state(user) } };
        }
        const action = cleanTurn(body.action);
        if (!action) return { status: 400, body: { error: 'That turn is not valid.' } };
        try {
            // Try it on a copy first, so a bad turn changes nothing.
            E.applyTurn(E.replay(match), action);
        } catch (error) {
            return { status: 400, body: { error: error.message || 'That turn is not valid.', state: await state(user) } };
        }
        record(match, action);
        await settle(match);
        return { status: 200, body: await state(user) };
    }

    async function surrender(user, body) {
        const match = matches.get(current.get(user.username));
        if (!match || match.id !== body?.match) return { status: 404, body: { error: 'That battle is over.' } };
        const side = match.players.findIndex(player => !player.bot && player.name === user.username);
        if (match.game.winner === null) record(match, { surrender: side });
        await settle(match);
        return { status: 200, body: await state(user) };
    }

    async function leave(user) {
        waiting.delete(user.username);
        const match = matches.get(current.get(user.username));
        if (match && match.game.winner !== null) current.delete(user.username);
        return { status: 200, body: await state(user) };
    }

    let queue = Promise.resolve();
    const serial = work => { const run = queue.then(work); queue = run.catch(() => {}); return run; };

    function readBody(req) {
        if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
        return new Promise(resolve => {
            let text = '';
            req.on('data', chunk => { text += chunk; if (text.length > 20_000) req.destroy(); });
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
            if (!isAdmin(user)) return send(user ? 403 : 401, { error: 'Sign in with an administrator account.' });
            const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
            const body = req.method === 'POST' ? await readBody(req) : {};
            const result = await serial(async () => {
                tidy();
                if (req.method === 'GET' && path === '/state') return { status: 200, body: await state(user, new URL(req.url, 'http://localhost').searchParams.get('roster') === '1') };
                if (req.method === 'POST' && path === '/queue') return join(user, body);
                if (req.method === 'POST' && path === '/turn') return turn(user, body);
                if (req.method === 'POST' && path === '/surrender') return surrender(user, body);
                if (req.method === 'POST' && path === '/leave') return leave(user);
                return { status: 404, body: { error: 'Not found.' } };
            });
            return send(result.status, result.body);
        } catch (error) {
            return send(503, { error: 'Matchmaking is unavailable right now.' });
        }
    }
    handler.levelFor = levelFor;
    return handler;
};
module.exports.levelFor = levelFor;
module.exports.experienceChange = experienceChange;
