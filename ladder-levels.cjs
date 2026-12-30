'use strict';

/* Experience, levels and ranks for every arena's Ranked ladder (Comic, Pokémon, Shinobi and Final Fantasy), following
 * Naruto-Arena's rules (kito, Dec 30):
 *   - Everyone starts at 0 experience and level 1. Only ladder (Ranked) games give or take experience.
 *   - A win gives 15 to 600 experience: a lot for beating a much higher level, little for beating a much lower one.
 *   - A loss takes 0 to 600 the same way: very little against a much higher level, a lot against a much lower one.
 *     Players in their first 25 levels lose half as much. There is no decay for players who stop playing.
 *   - Level 2 needs 200 experience, each level needs more than the one before, and level 50 needs 50,000.
 *   - A new rank every 5 levels (1-5, 6-10, ... 41-45, 46+). The top rank goes only to the number 1 on the ladder,
 *     and only once they are level 46 or higher.
 * Each arena keeps its own rank names and hats; this file only says which of the ten bands a level falls in.
 *
 * Players who had experience under an arena's old table keep their level: convertOldExperience moves their total
 * to the same place inside that level in the new table (experienceVersion 2 marks a converted total). */

const MAX_LEVEL = 50;
const LEVEL_2_EXPERIENCE = 200;
const LEVEL_50_EXPERIENCE = 50_000;
// Experience keeps counting past level 50, so level 50 players still move up and down the ladder.
const MAX_EXPERIENCE = 999_999;
const EXPERIENCE_VERSION = 2;
const RANK_EVERY = 5;
const RANK_BANDS = 10;
const TOP_RANK_MIN_LEVEL = 46;
const MIN_WIN = 15;
const MAX_CHANGE = 600;
const BEGINNER_LEVELS = 25;
const BEGINNER_LOSS_SHARE = 0.5;
// How many levels apart two players are before the higher one is expected to win 10 times out of 11.
const LEVEL_SPREAD = 10;

// Total experience needed for each level: 200 x (level - 1)^p, with p picked so level 50 lands on exactly 50,000,
// rounded to the nearest 10. Each level costs more than the one before.
const POWER = Math.log(LEVEL_50_EXPERIENCE / LEVEL_2_EXPERIENCE) / Math.log(MAX_LEVEL - 1);
const LEVEL_TABLE = [0, 0];
for (let level = 2; level <= MAX_LEVEL; level += 1) {
    LEVEL_TABLE[level] = Math.round((LEVEL_2_EXPERIENCE * (level - 1) ** POWER) / 10) * 10;
}

const clampLevel = level => Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(level) || 1)));
const clampExperience = experience => Math.min(MAX_EXPERIENCE, Math.max(0, Math.floor(Number(experience) || 0)));

// Total experience a player needs to reach this level.
function experienceForLevel(level) {
    return LEVEL_TABLE[clampLevel(level)];
}
// Experience needed to go from this level to the next (0 at level 50).
function experienceToLevelUp(level) {
    const current = clampLevel(level);
    return current >= MAX_LEVEL ? 0 : LEVEL_TABLE[current + 1] - LEVEL_TABLE[current];
}
function levelFor(experience) {
    const total = clampExperience(experience);
    let level = 1;
    while (level < MAX_LEVEL && total >= LEVEL_TABLE[level + 1]) level += 1;
    return level;
}
// Everything a page shows about a player's level: the level, how far into it they are, and what the next one needs.
function progressFor(experience) {
    const total = clampExperience(experience);
    const level = levelFor(total);
    const start = LEVEL_TABLE[level];
    const forNextLevel = experienceToLevelUp(level);
    return {
        level,
        experience: total,
        levelStart: start,
        intoLevel: total - start,
        forNextLevel,
        toNextLevel: forNextLevel ? Math.max(0, start + forNextLevel - total) : 0,
        nextLevelAt: forNextLevel ? start + forNextLevel : null,
        percent: forNextLevel ? Math.min(100, Math.floor(((total - start) / forNextLevel) * 100)) : 100,
    };
}

// The chance the player was expected to win, from the two levels (an even match is 0.5).
function expectedWin(level, opponentLevel) {
    return 1 / (1 + 10 ** ((clampLevel(opponentLevel) - clampLevel(level)) / LEVEL_SPREAD));
}
// Experience a Ranked game gives (win) or takes (loss, a negative number).
function experienceChange(level, opponentLevel, won) {
    const expected = expectedWin(level, opponentLevel);
    if (won) return Math.round(MIN_WIN + (MAX_CHANGE - MIN_WIN) * (1 - expected) ** 1.5);
    const loss = MAX_CHANGE * expected ** 1.5 * (clampLevel(level) <= BEGINNER_LEVELS ? BEGINNER_LOSS_SHARE : 1);
    return Math.round(loss) ? -Math.round(loss) : 0;
}
// The experience a player has after a Ranked game, never below 0.
function applyChange(experience, change) {
    return clampExperience(clampExperience(experience) + (Number(change) || 0));
}

// Which of the ten rank bands a level is in: 0 for levels 1-5, 1 for 6-10 ... 9 for 46 and up.
function rankBand(level) {
    return Math.min(RANK_BANDS - 1, Math.floor((clampLevel(level) - 1) / RANK_EVERY));
}
// Whether the ladder's number 1 gets the top rank (they must also be level 46 or higher).
function earnsTopRank(level, ladderPosition) {
    return Number(ladderPosition) === 1 && clampLevel(level) >= TOP_RANK_MIN_LEVEL;
}

// An arena's old table, as [last level in the bracket, experience each of those levels costs] pairs.
function oldTable(brackets) {
    const totals = [0, 0];
    for (let level = 1; level < MAX_LEVEL; level += 1) {
        const cost = brackets.find(([last]) => level <= last)?.[1] ?? brackets[brackets.length - 1][1];
        totals[level + 1] = totals[level] + cost;
    }
    return totals;
}
// Old tables, kept only to convert totals saved before Dec 30.
const OLD_TABLES = {
    // Comic and Pokémon Arena (server.js LADDER_EXP_BRACKETS): level 50 at 151,500.
    comic: oldTable([[3, 500], [5, 750], [11, 1000], [15, 2000], [20, 2500], [25, 3000], [30, 3500], [35, 4000], [40, 4500], [45, 5000], [49, 5500]]),
    // Shinobi and Final Fantasy Arena: half of that, level 50 at 75,750.
    shinobi: oldTable([[3, 250], [5, 375], [11, 500], [15, 1000], [20, 1250], [25, 1500], [30, 1750], [35, 2000], [40, 2250], [45, 2500], [49, 2750]]),
};
OLD_TABLES.pokemon = OLD_TABLES.comic;
OLD_TABLES['final-fantasy'] = OLD_TABLES.shinobi;

// A total saved under an arena's old table, moved to the new one: same level, same share of the way to the next
// level. Past level 50, the experience beyond level 50 shrinks by the same amount the level 50 total did.
function convertOldExperience(experience, arena) {
    const table = OLD_TABLES[arena];
    if (!table) throw new Error(`No old experience table for ${arena}`);
    const total = Math.max(0, Math.floor(Number(experience) || 0));
    if (total >= table[MAX_LEVEL]) {
        return clampExperience(LEVEL_50_EXPERIENCE + ((total - table[MAX_LEVEL]) * LEVEL_50_EXPERIENCE) / table[MAX_LEVEL]);
    }
    let level = 1;
    while (level < MAX_LEVEL && total >= table[level + 1]) level += 1;
    const share = (total - table[level]) / (table[level + 1] - table[level]);
    // Rounded down, and never below the level's start, so the converted total is never a level higher or lower.
    return Math.max(LEVEL_TABLE[level], Math.min(LEVEL_TABLE[level + 1] - 1,
        Math.floor(LEVEL_TABLE[level] + share * (LEVEL_TABLE[level + 1] - LEVEL_TABLE[level]))));
}
function oldLevelFor(experience, arena) {
    const table = OLD_TABLES[arena];
    const total = Math.max(0, Math.floor(Number(experience) || 0));
    let level = 1;
    while (level < MAX_LEVEL && total >= table[level + 1]) level += 1;
    return level;
}

const api = {
    MAX_LEVEL, MAX_EXPERIENCE, LEVEL_50_EXPERIENCE, EXPERIENCE_VERSION, RANK_EVERY, RANK_BANDS, TOP_RANK_MIN_LEVEL,
    MIN_WIN, MAX_CHANGE, BEGINNER_LEVELS, LEVEL_TABLE,
    experienceForLevel, experienceToLevelUp, levelFor, progressFor, expectedWin, experienceChange, applyChange,
    rankBand, earnsTopRank, convertOldExperience, oldLevelFor,
};
module.exports = api;
