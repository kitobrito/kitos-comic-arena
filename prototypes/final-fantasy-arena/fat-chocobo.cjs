'use strict';

const FIGHTER = 'barrett-wallace';
const GOAL = 8;
const FIELD = 'finalFantasyArena.fatChocobo';
const modes = new Set(['practice', 'quick', 'ranked']);

const saved = account => account?.finalFantasyArena?.fatChocobo || {};
function progress(account) {
    const count = Math.max(0, Math.min(GOAL, saved(account).streak || 0));
    return { count, goal: GOAL, unlocked: count === GOAL };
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

module.exports = { FIGHTER, modes, progress, record };
