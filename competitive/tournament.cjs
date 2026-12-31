'use strict';

const { randomUUID, randomInt } = require('node:crypto');
const { checker, distinct, findTeams, fail } = require('./rules.cjs');
const Brackets = require('./brackets.cjs');
const CLOSED = ['completed', 'cancelled'];
const ACTIVE = ['ready', 'active'];

function notify(event, names, text, at) {
    event.notifications.push({ number: event.notifications.length + 1, names, text, at });
}

function create({ id = randomUUID(), name, description, host, rules, official, season, startsAt, registrationEnds,
    access, invites, secret, now, placement, spectators = true, recurrence = null }) {
    const event = { _id: id, revision: 0, name, description, host, rules, official, season, startsAt, registrationEnds,
        access, invites, secret, spectators, recurrence, placement, createdAt: now, state: placement > now ? 'scheduled' : 'registration',
        players: [], lockedPlayers: [], rounds: [], awards: [], notifications: [], audit: [] };
    audit(event, host, 'created', official ? 'Official tournament' : 'Community tournament', now);
    if (event.state === 'registration') notify(event, [], 'Registration is open.', now);
    return event;
}

function audit(event, actor, action, reason, at) {
    event.audit.push({ actor, action, reason, at });
}

function shuffle(list) {
    const copy = list.slice();
    for (let n = copy.length - 1; n > 0; n--) {
        const j = randomInt(n + 1);
        [copy[n], copy[j]] = [copy[j], copy[n]];
    }
    return copy;
}

function openRegistration(event, now) {
    event.state = 'registration';
    event.readyUntil = null;
    notify(event, [], 'Registration is open.', now);
}

function beginReady(event, now) {
    event.state = 'ready';
    event.readyUntil = now + event.rules.readyMs;
    event.players.forEach(entry => { entry.ready = false; });
    notify(event, activeNames(event), 'Ready check started. Confirm your place.', now);
}

function activeNames(event) {
    return event.players.filter(player => !player.reserve && !player.removed).map(player => player.name);
}

function register(event, account, requested, now) {
    if (!['registration', 'ready'].includes(event.state) || now >= event.registrationEnds) fail('Registration is closed.', 409);
    if (event.players.some(player => player.name === account.name)) fail('You already registered.', 409);
    const { rules } = event;
    let pool = rules.catalog.map(fighter => fighter.id).filter(id => account.unlocked.includes(id));
    if (account.level < rules.minRank || account.level > rules.maxRank || account.unlocked.length < rules.minUnlocked) fail('Your account does not meet the entry requirements.', 403);
    if (rules.poolSize) {
        if (pool.length < rules.poolSize) fail('You do not have enough eligible characters for this tournament’s random pool.');
        const shuffled = shuffle(pool);
        pool = shuffled.slice(0, rules.poolSize);
        if (!findTeams(rules, pool, rules.required)) {
            const legal = findTeams(rules, shuffled, rules.required);
            if (!legal) fail('You do not have enough eligible characters to form a legal team.');
            const needed = new Set(legal.flat());
            pool = [...needed, ...shuffled.filter(id => !needed.has(id))].slice(0, rules.poolSize);
        }
    }
    if (rules.rosterSize) {
        if (!distinct(requested) || requested.length !== rules.rosterSize || requested.some(id => !pool.includes(id))) fail('Register exactly ' + rules.rosterSize + ' unique eligible characters.');
        pool = requested.slice();
    }
    if (!findTeams(rules, pool, rules.required)) fail('This roster cannot support enough legal teams.');
    const reserve = activeNames(event).length >= rules.size || event.state === 'ready';
    if (reserve && event.players.filter(player => player.reserve).length >= rules.size) fail('The reserve list is full.', 409);
    event.players.push({ name: account.name, avatar: account.avatar, pool, reserve, ready: false, removed: false });
    event.lockedPlayers.push(account.name);
    if (event.state === 'registration' && activeNames(event).length === rules.size) {
        notify(event, activeNames(event), 'The tournament is full.', now);
        if (event.startsAt <= now) beginReady(event, now);
    }
}

function release(event, name) {
    event.lockedPlayers = event.lockedPlayers.filter(player => player !== name);
}

function withdraw(event, name, now) {
    if (!['registration', 'ready'].includes(event.state)) fail('Your roster is locked. Contact a tournament administrator.', 409);
    const player = event.players.find(entry => entry.name === name);
    if (!player) fail('You are not registered.', 404);
    event.players = event.players.filter(entry => entry !== player);
    release(event, name);
    const reserve = event.players.find(entry => entry.reserve);
    if (reserve && !player.reserve) reserve.reserve = false;
    if (event.state === 'ready') {
        if (activeNames(event).length === event.rules.size) beginReady(event, now);
        else openRegistration(event, now);
    }
}

function ready(event, name, now) {
    if (event.state !== 'ready' || now >= event.readyUntil) fail('There is no active ready check.', 409);
    const player = event.players.find(entry => entry.name === name && !entry.reserve);
    if (!player) fail('You do not have a starting place.', 403);
    player.ready = true;
    if (event.players.filter(entry => entry.ready && !entry.reserve).length === event.rules.size) bracket(event, now);
}

function bracket(event, now) {
    event.state = 'active';
    event.lockedAt = now;
    const entrants = shuffle(activeNames(event));
    event.players = event.players.filter(entry => !entry.reserve);
    event.lockedPlayers = entrants.slice();
    event.seeding = entrants;
    event.rounds = Brackets.build(event, entrants);
    for (const match of event.rounds[0]) prepare(event, match, now, true);
    notify(event, entrants, 'The bracket is ready and registered rosters are locked.', now);
}

function prepare(event, match, now, resetBans) {
    match.teamInput = [null, null];
    match.teams = null;
    if (resetBans) {
        match.banned = [[], []];
        match.banInput = [null, null];
    }
    const ban = resetBans && event.rules.bans > 0;
    match.state = ban ? 'ban' : 'team';
    match.deadline = now + (ban ? event.rules.banMs : event.rules.teamMs);
    if (match.game === 1 && resetBans) for (const [side, name] of match.players.entries()) {
        notify(event, [name], 'Your opponent is ' + match.players[1 - side] + '.', now);
    }
    notify(event, match.players.slice(), ban ? 'Choose your blind character bans.' : 'Choose your team.', now);
}

function used(event, match, side) {
    if (event.rules.exhaustion === 'series') return match.games.flatMap(game => game.teams?.[side] ?? []);
    if (event.rules.exhaustion !== 'rounds') return [];
    const name = match.players[side];
    return event.rounds.flat().filter(other => other.round < match.round && other.winner === name)
        .flatMap(other => other.games.flatMap(game => game.teams?.[other.players.indexOf(name)] ?? []));
}

function pool(event, match, side, banned = match.banned[side]) {
    const name = match.players[side];
    const exhausted = used(event, match, side);
    return event.players.find(player => player.name === name).pool.filter(id => !banned.includes(id) && !exhausted.includes(id));
}

function forbidden(event, match, side) {
    if (!event.rules.copyRestriction) return [];
    const rival = match.players[1 - side];
    return event.rounds.flat().flatMap(other => {
        const index = other.players.indexOf(rival);
        return index < 0 ? [] : other.games.map(game => game.teams?.[index]).filter(Boolean);
    });
}

function needed(event, match) {
    if (event.rules.exhaustion === 'series') return Math.max(1, match.bestOf - match.games.length);
    if (event.rules.exhaustion === 'rounds') return event.rounds.length - match.round;
    return 1;
}

function validTeam(event, match, side, team) {
    const available = pool(event, match, side);
    const excluded = forbidden(event, match, side);
    return checker(event.rules, available, excluded)(team)
        || (!findTeams(event.rules, available.filter(id => !team.includes(id)), needed(event, match) - 1, excluded)
            ? 'This selection would prevent you from fielding a legal team in a later game.' : null);
}

function revealBans(event, match, now) {
    const banned = [match.banInput[1], match.banInput[0]];
    if (banned.some((list, side) => !findTeams(event.rules, pool(event, match, side, list), needed(event, match), forbidden(event, match, side)))) {
        match.banInput = [null, null];
        match.deadline = now + event.rules.banMs;
        notify(event, match.players.slice(), 'The bans would leave an illegal roster. Select new bans.', now);
        return;
    }
    match.banned = banned;
    match.banInput = [null, null];
    prepare(event, match, now, false);
}

function revealTeams(event, match, now) {
    const [left, right] = match.teamInput;
    if (event.rules.copyRestriction && left.every(id => right.includes(id))) {
        match.teamInput = [null, null];
        match.deadline = now + event.rules.teamMs;
        notify(event, match.players.slice(), 'The submitted teams conflict with the competitive rules. Select new teams.', now);
        return;
    }
    match.teams = match.teamInput.map(team => team.slice());
    match.teamInput = [null, null];
    match.state = 'starting';
    match.matchId = event._id + ':' + match.id + ':' + match.game;
    match.deadline = now + event.rules.gameMs;
    notify(event, match.players.slice(), 'Your match is ready.', now);
}

function choose(event, name, id, phase, selection, now) {
    if (!['ban', 'team'].includes(phase)) fail('That selection phase is invalid.');
    const match = event.rounds.flat().find(entry => entry.id === id && entry.players.includes(name));
    if (!match || match.state !== phase || now >= match.deadline) fail('That selection phase has ended.', 409);
    const side = match.players.indexOf(name);
    if (!distinct(selection)) fail('Choose distinct characters.');
    if (phase === 'ban') {
        if (match.banInput[side]) fail('Your bans are already locked.', 409);
        if (selection.length !== event.rules.bans || selection.some(id => !pool(event, match, 1 - side, []).includes(id))) fail('Choose the required number of opponents’ available characters.');
        if (!findTeams(event.rules, pool(event, match, 1 - side, selection), needed(event, match), forbidden(event, match, 1 - side))) fail('These bans would leave the opponent without enough legal teams.');
        match.banInput[side] = selection.slice();
        if (match.banInput.every(Boolean)) revealBans(event, match, now);
        return;
    }
    if (match.teamInput[side]) fail('Your team is already locked.', 409);
    const error = validTeam(event, match, side, selection);
    if (error) fail(error);
    match.teamInput[side] = selection.slice();
    if (match.teamInput.every(Boolean)) revealTeams(event, match, now);
}

function complete(event, winner, now) {
    event.state = 'completed';
    event.completedAt = now;
    event.champion = winner;
    event.lockedPlayers = [];
    event.awards = placements(event, now);
    notify(event, activeNames(event), winner + ' won ' + event.name + '.', now);
    for (const award of event.awards.filter(entry => entry.points)) notify(event, [award.name], 'You earned ' + award.points + ' Tournament Points.', now);
}

function advanceDouble(event, match, loser, now) {
    const all = event.rounds.flat();
    if (all.filter(entry => entry.state === 'completed' && entry.players.includes(loser) && entry.winner !== loser).length >= 2) {
        release(event, loser);
        match.eliminated = loser;
    }
    if (match.id === 'GF-1') {
        const reset = all.find(entry => entry.id === 'GF-2');
        if (match.winner === match.players[0]) {
            reset.state = 'skipped';
            complete(event, match.winner, now);
        } else {
            reset.players = match.players.slice();
            prepare(event, reset, now, true);
        }
        return;
    }
    if (match.id === 'GF-2') { complete(event, match.winner, now); return; }
    for (const next of all.filter(entry => entry.state === 'waiting' && entry.sources?.some(source => source.id === match.id))) {
        for (const [side, source] of next.sources.entries()) {
            if (source.id === match.id) next.players[side] = source.outcome === 'winner' ? match.winner : loser;
        }
        if (next.players.every(Boolean)) prepare(event, next, now, true);
    }
}

function finishMatch(event, match, winner, reason, now) {
    const loser = match.players.find(name => name !== winner);
    match.state = 'completed';
    match.deadline = null;
    match.winner = winner;
    match.reason = reason;
    match.completedAt = now;
    if (event.rules.structure === 'double') { advanceDouble(event, match, loser, now); return; }
    if (event.rules.structure === 'round-robin') {
        if (!event.rounds[match.round].every(entry => entry.state === 'completed')) return;
        const next = event.rounds[match.round + 1];
        if (next) next.forEach(entry => prepare(event, entry, now, true));
        else complete(event, Brackets.standings(event)[0].name, now);
        return;
    }
    match.eliminated = loser;
    release(event, loser);
    if (match.round + 1 < event.rounds.length) {
        const next = event.rounds[match.round + 1][Math.floor(match.index / 2)];
        next.players[match.index % 2] = winner;
        if (next.players.every(Boolean)) prepare(event, next, now, true);
        notify(event, [winner], 'You advanced to the next round.', now);
    } else complete(event, winner, now);
}

function placements(event, now) {
    if (!event.official) return [];
    const games = event.rounds.flat().filter(match => match.state === 'completed');
    const valid = new Set(games.flatMap(match => match.games.some(game => game.legitimate) ? match.players : []));
    const ranking = event.rules.structure === 'round-robin' ? Brackets.standings(event) : null;
    return event.players.map(player => {
        const loss = games.find(match => match.eliminated === player.name);
        let place = 0;
        if (player.name !== event.champion) {
            if (ranking) place = Math.ceil(Math.log2(ranking.findIndex(row => row.name === player.name) + 1));
            else if (event.rules.structure === 'double') {
                if (loss.id.startsWith('GF-')) place = 1;
                else place = Math.max(2, Math.ceil(Math.log2(games.filter(match => match.eliminated && match.round >= loss.round).length + 1)));
            } else place = event.rounds.length - loss.round;
        }
        return { name: player.name, points: event.rules.rewards[place] ?? 0, trophy: place === 0, place, at: now };
    }).filter(entry => valid.has(entry.name) && (entry.points > 0 || entry.trophy));
}

function acceptResult(event, result, now) {
    if (event.state !== 'active') return false;
    const match = event.rounds.flat().find(entry => entry.matchId === result.id && ['starting', 'battle'].includes(entry.state));
    if (!match || match.games.some(game => game.id === result.id)) return false;
    if (result.void) {
        match.state = 'review';
        match.reason = result.reason;
        notify(event, match.players.slice(), 'This matchup needs an administrator review. ' + result.reason, now);
        return true;
    }
    if (!match.players.includes(result.winner)) {
        // A verified draw replays the slot with a fresh battle id and the same revealed teams.
        if (result.winner !== null) return false;
        match.state = 'starting';
        match.matchId += ':draw';
        match.deadline = now + event.rules.gameMs;
        return true;
    }
    const side = match.players.indexOf(result.winner);
    match.games.push({ id: result.id, teams: match.teams, winner: result.winner, legitimate: result.legitimate === true, reason: result.reason, at: now });
    match.score[side]++;
    if (match.score[side] >= Math.floor(match.bestOf / 2) + 1) finishMatch(event, match, result.winner, result.reason, now);
    else {
        match.game++;
        prepare(event, match, now, event.rules.rebanEachGame);
    }
    return true;
}

function tick(event, now) {
    if (CLOSED.includes(event.state)) return false;
    if (event.state === 'scheduled' && now >= event.placement) { openRegistration(event, now); return true; }
    if (event.state === 'registration') {
        if (activeNames(event).length === event.rules.size && now >= event.startsAt) { beginReady(event, now); return true; }
        if (now >= event.registrationEnds) { cancel(event, 'server', 'Registration ended without enough players.', now); return true; }
    }
    if (event.state === 'ready' && now >= event.readyUntil) {
        event.players = event.players.filter(entry => entry.ready || entry.reserve);
        const vacancies = event.rules.size - activeNames(event).length;
        event.players.filter(entry => entry.reserve).slice(0, vacancies).forEach(entry => { entry.reserve = false; });
        event.lockedPlayers = event.players.map(entry => entry.name);
        if (activeNames(event).length === event.rules.size) beginReady(event, now);
        else openRegistration(event, now);
        return true;
    }
    if (event.state !== 'active') return false;
    let changed = false;
    for (const match of event.rounds.flat()) {
        if (!['ban', 'team'].includes(match.state) || now < match.deadline) continue;
        changed = true;
        if (match.state === 'ban') {
            for (const side of [0, 1]) {
                if (match.banInput[side]) continue;
                const rival = pool(event, match, 1 - side, []);
                const keep = new Set((findTeams(event.rules, rival, needed(event, match), forbidden(event, match, 1 - side)) ?? []).flat());
                match.banInput[side] = rival.filter(id => !keep.has(id)).slice(0, event.rules.bans);
            }
            revealBans(event, match, now);
        } else {
            for (const side of [0, 1]) {
                if (match.teamInput[side]) continue;
                const excluded = forbidden(event, match, side);
                if (event.rules.copyRestriction && match.teamInput[1 - side]) excluded.push(match.teamInput[1 - side]);
                match.teamInput[side] = findTeams(event.rules, pool(event, match, side), needed(event, match), excluded)?.[0] ?? null;
            }
            if (match.teamInput.every(Boolean)) revealTeams(event, match, now);
            else {
                match.teamInput = [null, null];
                match.deadline = now + event.rules.teamMs;
                notify(event, match.players.slice(), 'The server could not find a legal team. Review your available characters.', now);
            }
        }
    }
    return changed;
}

function adjudicate(event, id, winner, actor, reason, now) {
    const match = event.rounds.flat().find(entry => entry.id === id);
    if (event.state !== 'active' || !match || match.state !== 'review' || !match.players.includes(winner)) fail('Choose a player in a matchup under review.', 409);
    audit(event, actor, 'adjudicated ' + id, reason, now);
    finishMatch(event, match, winner, 'Official ruling: ' + reason, now);
}

function disqualify(event, id, name, actor, reason, now) {
    const match = event.rounds.flat().find(entry => entry.id === id);
    if (event.state !== 'active' || event.rules.structure !== 'single' || !match || !match.players.every(Boolean)
        || !match.players.includes(name) || ['completed', 'waiting'].includes(match.state)) fail('Choose an active single-elimination matchup.', 409);
    const winner = match.players.find(player => player !== name);
    if (match.matchId) (event.stoppedBattles ??= []).push(match.matchId);
    match.teamInput = [null, null];
    match.banInput = [null, null];
    audit(event, actor, 'disqualified ' + name + ' in ' + id, reason, now);
    finishMatch(event, match, winner, 'Disqualification: ' + reason, now);
}

function cancel(event, actor, reason, now) {
    if (CLOSED.includes(event.state)) fail('This tournament has already closed.', 409);
    event.state = 'cancelled';
    event.cleanupPending = event.rounds.flat().some(match => match.matchId);
    event.lockedPlayers = [];
    event.completedAt = now;
    audit(event, actor, 'cancelled', reason, now);
    notify(event, activeNames(event), 'The tournament was cancelled. ' + reason, now);
}

function publicView(event, viewer) {
    const { secret, invites, lockedPlayers, audit: auditLog, stoppedBattles, cleanupPending, ...rest } = event;
    const watching = event.spectators || viewer === event.host || event.players.some(player => player.name === viewer);
    return {
        ...rest,
        ...(event.rules.structure === 'round-robin' && event.lockedAt ? { standings: Brackets.standings(event) } : {}),
        notifications: event.notifications.filter(entry => !entry.names.length || entry.names.includes(viewer))
            .map(({ names, ...entry }) => entry),
        players: event.players.map(({ pool, ...entry }) => ({ ...entry, ...(watching && event.lockedAt && event.rules.rosterSize || entry.name === viewer ? { pool } : {}) })),
        rounds: event.rounds.map(round => round.map(({ banInput, teamInput, matchId, ...match }) => {
            const side = match.players.indexOf(viewer);
            if (side < 0) return watching ? match : { ...match, banned: [[], []], teams: null, games: [] };
            return {
                ...match, matchId, submitted: Boolean(match.state === 'ban' ? banInput[side] : teamInput[side]),
                available: pool(event, match, side),
                exhausted: [...new Set(used(event, match, side))],
                banChoices: match.players.every(Boolean) ? pool(event, match, 1 - side, []) : [],
            };
        })),
    };
}

module.exports = { CLOSED, ACTIVE, create, register, withdraw, ready, tick, choose, acceptResult, cancel, adjudicate, disqualify, publicView, audit };
