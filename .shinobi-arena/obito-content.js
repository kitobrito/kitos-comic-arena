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
      skill('Wood Style Absorb', 'Steals 20 health from one enemy. If that enemy is invulnerable, Obito also steals 1 random chakra. Ignores invulnerability.',
        1, 'wood-style-absorb.png', 'Physical, Melee, Instant.', 'taijutsu'),
      skill('Kamui Transport', 'Deals 25 piercing damage to one enemy and transports them into the Kamui dimension for 2 turns. While transported, they are invulnerable to all skills except Obito’s. Ignores invulnerability.',
        3, 'kamui-transport.png', 'Chakra, Ranged, Instant.', 'genjutsu', 'random'),
      skill('Blast Wave Wild Dance', 'Deals 20 affliction damage to one enemy. If that enemy is invulnerable, this skill deals 15 additional damage. Ignores invulnerability.',
        1, 'wild-wave-blast-dance.png', 'Affliction, Ranged, Instant.', 'ninjutsu'),
      skill('Uchiha Style Barrier', 'For 2 turns, Obito or one ally becomes invulnerable for 1 turn after receiving a new harmful skill. The attacker takes 20 affliction damage. Triggers once.',
        3, 'uchiha-style-barrier.png', 'Affliction, Instant.', 'bloodline', 'random'),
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
