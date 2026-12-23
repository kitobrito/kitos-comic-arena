'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const ameyuri = roster.find(fighter => fighter.id === '/chars/edo-tensei-ameyuri-(s)');
  if (!ameyuri) return;

  const picture = (file, kind) => ({ asset: art.push('art/ameyuri-ringo/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, classes, file, ...costs) => ({
    name, description, cooldown, classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: type === 'ninjutsu' ? 5 : 3, kind: 'page-energy', alt: type, title: type,
    }))],
  });

  ameyuri.bio = 'Raised from the dead by Kabuto, Ameyuri was a powerful swordswoman who gradually overwhelmed the skilled swordsman Omoi. As one of the Seven Swordsmen of the Mist, she wielded the Kiba, twin swords imbued with lightning and said to be the sharpest blades ever made.';
  ameyuri.unlock = 'Mission: The Thunder Swordswoman';
  ameyuri.images = [...ameyuri.images.filter(ref => ref.kind !== 'pageborda'), picture('portrait.jpg', 'pageborda')];
  ameyuri.skills = [
    skill('Ground Current', 'Applies Electricity to all enemies for 2 turns.',
      '2', 'Chakra, Instant, Ranged.', 'ground-current.jpg', 'ninjutsu'),
    skill('Thunder Gate', 'Deals 30 damage to one enemy. If they have Electricity, this is affliction damage. For 1 turn, any enemy who uses a new skill on Ameyuri gains Electricity for 1 turn.',
      'None', 'Chakra, Instant, Ranged.', 'thunder-gate.jpg', 'ninjutsu', 'random'),
    skill('Depth Charge', 'Deals 40 piercing damage to one enemy, plus 5 for each enemy with Electricity. This skill ignores invulnerability and refreshes Electricity on all enemies.',
      '2', 'Chakra, Instant, Melee.', 'depth-charge.jpg', 'ninjutsu', 'ninjutsu'),
    skill('Dual-Wield Parry', 'Ameyuri becomes invulnerable for 1 turn.',
      '4', 'Physical, Instant.', 'dual-wield-parry.jpg', 'random'),
    skill('Electricity', 'When an enemy with Electricity uses a skill, refresh their Electricity, paralyze their cooldowns for 1 turn, and deal 5 piercing damage to every enemy with Electricity. The damage ignores invulnerability. Reapplying Electricity increases its duration without adding another mark.',
      'Passive', 'Chakra, Instant.', 'electricity.png'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-mists-deadly-kunoichi');
  if (mission) {
    mission.name = 'The Thunder Swordswoman';
    mission.relatedFighters = ['/chars/rock-lee'];
  }
})();
