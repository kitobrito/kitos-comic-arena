'use strict';

// Hyuuga Neji rework (December 11): Chakra Chop, 8-Trigrams 64-Palms (which becomes 8-Trigrams 128-Palms),
// 8-Trigrams Circle and Rotation, with a new portrait and skill pictures. The battle side is in combat-kits.js.
// Neji stays a starter with no mission.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const energy = type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type });
  const picture = file => ({ asset: art.push('art/neji/' + file) - 1, kind: 'pageborda', alt: '', title: '' });
  const skill = (file, name, description, cooldown, classes, ...cost) =>
    ({ name, description, cooldown, classes, chakra: '', images: [picture(file), ...cost.map(energy)] });

  const neji = roster.find(entry => entry.id === '/chars/hyuuga-neji');
  if (!neji) return;
  neji.images.find(ref => ref.kind === 'pageborda').asset = art.push('art/neji/portrait.jpg') - 1;
  neji.skills = [
    skill('chakra-chop.jpg', 'Chakra Chop',
      'Neji strikes one enemy, dealing 25 damage to them. All stun effects on Neji are removed, and he ignores stuns ' +
      'for 2 turns. This skill can be used while Neji is stunned.',
      '2', 'Physical, Instant, Melee.', 'taijutsu'),
    skill('64-palms.jpg', '8-Trigrams 64-Palms',
      'Neji deals 2 piercing damage to one enemy. Each time this skill is used its damage doubles (2, 4, 8, 16, 32), ' +
      'and every 2nd hit removes 1 random chakra from the target. After the 32 damage hit, this skill becomes ' +
      '\'8-Trigrams 128-Palms\' until that is used.',
      'None', 'Physical, Instant, Melee.', 'random'),
    skill('circle.jpg', '8-Trigrams Circle',
      'For 5 turns, one enemy can\'t reduce damage or become invulnerable. \'8-Trigrams 64-Palms\' used on them is ' +
      'used twice, and \'8-Trigrams 128-Palms\' used on them deals both of its hits at once. This skill ignores ' +
      'invulnerability.',
      '4', 'Chakra, Instant, Ranged.', 'bloodline'),
    skill('rotation.jpg', 'Rotation',
      'Neji deals 10 damage to all enemies and becomes invulnerable for 1 turn. This skill has 2 uses, each with its ' +
      'own 5 turn cooldown.',
      '5', 'Chakra, Instant, Melee.', 'random'),
    skill('128-palms.jpg', '8-Trigrams 128-Palms',
      'Neji deals 32 piercing damage to one enemy each turn for 2 turns. The second hit stops the target from ' +
      'generating chakra for 3 turns. Afterwards this skill becomes \'8-Trigrams 64-Palms\' again, starting at 2 ' +
      'damage.',
      'None', 'Physical, Action, Melee.', 'bloodline', 'random'),
  ];
})();
