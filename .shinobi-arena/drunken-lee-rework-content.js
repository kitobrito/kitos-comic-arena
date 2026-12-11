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
      'Using his drunken master abilities, Lee deals 20 damage to one random enemy that cannot be countered. ' +
      'For 1 turn, Lee gains 25% dodge chance. Permanently, Lee will deal 5 additional damage. This effect stacks.',
      'None', 'Physical, Instant, Melee.', 'taijutsu'),
    skill('drunken-fist-2.jpg', 'Drunken Fist',
      'Lee charges at an enemy and hits them with a knockout blow, dealing 30 damage to that enemy, and for 1 turn, ' +
      'their skills will deal 100% less damage.',
      '1', 'Physical, Instant, Melee.', 'genjutsu', 'random'),
    skill('leen-back-2.jpg', 'Lee’n Back',
      'Lee or one ally gains 100% dodge chance for 1 turn. If they successfully dodge an enemy’s skill, Lee casts ' +
      '\'Unpredictable Assault\' on that enemy. Only one skill can be dodged per turn. This skill is invisible.',
      '2', 'Physical, Instant.', 'random'),
    skill('sippin-2.jpg', 'Sippin’ on Gin and Juice',
      'Lee heals 15 health, adds 5% more dodge chance to \'Unpredictable Assault\' and deals 5 more damage with ' +
      'both of his damaging skills (these stack). For 1 turn, using \'Drunken Fist\' will cast \'Lee’n Back\' on ' +
      'him. This casts \'Drunken Frenzy\' on Lee.',
      '4', 'Physical, Instant.', 'random'),
    skill('drunken-frenzy-2.jpg', 'Drunken Frenzy',
      'For 3 turns, Lee ignores enemy stun effects, may target a specific enemy with \'Unpredictable Assault\', ' +
      'and all damage dealt to Lee is dealt over 2 turns instead of all at once.',
      'None', 'Physical, Instant.'),
  ];
})();
