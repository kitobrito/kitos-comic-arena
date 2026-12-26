'use strict';

// True Form Sasori (S) rework (December 12): a new portrait and kit. Flamethrower Jets and High-Pressure Water Jets
// share skill slot 1 and run on charges, then Poison-Drenched Wire, Core Shift and Red Secret Technique: Dance of
// 100 Puppets. Battle rules are in combat-kits.js (the wire's trigger and the longer stun are in combat.js).
// His mission, Perfection Achieved, unlocks him again: everyone has to complete it again (progressKey).
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const sasori = roster.find(fighter => fighter.id === '/chars/true-form-sasori');
  if (!sasori) return;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/true-form-sasori/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  sasori.name = 'True Form Sasori (S)';
  sasori.unlock = 'Mission: Perfection Achieved';
  sasori.images = [picture('portrait.jpg', 'pageborda')];
  sasori.skills = [
    skill('Flamethrower Jets',
      'Deals 20 affliction damage to one enemy. For 1 turn, the first stun used on them lasts 1 turn longer. Becomes High-Pressure Water Jets when out of charges.',
      '2 charges', 'flamethrower-jets.jpg', 'Affliction, Ranged, Instant.', 'ninjutsu'),
    skill('Poison-Drenched Wire',
      'Deals 5 affliction damage to one enemy each turn for 4 turns, then stuns them for 1 turn. Each time they take other affliction damage, this loses 1 turn and deals 5 affliction damage.',
      1, 'poison-drenched-wire.jpg', 'Affliction, Instant, Ranged.', 'bloodline'),
    skill('Core Shift',
      'Gives Flamethrower Jets/High-Pressure Water Jets 2 charges and heals all the health Sasori lost in the previous 2 turns. Can be used while stunned.',
      6, 'core-shift.jpg', 'Physical, Instant.', 'random', 'random', 'random'),
    skill('Red Secret Technique: Dance of 100 Puppets',
      'Sasori gains 100 destructible defense for 4 turns, losing 25 each turn as a random enemy takes 15 physical and 10 affliction damage, ignoring invulnerability (Poison-Drenched Wire targets are picked more often). Ends if the defense breaks. Core Shift can\'t be used meanwhile.',
      8, 'dance-of-100-puppets.jpg', 'Affliction, Ranged, Instant.', 'bloodline', 'ninjutsu', 'random'),
    skill('High-Pressure Water Jets',
      'Deals 15 affliction damage to one enemy and 10 piercing damage to a different random enemy each turn for 2 turns, 5 more against stunned enemies. Becomes Flamethrower Jets when out of charges.',
      '2 charges', 'high-pressure-water-jets.jpg', 'Physical, Ranged, Ongoing.', 'ninjutsu'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/perfection-achieved');
  if (mission) {
    mission.rewards = [sasori.name];
    // A new progress key: everyone completes the mission again, even if they finished it before.
    mission.progressKey = '/mission/perfection-achieved-rework';
    // Same goal as before the rework: win with Kinuta Dosu.
    mission.relatedFighters = ['/chars/kinuta-dosu'];
  }
})();
