'use strict';

/* Clans, which Fantasy Arena calls guilds (kito, Dec 31), shared by every arena.
 *
 * A player's clan lives on their account (profile.clan) and each member keeps the same copy of the clan's shared
 * details, as the Comic and Pokémon clan pages have always done. A player is in one clan at a time.
 *
 * Roles: every member has a tier (rankKey), which sets what they may do, and may have a role the clan named itself in
 * that tier (customRankName). Kito, Dec 31: guilds name their own roles, as many as they like, and give each one
 * "EARNS EXP FOR CLAN" or "DOESN'T EARN EXP". That setting lives in clan.roleExp, one entry per role:
 *   '<tier>'                 the tier's own role (Member, Captain, ...)
 *   '<tier>:<role name>'     a role the clan named (lower case)
 * A role with no entry keeps the old rule: Trial members earn the clan nothing, everyone else does.
 *
 * Plain functions with no database, so server.js, Fantasy Arena's guild pages (social.cjs) and the tests share them. */

const TIERS = ['clanLeader', 'leader', 'captain', 'lieutenant', 'member', 'trial'];
const TIER_NAMES = {
    clanLeader: 'Clan Leader',
    leader: 'Leader',
    captain: 'Captain',
    lieutenant: 'Lieutenant',
    member: 'Member',
    trial: 'Trial',
};
// What each tier may do, the same as the Comic and Pokémon clan panels (server.js clanRankHasPermission).
const PERMISSIONS = {
    clanLeader: { invite: true, assignRanks: true, manageInfo: true, manageAvatar: true },
    leader: { invite: true, assignRanks: true, manageInfo: false, manageAvatar: true },
    captain: { invite: true, assignRanks: true, manageInfo: false, manageAvatar: false },
    lieutenant: { invite: true, assignRanks: false, manageInfo: false, manageAvatar: false },
    member: { invite: false, assignRanks: false, manageInfo: false, manageAvatar: false },
    trial: { invite: false, assignRanks: false, manageInfo: false, manageAvatar: false },
};
const ROLES_PER_TIER = 25;
const ROLE_NAME_MAX = 40;

const tierOf = value => (TIERS.includes(value) ? value : 'member');
// Higher tiers come first in TIERS: 0 is the Clan Leader.
const tierLevel = value => TIERS.indexOf(tierOf(value));
const can = (tier, permission) => Boolean(PERMISSIONS[tierOf(tier)]?.[permission]);
const cleanRoleName = value => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, ROLE_NAME_MAX) : '');
const roleKey = (tier, name = '') => (cleanRoleName(name) ? `${tierOf(tier)}:${cleanRoleName(name).toLowerCase()}` : tierOf(tier));

/** The tier's default when a role has no setting of its own: Trial members earn nothing, as before. */
const defaultEarns = tier => tierOf(tier) !== 'trial';

/** Keeps only true/false settings for roles the clan still has (customRankNames: { tier: [names] }). */
function normalizeRoleExp(value, customRankNames = {}) {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const clean = {};
    for (const tier of TIERS) {
        if (typeof source[tier] === 'boolean') clean[tier] = source[tier];
        for (const name of Array.isArray(customRankNames?.[tier]) ? customRankNames[tier] : []) {
            const key = roleKey(tier, name);
            if (typeof source[key] === 'boolean') clean[key] = source[key];
        }
    }
    return clean;
}

/** Whether this role earns experience for the clan. */
function roleEarns(roleExp, tier, name = '') {
    const settings = roleExp && typeof roleExp === 'object' ? roleExp : {};
    const own = settings[roleKey(tier, name)];
    if (typeof own === 'boolean') return own;
    const base = settings[tierOf(tier)];
    if (cleanRoleName(name) && typeof base === 'boolean') return base;
    return defaultEarns(tier);
}

/** Whether a member (their profile.clan) earns their clan experience with their wins. */
function memberEarns(clan) {
    if (!clan || typeof clan !== 'object' || !String(clan.name || '').trim()) return false;
    return roleEarns(clan.roleExp, clan.rankKey, clan.customRankName);
}

/** The clan's part of a member's experience gain: half of it, as the Comic and Pokémon ladders have always given. */
const clanShareOf = experienceGain => Math.max(0, Math.floor((Number(experienceGain) || 0) / 2));

/** A role's display name: its own name, or the tier's ("Guild Leader" in Fantasy Arena's words). */
function roleLabel(tier, name = '', words = TIER_NAMES) {
    return cleanRoleName(name) || words[tierOf(tier)] || words.member;
}

/** Every role a clan has, highest tier first: each tier's own role, then the roles the clan named in it. */
function rolesOf(clan, words = TIER_NAMES) {
    const names = clan?.customRankNames || {};
    const roles = [];
    for (const tier of TIERS) {
        roles.push({ tier, name: '', label: words[tier], earnsExp: roleEarns(clan?.roleExp, tier, ''), custom: false });
        for (const name of Array.isArray(names[tier]) ? names[tier] : []) {
            roles.push({ tier, name, label: name, earnsExp: roleEarns(clan?.roleExp, tier, name), custom: true });
        }
    }
    return roles;
}

/** Whether `actor` (their tier) may give someone a role or remove them: only members below their own tier, and only
 *  roles below it too. The Clan Leader may also hand on the leadership itself (mayGiveTier 'clanLeader'). */
function mayManage(actorTier, targetTier) {
    return can(actorTier, 'assignRanks') && tierLevel(targetTier) > tierLevel(actorTier);
}
function mayGiveTier(actorTier, tier) {
    if (!can(actorTier, 'assignRanks')) return false;
    return tierOf(actorTier) === 'clanLeader' || tierLevel(tier) > tierLevel(actorTier);
}
/** Roles can be made, renamed and given an EXP setting in tiers below your own (any tier for the Clan Leader). */
const mayEditRolesIn = mayGiveTier;

module.exports = {
    TIERS, TIER_NAMES, PERMISSIONS, ROLES_PER_TIER, ROLE_NAME_MAX,
    tierOf, tierLevel, can, cleanRoleName, roleKey, defaultEarns, normalizeRoleExp, roleEarns, memberEarns, clanShareOf,
    roleLabel, rolesOf, mayManage, mayGiveTier, mayEditRolesIn,
};
