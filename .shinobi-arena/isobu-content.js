'use strict';

// Isobu: the Three-Tailed Beast, a tank. Spinning Razor Shell and Great Water Mass Bullet feed each other when used
// on back-to-back turns; Great Water Mass Bullet hits two enemies the player picks one after the other. Unlocked by
// "The Three-Tailed Turtle" (Jinchuuriki rank). Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/isobu';
  const missionName = 'The Three-Tailed Turtle';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/isobu/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  const isobu = {
    id,
    name: 'Isobu',
    bio: 'The Three-Tailed Beast, a giant turtle with a spiked shell. Isobu hides behind coral and water, punishes anyone who strikes him, and turns his own defense into a crushing bomb.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('Spinning Razor Shell',
        'Isobu gains 20 damage reduction and deals 20 damage to one enemy for 2 turns. Enemies who use a new harmful skill on Isobu meanwhile take 20 damage. Great Water Mass Bullet costs 1 less random chakra next turn.',
        2, 'spinning-razor-shell.jpg', 'Physical, Melee, Action.', 'taijutsu', 'random'),
      skill('Great Water Mass Bullet',
        'Deals 20 affliction damage to two enemies you pick in turn. The first has their harmful skills stunned for 1 turn, the second their helpful skills. Spinning Razor Shell lasts 1 more turn if used next turn.',
        2, 'great-water-mass-bullet.jpg', 'Affliction, Ranged, Instant.', 'ninjutsu', 'random'),
      skill('Isobu Tailed Beast Bomb',
        'Isobu gains 20 destructible defense and marks one enemy for 2 turns. When the 2 turns end, that enemy takes damage equal to the defense Isobu has left from this skill.',
        3, 'tailed-beast-bomb.jpg', 'Chakra, Ranged, Instant.', 'bloodline', 'ninjutsu'),
      skill('Three Tailed Defense',
        'Isobu gains 25 destructible defense for 1 turn and heals for whatever is left when it ends. For 1 turn, all enemies must target only Isobu with new harmful skills.',
        2, 'three-tailed-defense.jpg', 'Physical, Instant.', 'random'),
    ],
  };
  // Listed right after Matatabi.
  const after = roster.findIndex(fighter => fighter.id === '/chars/matatabi');
  roster.splice(after >= 0 ? after + 1 : roster.length, 0, isobu);

  globalThis.shinobiMissions.push({
    id: '/mission/the-three-tailed-turtle',
    name: missionName,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 10 battles with Karatachi Yagura.'],
    rewards: ['Isobu'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
