'use strict';

/*
 * Skill class rules for the Comic, Pokemon and Shinobi arenas, in each arena's own words. One place per arena:
 * the battle engines (battleLogic.js for Comic and Pokemon, .shinobi-arena/combat.js for Shinobi) and the
 * character editors read the same table, so a class set on a skill decides how that skill behaves in battle.
 *
 * How long an effect keeps working (its "action class"):
 *   Instant    keeps working until it ends, even if its user is stunned, dies, or the target becomes invulnerable.
 *   Ongoing    (called Action before Dec 2026) pauses while its user is stunned (for that kind of skill) or while a harmful one's target is
 *              invulnerable to it (unless the skill is Bypassing); ends when its user dies.
 *   Control    ends when its user is stunned, dies, or a harmful one's target becomes invulnerable.
 *   Channeled  like Control, and also ends when its user uses a new skill.
 *   Soulbound  (Shinobi) an Instant skill whose lasting effects end when its user dies.
 */
(() => {
    const RULES = {
        instant: { name: 'Instant', pauses: [], ends: [] },
        action: { name: 'Action', pauses: ['stunned', 'invulnerable'], ends: ['dead'] },
        // The new name for Action (Dec 2026) in every arena; old classes that still say Action work the same.
        ongoing: { name: 'Ongoing', pauses: ['stunned', 'invulnerable'], ends: ['dead'] },
        control: { name: 'Control', pauses: [], ends: ['stunned', 'invulnerable', 'dead'] },
        channeled: { name: 'Channeled', pauses: [], ends: ['stunned', 'invulnerable', 'dead', 'newSkill'] },
        soulbound: { name: 'Soulbound', pauses: [], ends: ['dead'] },
    };

    const COMIC_TEXTS = {
        Physical: 'Physical damage class.',
        Energy: 'Energy damage class.',
        Mental: 'Mental damage class.',
        Affliction: 'Affliction damage: ignores damage reduction and destructible defense.',
        Melee: 'Melee range.',
        Ranged: 'Ranged range.',
        Instant: 'Its effects keep working until they end, even if its user is stunned or dies, or the target becomes invulnerable.',
        Ongoing: 'Its lasting effects pause while its user is stunned or a harmful target is invulnerable, and end when its user dies. Called Action before.',
        Control: 'Its lasting effects end if its user is stunned or dies, or a harmful target becomes invulnerable.',
        Channeled: 'Like Control, and its lasting effects also end when its user uses a new skill.',
        Passive: 'Works on its own, without being used.',
        Bypassing: 'Ignores target invulnerability.',
        Uncounterable: 'Cannot be cancelled by counters.',
        Unreflectable: 'Cannot be redirected by reflects.',
        Invisible: 'The skill and its effects are hidden from the enemy team.',
        Unremovable: 'The status effect cannot be cleansed or removed.',
        Strategic: 'A non-damage skill.',
    };
    const POKEMON_TEXTS = {
        ...COMIC_TEXTS,
        Special: 'Special damage class.',
        Strategic: 'A non-damage skill.',
    };
    delete POKEMON_TEXTS.Energy;
    delete POKEMON_TEXTS.Melee;
    delete POKEMON_TEXTS.Ranged;
    const SHINOBI_TEXTS = {
        Physical: 'Physical skill.',
        Chakra: 'Chakra skill.',
        Mental: 'Mental skill.',
        Affliction: 'Affliction skill: its damage goes past damage reduction and destructible defense.',
        Melee: 'Melee range.',
        Ranged: 'Ranged range.',
        Instant: 'Its lasting effects keep working until they end, even if its user is stunned or dies, or the target becomes invulnerable.',
        Ongoing: 'Its lasting effects pause (are interrupted, not cancelled) while its user is stunned or a harmful target is invulnerable, and end when its user dies. Called Action before.',
        Control: 'Its lasting effects end if its user is stunned or dies, or a harmful target becomes invulnerable.',
        Channeled: 'Like Control, and its lasting effects also end when its user uses a new skill.',
        Soulbound: 'An Instant skill whose lasting effects end when its user dies.',
    };

    const ARENAS = {
        comic: { actions: ['channeled', 'control', 'ongoing', 'action', 'instant'], texts: COMIC_TEXTS },
        pokemon: { actions: ['channeled', 'control', 'ongoing', 'action', 'instant'], texts: POKEMON_TEXTS },
        shinobi: { actions: ['channeled', 'control', 'ongoing', 'action', 'soulbound', 'instant'], texts: SHINOBI_TEXTS },
    };

    const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z-]/g, '');
    const listOf = (classes) =>
        (Array.isArray(classes) ? classes : String(classes || '').split(/[^A-Za-z*-]+/)).map(normalize).filter(Boolean);
    const arenaOf = (arena) => (ARENAS[normalize(arena)] ? normalize(arena) : 'comic');

    /** The action class ('instant', 'ongoing', 'action', 'control', 'channeled' or 'soulbound') a skill's classes give it. */
    function actionClassOf(arena, classes) {
        const list = listOf(classes);
        return ARENAS[arenaOf(arena)].actions.find((name) => list.includes(name)) || 'instant';
    }

    /** The rule for an action class: what pauses it and what ends it. */
    const ruleFor = (actionClass) => RULES[normalize(actionClass)] || RULES.instant;

    /**
     * What a reason ('stunned', 'invulnerable', 'dead', 'newSkill') does to an effect of this action class:
     * 'end', 'pause' or null (nothing).
     */
    function verdict(actionClass, why) {
        if (!why) return null;
        const rule = ruleFor(actionClass);
        if (rule.ends.includes(why)) return 'end';
        if (rule.pauses.includes(why)) return 'pause';
        return null;
    }

    /** The first reason (death, then stun, then invulnerability) that matters to this action class, or null. */
    function haltReason(actionClass, { userDead = false, userStunned = false, targetInvulnerable = false } = {}) {
        const rule = ruleFor(actionClass);
        const matters = (why) => rule.ends.includes(why) || rule.pauses.includes(why);
        if (userDead && matters('dead')) return 'dead';
        if (userStunned && matters('stunned')) return 'stunned';
        if (targetInvulnerable && matters('invulnerable')) return 'invulnerable';
        return null;
    }

    const has = (classes, name) => listOf(classes).includes(normalize(name));

    /** Every class an arena knows, with what it means there (for the Characters & Skills pages and the editors). */
    const classTexts = (arena) => ({ ...ARENAS[arenaOf(arena)].texts });

    /** A class list with the old name Action changed to Ongoing (an array, or a comma-separated string). */
    function renameActionClass(classes) {
        if (Array.isArray(classes)) return classes.map((name) => (String(name).trim() === 'Action' ? 'Ongoing' : name));
        if (typeof classes === 'string') return classes.replace(/\bAction\b/g, 'Ongoing');
        return classes;
    }

    const api = { RULES, ARENAS, actionClassOf, ruleFor, verdict, haltReason, has, classTexts, listOf, renameActionClass };
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (typeof globalThis === 'object') globalThis.ArenaClassRules = api;
})();
