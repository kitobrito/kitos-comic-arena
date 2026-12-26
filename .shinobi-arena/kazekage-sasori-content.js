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
      'Gives the enemy team 5 Barrier each turn for 2 turns, and their cooldowns are 1 turn longer while they have it. Becomes Poison Gas Trap while active.',
      2, 'thousand-hands.jpg', 'Physical, Ongoing, Ranged.', 'random'),
    skill('Chakra Overload',
      'For 2 turns, Sasori gains 20 Iron Sand stacks and can go above the limit of 30.',
      3, 'chakra-overload.jpg', 'Chakra, Instant.', 'ninjutsu'),
    skill('Five Sun Nails',
      'Deals piercing damage to one enemy equal to Sasori\'s Iron Sand stacks plus their Barrier from him, with 10 more if only one of the two counts.',
      0, 'five-sun-nails.jpg', 'Physical, Ranged, Instant.', 'bloodline'),
    skill('Iron Sand Block',
      'Gives one enemy 15 permanent Barrier, then deals damage equal to their Barrier from Sasori plus his Iron Sand stacks. Uses up to 5 stacks. At max stacks, becomes Iron Sand: World Method.',
      0, 'iron-sand-block.jpg', 'Physical, Ranged, Instant.', 'bloodline', 'random'),
    skill('Poison Gas Trap',
      'Enemies with Thousand Hands gain 5 Barrier for 2 turns. Each turn they take affliction damage equal to their Barrier from Sasori, and their cooldowns are paralyzed for 1 turn.',
      3, 'poison-gas-trap.jpg', 'Affliction, Ranged, Instant.', 'random', 'random'),
    skill('Iron Sand World Method',
      'Gives the enemy team 10 Barrier each turn for 3 turns, and deals piercing damage equal to their Barrier from Sasori plus his Iron Sand stacks. Uses up to 10 stacks per turn.',
      6, 'iron-sand-world-method.jpg', 'Physical, Ranged, Instant.', 'bloodline', 'ninjutsu', 'random'),
    skill('Passive: Iron Sand',
      'Sasori gains 1 Iron Sand stack each turn (max 30). Each stack gives him 1 unpierceable damage reduction.',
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
