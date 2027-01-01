'use strict';

const Missions = require('./missions.js');
const { STARTING_POINTS } = require('./public-release.cjs');
const { launchState } = require('./launch.cjs');
const FIELD = 'finalFantasyArena.characterUnlocks';
const LOCK_MS = 5 * 60 * 60 * 1000;
const SURRENDERS_TO_LOCK = 3;
const POINTS = { ranked: { win: 10, loss: 3 }, quick: { win: 5, loss: 1 } };

const stored = user => user?.finalFantasyArena?.characterUnlocks;
const number = value => Math.max(0, Math.floor(Number(value) || 0));
const nameKey = name => String(name).toLowerCase();

function walletOf(user, now) {
    const previous = stored(user) || {};
    const lockedUntil = Number(previous.lockedUntil) > now ? previous.lockedUntil : 0;
    return {
        revision: number(previous.revision), points: number(previous.points ?? (launchState.released() ? STARTING_POINTS : 0)),
        purchased: previous.purchased || [], lockedUntil,
        surrenderStreak: previous.lockedUntil && !lockedUntil ? 0 : number(previous.surrenderStreak),
        surrenderHistory: (previous.surrenderHistory || []).filter(entry => entry.at > now - LOCK_MS),
        matches: previous.matches || [],
    };
}

function publicWallet(user, level, now) {
    const { points, purchased, lockedUntil, revision } = walletOf(user, now);
    return { points, purchased: purchased.filter(id => id !== 'astos'), lockedUntil, level, revision };
}

module.exports = function characterUnlocks({ getUsers, levelOf, now, withTransaction }) {
    async function save(users, user, next, session) {
        const revision = stored(user)?.revision;
        const result = await users.updateOne({ username: user.username,
            [FIELD + '.revision']: revision === undefined ? { $exists: false } : revision,
        }, { $set: { [FIELD]: { ...next, revision: next.revision + 1 } } }, { session });
        return result?.matchedCount !== 0;
    }

    async function buy(user, fighter) {
        const users = getUsers();
        if (!users) return { status: 503, body: { error: 'Character Unlock Points are unavailable right now.' } };
        if (!fighter?.mission) return { status: 404, body: { error: 'That character has no unlock mission.' } };
        if (fighter.mission.encounter) return { status: 403, body: { error: 'Clear the Astos trial to unlock Astos.' } };
        const price = Missions.unlockPrice(fighter.mission);
        for (let attempt = 0; attempt < 3; attempt++) {
            const account = await users.findOne({ username: user.username });
            if (!account) break;
            const wallet = walletOf(account, now());
            const level = levelOf(account);
            if (wallet.purchased.includes(fighter.id)) return { status: 200, body: { unlocks: publicWallet(account, level, now()) } };
            if (level < Missions.requiredLevel(fighter.mission)) return { status: 403, body: { error: 'Reach the required mission rank to unlock this character.' } };
            if (wallet.points < price) return { status: 400, body: { error: `You need ${price} Character Unlock Points.` } };
            wallet.points -= price;
            wallet.purchased = [...wallet.purchased, fighter.id];
            if (await save(users, account, wallet)) return { status: 200, body: { unlocks: {
                points: wallet.points, purchased: wallet.purchased.filter(id => id !== 'astos'), lockedUntil: wallet.lockedUntil, level, revision: wallet.revision + 1,
            } } };
        }
        return { status: 409, body: { error: 'Your unlock balance changed. Try again.' } };
    }

    async function award(match) {
        const users = getUsers();
        const rewards = POINTS[match.mode];
        if (!rewards || !users) return null;
        const stamp = match.finishedAt;
        const winner = match.game.winner;
        const surrendered = match.actions.at(-1)?.surrender === 1 - winner;
        const write = async session => {
            const accounts = [];
            // A Mongo transaction processes the two records in order.
            for (const player of match.players) {
                accounts.push(player.bot ? null : await users.findOne({ username: player.name }, { session }));
            }
            const wallets = accounts.map(account => account ? walletOf(account, stamp) : null);
            const losingSide = 1 - winner;
            const loser = wallets[losingSide];
            const opponent = wallets[winner];
            const results = wallets.map(wallet => wallet?.matches.find(entry => entry.id === match.id) || null);
            const forfeits = surrendered && loser;
            if (forfeits && !results[losingSide]) {
                if (!loser.lockedUntil) loser.surrenderStreak += 1;
                if (opponent) {
                    const to = nameKey(match.players[winner].name);
                    loser.surrenderHistory = [...loser.surrenderHistory.filter(entry => entry.to !== to), { to, at: stamp }];
                }
            }
            const triggered = results[losingSide]?.triggered ||
                (forfeits && !loser.lockedUntil && loser.surrenderStreak >= SURRENDERS_TO_LOCK);
            if (triggered) {
                if (!results[losingSide]) loser.lockedUntil = stamp + LOCK_MS;
                if (!results[winner] && opponent?.surrenderHistory.some(entry => entry.to === nameKey(match.players[losingSide].name))) {
                    opponent.lockedUntil = Math.max(opponent.lockedUntil, stamp + LOCK_MS);
                    opponent.surrenderStreak = 0;
                }
            }

            for (const side of [losingSide, winner]) {
                const wallet = wallets[side];
                if (!wallet || results[side]) continue;
                const won = side === winner;
                if (won || !surrendered) wallet.surrenderStreak = 0;
                const earned = wallet.lockedUntil ? 0 : rewards[won ? 'win' : 'loss'];
                const result = { id: match.id, earned, lockedUntil: wallet.lockedUntil,
                    ...(side === losingSide && triggered ? { triggered: true } : {}) };
                wallet.points += earned;
                wallet.matches = [...wallet.matches.slice(-31), result];
                if (!await save(users, accounts[side], wallet, session)) throw Object.assign(new Error('Unlock balance changed'), { retryUnlocks: true });
                results[side] = result;
            }
            return results.map(result => result && { earned: result.earned, lockedUntil: result.lockedUntil });
        };

        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                if (!withTransaction) return await write();
                try { return await withTransaction(write); }
                catch (error) {
                    if (error.code !== 20 || !error.message.includes('Transaction numbers are only allowed')) throw error;
                    return await write();
                }
            } catch (error) {
                if (!error.retryUnlocks || attempt === 2) throw error;
            }
        }
    }

    return { buy, award, publicWallet };
};

module.exports.publicWallet = publicWallet;
