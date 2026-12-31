'use strict';

// Deterministic rules for a direct official Guild War. Callers supply verified guild memberships
// at registration and results from the arena battle adapter at game completion.
const { checker, distinct, fail, findTeams, teamKey } = require('./rules.cjs');

function create(id, guilds, ruleset, now) {
    if (!Array.isArray(guilds) || guilds.length !== 2 || !distinct(guilds.map(guild => guild.id))) fail('Select two different guilds.');
    const names = guilds.flatMap(guild => guild.roster.map(member => member.name));
    if (!distinct(names) || !guilds.every(guild => guild.roster.length === 6 && guild.roster.some(member => member.name === guild.captain))) fail('Each guild needs six unique players, including its captain.');
    const rules = structuredClone(ruleset);
    if (!rules.version || !Array.isArray(rules.catalog) || !Array.isArray(rules.banThresholds) || rules.banThresholds.some(row => !Number.isInteger(row.count) || row.count < 0 || row.count > 20
        || !Number.isInteger(row.minimum) || row.minimum < 15) || !Number.isInteger(rules.minMembershipMs) || rules.minMembershipMs < 0
        || !['durationMs', 'challengeMs', 'banMs', 'teamMs'].every(key => Number.isInteger(rules[key]) && rules[key] > 0)) fail('Select a complete official ruleset.');
    const catalogIds = rules.catalog.map(fighter => fighter.id);
    for (const guild of guilds) for (const member of guild.roster) {
        if (member.guild !== guild.id || !Number.isFinite(member.joinedAt) || now - member.joinedAt < rules.minMembershipMs) fail('Every player must meet the minimum guild membership period.');
        const pool = rules.grantAccess ? catalogIds : member.pool;
        if (!distinct(pool) || pool.some(id => !catalogIds.includes(id)) || !findTeams(rules, pool, 5)) fail('Every player needs five legal disjoint teams.');
    }
    return {
        id, state: 'confirmation', rules, createdAt: now,
        guilds: guilds.map(guild => ({ id: guild.id, name: guild.name, emblem: guild.emblem, captain: guild.captain, roster: guild.roster.map(member => ({
            name: member.name, pool: [...(rules.grantAccess ? catalogIds : member.pool)], ready: false, eliminated: false,
        })) })),
        startedAt: null, endsAt: null, challenges: [], series: [], timeline: [], accolades: [], commitments: [],
    };
}

const allPlayers = war => war.guilds.flatMap(guild => guild.roster);
const member = (war, name) => allPlayers(war).find(player => player.name === name);
const guildOf = (war, name) => war.guilds.find(guild => guild.roster.some(player => player.name === name));
const survivors = guild => guild.roster.filter(member => !member.eliminated).length;
const note = (war, kind, data, now) => { war.timeline.push({ kind, at: now, ...data }); };
const liveSeries = (war, name) => war.series.some(series => series.state !== 'completed' && series.players.includes(name));

function confirm(war, name, now) {
    if (war.state !== 'confirmation' || !member(war, name)) fail('You do not have a starting place in this war.', 409);
    member(war, name).ready = true;
    if (!allPlayers(war).every(player => player.ready)) return;
    war.startedAt = now;
    war.endsAt = now + war.rules.durationMs;
    war.state = 'active';
    note(war, 'war-started', { ruleset: war.rules.version }, now);
}

function mayChallenge(war, from, to, now) {
    if (war.state !== 'active' || now >= war.endsAt || !member(war, from) || !member(war, to)
        || guildOf(war, from) === guildOf(war, to) || [from, to].some(name => member(war, name).eliminated || liveSeries(war, name))) {
        fail('Both players must be available surviving opponents.', 409);
    }
}
function challenge(war, from, to, now) {
    mayChallenge(war, from, to, now);
    if (war.challenges.some(entry => entry.state === 'pending' && [entry.from, entry.to].includes(from))) fail('Resolve your pending challenge first.', 409);
    const entry = { id: String(war.challenges.length + 1), from, to, state: 'pending', expiresAt: now + war.rules.challengeMs };
    war.challenges.push(entry);
    note(war, 'challenge', { challenge: entry.id, from, to }, now);
    return entry.id;
}

function answer(war, id, actor, accept, now) {
    const entry = war.challenges.find(value => value.id === id);
    if (!entry || entry.to !== actor || entry.state !== 'pending' || now >= entry.expiresAt) fail('That challenge cannot be answered.', 409);
    if (!accept) { entry.state = 'declined'; note(war, 'declined', { challenge: id, actor }, now); return null; }
    mayChallenge(war, entry.from, actor, now);
    const size = Math.min(...[entry.from, actor].map(name => member(war, name).pool.length));
    const bans = war.rules.banThresholds.filter(row => size >= row.minimum).sort((a, b) => b.minimum - a.minimum)[0]?.count ?? 0;
    if (size - bans * 2 < 15) fail('The official ban count leaves fewer than fifteen eligible characters.');
    const series = { id, players: [entry.from, actor], state: bans ? 'ban' : 'team', bans, banned: [], submissions: [null, null], teams: null,
        score: [0, 0], games: [], number: 1, deadline: now + (bans ? war.rules.banMs : war.rules.teamMs), winner: null,
        opponentCounts: [survivors(guildOf(war, actor)), survivors(guildOf(war, entry.from))] };
    if (series.players.some((_, side) => !findTeams(war.rules, available(war, series, side), 5, forbidden(war, series, side)))) fail('The players do not have five legal teams under the official rules.', 409);
    entry.state = 'accepted';
    war.series.push(series);
    for (const other of war.challenges) {
        if (other !== entry && other.state === 'pending' && [other.from, other.to].some(name => series.players.includes(name))) other.state = 'superseded';
    }
    note(war, 'accepted', { series: id, players: series.players.slice() }, now);
    return id;
}

function schedule(war, id, actor, time, now) {
    const entry = war.challenges.find(value => value.id === id);
    if (!entry || entry.state !== 'pending' || ![entry.from, entry.to].includes(actor)
        || now >= entry.expiresAt || !Number.isFinite(time) || time < now || time >= war.endsAt) fail('Choose a future time for an open challenge.', 409);
    const previous = war.commitments.find(item => item.challenge === id && ['proposed', 'confirmed'].includes(item.state));
    if (previous?.state === 'confirmed') fail('This challenge already has an agreed time.', 409);
    if (previous) previous.state = 'replaced';
    const schedule = { id: String(war.commitments.length + 1), challenge: id, players: [entry.from, entry.to], proposedBy: actor, at: time,
        state: 'proposed', attendance: [] };
    war.commitments.push(schedule);
    note(war, 'schedule-proposed', { commitment: schedule.id, actor, scheduledAt: time }, now);
    return schedule.id;
}

function agree(war, id, actor, now) {
    const schedule = war.commitments.find(item => item.id === id);
    if (!schedule || schedule.state !== 'proposed' || !schedule.players.includes(actor) || actor === schedule.proposedBy || now > schedule.at) fail('That appointment cannot be accepted.', 409);
    const challenge = war.challenges.find(entry => entry.id === schedule.challenge);
    if (!challenge || challenge.state !== 'pending' || now >= challenge.expiresAt) fail('The challenge has already closed.', 409);
    mayChallenge(war, challenge.from, challenge.to, now);
    schedule.state = 'confirmed';
    challenge.expiresAt = Math.min(war.endsAt, schedule.at + (war.rules.attendanceGraceMs ?? 900000));
    note(war, 'schedule-confirmed', { commitment: id, actor }, now);
}

function attend(war, id, actor, now) {
    const schedule = war.commitments.find(item => item.id === id);
    const grace = war.rules.attendanceGraceMs ?? 900000;
    if (!schedule || schedule.state !== 'confirmed' || !schedule.players.includes(actor) || now < schedule.at - grace || now > schedule.at + grace) fail('Attendance is outside the agreed check-in window.', 409);
    if (!schedule.attendance.some(entry => entry.name === actor)) {
        schedule.attendance.push({ name: actor, at: now });
        note(war, 'attendance', { commitment: id, actor }, now);
    }
}

function advanceTime(war, now) {
    if (war.state !== 'active') return;
    for (const challenge of war.challenges.filter(entry => entry.state === 'pending' && now >= entry.expiresAt)) {
        challenge.state = 'expired';
        note(war, 'challenge-expired', { challenge: challenge.id }, now);
    }
    const grace = war.rules.attendanceGraceMs ?? 900000;
    for (const schedule of war.commitments.filter(entry => entry.state === 'confirmed' && now > entry.at + grace)) {
        schedule.state = schedule.attendance.length === 2 ? 'attended' : 'missed';
        note(war, schedule.state, { commitment: schedule.id, attendance: schedule.attendance.slice() }, now);
    }
    if (now >= war.endsAt) {
        war.state = 'review';
        note(war, 'deadline-review', { survivors: war.guilds.map(survivors), reason: 'Review attendance and series evidence before ruling.' }, now);
    }
}

function available(war, series, side, banned = series.banned) {
    const exhausted = series.games.flatMap(game => game.teams[side]);
    return member(war, series.players[side]).pool.filter(id => !banned.includes(id) && !exhausted.includes(id));
}
function forbidden(war, series, side) {
    const rival = series.players[1 - side];
    return war.series.flatMap(other => {
        const index = other.players.indexOf(rival);
        return index < 0 ? [] : other.games.map(game => game.teams[index]);
    });
}

function select(war, id, name, phase, choices, now) {
    if (!['ban', 'team'].includes(phase) || war.state !== 'active' || now >= war.endsAt) fail('That selection is not open.', 409);
    const series = war.series.find(entry => entry.id === id);
    const side = series?.players.indexOf(name) ?? -1;
    if (side < 0 || series.state !== phase || series.submissions[side] || now >= series.deadline) fail('That selection is not open.', 409);
    if (!distinct(choices)) fail('Choose different characters.');
    if (phase === 'ban') {
        if (choices.length !== series.bans || choices.some(id => !war.rules.catalog.some(fighter => fighter.id === id))) fail('Select the required number of eligible bans.');
    } else {
        const pool = available(war, series, side);
        const copied = forbidden(war, series, side);
        const error = checker(war.rules, pool, copied)(choices);
        if (error) fail(error);
        if (!findTeams(war.rules, pool.filter(id => !choices.includes(id)), 5 - series.number, copied)) fail('This team would leave too few legal teams for the remaining games.');
    }
    series.submissions[side] = choices.slice();
    if (series.submissions.some(value => value === null)) return;
    const [first, second] = series.submissions;
    series.submissions = [null, null];
    if (phase === 'ban') {
        const combined = [...new Set([...first, ...second])];
        if ([0, 1].some(index => !findTeams(war.rules, available(war, series, index, combined), 5, forbidden(war, series, index)))) {
            series.deadline = now + war.rules.banMs;
            note(war, 'ban-conflict', { series: id }, now);
            return;
        }
        series.banned = combined;
        series.deadline = now + war.rules.teamMs;
        series.state = 'team';
    } else if (teamKey(first) === teamKey(second)) {
        series.deadline = now + war.rules.teamMs;
        note(war, 'team-conflict', { series: id }, now);
    } else {
        series.teams = [first, second];
        series.state = 'battle';
        series.gameId = war.id + ':' + series.id + ':' + series.number;
    }
}

function result(war, game, now) {
    const series = war.series.find(entry => entry.gameId === game.id);
    if (war.state !== 'active' || !series || series.state !== 'battle' || series.games.some(record => record.id === game.id)) return false;
    const side = series.players.indexOf(game.winner);
    if (side < 0) return false;
    series.games.push({ id: game.id, winner: game.winner, teams: series.teams, legitimate: game.legitimate === true, at: now });
    series.score[side]++;
    note(war, 'game-completed', { series: series.id, number: series.number, winner: game.winner }, now);
    if (series.score[side] < 3) {
        series.number++;
        series.state = 'team';
        series.teams = null;
        series.deadline = now + war.rules.teamMs;
        return true;
    }
    series.state = 'completed';
    series.winner = game.winner;
    series.legitimate = series.games.every(entry => entry.legitimate);
    member(war, series.players[1 - side]).eliminated = true;
    const guild = guildOf(war, series.winner);
    series.lastStand = survivors(guild) === 1;
    note(war, 'elimination', { series: series.id, winner: series.winner, loser: series.players[1 - side], legitimate: series.legitimate }, now);
    if (!survivors(guildOf(war, series.players[1 - side]))) {
        war.state = 'completed';
        war.winner = guild.id;
        war.completedAt = now;
        war.accolades = accolades(war, series);
    }
    return true;
}

function accolades(war, final) {
    const awards = [];
    const add = (name, key, series) => awards.push({ name, key, series: series.map(entry => entry.id), war: war.id, ruleset: war.rules.version, at: war.completedAt });
    for (const player of allPlayers(war)) {
        const won = war.series.filter(entry => entry.winner === player.name && entry.legitimate);
        if (won.length >= 2) add(player.name, ['double-kill', 'triple-kill', 'overkill', 'dominating', 'guild-slayer'][won.length - 2], won);
        const flawless = won.filter(entry => entry.games.length === 3);
        if (flawless.length) add(player.name, 'flawless-victory', flawless);
        const reversed = won.filter(entry => entry.games.slice(0, 2).every(game => game.winner !== player.name));
        if (reversed.length) add(player.name, 'reverse-sweep', reversed);
        const last = won.filter(entry => entry.lastStand);
        if (last.length) add(player.name, 'last-stand', last);
        if (final.winner === player.name && final.legitimate) {
            if (last.length >= 3) add(player.name, 'against-all-odds', last);
            const first = last[0];
            const remaining = first?.opponentCounts[first.players.indexOf(player.name)];
            if (remaining >= 4 && remaining === last.length) add(player.name, 'one-man-army', last);
            if (remaining === 6 && last.length === 6) add(player.name, 'the-impossible', last);
        }
        const clean = war.series.filter(entry => entry.players.includes(player.name)).every(entry => entry.legitimate && entry.games.every(game => game.winner === player.name));
        if (clean && won.length >= 2) add(player.name, 'untouchable', won);
        if (clean && won.length === 6) add(player.name, 'perfect-war', won);
        if (final.legitimate && final.winner === player.name) add(player.name, 'war-hero', [final]);
    }
    return awards;
}

function publicView(war, viewer) {
    return { ...war, series: war.series.map(({ submissions, ...series }) => {
        const index = series.players.indexOf(viewer);
        return index < 0 ? series : { ...series, submitted: Boolean(submissions[index]), available: available(war, series, index) };
    }) };
}

module.exports = { create, confirm, challenge, answer, schedule, agree, attend, advanceTime, select, result, publicView };
