'use strict';

// Shinobi Arena's stand-in players: the computer opponents you meet in the queue when nobody else is
// searching. Each one borrows a name from the shared bot list in server.js and gets a full Shinobi
// account built from it: level and ladder experience, a ranked record that fits that level, an avatar,
// a current squad, bought characters, finished missions and a join date. Everything comes from the
// name, so a bot looks the same on the ladder, on its profile and across the table in a match.
//
// Bots keep playing while you are away: each one plays a few ranked games a day (the same number every
// day for that bot), so their records and places on the ladder move like a real player's would.
// They stop gaining experience at the top of Akatsuki (level 45), so every Kage on the ladder, and every
// Kage title and hat, belongs to a real player.

const { createHash } = require('node:crypto');

const DAY_MS = 24 * 60 * 60 * 1000;
// The day the records below describe; each day after it adds that day's games.
const RECORD_DAY = Date.UTC(2026, 11, 24);
// Nobody's account is older than the Shinobi ladder.
const OLDEST_JOIN = Date.UTC(2025, 2, 1);
// Experience a typical ranked win and loss is worth (an even match in ladder-levels.cjs).
const WIN_EXPERIENCE = 220;
const LOSS_EXPERIENCE = 105;

// A number from 0 up to (but not including) 1 that is always the same for this name and purpose.
function roll(name, purpose) {
    return createHash('sha256').update(`${String(name).toLowerCase()}|${purpose}`).digest().readUInt32BE(0) / 2 ** 32;
}
// Repeatable random numbers for one name, for picking lists.
function seededRandom(name, purpose) {
    let step = 0;
    return () => roll(name, `${purpose}#${step++}`);
}

module.exports = function createShinobiBotPlayers({
    accounts = [], engine, roster = [], missions = [], offers = new Map(), characterUnlocks = new Map(), ranks = [], rankIndexFor, levelFor,
    costOfLevel, maxExperience, progressKey, rankOf, portraitOf, defaultAvatar, highestLevel = 45, now = () => Date.now(),
}) {
    const experienceToReach = level => {
        let total = 0;
        for (let current = 1; current < level; current += 1) total += costOfLevel(current);
        return total;
    };
    // Bots never cross into Kage: the most experience a level-45 player can have.
    const experienceCap = Math.min(maxExperience, experienceToReach(highestLevel + 1) - 1);
    const fighters = roster.filter(fighter => !fighter.retired);
    const characterMissions = missions.filter(mission => mission.unlocks.length || mission.borderReward);
    const seen = new Set();
    const bases = [];
    for (const account of accounts) {
        const name = String(account?.username ?? '').trim();
        if (!/^[A-Za-z0-9_]{3,16}$/.test(name) || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        // The shared list runs from level 1 to 50; spread it over 1 to 45 so the ladder thins out toward the top.
        const shared = Math.min(50, Math.max(1, Math.floor(Number(account.level) || 1)));
        bases.push(buildBase(name, Math.max(1, Math.round(1 + (shared - 1) * (highestLevel - 1) / 49))));
    }

    // What a bot looked like on RECORD_DAY.
    function buildBase(name, level) {
        const experience = experienceToReach(level) + Math.floor(roll(name, 'level progress') * costOfLevel(level));
        // Stronger players win more: about 47% at level 1 up to about 66% at level 45, give or take 5%.
        const winRate = Math.min(0.72, Math.max(0.42, 0.47 + (level / highestLevel) * 0.19 + (roll(name, 'win rate') - 0.5) * 0.1));
        const perGame = winRate * WIN_EXPERIENCE - (1 - winRate) * LOSS_EXPERIENCE;
        // A few early losses and extra games that went nowhere, so low levels still have a record.
        const games = Math.max(4, Math.round(experience / perGame) + Math.floor(roll(name, 'extra games') * (8 + level)));
        const wins = Math.min(games - 1, Math.max(1, Math.round(games * winRate)));
        // Active players play 1 to 6 games a day; quieter ones only now and then.
        const gamesPerDay = roll(name, 'activity') < 0.2 ? roll(name, 'quiet') * 0.6 : 1 + roll(name, 'busy') * 5;
        // They joined some time before they could have played all those games.
        const daysPlaying = Math.ceil(games / Math.max(1, gamesPerDay)) + Math.floor(roll(name, 'joined') * 60);
        const joined = Math.max(OLDEST_JOIN + Math.floor(roll(name, 'joined day') * 30) * DAY_MS, RECORD_DAY - daysPlaying * DAY_MS);
        return { name, experience, winRate, perGame, wins, losses: games - wins, gamesPerDay, joined };
    }

    // The bot as it stands today, shaped like a user document so the ladder and profile code can read it.
    function account(base, today) {
        const days = Math.max(0, Math.floor((today - RECORD_DAY) / DAY_MS));
        const played = Math.floor(days * base.gamesPerDay);
        const won = Math.round(played * base.winRate);
        const experience = Math.min(experienceCap, Math.max(0, Math.round(base.experience + played * base.perGame)));
        const level = levelFor(experience);
        const rankIndex = rankIndexFor(level);
        const name = base.name;
        // Characters: everyone owns the free ones; bots bought about half of what their rank allows and
        // finished some of the missions at or below it.
        const affordable = [...offers].filter(([, offer]) => offer.rank <= rankIndex).map(([id]) => id);
        const buyChance = 0.25 + roll(name, 'spender') * 0.5;
        const purchased = affordable.filter(id => roll(name, `buy ${id}`) < buyChance);
        // Border missions are long win streaks, so they come later and less often.
        const missionChance = 0.2 + roll(name, 'missions') * 0.55;
        const borderChance = rankIndex < 2 ? 0 : (0.05 + roll(name, 'borders') * 0.3) * rankIndex / (ranks.length - 1);
        const completed = characterMissions
            .filter(mission => rankOf(mission) <= rankIndex &&
                roll(name, `mission ${mission.id}`) < (mission.borderReward ? borderChance : missionChance))
            .map(progressKey);
        const done = new Set(completed);
        // Same test as ownsCharacter in shinobi-router.cjs.
        const owned = fighters.filter(fighter => {
            const unlock = characterUnlocks.get(fighter.id);
            return !unlock || (offers.has(fighter.id) && purchased.includes(fighter.id)) || unlock.missions.some(key => done.has(key));
        });
        const ready = owned.filter(fighter => engine.ready.has(fighter.id)).map(fighter => fighter.id);
        const team = ready.length >= 3 ? engine.randomTeam(seededRandom(name, 'squad'), ready) : [];
        // Like real players, more than half keep the site's default avatar; the rest picked a character's face.
        const face = roll(name, 'avatar') < 0.45 && owned.length
            ? portraitOf(owned[Math.floor(roll(name, 'avatar pick') * owned.length)]) : defaultAvatar;
        return {
            username: name, usernameLower: name.toLowerCase(), bot: true, createdAt: new Date(base.joined),
            profile: { avatarUrl: face, clan: null },
            shinobiArena: {
                ranked: { wins: base.wins + won, losses: base.losses + played - won, experience, experienceVersion: 2 },
                purchasedCharacters: purchased, missions: { completed }, team,
            },
        };
    }

    let cached = { day: null, list: [] };
    // Every bot as it stands today (rebuilt once a day).
    function list() {
        const today = Math.floor(now() / DAY_MS) * DAY_MS;
        if (cached.day !== today) cached = { day: today, list: bases.map(base => account(base, today)) };
        return cached.list;
    }
    function find(name) {
        const wanted = String(name ?? '').trim().toLowerCase();
        return list().find(user => user.usernameLower === wanted) ?? null;
    }
    return { list, find, names: () => bases.map(base => base.name) };
};
