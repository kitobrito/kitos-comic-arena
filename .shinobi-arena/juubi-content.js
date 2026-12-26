'use strict';

// Juubi - Ten-Tails and the Ten-Tails Fissions (December 20): built from kito's two kit sheets. The Juubi takes a
// whole team: picking him puts a Ten-Tails Fission in the top and bottom slots and the Juubi in the middle (`squad`
// below; combat.js, app.js and the server check it), and a Fission can't be picked on its own (`squadOf`). The
// Fissions' skills come first on their sheet and work with the Juubi's. Juubi Humanoid Transformation and Juubi
// Mature Transformation change his form for good (and his face picture: the 'second-form' and 'third-form' kinds);
// Tailed Beast Bomb Laser becomes Tailed Beast Bomb Artillery, then Ultra Massive Tailed Beast Bomb. The battle side
// is in combat-kits.js ('juubi' and 'ten-tails-fission'). The Juubi is unlocked by the Akatsuki mission
// "Rebirth of the Ten-Tails".
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/juubi';
  const fissionId = '/chars/ten-tails-fission';
  const mission = 'Rebirth of the Ten-Tails';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/juubi/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const squad = [fissionId, id, fissionId];
  const juubi = {
    id, name: 'Juubi - Ten-Tails',
    bio: 'The progenitor of chakra and the combined form of the nine tailed beasts, Juubi possesses immeasurable ' +
      'destructive power. As the battle progresses, Juubi evolves into increasingly powerful forms, supported by the ' +
      'Fissions created from its own flesh.',
    unlock: 'Mission: ' + mission,
    // Picking the Juubi fills the whole team: a Fission on top, the Juubi in the middle, a Fission at the bottom.
    squad,
    // His face picture, then the ones he wears after each transformation (match.js reads unit.portraitKind).
    images: [picture('portrait.jpg', 'pageborda'), picture('portrait-second-form.jpg', 'second-form'),
      picture('portrait-third-form.jpg', 'third-form')],
    skills: [
      skill('Juubi Cutting Sprigs',
        'Deals 25 piercing damage to one enemy. For 1 turn, whenever a Fission uses Wood Javelin on that enemy, Juubi heals 5 health.',
        0, 'cutting-sprigs.jpg', 'Physical, Instant, Ranged.', 'taijutsu'),
      skill('Ten-Tailed Beast Bomb',
        'Juubi begins gathering chakra. The following turn, this skill deals 35 piercing damage to all enemies. While gathering chakra, Juubi gains 15 points of damage reduction.',
        4, 'ten-tailed-beast-bomb.jpg', 'Chakra, Ongoing, Ranged.', 'ninjutsu', 'random', 'random'),
      skill('Tailed Beast Bomb Laser',
        'Deals 30 piercing damage to one enemy and 10 piercing damage to all other enemies.',
        1, 'tailed-beast-bomb-laser.jpg', 'Chakra, Instant, Ranged.', 'ninjutsu', 'random'),
      skill('Juubi Humanoid Transformation',
        'Juubi permanently transforms into its second stage, healing 25 health. Juubi and its Fissions permanently heal 5 health each turn. ' +
        "Tailed Beast Bomb Laser is replaced by 'Tailed Beast Bomb Artillery', and this skill is replaced by 'Juubi Mature Transformation'. " +
        'This can only be used after 4 turns have passed.',
        4, 'humanoid-transformation.jpg', 'Physical, Instant.', 'random', 'random'),
      skill('Tailed Beast Bomb Artillery',
        'Deals 30 piercing damage to one enemy. The following turn, deals an additional 15 piercing damage to that enemy.',
        1, 'tailed-beast-bomb-artillery.jpg', 'Chakra, Ongoing, Ranged.', 'ninjutsu', 'random'),
      skill('Juubi Mature Transformation',
        'Juubi permanently transforms into its third stage, reviving any dead Fissions with 30 health. Juubi and its Fissions lose the regeneration ' +
        'granted by the previous transformation but permanently deal 5 additional damage with their skills. Tailed Beast Bomb Artillery is replaced by ' +
        "'Ultra Massive Tailed Beast Bomb', and this skill is disabled. This can only be used after Juubi has spent at least 3 turns in his second form.",
        0, 'mature-transformation.jpg', 'Physical, Instant.', 'random', 'random', 'random'),
      skill('Ultra Massive Tailed Beast Bomb',
        'Juubi begins charging an enormous Tailed Beast Bomb. The following turn, deals 50 piercing damage to one enemy and 25 piercing damage to all ' +
        'other enemies. For each living Fission when this damage occurs, this skill deals 5 additional damage to all enemies.',
        3, 'ultra-massive-tailed-beast-bomb.jpg', 'Chakra, Ongoing, Ranged.', 'ninjutsu', 'ninjutsu', 'random'),
    ],
  };
  const fission = {
    id: fissionId, name: 'Ten-Tails Fission',
    bio: 'Created from the flesh of the Ten-Tails, these creatures operate as extensions of its will, overwhelming ' +
      'enemies through coordinated attacks and protecting their original body.',
    unlock: 'Comes with Juubi - Ten-Tails',
    // Only picked with the Juubi (two of them fill his team's top and bottom slots).
    squadOf: id,
    images: [picture('fission-portrait.jpg', 'pageborda')],
    skills: [
      skill('Wood Javelin',
        'Deals 15 piercing damage to one enemy. For 1 turn, the next damaging skill used by another Fission or the Ten-Tails against that enemy ' +
        'will deal 5 additional damage. This effect does not stack.',
        0, 'wood-javelin.jpg', 'Physical, Instant, Ranged.', 'random'),
      skill('Spiked Flesh Barrier',
        'This Fission grants itself and the Ten-Tails 15 destructible defense for 2 turns. While this Fission has destructible defense from this skill, ' +
        'Wood Javelin deals 5 additional piercing damage.',
        2, 'spiked-flesh-barrier.jpg', 'Physical, Instant.', 'random', 'random'),
    ],
  };
  // They sit right after the nine tailed beasts (after Kurama), the beasts the Juubi is made of, with Gedo Mazo, the
  // Ten-Tails' empty husk, moved right before the Juubi (kito, December 20).
  const gedoAt = roster.findIndex(fighter => fighter.id === '/chars/gedo-mazo');
  const gedo = gedoAt < 0 ? [] : roster.splice(gedoAt, 1);
  const kurama = roster.findIndex(fighter => fighter.id === '/chars/kurama');
  roster.splice(kurama < 0 ? roster.length : kurama + 1, 0, ...gedo, juubi, fission);
  // Akatsuki mission (kito's picture). The goal is a proposal waiting on kito: 6 wins in a row with Gedo Mazo and
  // Ten-Tailed Obito (S) on the same team (`together`, as in Gedo Mazo's mission; missions.js).
  globalThis.shinobiMissions.push({
    id: '/mission/rebirth-of-the-ten-tails', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Akatsuki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Gedo Mazo and Ten-Tailed Obito (S) on your team.'],
    together: [['/chars/gedo-mazo'], ['/chars/ten-tailed-obito-(s)']],
    rewards: ['Juubi - Ten-Tails'], unlocks: [id], image: picture('mission.jpg', 'mission'),
  });
})();
