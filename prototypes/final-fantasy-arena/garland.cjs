'use strict';

const physical = ['Physical', 'Instant'];
const magical = ['Magical', 'Instant'];
const red = ['strength'];
const random = ['random'];

function move(id, name, cost, cooldown, classes, anim, description, effects, extra) {
    return {
        id: 'garland-' + id, name, icon: 'art/garland-' + id + '-px36.png',
        cost, cooldown, classes, target: 'enemy', anim, description, effects, ...extra,
    };
}

const damage = amount => ({ type: 'damage', amount });
const cyclone = move('cyclone', 'Cyclone', red, 0, magical, 'cyclone',
    'Deals 20 damage to one enemy and paralyzes their cooldowns for 1 turn. Garland heals 5 HP. If Garland has chained that enemy with Chain Impact, they are also stunned for 1 turn.',
    [damage(20), { type: 'paralyzed', turns: 1 }, { type: 'heal', amount: 5, on: 'self' },
        { type: 'stun', turns: 1, garlandChained: true }]);
const blaze = move('blaze', 'Blaze', red, 0, magical, 'blaze',
    'Deals 20 damage to one enemy and 5 affliction damage each turn for 2 turns. Garland taunts all enemies for 1 turn. The first time each enemy uses a new harmful skill on Garland during the taunt, that enemy takes 10 affliction damage and Garland heals 5 HP.',
    [damage(20), { type: 'afflict', amount: 5, turns: 2, skipCastTick: true },
        { type: 'garlandBlaze', amount: 10, heal: 5, turns: 1, on: 'enemies' }]);
const soul = move('soul-of-chaos', 'Soul of Chaos', [...red, ...red], 3, [...magical, 'Uncounterable', 'Unreflectable', 'True'], 'soul',
    'Isolates Garland and one enemy for 3 turns. Neither can act or interact with other fighters. Each turn, Garland deals 10 piercing damage to that enemy and heals 10 HP. This cannot be countered, reflected, removed or ignored. It ends early if either character dies.',
    [{ type: 'garlandDuel', amount: 10, heal: 10, turns: 3 }]);
const garland = {
    id: 'garland', name: 'Garland (FFI)', group: 'villain', job: 'Boss', hpMax: 100, mainAether: 'strength',
    unlock: 'Mission: The Former Knight of Cornelia',
    mission: {
        id: 'garland', name: 'The Former Knight of Cornelia', minLevel: 16, wins: 4, each: true,
        characters: ['lich', 'marilith', 'kraken', 'tiamat'], modes: ['ranked', 'quick'],
        text: 'At Black Mage rank (level 16), earn a separate 4-win streak in Ranked or Quick with each of these characters on your team: Lich, Marilith, Kraken, and Tiamat.',
    },
    description: 'An armored knight who draws the enemy into battle with him, recovers health as combat goes on, and protects his allies by keeping the most dangerous foe occupied.',
    portrait: 'art/garland-face-pixel.png', render: 'art/garland-full-body-pixel.png',
    sprite: {
        base: 'art/sprites/garland-', assetVersion: 'garland-1', w: 260, h: 170, ax: 130, feet: 151,
        faces: 'left', facing: { walk: 'right', run: 'right', draw: 'right', twin: 'right', twin2: 'right', chain: 'right', chain2: 'right',
            earthquake: 'right', earthquake2: 'right', cyclone: 'right', cyclone2: 'right', blaze: 'right', blaze2: 'right', soul: 'right' },
        auraSkill: 'garland-thrill', size: 1.05,
        frames: { idle: 5, walk: 8, run: 7, draw: 8, hurt: 6, victory: 7, ko: 6,
            idle2: 8, walk2: 8, run2: 6, draw2: 8, hurt2: 4, victory2: 5, ko2: 8,
            twin: 6, twin2: 6, chain: 4, chain2: 4, earthquake: 8, earthquake2: 8,
            cyclone: 6, cyclone2: 6, blaze: 6, blaze2: 6, soul: 12, thrill: 5, thrill2: 5 },
    },
    passive: {
        id: 'garland-cycle-of-battle', name: 'The Cycle of Battle', icon: 'art/garland-cycle-of-battle-px36.png',
        description: 'At the end of each of his own turns, Garland gains 1 Chaos stack, up to 6. At the end of every turn, he heals 2 HP per stack. His third skill becomes Earthquake at 0–1 stacks, Cyclone at 2–3, Blaze at 4–5 and Soul of Chaos at 6.',
        chaos: { max: 6, heal: 2, stackOnOwnTurn: true },
    },
    skills: [
        move('twin-blades', 'Twin Blades', [...random, ...random], 1, physical, 'twin',
            'Deals 15 damage to one enemy each turn for 2 turns. Garland heals 5 HP each time it deals damage, or 10 HP if Garland has chained that enemy with Chain Impact.',
            [{ type: 'garlandBlades', amount: 15, turns: 2, heal: 5, chainHeal: 5 }]),
        move('chain-impact', 'Chain Impact', [...red, ...random], 2, physical, 'chain',
            'Deals 10 damage to one enemy and binds them to Garland for 2 turns. They can only target each other with harmful skills, including area attacks. Garland gains 15 damage reduction while the chain holds.',
            [damage(10), { type: 'garlandChain', amount: 15, turns: 2 }]),
        move('earthquake', 'Earthquake', red, 0, physical, 'earthquake',
            'Deals 20 damage to one enemy and increases their skill costs by 1 Random Aether for 1 turn. If Garland has chained that enemy with Chain Impact, they cannot become invulnerable for 2 turns.',
            [damage(20), { type: 'tax', amount: 1, turns: 1 }, { type: 'noInvulnerability', turns: 2, garlandChained: true }],
            { chaosForms: true, tools: [cyclone, blaze, soul] }),
        move('thrill', 'The Thrill of Battle', random, 5, ['Tactical', 'Instant'], 'thrill',
            'Heals Garland for 5 HP per Chaos stack. He ignores stuns for half his current stacks in turns, rounded up, for a minimum of 1 turn.',
            [{ type: 'garlandThrill', amount: 5 }], { target: 'self' }),
    ],
};

module.exports = garland;
