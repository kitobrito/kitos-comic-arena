'use strict';

const FIGHTER = 'barrett-wallace';
const GOAL = 8;
const FIELD = 'finalFantasyArena.fatChocobo';
const modes = new Set(['practice', 'quick', 'ranked']);

const saved = account => account?.finalFantasyArena?.fatChocobo || {};
function progress(account) {
    const count = Math.max(0, Math.min(GOAL, saved(account).streak || 0));
    const unlocked = count === GOAL;
    const summon = unlocked && saved(account).summon !== 'tetra-disaster' ? 'fat-chocobo' : 'tetra-disaster';
    return { count, goal: GOAL, unlocked, summon };
}

async function record(users, account, match, side) {
    const previous = saved(account);
    if (!account || progress(account).unlocked || previous.lastMatch === match.id ||
        !modes.has(match.mode) || !match.teams[side].includes(FIGHTER)) return;
    const streak = match.game.winner === side ? (previous.streak || 0) + 1 : 0;
    const result = await users.updateOne({
        username: account.username,
        [FIELD + '.lastMatch']: previous.lastMatch === undefined ? { $exists: false } : previous.lastMatch,
    }, { $set: { [FIELD + '.streak']: streak, [FIELD + '.lastMatch']: match.id } });
    if (result?.matchedCount === 0) throw new Error('The Fat Chocobo streak changed while saving.');
}

async function equip(users, user, summon) {
    if (!['tetra-disaster', 'fat-chocobo'].includes(summon)) {
        return { status: 400, body: { error: 'Choose one of Barrett’s summons.' } };
    }
    const account = await users?.findOne?.({ username: user.username });
    if (!account) return { status: 503, body: { error: 'Barrett’s summon could not be saved.' } };
    const current = progress(account);
    if (summon === 'fat-chocobo' && !current.unlocked) {
        return { status: 403, body: { error: 'Complete The Fat Chocobo mission to equip that summon.' } };
    }
    if (current.summon !== summon) {
        const result = await users.updateOne({ username: user.username }, { $set: { [FIELD + '.summon']: summon } });
        if (result?.matchedCount === 0) return { status: 503, body: { error: 'Barrett’s summon could not be saved.' } };
    }
    return { status: 200, body: { fatChocobo: { ...current, summon } } };
}

module.exports = { FIGHTER, modes, progress, record, equip };
