'use strict';

// Kito's Sora sheet: four slots. The melee chain must be continued on the next
// turn, while the spells cycle as they are used. The sheet has no unlock mission.
const red = ['strength'];
const randomPair = ['random', 'random'];
const physical = ['Physical', 'Instant'];
const magical = ['Magical', 'Instant'];
const melee = { delivery: 'melee', impact: 'impacts/directional_impact_003' };

function move(id, name, cost, cooldown, classes, anim, description, effects, extra) {
    return {
        id: 'sora-' + id, name, icon: 'art/sora-' + id + '-px36.png',
        cost, cooldown, classes, target: 'enemy', anim, description, effects, ...extra,
    };
}

const mark = (mode, extra) => ({ type: 'soraMark', mode, turns: 1, ...extra });
const pierce = (amount, extra) => ({ type: 'damage', amount, piercing: true, ...extra });
const rising = move('rising-thrust', 'Rising Thrust', red, 0, physical, 'thrust',
    'Deals 15 piercing damage to one enemy and grants Sora 15 points of destructible defense for 1 turn. If used on the same enemy he targeted with Upward Slash, deals 10 more damage. Swaps to Downward Slash next turn to continue the combo chain.',
    [pierce(15, { soraBonus: 'upward', soraBonusAmount: 10 }), mark('rising', { soraMark: 'upward' }),
        { type: 'defense', amount: 15, turns: 1, on: 'self' }], { fx: melee });
const downward = move('downward-slash', 'Downward Slash', red, 0, physical, 'slam',
    'Deals 15 piercing damage to one enemy. If used on the same enemy that Upward Slash and Rising Thrust were used on, this deals 10 more damage, makes them ignore all helpful effects for 1 turn, and Sealing The Keyhole may only be used on them for 1 turn.',
    [pierce(15, { soraBonus: 'rising', soraBonusAmount: 10 }), mark('keyhole', { soraMark: 'rising' }),
        { type: 'ignore', what: 'helpful', turns: 1, soraMark: 'rising' }], { fx: melee });
const thunder = move('thunder', 'Sora Thunder', randomPair, 0, magical, 'thunder',
    'Deals 15 piercing damage to one enemy and 10 piercing damage to the others and marks the primary enemy for 1 turn. If Upward Slash is used on the marked target, all enemies take 10 piercing damage and have their cooldowns paralyzed for 1 turn. Swaps to Sora Blizzard.',
    [pierce(15), pierce(10, { on: 'otherEnemies' }), mark('thunder')]);
const blizzard = move('blizzard', 'Sora Blizzard', randomPair, 0, magical, 'ice',
    'Deals 25 damage to one enemy, stuns their Physical and Magical skills, and marks them for 1 turn. If Upward Slash is used on the marked target, they have their Tactical and Affliction skills stunned for 1 turn. Swaps to Sora Fire.',
    [{ type: 'damage', amount: 25 }, { type: 'stun', against: ['Physical', 'Magical'], turns: 1 }, mark('blizzard')]);

const sora = {
    id: 'sora', name: 'Sora (Kingdom Hearts)', group: 'hero', job: 'Hero', hpMax: 100, mainAether: 'strength', missionOptional: true,
    description: 'A Keyblade wielder who chains strikes and elemental spells before sealing a marked enemy away.',
    portrait: 'art/sora-face-pixel.png', render: 'art/sora-full-body-pixel.png',
    sprite: {
        base: 'art/sprites/sora-', assetVersion: 'sora-2', w: 440, h: 230, ax: 110, feet: 211, faces: 'right', size: 1.3, dashMotion: 'walk',
        frames: { idle: 3, walk: 4, hurt: 2, victory: 3, ko: 3, dodge: 3, slash: 3, thrust: 3, slam: 3, light: 5, fire: 5, thunder: 4, ice: 6 },
    },
    skills: [
        move('upward-slash', 'Upward Slash', red, 0, physical, 'slash',
            'Deals 15 piercing damage to one enemy. For 1 turn, Sora gains 15 points of unpierceable damage reduction. Swaps to Rising Thrust next turn to continue the combo chain.',
            [{ type: 'soraTrigger', fire: 15, thunder: 10, turns: 1 }, pierce(15), mark('upward'),
                { type: 'reduce', amount: 15, turns: 1, unpierceable: true, on: 'self' }],
            { sequence: 'nextTurn', tools: [rising, downward], fx: melee }),
        move('ragnarok', 'Ragnarok', ['random', 'random', 'random'], 2, magical, 'light',
            'Deals 35 damage to one enemy and 15 damage to the others and marks all of them for 1 turn. If Sora uses Upward Slash on a marked enemy, they lose 1 random Aether.',
            [{ type: 'damage', amount: 35 }, { type: 'damage', amount: 15, on: 'otherEnemies' },
                mark('ragnarok'), mark('ragnarok', { on: 'otherEnemies' })]),
        move('fire', 'Sora Fire', randomPair, 0, ['Affliction', 'Instant'], 'fire',
            'Deals 20 affliction damage to one enemy and marks them for 1 turn. If Upward Slash is used on this marked target, they take 15 affliction damage. Swaps to Sora Thunder.',
            [{ type: 'afflict', amount: 20, once: true }, mark('fire')],
            { sequence: 'persistent', tools: [thunder, blizzard] }),
        move('sealing-the-keyhole', 'Sealing The Keyhole', ['intelligence', 'wisdom'], 5, magical, 'light',
            'Sora banishes the enemy marked by Downward Slash for 2 turns. While banished, they are treated as dead. If a banished character has no other allies alive, they lose the match.',
            [{ type: 'banish', turns: 2 }], { requires: { soraMark: 'keyhole' }, cinematic: 'sora-keyhole' }),
    ],
};

function refreshSora(fighter) {
    if (fighter?.id !== sora.id) return fighter;
    const sprite = fighter.sprite?.base === sora.sprite.base
        ? { ...fighter.sprite, assetVersion: sora.sprite.assetVersion, size: sora.sprite.size, dashMotion: sora.sprite.dashMotion } : fighter.sprite;
    // Released copies have their own balance values. Update only the combo's presentation.
    const [combo, ...otherSkills] = fighter.skills;
    const withMelee = skill => ({ ...skill, fx: { ...melee, ...skill.fx, delivery: melee.delivery } });
    const skills = combo?.id === sora.skills[0].id
        ? [{ ...withMelee(combo), ...(combo.tools && { tools: combo.tools.map(withMelee) }) }, ...otherSkills] : fighter.skills;
    return { ...fighter, name: sora.name, sprite, skills };
}

module.exports = { sora, refreshSora };
