'use strict';

// Kushimaru Kuriarare (Reanimated) rework (December 19), from kito's kit sheet: Needle Sewing, Stitching Spider,
// Wire Crucifixion, Kushimaru Sword Parry and the passive Wire Strings (kito's name for the sheet's Eviscerate, with
// no stack cap), plus a new face picture and skill pictures. kito's changes to the sheet: Stitching Spider deals 15
// (not 20). His unlock mission is renamed "The Stitching Needle". The battle side is in combat-kits.js
// ('edo-tensei-kuriarare-(s)').
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/edo-tensei-kuriarare-(s)';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/kushimaru/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  const kushimaru = roster.find(fighter => fighter.id === id);
  if (!kushimaru) return;
  kushimaru.bio = 'Resurrected by Kabuto, Kushimaru was a member of the most prolific generation of the Seven Swordsman of the Mist. Kushimaru wields a longsword named Nuibari, which he uses in a fashion similar to a needle, which allows him to pierce multiple enemies in quick succession--and then stitch them together.';
  kushimaru.unlock = 'Mission: The Stitching Needle';
  kushimaru.images = [...kushimaru.images.filter(ref => ref.kind !== 'pageborda'), picture('portrait.jpg', 'pageborda')];
  kushimaru.skills = [
    skill('Needle Sewing',
      'Deals 20 piercing damage to one enemy and marks them for 1 turn. While marked, the target cannot use a new skill on Kushimaru and Kushimaru cannot use this skill on them. If Kushimaru marks a new enemy while any other enemy is marked, all marks of this skill are refreshed for 1 turn.',
      0, 'needle-sewing.jpg', 'Physical, Instant, Melee.', 'taijutsu'),
    skill('Stitching Spider',
      'Deals 15 piercing damage to all enemies. Enemies affected by \'Needle Sewing\' or \'Wire Crucifixion\' have the duration of their non-damage effects extended by 1 turn.',
      3, 'stitching-spider.jpg', 'Physical, Instant, Ranged.', 'random', 'random'),
    skill('Wire Crucifixion',
      'This skill costs 1 random chakra for every enemy currently affected by \'Needle Sewing\'. All targets affected by \'Needle Sewing\' become unable to reduce damage or become invulnerable, take 15 damage, and are fully stunned for 1 turn.',
      2, 'wire-crucifixion.jpg', 'Physical, Instant, Ranged.'),
    skill('Kushimaru Sword Parry',
      'This skill makes Kushimaru invulnerable for 1 turn.',
      4, 'sword-parry.jpg', 'Physical, Instant.', 'random'),
    skill('Wire Strings',
      'Every time Kushimaru harms an enemy by using 2 different skills of his and their interaction to achieve a combination effect, all affected enemies are marked by this skill for the rest of the game. Enemies marked by this effect take 5 bonus damage from Kushimaru\'s skills (stacks).',
      'Passive', 'wire-strings.jpg', 'Physical, Instant.'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-anbu-of-the-mists-past');
  if (mission) mission.name = 'The Stitching Needle';
})();
