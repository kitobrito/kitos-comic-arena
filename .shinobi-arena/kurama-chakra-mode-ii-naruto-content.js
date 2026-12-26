'use strict';

// Naruto Uzumaki (Kurama Chakra Mode II): a Jinchuuriki mission reward. Tailed Beast Avatar Protection swaps to
// Kurama Tailed Beast Bomb until the Bomb is used, and his portrait shows the avatar while it is out. Battle rules
// are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/kurama-chakra-mode-ii-naruto';
  const mission = 'Naruto and Kurama';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/kurama-chakra-mode-ii-naruto/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const naruto = {
    id, name: 'Naruto Uzumaki (Kurama Chakra Mode II)',
    bio: 'Naruto and Kurama fight as true partners now. Wrapped in Kurama\'s chakra, Naruto shares it with his friends to shield and heal them, and calls on Kurama\'s full avatar to protect his whole team.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda'), picture('avatar-portrait', 'kurama-avatar')],
    skills: [
      skill('Kurama Chakra Share',
        'One ally is granted 30% unpierceable damage reduction and heals 15 health every turn, permanently. If the ally has a new harmful skill used on them, this effect ends and they gain 1 random chakra. This skill cannot be used on an ally who already has it.',
        1, 'chakra-share', 'Chakra, Instant.', 'bloodline', 'random'),
      skill('Repeated Rasenshuriken',
        'Deals 20 piercing damage to one enemy and lowers all of their damage by 25% for 1 turn, then deals 15 piercing damage to them and lowers all of their damage by another 25% for 1 turn.',
        0, 'repeated-rasenshuriken', 'Chakra, Ongoing.', 'genjutsu', 'random'),
      skill('Tailed Beast Avatar Protection',
        'Naruto applies Kurama Chakra Share to his allies, then makes his entire team invulnerable for 1 turn. This skill swaps to Kurama Tailed Beast Bomb until it is used.',
        5, 'tailed-beast-avatar-protection', 'Chakra, Instant.', 'bloodline', 'bloodline', 'bloodline'),
      skill('Kurama Chakra Mode',
        'Permanently, all damage dealt to Naruto is split into thirds and dealt over 3 turns instead of all at once. Using this skill while it is active removes all enemy damaging skills from Naruto, heals him 20 health, and increases his damage by 5 for every skill removed for 2 turns.',
        3, 'chakra-mode', 'Chakra, Instant.', 'random'),
      // Alternate: slot 3 while Tailed Beast Avatar Protection is out.
      skill('Kurama Tailed Beast Bomb',
        'Naruto consumes all of the chakra in his team\'s chakra pool to deal 10 affliction damage to one enemy and 5 affliction damage to the other enemies for each chakra consumed.',
        5, 'tailed-beast-bomb', 'Affliction, Instant.'),
    ],
  };
  // With the other Narutos: right after Naruto Uzumaki (Shinobi War).
  const after = roster.findIndex(fighter => fighter.id === '/chars/shinobi-alliance-naruto-(s)');
  roster.splice(after < 0 ? roster.length : after + 1, 0, naruto);
  globalThis.shinobiMissions.push({
    id: '/mission/naruto-and-kurama', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    // Missions name characters by the names they were written with; the page shows the current names.
    objectives: ['Win 6 battles in a row with Shinobi War Naruto (S), Sennin Naruto (S) or Kurama.'],
    rewards: [naruto.name], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
