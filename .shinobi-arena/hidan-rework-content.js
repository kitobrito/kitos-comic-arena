'use strict';

// Hidan (S) rework (December 17): Blood Symbol, Bloodletting, Self-Mutilate and Prayer, with Blood Curse Ritual and
// Jashin's Sacrifice as Blood Symbol's alternates and Passive: Gift of Immortality, plus a new face picture and the
// skull face he wears while Blood Curse Ritual is active (new picture December 20). The battle side is in combat-kits.js (and the ritual's
// sharing and the immortality stacks in combat.js). His unlock mission stays the same.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const energy = type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type });
  const picture = (file, kind = 'pageborda') => ({ asset: art.push('art/hidan-s/' + file) - 1, kind, alt: '', title: '' });
  const skill = (file, name, description, cooldown, classes, ...cost) =>
    ({ name, description, cooldown, classes, chakra: cost.length ? '' : 'None', images: [picture(file), ...cost.map(energy)] });

  const hidan = roster.find(entry => entry.id === '/chars/hidan-(s)');
  if (!hidan) return;
  hidan.images = hidan.images.filter(ref => ref.kind !== 'pageborda');
  hidan.images.push(picture('portrait.jpg'), picture('ritual-portrait-v2.jpg', 'blood-curse-ritual'));
  hidan.skills = [
    skill('blood-symbol.jpg', 'Blood Symbol',
      'Hidan gains 1 random chakra and heals 15 health. This skill becomes Blood Curse Ritual. Jashin is pleased.',
      'None', 'Physical, Instant.', 'random'),
    skill('bloodletting.jpg', 'Bloodletting',
      'Deals 10 piercing damage to one enemy and makes them bleed for 10 affliction damage for 2 turns.',
      'None', 'Physical, Ranged, Instant.', 'taijutsu'),
    skill('self-mutilate.jpg', 'Self-Mutilate',
      'Hidan deals 30 piercing damage to himself and stuns his own non-mental skills for 1 turn. Jashin is pleased.',
      'None', 'Physical, Instant.', 'taijutsu', 'random'),
    skill('prayer.jpg', 'Prayer',
      'Hidan removes all enemy non-damage effects from himself and heals 15 health. This can be used while stunned. Jashin is pleased.',
      '4', 'Mental, Instant.', 'random'),
    skill('blood-curse-ritual.jpg', 'Blood Curse Ritual',
      'For 3 turns, Hidan and one enemy bleeding from Bloodletting share all damage and effects either receives, in full. Damage Hidan deals to himself heals him instead. Ignores invulnerability and cannot be ignored or reflected. Becomes Jashin\'s Sacrifice. Jashin is pleased.',
      '4', 'Mental, Ranged, Instant.', 'genjutsu', 'random'),
    skill('jashins-sacrifice.jpg', 'Jashin\'s Sacrifice',
      'Hidan deals 45 piercing damage to himself. Jashin is pleased twice. If the cursed enemy dies, Jashin is pleased twice more and Hidan gains 1 random chakra.',
      '1', 'Mental, Melee, Instant.', 'taijutsu', 'genjutsu'),
    skill('gift-of-immortality.jpg', 'Passive: Gift of Immortality',
      'Each time Jashin is pleased twice, in one turn or over 2 turns in a row, Hidan gains an immortality stack. The next time a skill would kill him, a stack is used and he stays at 1 health. This stacks.',
      'None', 'Instant.'),
  ];
})();
