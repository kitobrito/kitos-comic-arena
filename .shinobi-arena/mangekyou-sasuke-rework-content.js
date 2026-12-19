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

  const cursedSeal = roster.find(entry => entry.id === '/chars/uchiha-sasuke')
    ?.skills.find(entry => entry.name === 'Passive: Cursed Seal Awakening');
  if (cursedSeal) {
    cursedSeal.description = 'When Sasuke first reaches 50 health, he permanently gains 10 unpierceable damage reduction. His Sharingan also Exposes its target.';
  }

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
      'Deals 20 piercing damage to an enemy and fully stuns them through Sasuke’s next turn. They take 5 extra damage from affliction for 1 turn.',
      '1', 'Mental, Instant, Ranged.', 'genjutsu'),
    skill('susanoo-unleashed.jpg', 'Susanoo Unleashed',
      'Sasuke’s next Dark Genjutsu or Amaterasu grants 40 destructible defense for 1 turn. On his following turn, this skill becomes Susanoo Squish after Dark Genjutsu or Susanoo Arrow after Amaterasu. Invisible until triggered. Does not stack.',
      'None', 'Chakra, Instant.', 'bloodline'),
    skill('amaterasu.jpg', 'Amaterasu',
      'Deals 15 affliction damage to an enemy, then 5 each turn for 3 turns. A new helpful skill they use on an ally spreads a burn that deals 5 affliction per turn for 3 turns. Cannot directly target an enemy already burning from Amaterasu.',
      '1', 'Affliction, Instant, Ranged.', 'ninjutsu'),
    skill('susanoo-flame-control.jpg', 'Susanoo Flame Control',
      'Sasuke gains 20 damage reduction for 1 turn. Enemies who use a new non-mental skill on him that turn take 5 affliction damage per turn for the rest of the battle. The burns stack, including with Amaterasu.',
      '2', 'Chakra, Instant, Affliction.', 'random'),
    skill('susanoo-squish.jpg', 'Susanoo Squish',
      'Deals 20 damage to an enemy and Exposes them for 1 turn. Extends an existing stun by 1 turn.',
      'None', 'Chakra, Instant, Melee.', 'random'),
    skill('susanoo-arrow.jpg', 'Susanoo Arrow',
      'Deals 35 damage to an enemy, or 35 affliction damage if they’re burning from Amaterasu or Susanoo Flame Control. Ignores invulnerability.',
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
