'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { bloodline: 24, taijutsu: 11, genjutsu: 40, random: 3 };
  function picture(file, kind) {
    return { asset: art.push('art/war-guy/' + file) - 1, kind, alt: '', title: '' };
  }
  function skill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: String(cooldown), classes, chakra: '',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  const physical = 'Physical, Instant.';
  const id = '/chars/shinobi-war-might-guy-(s)';
  const mission = 'The Blue Beast of the Leaf';
  roster.push({
    id,
    name: 'Shinobi War Might Guy (S)',
    bio: 'A Leaf taijutsu master, Guy fights with twin nunchuku and opens the Sixth and Seventh Gates to push his attacks beyond their usual limits.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda'), picture('sixth-portrait.jpg', 'sixth-gate'),
      picture('seventh-portrait.jpg', 'seventh-gate')],
    skills: [
      skill('Twin Dragons', 'Hits one enemy twice for 10 physical damage per hit. While a Gate is active, also uses Nunchuku Defense.',
        0, 'twin-dragons.webp', 'Physical, Instant, Melee.', 'bloodline'),
      skill('Superhuman Leaf Hurricane', 'Deals 45 damage to one enemy and opens the 6th Gate for 2 turns. While active, Guy cannot be healed and this skill becomes Morning Peacock. This skill cannot be countered.',
        0, 'leaf-hurricane-soft.png', 'Physical, Instant, Melee.', 'taijutsu', 'taijutsu'),
      skill('Daytime Tiger', 'Deals 35 piercing damage and stuns one enemy for 1 turn. Deals 10 damage to each other enemy. Opens the 7th Gate through Guy’s next turn, then Guy takes 25 affliction damage. This skill cannot be reflected.',
        0, 'daytime-tiger.jpg', 'Physical, Instant, Ranged.', 'genjutsu', 'genjutsu'),
      skill('Nunchuku Defense', 'Reduces incoming damage by 25 for 1 turn. While a Gate is active, also reflects 50% of physical damage taken.',
        2, 'nunchuku-defense.webp', physical, 'random'),
      skill('6th Gate', 'Guy’s offensive skills deal 5 additional damage per target, and Twin Dragons also uses Nunchuku Defense.',
        0, 'sixth-gate.jpg', 'Mental, Instant.'),
      skill('7th Gate', 'Guy’s offensive skills deal 10 additional damage per target, Guy ignores enemy stuns, and Twin Dragons also uses Nunchuku Defense.',
        0, 'seventh-gate.jpg', 'Mental, Instant.'),
      skill('Morning Peacock', 'Deals 15 physical and 10 affliction damage to each enemy. This skill cannot be countered.',
        2, 'morning-peacock.jpg', 'Physical, Affliction, Instant, Ranged.', 'taijutsu', 'random', 'random'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-blue-beast-of-the-leaf',
    name: mission,
    category: 'Tales Missions',
    requirements: [],
    objectives: ['Win 10 battles with Rock Lee or Maito Gai.'],
    rewards: ['Shinobi War Might Guy (S)'],
    unlocks: [id],
    image: picture('mission.png', 'mission'),
  });
})();
