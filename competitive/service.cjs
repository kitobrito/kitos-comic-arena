'use strict';

const { randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { PRESETS, configuration, distinct, fail } = require('./rules.cjs');
const T = require('./tournament.cjs');

const hash = promisify(scrypt);
const eventId = /^[a-f0-9-]{36}$/;
const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const accountName = name => typeof name === 'string' && /^[A-Za-z0-9_ .-]{1,48}$/.test(name);
const SEASON = time => new Date(time).toISOString().slice(0, 7);
const COSMETICS = Object.freeze([
    { id: 'cup-contender', kind: 'title', label: 'Cup Contender', cost: 100 },
    { id: 'arena-laurels', kind: 'badge', label: 'Arena Laurels', cost: 250 },
    { id: 'tournament-elite', kind: 'title', label: 'Tournament Elite', cost: 500 },
]);

module.exports = function competitive({ getStore, getWallets = () => null, getSettings = () => null, resolveUser, authorize, admin, roster, profile, battles, now = Date.now, onError = console.error,
    enabled = false, expanded = false, interval = 2500, minRankedGames = 5, categories = [] }) {
    let indexed;
    let ticking;
    const stored = () => {
        const store = getStore();
        if (!store) fail('Tournament storage is unavailable.', 503);
        return store;
    };
    function setup(store) {
        indexed ??= Promise.all([
            store.createIndex({ lockedPlayers: 1 }, { unique: true, name: 'one_tournament_per_account',
                partialFilterExpression: { 'lockedPlayers.0': { $exists: true } } }),
            store.createIndex({ state: 1, createdAt: -1 }, { name: 'tournament_lifecycle' }),
            store.createIndex({ 'players.name': 1, completedAt: -1 }, { name: 'tournament_history' }),
        ]).catch(error => { indexed = undefined; throw error; });
        return indexed;
    }

    async function blocked(name) {
        if (!enabled || typeof name !== 'string' || !getStore()) return false;
        return Boolean(await stored().findOne({ lockedPlayers: name, state: { $in: T.ACTIVE } }, { projection: { _id: 1 } }));
    }

    async function expandedEnabled() {
        const settings = await getSettings()?.findOne({ _id: 'formats' });
        return settings?.expanded ?? expanded;
    }

    async function modify(id, change) {
        const store = stored();
        await setup(store);
        for (let attempt = 0; attempt < 7; attempt++) {
            const current = await store.findOne({ _id: id });
            if (!current) fail('Tournament not found.', 404);
            const revision = current.revision;
            if (await change(current) === false) return current;
            current.revision++;
            try {
                const result = await store.replaceOne({ _id: id, revision }, current);
                if (result.modifiedCount) return current;
            } catch (error) {
                if (error.code === 11000) fail('You are already registered for another tournament.', 409);
                throw error;
            }
        }
        fail('The tournament is changing. Try again.', 409);
    }

    async function create(user, body) {
        if (body.official === true && !admin(user)) fail('Only administrators can create official tournaments.', 403);
        const name = text(body.name, 80) || PRESETS[body.preset]?.title;
        if (!name) fail('Enter a tournament name.');
        const access = body.access ?? 'public';
        if (!['public', 'private', 'invite'].includes(access)) fail('Choose an access setting.');
        const invites = body.invites ?? [];
        if (!distinct(invites) || invites.length > 64 || invites.some(name => !accountName(name))) fail('Enter valid invited usernames.');
        let secret = null;
        if (access === 'private') {
            if (typeof body.password !== 'string' || body.password.length < 6 || body.password.length > 72) fail('The private tournament password must be 6 to 72 characters.');
            const salt = randomBytes(16).toString('hex');
            secret = { salt, digest: (await hash(body.password, salt, 32)).toString('hex') };
        }
        const time = now();
        const startsAt = body.startsAt ? new Date(body.startsAt).getTime() : time;
        const registrationEnds = body.registrationEnds ? new Date(body.registrationEnds).getTime() : startsAt + 24 * 60 * 60_000;
        const placement = body.registrationOpens ? new Date(body.registrationOpens).getTime() : time;
        if (!Number.isFinite(startsAt) || !Number.isFinite(registrationEnds) || !Number.isFinite(placement)
            || placement > startsAt || registrationEnds <= Math.max(time, placement) || registrationEnds < startsAt) fail('Enter valid registration and starting times.');
        const every = body.recurrence === 'daily' ? 86400000 : body.recurrence === 'weekly' ? 604800000 : 0;
        if (every && !admin(user)) fail('Only administrators may schedule recurring tournaments.', 403);
        if (every && registrationEnds - placement > every) fail('Registration must close before the next occurrence opens.');
        const rules = configuration(body, roster(), { expanded: await expandedEnabled(), knownCategories: categories.map(category => category.id) });
        const store = stored();
        await setup(store);
        if (await store.countDocuments({ host: user.username, state: { $nin: T.CLOSED } }, { limit: 3 }) >= 3) fail('Finish or cancel one of your existing tournaments first.', 409);
        const event = T.create({ name, description: text(body.description, 500), host: user.username, rules, official: body.official === true,
            season: SEASON(startsAt), startsAt, registrationEnds, placement, access, invites, secret, now: time,
            spectators: body.spectators ?? access === 'public', recurrence: every ? { every, next: randomUUID(), pending: true } : null });
        await store.insertOne(event);
        return event;
    }

    function visible(event, username) {
        return event.access !== 'invite' || event.host === username || event.invites.includes(username) || event.players.some(player => player.name === username);
    }

    async function admission(event, user, body) {
        if (!visible(event, user.username)) fail('Tournament not found.', 404);
        if (event.secret && event.host !== user.username) {
            if (typeof body.password !== 'string' || body.password.length > 72
                || !timingSafeEqual(await hash(body.password, event.secret.salt, 32), Buffer.from(event.secret.digest, 'hex'))) fail('That tournament password is incorrect.', 403);
        }
    }

    async function sync(event) {
        for (const match of event.rounds.flat()) {
            if (!['starting', 'battle'].includes(match.state)) continue;
            const result = await battles.sync({
                id: match.matchId, tournament: event._id, matchup: match.id, round: match.round + 1, number: match.game,
                players: match.players, teams: match.teams, graceMs: event.rules.graceMs,
                deadline: match.deadline,
            });
            if (!result) continue;
            await modify(event._id, current => {
                const live = current.rounds.flat().find(entry => entry.matchId === match.matchId);
                if (current.state !== 'active' || !live || !['starting', 'battle'].includes(live.state)) return false;
                if (result.ended) return T.acceptResult(current, result, now());
                if (live.state === 'battle') return false;
                live.state = 'battle';
                return true;
            });
        }
    }

    async function run() {
        if (!enabled || !getStore()) return;
        const store = stored();
        await setup(store);
        const events = await store.find({ state: { $nin: T.CLOSED } }).toArray();
        const cancelled = await store.find({ state: 'cancelled', cleanupPending: true }).toArray();
        // Matches within one event are independent; revision checks recover from concurrent requests.
        await Promise.allSettled(events.map(async event => {
            try {
                const current = await modify(event._id, live => T.tick(live, now()));
                if (current.state === 'active') await sync(current);
            } catch (error) { onError(error); }
        }));
        for (const event of cancelled) {
            await battles.cancel(event);
            await modify(event._id, current => { current.cleanupPending = false; });
        }
        const stopped = await store.find({ 'stoppedBattles.0': { $exists: true } }).toArray();
        for (const event of stopped) {
            await battles.cancel({ rounds: [event.stoppedBattles.map(matchId => ({ matchId }))] });
            await modify(event._id, current => {
                current.stoppedBattles = current.stoppedBattles.filter(id => !event.stoppedBattles.includes(id));
            });
        }
        const recurring = await store.find({ state: { $in: T.CLOSED }, 'recurrence.pending': true }).toArray();
        for (const event of recurring) {
            const { every, next } = event.recurrence;
            const shift = Math.max(1, Math.floor((now() - event.startsAt) / every) + 1) * every;
            const startsAt = event.startsAt + shift;
            const fresh = T.create({ ...event, id: next, startsAt, placement: event.placement + shift, registrationEnds: event.registrationEnds + shift,
                season: SEASON(startsAt), now: now(), recurrence: { every, next: randomUUID(), pending: true } });
            try { await store.insertOne(fresh); }
            catch (error) { if (error.code !== 11000) throw error; }
            await modify(event._id, current => { current.recurrence.pending = false; });
        }
    }

    function wake() {
        if (!ticking) ticking = run().catch(onError).finally(() => { ticking = null; });
        return ticking;
    }

    const timer = enabled && interval ? setInterval(wake, interval) : null;
    timer?.unref();

    function playerStats(events, username) {
        const records = { official: blank(), community: blank() };
        for (const event of events) {
            if (!event.players.some(player => player.name === username)) continue;
            const stats = event.official ? records.official : records.community;
            stats.entered++;
            const award = event.awards.find(entry => entry.name === username);
            if (award) stats.points += award.points;
            if (award?.trophy) stats.trophies.push({ tournament: event._id, name: event.name, at: event.completedAt });
            if (event.champion === username) stats.championships++;
            for (const match of event.rounds.flat().filter(match => match.players.includes(username) && match.winner)) {
                if (event.rules.structure === 'single' && match.round === event.rounds.length - 1) stats.finals++;
                if (event.rules.structure === 'single' && match.round === event.rounds.length - 2) stats.semifinals++;
                if (event.rules.structure === 'double' && match.id === 'GF-1') stats.finals++;
                if (match.winner === username) {
                    stats.wins++;
                    stats.streak++;
                    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
                } else {
                    stats.losses++;
                    stats.streak = 0;
                }
            }
            const total = stats.wins + stats.losses;
            stats.winPercent = total ? Math.round(stats.wins * 10000 / total) / 100 : 0;
        }
        return records;
    }

    function blank() {
        return { entered: 0, championships: 0, wins: 0, losses: 0, finals: 0, semifinals: 0, streak: 0, bestStreak: 0, winPercent: 0, points: 0, trophies: [] };
    }

    async function walletOf(name) {
        const wallet = await getWallets()?.findOne({ _id: name });
        return wallet ?? { _id: name, revision: 0, owned: [], equipped: {}, spent: 0 };
    }

    async function earnTotal(name) {
        const events = await stored().find({ state: 'completed', official: true, awards: { $elemMatch: { name } } }).toArray();
        return events.reduce((sum, event) => sum + (event.awards.find(award => award.name === name)?.points ?? 0), 0);
    }

    async function updateWallet(name, cosmetic, action) {
        const collection = getWallets();
        if (!collection) fail('Cosmetic storage is unavailable.', 503);
        const points = action === 'redeem' ? await earnTotal(name) : null;
        for (let attempt = 0; attempt < 7; attempt++) {
            const wallet = await walletOf(name);
            const revision = wallet.revision;
            if (action === 'redeem') {
                if (wallet.owned.includes(cosmetic.id)) return wallet;
                if (points - wallet.spent < cosmetic.cost) fail('You do not have enough Tournament Points.', 409);
                wallet.owned.push(cosmetic.id);
                wallet.spent += cosmetic.cost;
            } else {
                if (!wallet.owned.includes(cosmetic.id)) fail('Redeem this cosmetic first.', 403);
                wallet.equipped[cosmetic.kind] = cosmetic.id;
            }
            wallet.revision++;
            try {
                if (!revision) { await collection.insertOne(wallet); return wallet; }
                if ((await collection.replaceOne({ _id: name, revision }, wallet)).modifiedCount) return wallet;
            } catch (error) { if (error.code !== 11000) throw error; }
        }
        fail('Your rewards changed. Try again.', 409);
    }

    async function handle(req, res) {
        const send = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'private, no-store');
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.split('/').filter(Boolean);
        try {
            if (!enabled) return send(404, { enabled: false });
            const user = await resolveUser(req);
            if (!user) fail('Sign in first.', 401);
            if (!authorize(user)) fail('You do not have access to this Arena.', 403);
            if (req.method === 'GET' && parts[0] === 'availability') return send(200, { enabled });
            const store = stored();
            await setup(store);
            if (req.method === 'GET' && parts[0] === 'notices') {
                const events = await store.find({ createdAt: { $gt: now() - 7 * 86400000 } }).sort({ createdAt: -1 }).limit(50).toArray();
                const notices = events.filter(event => visible(event, user.username)).flatMap(event => event.notifications
                    .filter(entry => entry.names.includes(user.username) || (!entry.names.length && event.access === 'public'))
                    .map(({ text, at }) => ({ tournament: event._id, title: event.name, text, at })))
                    .sort((a, b) => b.at - a.at).slice(0, 30);
                return send(200, { notices, name: user.username });
            }
            if (req.method === 'GET' && !parts.length) {
                const include = await store.find({}).sort({ createdAt: -1 }).limit(150).toArray();
                return send(200, { enabled, user: user.username, admin: admin(user), expanded: await expandedEnabled(),
                    events: include.filter(event => visible(event, user.username)).map(event => T.publicView(event, user.username)) });
            }
            if (req.method === 'GET' && ['stats', 'leaderboard'].includes(parts[0])) {
                const season = SEASON(now());
                const events = await store.find({ state: 'completed',
                    ...(parts[0] === 'stats' ? { players: { $elemMatch: { name: url.searchParams.get('player') || user.username } } } : {}),
                }).sort({ completedAt: 1 }).toArray();
                if (parts[0] === 'stats') {
                    const name = url.searchParams.get('player') || user.username;
                    return send(200, { lifetime: playerStats(events, name), seasonal: playerStats(events.filter(event => event.season === season), name), season });
                }
                const scope = url.searchParams.get('scope') === 'season' ? events.filter(event => event.season === season) : events;
                const official = scope.filter(event => event.official && event.access === 'public');
                const names = [...new Set(official.flatMap(event => event.players.map(player => player.name)))];
                const key = ['championships', 'wins', 'winPercent', 'points'].includes(url.searchParams.get('sort')) ? url.searchParams.get('sort') : 'championships';
                const rows = names.map(name => ({ name, ...playerStats(official, name).official }))
                    .filter(row => key !== 'winPercent' || row.wins + row.losses >= minRankedGames)
                    .sort((a, b) => b[key] - a[key] || b.wins - a.wins || a.name.localeCompare(b.name)).slice(0, 100);
                return send(200, { rows, season, minimumGames: minRankedGames });
            }
            if (req.method === 'GET' && parts[0] === 'eligible') {
                const who = profile(user);
                const catalog = roster();
                return send(200, { characters: catalog.filter(fighter => who.unlocked.includes(fighter.id)), catalog, categories });
            }
            if (req.method === 'GET' && parts[0] === 'cosmetics') {
                const player = url.searchParams.get('player') || user.username;
                const wallet = await walletOf(player);
                const equipped = COSMETICS.filter(item => Object.values(wallet.equipped).includes(item.id));
                return send(200, player === user.username ? { catalog: COSMETICS, owned: wallet.owned, equipped, balance: await earnTotal(player) - wallet.spent }
                    : { equipped });
            }
            if (req.method !== 'POST' && req.method !== 'GET') fail('Method not allowed.', 405);
            if (req.method === 'POST' && (req.headers['sec-fetch-site'] === 'cross-site' || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))) fail('Submit this request from the Arena.', 403);
            const body = req.body ?? {};
            if (req.method === 'POST' && parts[0] === 'formats') {
                if (!admin(user)) fail('Only administrators may enable additional formats.', 403);
                if (typeof body.expanded !== 'boolean') fail('Choose whether to enable the expanded formats.');
                const settings = getSettings();
                if (!settings) fail('Tournament settings are unavailable.', 503);
                await settings.updateOne({ _id: 'formats' }, { $set: { expanded: body.expanded }, $push: {
                    audit: { $each: [{ actor: user.username, expanded: body.expanded, at: now() }], $slice: -100 },
                } }, { upsert: true });
                return send(200, { expanded: body.expanded });
            }
            if (req.method === 'POST' && parts[0] === 'cosmetics' && ['redeem', 'equip'].includes(parts[1])) {
                const cosmetic = COSMETICS.find(item => item.id === body.id);
                if (!cosmetic) fail('Cosmetic not found.', 404);
                const wallet = await updateWallet(user.username, cosmetic, parts[1]);
                return send(200, { owned: wallet.owned });
            }
            if (req.method === 'POST' && !parts.length) {
                const event = await create(user, body);
                return send(201, { tournament: T.publicView(event, user.username) });
            }
            const [id, action] = parts;
            if (!eventId.test(id)) fail('Tournament not found.', 404);
            if (req.method === 'GET' && !action) {
                const event = await store.findOne({ _id: id });
                if (!event || (!visible(event, user.username) && !admin(user))) fail('Tournament not found.', 404);
                return send(200, { tournament: T.publicView(event, user.username), ...(admin(user) ? { audit: event.audit } : {}) });
            }
            if (req.method !== 'POST') fail('Tournament not found.', 404);
            const event = await modify(id, async current => {
                const at = now();
                if (!visible(current, user.username) && !admin(user)) fail('Tournament not found.', 404);
                if (action === 'register') {
                    await admission(current, user, body);
                    if (await battles.busy(user.username)) fail('Leave your current queue or battle before registering.', 409);
                    T.register(current, profile(user), body.roster, at);
                } else if (action === 'leave') T.withdraw(current, user.username, at);
                else if (action === 'ready') {
                    if (await battles.busy(user.username)) fail('Finish your current battle before accepting.', 409);
                    T.ready(current, user.username, at);
                } else if (action === 'ban' || action === 'team') T.choose(current, user.username, body.matchup, action, body.selection, at);
                else if (action === 'adjudicate') {
                    if (!admin(user)) fail('Only administrators may rule on a disputed matchup.', 403);
                    const reason = text(body.reason, 300);
                    if (!reason) fail('Enter a reason for the ruling.');
                    T.adjudicate(current, body.matchup, body.winner, user.username, reason, at);
                } else if (action === 'disqualify') {
                    if (!admin(user)) fail('Only administrators may disqualify a player.', 403);
                    const reason = text(body.reason, 300);
                    if (!reason) fail('Enter a reason for the disqualification.');
                    T.disqualify(current, body.matchup, body.player, user.username, reason, at);
                } else if (action === 'cancel') {
                    if (!admin(user) && (current.host !== user.username || !['scheduled', 'registration'].includes(current.state))) fail('Only an administrator may cancel an active tournament.', 403);
                    const reason = text(body.reason, 300);
                    if (!reason) fail('Enter a reason.');
                    T.cancel(current, user.username, reason, at);
                    if (body.stopRecurring === true && current.recurrence && admin(user)) current.recurrence.pending = false;
                } else fail('Tournament action not found.', 404);
                return true;
            });
            void wake();
            return send(200, { tournament: T.publicView(event, user.username) });
        } catch (error) {
            if (!error.status) onError(error);
            return send(error.status || 503, { error: error.status ? error.message : 'Tournament service is unavailable. Try again shortly.' });
        }
    }

    return { handle, blocked, wake, close: () => clearInterval(timer) };
};
