'use strict';

const Missions = require('./missions.js');
const AstosTrial = require('./astos-trial.cjs');

const FIELD = 'finalFantasyArena.missions';

function progressOf(account) {
    const stored = account?.finalFantasyArena?.missions;
    return { ...Missions.normalize(stored), revision: stored?.revision || 0 };
}

function canUse(account, fighter, level) {
    if (fighter.id === AstosTrial.FIGHTER) return AstosTrial.cleared(account);
    const unlocked = {
        ...progressOf(account),
        purchased: account?.finalFantasyArena?.characterUnlocks?.purchased || [],
        astosTrial: { cleared: AstosTrial.cleared(account) },
    };
    return Missions.unlocked(unlocked, fighter, level);
}

async function record(users, username, match, side, levelOf) {
    for (let attempt = 0; attempt < 3; attempt++) {
        const account = await users.findOne({ username });
        if (!account) return;
        const stored = account.finalFantasyArena?.missions;
        const matches = stored?.matches || [];
        if (matches.includes(match.id)) return;
        const progress = progressOf(account);
        const state = {
            ...progress,
            purchased: account.finalFantasyArena?.characterUnlocks?.purchased || [],
            astosTrial: { cleared: AstosTrial.cleared(account) },
        };
        const moves = Missions.recordBattle(state, {
            roster: match.roster, team: match.teams[side], mode: match.mode,
            won: match.game.winner === side, level: levelOf(account),
        });
        if (!moves.length) return;
        const result = await users.updateOne({
            username, [FIELD + '.revision']: stored?.revision ?? { $exists: false },
        }, { $set: { [FIELD]: { ...Missions.normalize(state), revision: progress.revision + 1,
            matches: [...matches.slice(-31), match.id] } } });
        if (result.matchedCount) return;
    }
    throw new Error('Mission progress changed during settlement.');
}

module.exports = { progressOf, canUse, record };
