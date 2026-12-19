'use strict';

// Mangekyou Sasuke (S) rework (December 19), from kito's kit sheet: Dark Genjutsu, Susanoo Unleashed, Amaterasu and
// Susanoo Flame Control, with Susanoo Squish and Susanoo Arrow as Susanoo Unleashed's alternates, plus a new face
// picture and bio. Changes from the sheet (kito): Susanoo Squish extends a stun the target already has by 1 turn
// (instead of stunning their offensive skills) and has no cooldown, and Dark Genjutsu's stun stays on into Sasuke's
// next turn so Squish can extend it. The battle side is in combat-kits.js ('mangekyou-sasuke-(s)'). His unlock mission
// is now called The Dark Avenger, with the same goal as before.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/mangekyou-sasuke-(s)';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const energy = type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type });
  const picture = file => ({ asset: art.push('art/mangekyou-sasuke-s/' + file) - 1, kind: 'pageborda', alt: '', title: '' });
  const skill = (file, name, description, cooldown, classes, ...cost) =>
    ({ name, description, cooldown, classes, chakra: cost.length ? '' : 'None', images: [picture(file), ...cost.map(energy)] });

  const sasuke = roster.find(entry => entry.id === id);
  if (!sasuke) return;
  sasuke.bio = 'After defeating his older brother, Itachi, Sasuke has gained the Mangekyo Sharingan. The power of his new ' +
    'eyes combined with his further embrace of darkness makes him one of the deadliest shinobi alive. Sasuke\'s power is ' +
    'so great that he is capable of taking on all 5 Kage, and even killing Danzo on his own. This act has forever ' +
    'branded Sasuke as a wanted criminal and traitor that is to be executed on sight.';
  sasuke.images = sasuke.images.filter(ref => ref.kind !== 'pageborda');
  sasuke.images.push(picture('portrait.jpg'));
  sasuke.skills = [
    skill('dark-genjutsu.jpg', 'Dark Genjutsu',
      'Deals 20 piercing damage to one enemy and stuns their skills for 1 turn. The stun stays on them into Sasuke\'s ' +
      'next turn, so Susanoo Squish can extend it. For 1 turn, affliction damage deals 5 additional damage to them.',
      '1', 'Mental, Instant, Ranged.', 'genjutsu'),
    skill('susanoo-unleashed.jpg', 'Susanoo Unleashed',
      'The next time Sasuke uses Dark Genjutsu or Amaterasu, he gains 40 points of destructible defense for 1 turn, ' +
      'and the following turn this skill is replaced by Susanoo Squish (after Dark Genjutsu) or Susanoo Arrow (after ' +
      'Amaterasu). This skill is invisible until triggered and does not stack.',
      'None', 'Chakra, Instant.', 'bloodline'),
    skill('amaterasu.jpg', 'Amaterasu',
      'Deals 15 affliction damage to one enemy, then 5 affliction damage to them each turn for the following 3 turns. ' +
      'If they use a new helpful skill on an ally while affected, that ally gets a stack of Amaterasu that deals 5 ' +
      'affliction damage each turn for 3 turns. This skill does not stack and cannot be used on an enemy already ' +
      'affected by it.',
      '1', 'Affliction, Instant, Ranged.', 'ninjutsu'),
    skill('susanoo-flame-control.jpg', 'Susanoo Flame Control',
      'For 1 turn, Sasuke gains 20 points of damage reduction. Any enemy who uses a new non-mental skill on Sasuke ' +
      'during this time takes 5 affliction damage each turn for the rest of the game. This stacks. Amaterasu can be ' +
      'stacked on any enemy affected by this skill.',
      '2', 'Chakra, Instant, Affliction.', 'random'),
    skill('susanoo-squish.jpg', 'Susanoo Squish',
      'Makes one enemy unable to reduce damage or become invulnerable for 1 turn and deals 20 damage to them. If they ' +
      'are already stunned, their stun lasts 1 additional turn.',
      'None', 'Chakra, Instant, Melee.', 'random'),
    skill('susanoo-arrow.jpg', 'Susanoo Arrow',
      'Deals 35 damage to one enemy. If they are affected by Susanoo Flame Control or Amaterasu, this skill deals ' +
      'affliction damage instead. This skill ignores invulnerability.',
      'None', 'Chakra, Instant, Ranged.', 'bloodline', 'random'),
  ];

  // The unlock mission takes the sheet's name. It keeps the characters it asked for before the rename (the mission's
  // words pick them), so nobody's goal changes.
  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/awakening-of-the-mangekyou-sharingan');
  if (mission) {
    mission.name = 'The Dark Avenger';
    mission.relatedFighters = ['/chars/uchiha-sasuke', '/chars/cursed-seal-sasuke', '/chars/uchiha-sasuke-(s)'];
  }
  sasuke.unlock = 'Mission: The Dark Avenger';
})();
