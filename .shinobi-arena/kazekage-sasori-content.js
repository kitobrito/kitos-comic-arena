'use strict';

// Sasori of the Red Sand (S) becomes Kazekage Puppeteer Sasori (S) (December 12): a new name, portrait and kit.
// Thousand Hands, Chakra Overload, Five Sun Nails and Iron Sand Block, which turn into Poison Gas Trap and Iron Sand
// World Method, and Passive: Iron Sand. Battle rules are in combat-kits.js (Barrier on enemies is in combat.js).
// He keeps his mission, Master of Puppets, but everyone has to complete it again to unlock him (progressKey).
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const sasori = roster.find(fighter => fighter.id === '/chars/sasori-of-the-red-sand-(s)');
  if (!sasori) return;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/kazekage-sasori/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  sasori.name = 'Kazekage Puppeteer Sasori (S)';
  sasori.unlock = 'Mission: Master of Puppets';
  sasori.images = [picture('portrait.jpg', 'pageborda')];
  sasori.skills = [
    skill('Thousand Hands',
      'Grants 5 Barrier to the enemy team each turn for 2 turns. Enemies with Barrier from this skill have their ' +
      'cooldowns increased by 1 turn. This swaps to Poison Gas Trap while active.',
      2, 'thousand-hands.jpg', 'Physical, Action, Ranged.', 'random'),
    skill('Chakra Overload',
      'Temporarily allows Iron Sand to gain stacks above its maximum limit (30) and grants him 20 stacks of Iron Sand ' +
      'for 2 turns.',
      3, 'chakra-overload.jpg', 'Chakra, Instant.', 'ninjutsu'),
    skill('Five Sun Nails',
      'Deals piercing damage to one enemy equal to the sum of Sasori\'s Iron Sand stacks and the Barrier they have ' +
      'from his skills. If only one source of damage is factored into the sum, it deals 10 more damage.',
      0, 'five-sun-nails.jpg', 'Physical, Ranged, Instant.', 'bloodline'),
    skill('Iron Sand Block',
      'Grants one enemy 15 points of permanent Barrier then deals damage to them equal to the sum of their Barrier ' +
      'from Sasori and Sasori\'s Iron Sand stacks. Consumes (but doesn\'t require) 5 stacks of Iron Sand. At max Iron ' +
      'Sand stacks, this becomes Iron Sand World Method.',
      0, 'iron-sand-block.jpg', 'Physical, Ranged, Instant.', 'bloodline', 'random'),
    skill('Poison Gas Trap',
      'All enemies affected by Thousand Hands are granted 5 Barrier for 2 turns. During this time, they take ' +
      'affliction damage equal to their total Barrier from Sasori, and their cooldowns are paralyzed for 1 turn each turn.',
      3, 'poison-gas-trap.jpg', 'Affliction, Ranged, Instant.', 'random', 'random'),
    skill('Iron Sand World Method',
      'Grants the enemy team 10 Barrier each turn for 3 turns. During this time, they take piercing damage equal to ' +
      'the sum of their Barrier from Sasori and his Iron Sand stacks. Consumes (but doesn\'t require) 10 stacks of ' +
      'Iron Sand per turn.',
      6, 'iron-sand-world-method.jpg', 'Physical, Ranged, Instant.', 'bloodline', 'ninjutsu', 'random'),
    skill('Passive: Iron Sand',
      'Every turn Sasori gains 1 stack of Iron Sand. Every stack grants him 1 point of unpierceable damage reduction ' +
      '(max 30).',
      0, 'iron-sand.jpg', 'Passive, Instant.'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/master-of-puppets');
  if (mission) {
    mission.rewards = [sasori.name];
    // A new progress key: everyone completes the mission again, even if they finished it before.
    mission.progressKey = '/mission/master-of-puppets-rework';
    // Same goal as before the rework: win with Ten Puppets Chiyo (S).
    mission.relatedFighters = ['/chars/chiyo-(s)'];
  }
})();
