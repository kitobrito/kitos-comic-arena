'use strict';

const PRESETS = Object.freeze({
    quick: { size: 4, rosterSize: 0, bans: 0, exhaustion: 'none', title: 'Quick Cup' },
    chunin: { size: 8, rosterSize: 9, bans: 1, exhaustion: 'none', title: 'Chunin Exams' },
    survival: { size: 8, rosterSize: 9, bans: 0, exhaustion: 'rounds', title: 'Survival Exams' },
});
const SIZES = [4, 8, 16, 32];
const SERIES = [1, 3, 5];
const STRUCTURES = ['single', 'double', 'round-robin'];
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const distinct = list => Array.isArray(list) && new Set(list).size === list.length;
const teamKey = team => [...team].sort().join('|');

function int(value, min, max, label) {
    if (!Number.isInteger(value) || value < min || value > max) fail(label + ' is out of range.');
    return value;
}
function ids(values, valid, label) {
    if (!distinct(values) || values.some(id => !valid.has(id))) fail('Choose valid, distinct ' + label + '.');
    return values.slice();
}

function configuration(input, roster, { expanded = false, knownCategories = [] } = {}) {
    const preset = Object.hasOwn(PRESETS, input.preset) ? PRESETS[input.preset] : null;
    if (!preset) fail('Select a tournament preset.');
    const size = input.size ?? preset.size;
    const structure = input.structure ?? 'single';
    const series = input.series ?? 1;
    const semifinals = input.semifinals ?? series;
    const finals = input.finals ?? series;
    if (!SIZES.includes(size) || !STRUCTURES.includes(structure) || ![series, semifinals, finals].every(value => SERIES.includes(value))) fail('Choose a supported bracket and series format.');
    if (!expanded && (size > 8 || structure !== 'single' || [series, semifinals, finals].some(value => value !== 1))) fail('This bracket format is disabled in this release.');
    const rosterSize = input.rosterSize ?? preset.rosterSize;
    if (rosterSize !== 0) int(rosterSize, 3, 30, 'Registered roster size');
    const bans = int(input.bans ?? preset.bans, 0, 6, 'Number of bans');
    const exhaustion = input.exhaustion ?? preset.exhaustion;
    if (!['none', 'series', 'rounds'].includes(exhaustion) || (bans && !rosterSize)) fail('Bans require a registered roster, and exhaustion must use a supported format.');
    if (exhaustion === 'rounds' && (structure !== 'single' || bans || !rosterSize)) fail('Round exhaustion requires a single-elimination bracket and a registered roster without blind bans.');
    const required = exhaustion === 'rounds' ? Math.log2(size) : exhaustion === 'series' ? Math.max(series, semifinals, finals) : 1;
    if (rosterSize && rosterSize - bans < required * 3) fail('The registered roster is too small after bans and exhaustion.');
    const all = new Set(roster.map(fighter => fighter.id));
    const categories = new Set([...knownCategories, ...roster.flatMap(fighter => fighter.categories ?? [])]);
    const ranks = new Set(roster.map(fighter => fighter.rank).filter(Boolean));
    const factions = new Set(roster.flatMap(fighter => fighter.factions ?? []));
    const eras = new Set(roster.map(fighter => fighter.era).filter(Boolean));
    const allowed = ids(input.allowed ?? [], all, 'eligible characters');
    const banned = ids(input.banned ?? [], all, 'globally banned characters');
    const mandatory = ids(input.mandatory ?? [], all, 'mandatory characters');
    const allowedRanks = ids(input.ranks ?? [], ranks, 'character ranks');
    const allowedFactions = ids(input.factions ?? [], factions, 'factions');
    const requiredFactions = ids(input.requiredFactions ?? [], factions, 'mandatory factions');
    const allowedEras = ids(input.eras ?? [], eras, 'character eras');
    const caps = input.categoryCaps ?? [];
    const combinations = input.prohibited ?? [];
    if (!Array.isArray(caps) || caps.length > 20 || caps.some(cap => !cap || !Array.isArray(cap.categories) || !cap.categories.length)) fail('Choose valid category limits.');
    if (!Array.isArray(combinations) || combinations.length > 100) fail('Choose up to 100 prohibited combinations.');
    const categoryCaps = caps.map(cap => ({
        categories: ids(cap.categories, categories, 'competitive categories'),
        max: int(cap.max, 0, 3, 'Category limit'),
    }));
    const prohibited = combinations.map(team => {
        if (!Array.isArray(team) || team.length < 2 || team.length > 3) fail('Prohibited combinations must contain two or three characters.');
        return ids(team, all, 'characters in prohibited combinations');
    });
    const catalog = roster.filter(fighter => (!allowed.length || allowed.includes(fighter.id)) && !banned.includes(fighter.id)
        && (!allowedRanks.length || allowedRanks.includes(fighter.rank)) && (!allowedEras.length || allowedEras.includes(fighter.era))
        && (!allowedFactions.length || allowedFactions.some(faction => fighter.factions?.includes(faction))));
    const poolSize = int(input.poolSize ?? 0, 0, catalog.length, 'Assigned pool size');
    const minRank = int(input.minRank ?? 0, 0, 100, 'Minimum player level');
    const maxRank = int(input.maxRank ?? 100, minRank, 100, 'Maximum player level');
    const minUnlocked = int(input.minUnlocked ?? 0, 0, all.size, 'Minimum unlocked characters');
    const rules = {
        size, structure, series, semifinals, finals, rosterSize, bans, exhaustion, catalog, required,
        banned, mandatory, requiredFactions, categoryCaps, prohibited, poolSize, minRank, maxRank, minUnlocked,
        rebanEachGame: input.rebanEachGame === true, copyRestriction: input.copyRestriction === true,
        readyMs: int(input.readySeconds ?? 60, 15, 180, 'Ready timer') * 1000,
        banMs: int(input.banSeconds ?? 60, 15, 300, 'Ban timer') * 1000,
        teamMs: int(input.teamSeconds ?? 90, 15, 300, 'Team timer') * 1000,
        graceMs: int(input.graceSeconds ?? 180, 30, 1800, 'Reconnection grace') * 1000,
        gameMs: int(input.gameMinutes ?? 60, 10, 180, 'Game limit') * 60_000,
        rewards: [0, 1, 2, 3].map(i => int(input.rewards?.[i] ?? [500, 250, 100, 25][i], 0, 10000, 'Reward')),
    };
    if (poolSize && rosterSize) fail('Choose a random pool or a player-picked registered roster. These settings cannot be used together.');
    if (poolSize && poolSize < Math.max(rosterSize, required * 3)) fail('The assigned pool is too small.');
    if (catalog.length < rosterSize || !findTeams(rules, catalog.map(fighter => fighter.id), required)) fail('These restrictions do not allow enough legal teams.');
    return rules;
}

function checker(rules, pool, forbidden = []) {
    const fighters = new Map(rules.catalog.map(fighter => [fighter.id, fighter]));
    const available = new Set(pool);
    const copied = new Set(forbidden.map(teamKey));
    return team => {
        if (!distinct(team) || team.length !== 3 || team.some(id => !available.has(id) || !fighters.has(id))) return 'Choose three distinct available characters.';
        if (rules.mandatory.some(id => !team.includes(id))) return 'Your team is missing a mandatory character.';
        const members = team.map(id => fighters.get(id));
        if (rules.requiredFactions.some(faction => !members.some(member => member.factions?.includes(faction)))) return 'Your team is missing a mandatory faction.';
        for (const cap of rules.categoryCaps) {
            if (members.filter(member => cap.categories.some(category => member.categories?.includes(category))).length > cap.max) {
                return 'Your team exceeds the category limit for ' + cap.categories.map(category => category.replaceAll('-', ' ')).join(' or ') + ' (maximum ' + cap.max + ').';
            }
        }
        const blocked = rules.prohibited.find(group => group.every(id => team.includes(id)));
        if (blocked) return 'This tournament bans ' + blocked.map(id => fighters.get(id)?.name ?? id).join(', ') + ' from playing together.';
        if (copied.has(teamKey(team))) return 'This team composition conflicts with the competitive rules.';
        return null;
    };
}

function findTeams(rules, pool, count, forbidden = []) {
    if (!count) return [];
    if (pool.length < count * 3) return null;
    const legal = checker(rules, pool, forbidden);
    const roster = new Map(rules.catalog.map(fighter => [fighter.id, fighter]));
    const failed = new Set();
    let attempts = 0;
    function search(rest, remaining) {
        if (!remaining) return [];
        if (remaining > 1 && rules.mandatory.length) return null;
        const key = remaining + ':' + rest.join('|');
        if (failed.has(key) || rest.length < 3 * remaining) return null;
        if (rules.categoryCaps.some(cap => rest.filter(id => !cap.categories.some(category => roster.get(id)?.categories?.includes(category))).length
            < remaining * (3 - cap.max))) return null;
        for (let a = 0; a < rest.length - 2; a++) {
            for (let b = a + 1; b < rest.length - 1; b++) {
                for (let c = b + 1; c < rest.length; c++) {
                    if (++attempts > 200_000) fail('These restrictions are too complex to verify. Try a smaller pool or simpler limits.');
                    const team = [rest[a], rest[b], rest[c]];
                    if (legal(team)) continue;
                    const next = search(rest.filter(id => !team.includes(id)), remaining - 1);
                    if (next) return [team, ...next];
                }
            }
        }
        failed.add(key);
        return null;
    }
    return search([...new Set(pool)].sort(), count);
}

module.exports = { PRESETS, configuration, checker, distinct, findTeams, teamKey, fail };
