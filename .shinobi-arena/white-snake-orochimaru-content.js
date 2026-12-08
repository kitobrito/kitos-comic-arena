'use strict';

// White Snake Orochimaru: Orochimaru's true form. His skills spread Neurotoxin stacks (every third stack on an
// enemy stuns their non-mental skills for 1 turn), and Living Corpse Reanimation can take over the body of the
// enemy it kills. Unlocked by the mission "The True Form of the White Snake". Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/white-snake-orochimaru-(s)';
  const missionName = 'The True Form of the White Snake';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/white-snake-orochimaru/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  // Listed right after Orochimaru (S).
  const after = roster.findIndex(fighter => fighter.id === '/chars/orochimaru-(s)');
  roster.splice(after >= 0 ? after + 1 : roster.length, 0, {
    id,
    name: 'White Snake Orochimaru (S)',
    bio: 'Orochimaru’s true form: a giant white serpent made of countless smaller snakes. He poisons his enemies with Neurotoxin and can take over the body of anyone he drains to death.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.png', 'pageborda'), picture('reanimation-portrait.png', 'reanimation')],
    skills: [
      skill('White Snake Bite',
        'Deals 25 damage to one enemy and heals Orochimaru for 25 health. The target gains 2 Neurotoxin stacks.',
        0, 'white-snake-bite.png', 'Physical, Melee, Instant.', 'taijutsu', 'random'),
      skill('White Serpent Assault',
        'Deals 5 damage to all enemies for 2 turns. This skill deals an additional 5 affliction damage each turn for every Neurotoxin stack each enemy has.',
        2, 'white-serpent-assault.png', 'Physical, Action, Ranged.', 'genjutsu'),
      skill('Living Corpse Reanimation',
        'Orochimaru targets one enemy for 3 turns, stealing 15 health from them and applying 1 Neurotoxin stack each turn. The target’s helpful skills are stunned during this time. If this kills the target, their skills will randomly swap in this skill slot for the rest of the game.',
        5, 'living-corpse-reanimation.png', 'Affliction, Control, Melee.', 'bloodline', 'genjutsu', 'random'),
      skill('Snake Shield',
        'Orochimaru gains 20 destructible defense for 1 turn. If this destructible defense is broken, all enemies gain 1 Neurotoxin stack. This skill is invisible.',
        4, 'snake-shield.png', 'Physical, Instant.', 'random'),
      skill('Toxic Blood',
        'Whenever Orochimaru loses health from a newly used enemy skill, the attacker gains 1 Neurotoxin stack. Every third Neurotoxin stack stuns the affected enemy’s non-mental skills for 1 turn, regardless of the stack’s source.',
        0, 'toxic-blood.png', 'Passive, Instant.'),
    ],
  });

  globalThis.shinobiMissions.push({
    id: '/mission/the-true-form-of-the-white-snake',
    name: missionName,
    category: 'Shippuuden Missions',
    requirements: ['Rank: At least Sannin'],
    objectives: ['Win 10 battles with Orochimaru or Orochimaru (S).'],
    rewards: ['White Snake Orochimaru (S)'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
