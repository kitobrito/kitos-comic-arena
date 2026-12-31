'use strict';

const E = require('./engine.js');
const Missions = require('./missions.js');

const FIGHTER = 'astos';
const MODE = 'astos-trial';
const FIELD = 'finalFantasyArena.astosTrial';
const TEAM = ['piscodemon-shield', FIGHTER, 'piscodemon-mending'];
const qualifyingModes = new Set(['practice', 'ranked', 'quick']);

const read = user => user?.finalFantasyArena?.astosTrial || {};
const cleared = user => read(user).cleared === true;
function progress(user, mission) {
    const goal = mission?.streak || mission?.wins || 2;
    const streak = Math.min(goal, Math.max(0, read(user).streak || 0));
    return { goal, streak, ready: streak >= goal || cleared(user), cleared: cleared(user) };
}

async function record(users, account, match, side, level) {
    const previous = read(account);
    if (!account || previous.lastMatch === match.id || cleared(account)) return;
    if (match.mode === MODE) {
        if (match.game.winner === side && match.actions.at(-1)?.surrender === undefined) {
            await users.updateOne({ username: account.username }, { $set: {
                [FIELD + '.cleared']: true, [FIELD + '.lastMatch']: match.id,
            } });
        }
        return;
    }
    if (!qualifyingModes.has(match.mode)) return;
    const mission = match.roster.find(fighter => fighter.id === FIGHTER)?.mission;
    const playing = match.mode === 'practice' ? 'bot' : match.mode;
    const jobRoster = match.roster.filter(fighter => fighter.group !== 'job' || fighter.job === 'Job');
    if (!mission?.encounter || previous.streak >= (mission.streak || mission.wins) ||
        !Missions.rankEligible(mission, level) || (mission.modes && !mission.modes.includes(playing)) ||
        !Missions.counts(mission, jobRoster, match.teams[side])) return;
    const streak = match.game.winner === side ? (previous.streak || 0) + 1 : 0;
    // A repeated settlement cannot add a second win. The revision check also protects concurrent updates.
    const result = await users.updateOne({ username: account.username,
        [FIELD + '.lastMatch']: previous.lastMatch === undefined ? { $exists: false } : previous.lastMatch,
    }, { $set: { [FIELD + '.streak']: streak, [FIELD + '.lastMatch']: match.id } });
    if (result?.matchedCount === 0) throw new Error('Astos trial progress changed while saving.');
}

const base = 'art/sprites/piscodemon-';
const sprite = {
    base, assetVersion: 'piscodemon-1', w: 144, h: 128, ax: 72, feet: 116, faces: 'right',
    frames: { idle: 5, walk: 6, run: 4, turn: 6, hurt: 3, cast: 5, victory: 5, ko: 6, beam: 3,
        tentacle: 5, slam: 6, shield: 7, mending: 7, 'beam-fx': 8, runes: 4, splash: 3, 'water-wave': 6 },
    overlays: Object.fromEntries(['tentacle', 'beam-fx', 'runes', 'splash', 'water-wave'].map(name => [name, { w: 168, h: 104, feet: 96 }])),
};
const skill = (key, name, description, cost, cooldown, classes, target, effects, presentation) => ({
    id: `piscodemon-${key}`, icon: `art/piscodemon-${key}.png`, name, description, cost, cooldown, classes, target, effects, ...presentation,
});
const attackSkills = [
    skill('beam', 'Dual Rune Beam', 'Deals 20 damage to one enemy for 3 turns. Ends if Piscodemon uses a new skill.',
        ['intelligence', 'intelligence'], 3, ['Magical', 'Channeled'], 'enemy',
        [{ type: 'channel', amount: 20, turns: 3 }], { anim: 'beam', windup: 'cast', beam: 'beam-fx' }),
    skill('tentacle', 'Tentacle Grab', 'Deals 20 damage to one enemy and stuns their Physical and Magical skills for 1 turn.',
        ['strength'], 2, ['Magical', 'Instant'], 'enemy',
        [{ type: 'damage', amount: 20 }, { type: 'stun', turns: 1, against: ['Physical', 'Magical'] }],
        { anim: 'cast', projectile: 'water-wave', overlay: 'tentacle' }),
    skill('slam', 'Staff Slam', 'Deals 30 damage to one enemy.',
        ['random', 'random'], 2, ['Physical', 'Instant'], 'enemy',
        [{ type: 'damage', amount: 30 }], { anim: 'slam', fx: { delivery: 'melee' } }),
];
const shield = skill('shield', 'Simple Water Shield', 'Gives Piscodemon or one ally 20 points of destructible defense for 2 turns.',
    ['random'], 2, ['Magical', 'Instant'], 'ally', [{ type: 'defense', amount: 20, turns: 2 }], { anim: 'shield' });
const mending = skill('mending', 'Simple Water Mending', 'Heals Piscodemon or one ally for 20 HP this turn and 10 HP next turn.',
    ['random'], 2, ['Tactical', 'Instant'], 'ally',
    [{ type: 'heal', amount: 20 }, { type: 'mend', amount: 10, turns: 2, delayed: true }], { anim: 'mending', projectile: 'water-wave', overlay: 'splash' });

function encounterRoster(roster) {
    const boss = roster.find(fighter => fighter.id === FIGHTER);
    const npc = (id, support) => ({
        id, name: 'Piscodemon', group: 'villain', job: 'Boss', hpMax: 80, portrait: 'art/piscodemon-face.png',
        render: 'art/piscodemon-render.png', sprite, skills: [...attackSkills, support],
    });
    return [...roster.filter(fighter => fighter.id !== FIGHTER), { ...boss, hpMax: 140 },
        npc(TEAM[0], shield), npc(TEAM[2], mending)];
}

function plan(game) {
    const side = E.active(game);
    const [top, boss, bottom] = game.teams[side];
    const helpers = [top, bottom].filter(unit => unit.alive && !game.teams[1 - side].some(target =>
        E.statusesOf(game, target, 'channel').some(status => status.skillId === 'piscodemon-beam' && status.casterSide === side && status.casterSlot === unit.slot)));
    const orders = [];
    const costs = [];
    function choose(unit, slot, select = () => true) {
        const { candidates } = E.targets(game, unit, slot);
        const target = candidates.filter(select).sort((a, b) => a.hp - b.hp || a.slot - b.slot)[0];
        const skill = E.effectiveSkill(game, unit, slot);
        if (!target || !E.usable(game, unit, slot).ok || !E.affordable(game.aether[side], [...costs, ...skill.cost])) return false;
        orders.push({ slot: unit.slot, skill: slot, target: { side: target.side, slot: target.slot } });
        costs.push(...skill.cost);
        return true;
    }

    if (boss.alive && boss.hp < E.maxHealth(boss)) {
        for (const helper of helpers) choose(helper, 3, target => target === boss);
    }

    if (boss.alive) {
        const [bolt, slow, fog] = boss.fighter.skills;
        const fogAt = boss.usedAt?.[fog.id] ?? -Infinity;
        const slowAt = boss.usedAt?.[slow.id] ?? -Infinity;
        const boltAt = boss.usedAt?.[bolt.id] ?? -Infinity;
        const hasActiveFog = E.has(game, boss, 'fog');
        const slowed = target => E.statusesOf(game, target, 'slow').some(status => status.casterSide === side && status.casterSlot === boss.slot);
        if (!choose(boss, 3)) {
            if (!hasActiveFog) {
                choose(boss, 2) || choose(boss, 0);
            } else if (slowAt < fogAt) {
                choose(boss, 1);
            } else if (boltAt < slowAt) {
                choose(boss, 0, slowed) || choose(boss, 1) || choose(boss, 0);
            } else {
                choose(boss, 0, slowed) || choose(boss, 0);
            }
        }
    }

    for (const helper of helpers) {
        if (orders.some(order => order.slot === helper.slot)) continue;
        const attacks = [0, 1, 2].sort((a, b) => (helper.usedAt?.[helper.fighter.skills[a].id] ?? -1) -
            (helper.usedAt?.[helper.fighter.skills[b].id] ?? -1));
        attacks.some(slot => choose(helper, slot));
    }
    return { plan: orders, payment: E.autoPayment(game.aether[side], costs) || [] };
}

module.exports = { FIGHTER, MODE, TEAM, cleared, progress, record, encounterRoster, plan, qualifyingModes };
