'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/isobu';
  const mission = 'The Three-Tailed Turtle';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/isobu/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: String(cooldown), classes, chakra: '',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const isobu = {
    id, name: 'Isobu',
    bio: 'The Three-Tailed Beast uses his armored shell to protect himself and strikes back with powerful water attacks.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('Spinning Razor Shell',
        'For 2 turns, Isobu gains 20 damage reduction and deals 20 damage per turn to one enemy. Enemies take 20 damage each time they use a new harmful skill on Isobu. Great Water Mass Bullet costs 1 less random chakra next turn.',
        2, 'spinning-razor-shell.jpg', 'Physical, Melee, Action.', 'taijutsu', 'random'),
      skill('Great Water Mass Bullet',
        'Deals 20 affliction damage to each of two different enemies. The first loses harmful skills for 1 turn. The second loses helpful skills for 1 turn. Spinning Razor Shell lasts 1 extra turn if used next turn.',
        2, 'great-water-mass-bullet.png', 'Affliction, Ranged, Instant.', 'ninjutsu', 'random'),
      skill('Isobu Tailed Beast Bomb',
        'For 2 turns, Isobu gains 20 destructible defense each turn and marks one enemy. At the end, that enemy takes damage equal to the defense remaining from this skill.',
        3, 'tailed-beast-bomb.png', 'Chakra, Ranged, Instant.', 'bloodline', 'ninjutsu'),
      skill('Three Tailed Defense',
        'Isobu gains 25 destructible defense for 1 turn and forces all enemies to target him with new harmful skills. When the turn ends, he heals for the defense he has left from this skill.',
        3, 'three-tailed-defense.jpg', 'Physical, Instant.', 'random'),
    ],
  };
  const after = roster.findIndex(fighter => fighter.id === '/chars/matatabi');
  roster.splice(after < 0 ? roster.length : after + 1, 0, isobu);

  globalThis.shinobiMissions.push({
    id: '/mission/the-three-tailed-turtle',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    rankGated: true,
    objectives: ['Win 6 battles in a row with Karatachi Yagura.'],
    rewards: ['Isobu'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
