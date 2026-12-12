'use strict';

// Drunken Lee rework (December 11): Unpredictable Assault, Drunken Fist, Lee’n Back, Sippin’ on Gin and Juice and
// Drunken Frenzy, with a new portrait and skill pictures. The battle side is in combat-kits.js (and the dodge and
// damage-spreading rules in combat.js). His unlock mission stays the same.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const energy = type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type });
  const picture = file => ({ asset: art.push('art/drunken-lee/' + file) - 1, kind: 'pageborda', alt: '', title: '' });
  const skill = (file, name, description, cooldown, classes, ...cost) =>
    ({ name, description, cooldown, classes, chakra: '', images: [picture(file), ...cost.map(energy)] });

  const lee = roster.find(entry => entry.id === '/chars/drunken-lee');
  if (!lee) return;
  lee.images.find(ref => ref.kind === 'pageborda').asset = art.push('art/drunken-lee/portrait-2.jpg') - 1;
  lee.skills = [
    skill('unpredictable-assault-3.jpg', 'Unpredictable Assault',
      'Deals 15 damage to one random enemy and cannot be countered. Lee gains 25% dodge chance for 1 turn and permanently deals 5 more damage (this stacks).',
      'None', 'Physical, Instant, Melee.', 'taijutsu'),
    skill('drunken-fist-2.jpg', 'Drunken Fist',
      'Deals 25 damage to one enemy, and their skills deal 100% less damage for 1 turn. If Sippin’ on Gin and Juice was used last turn, this also casts Lee’n Back on Lee.',
      '1', 'Physical, Instant, Melee.', 'genjutsu', 'random'),
    skill('leen-back-2.jpg', 'Lee’n Back',
      'Lee or one ally gains 100% dodge chance for 1 turn. When they dodge an enemy skill, Lee casts Unpredictable Assault on that enemy. Only one skill can be dodged per turn. Invisible.',
      '2', 'Physical, Instant.', 'random'),
    skill('sippin-2.jpg', 'Sippin’ on Gin and Juice',
      'Lee heals 15 health. Unpredictable Assault gets 5% more dodge chance and both of his damaging skills deal 5 more damage (these stack). Casts Drunken Frenzy on Lee.',
      '4', 'Physical, Instant.', 'random'),
    skill('drunken-frenzy-2.jpg', 'Drunken Frenzy',
      'For 3 turns, Lee ignores stuns, can pick Unpredictable Assault\'s target, and damage dealt to him is spread over 2 turns.',
      'None', 'Physical, Instant.'),
  ];
})();
