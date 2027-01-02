'use strict';

const icon = key => `art/viking-${key}-px36.png`;
const rage = 'berserker-rage';
const damage = (amount, piercing = false) => ({ type: 'damage', amount, ...(piercing ? { piercing } : {}) });
const shed = amount => ({ type: 'shedPain', amount, on: 'self' });
const heal = amount => ({ type: 'heal', amount, on: 'self' });
const stun = only => ({ type: 'stun', turns: 1, ...(only ? { only } : {}) });
const art = (key, name, anim) => ({ id: `viking-${key}`, name, icon: icon(key), anim });

module.exports = {
    id: 'viking', name: 'Viking (FF3)', job: 'Job', group: 'job', mainAether: 'strength', hpMax: 100, missionOptional: true,
    description: 'Viking puts off the damage he takes and fights through it with his hammer, axe and Berserker Rage.',
    portrait: 'art/viking-face-pixel.png', render: 'art/viking-full-body-pixel.png',
    sprite: {
        base: 'art/sprites/viking-', assetVersion: 'viking-1', w: 160, h: 145, ax: 76, feet: 131, faces: 'right', size: 1.15,
        dual: rage,
        frames: { idle: 4, walk: 5, hurt: 4, ko: 5, victory: 6, hammer: 8, charge: 6, lightning: 4,
            'throw': 5, 'axe-shot': 6, 'bolt-shot': 4, rage: 5, idle2: 3, walk2: 4, hurt2: 4, ko2: 4, hammer2: 7 },
        overlays: { 'axe-shot': { w: 60, h: 64 }, 'bolt-shot': { w: 300, h: 86 } },
    },
    passive: {
        id: 'viking-ignore-pain', name: 'Ignore Pain', icon: icon('ignore-pain'), ignorePain: true,
        description: 'All damage dealt to Viking is split over 2 turns. During Berserker Rage, it is split over 3 turns instead. The first share is dealt immediately. The remaining damage forms one Pain stack per hit and is dealt at the end of Viking’s turns.',
    },
    skills: [
        {
            ...art('bloodlust', 'Bloodlust', 'hammer'), cost: ['strength', 'random'], cooldown: 1, classes: ['Physical', 'Instant'], target: 'enemy',
            description: 'Viking deals 35 damage to one enemy and removes 1 Pain stack. This removes 2 stacks during Berserker Rage.',
            effects: [damage(35), shed(1)], modes: { [rage]: { effects: [damage(35), shed(2)] } },
            fx: { delivery: 'melee' },
        },
        {
            ...art('thors-hammer', 'Thor’s Hammer', 'lightning'), windup: 'charge', projectile: 'bolt-shot',
            cost: ['intelligence', 'intelligence'], cooldown: 1, classes: ['Magical', 'Instant', 'Bypassing'], target: 'enemy',
            description: 'Deals 35 piercing damage to one enemy and stuns their harmful skills for 1 turn. This skill bypasses invulnerability and stuns all skills during Berserker Rage.',
            effects: [damage(35, true), stun('harmful')], modes: { [rage]: { effects: [damage(35, true), stun()] } },
        },
        {
            ...art('axe-throw', 'Axe Throw', 'throw'), projectile: 'axe-shot',
            cost: ['strength'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
            description: 'Deals 20 damage to one enemy and heals Viking for 10 HP. This heals for 10 more HP during Berserker Rage.',
            effects: [damage(20), heal(10)], modes: { [rage]: { effects: [damage(20), heal(20)] } },
        },
        {
            ...art('berserker-rage', 'Berserker Rage', 'rage'), cost: ['random'], cooldown: 5,
            classes: ['Tactical', 'Instant'], target: 'self', whileStunned: true,
            description: 'For 2 turns, Viking’s health cannot fall below 1 HP, he deals 5 more damage with all his skills, and he ignores enemy stun effects. This may be used even while stunned.',
            effects: [{ type: 'mode', mode: rage, label: 'Berserker Rage', turns: 2 }, { type: 'endure', turns: 2 },
                { type: 'ignore', what: 'stun', turns: 2 }],
        },
    ],
};
