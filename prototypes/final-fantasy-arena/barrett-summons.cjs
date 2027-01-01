'use strict';

const FIGHTER = 'barrett-wallace';
const GOAL = 8;
const FIELD = 'finalFantasyArena.fatChocobo';
const TITAN_FIELD = 'finalFantasyArena.titanSummon';
const TITAN_GOAL = 30;
const modes = new Set(require('./missions.js').COUNTED_MODES);

const saved = account => account?.finalFantasyArena?.fatChocobo || {};
function progress(account) {
    const count = Math.max(0, Math.min(GOAL, saved(account).streak || 0));
    const unlocked = count === GOAL;
    const preference = saved(account).summon;
    const summon = preference === 'anger-of-the-land' && titanProgress(account).unlocked ? preference
        : unlocked && preference !== 'tetra-disaster' ? 'fat-chocobo' : 'tetra-disaster';
    return { count, goal: GOAL, unlocked, summon };
}

function titanProgress(account) {
    const count = Math.max(0, Math.min(TITAN_GOAL, account?.finalFantasyArena?.titanSummon?.wins || 0));
    return { count, goal: TITAN_GOAL, unlocked: count === TITAN_GOAL };
}

async function record(users, account, match, side) {
    if (!account || !modes.has(match.mode) || !match.teams[side].includes(FIGHTER)) return;
    const previous = saved(account);
    const previousTitan = account.finalFantasyArena?.titanSummon || {};
    const won = match.game.winner === side;
    const filter = { username: account.username };
    const changes = {};
    if (!progress(account).unlocked && previous.lastMatch !== match.id) {
        filter[FIELD + '.lastMatch'] = previous.lastMatch ?? { $exists: false };
        changes[FIELD + '.streak'] = won ? (previous.streak || 0) + 1 : 0;
        changes[FIELD + '.lastMatch'] = match.id;
    }
    const titan = titanProgress(account);
    if (won && !titan.unlocked && previousTitan.lastMatch !== match.id) {
        filter[TITAN_FIELD + '.lastMatch'] = previousTitan.lastMatch ?? { $exists: false };
        changes[TITAN_FIELD + '.wins'] = titan.count + 1;
        changes[TITAN_FIELD + '.lastMatch'] = match.id;
    }
    if (!Object.keys(changes).length) return;
    const result = await users.updateOne(filter, { $set: changes });
    if (result?.matchedCount === 0) throw new Error('Barrett’s mission progress changed while saving.');
}

async function equip(users, user, summon) {
    if (!['tetra-disaster', 'fat-chocobo', 'anger-of-the-land'].includes(summon)) {
        return { status: 400, body: { error: 'Choose one of Barrett’s summons.' } };
    }
    const account = await users?.findOne?.({ username: user.username });
    if (!account) return { status: 503, body: { error: 'Barrett’s summon could not be saved.' } };
    const current = progress(account);
    if (summon === 'fat-chocobo' && !current.unlocked) {
        return { status: 403, body: { error: 'Complete The Fat Chocobo mission to equip that summon.' } };
    }
    const titan = titanProgress(account);
    if (summon === 'anger-of-the-land' && !titan.unlocked) {
        return { status: 403, body: { error: 'Win 30 battles with Barrett to equip Anger of the Land.' } };
    }
    if (current.summon !== summon) {
        const result = await users.updateOne({ username: user.username }, { $set: { [FIELD + '.summon']: summon } });
        if (result?.matchedCount === 0) return { status: 503, body: { error: 'Barrett’s summon could not be saved.' } };
    }
    return { status: 200, body: { fatChocobo: { ...current, summon }, titan } };
}

module.exports = { FIGHTER, modes, progress, titanProgress, record, equip };
