'use strict';

// Uchiha Obito (S): unmasked Fourth Shinobi World War Obito, unlocked by the Sannin-rank mission "The Man Behind the Mask".
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/uchiha-obito-(s)';
  const mission = 'The Man Behind the Mask';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/obito-s/' + file) - 1, kind, alt: '', title: '' });
  function skill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  roster.push({
    id,
    name: 'Uchiha Obito (S)',
    bio: 'Long thought dead, Obito returned as the masked man behind the Fourth Shinobi World War. His Mangekyou Sharingan’s Kamui pulls enemies into another dimension, while Wood Style and Uchiha techniques punish anyone who comes close.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Wood Style Absorb', 'Steals 20 health from one enemy and marks them for 1 turn. If they use a new skill during that turn, Obito steals 1 random chakra from them.',
        1, 'wood-style-absorb.png', 'Physical, Melee, Instant.', 'taijutsu'),
      skill('Kamui Transport', 'Deals 30 damage to one enemy and makes them invulnerable to all skills until the end of Obito’s next turn. If the target is already invulnerable, this deals 10 more damage and is piercing. Ignores invulnerability.',
        1, 'kamui-transport.png', 'Chakra, Melee, Instant.', 'genjutsu', 'random'),
      skill('Wild Wave Blast Dance', 'Can only be used on an invulnerable enemy. Deals 35 affliction damage to them. Ignores invulnerability.',
        0, 'wild-wave-blast-dance.png', 'Affliction, Ranged, Instant.', 'ninjutsu'),
      skill('Uchiha Style Barrier', 'Obito or one ally is protected for the next 3 new harmful skills used on them: each time, the attacker takes 25 affliction damage. Cannot be used while active.',
        5, 'uchiha-style-barrier.png', 'Affliction, Instant.', 'bloodline', 'random'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-man-behind-the-mask',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Sannin'],
    objectives: ['Win 10 battles with Uchiha Obito, Serious Tobi (S) or Hatake Kakashi.'],
    rewards: ['Uchiha Obito (S)'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
