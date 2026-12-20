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
      'Deals 20 piercing damage to one enemy and marks them through Kushimaru’s next turn. Marked enemies can’t target Kushimaru or be sewn again. Marking a new enemy refreshes every Needle Sewing mark.',
      0, 'needle-sewing.jpg', 'Physical, Instant, Melee.', 'taijutsu'),
    skill('Stitching Spider',
      'Deals 15 piercing damage to all enemies. Extends Needle Sewing and Wire Crucifixion effects on them by 1 turn.',
      3, 'stitching-spider.jpg', 'Physical, Instant, Ranged.', 'random', 'random'),
    skill('Wire Crucifixion',
      'Deals 15 damage to each enemy marked by Needle Sewing. They’re fully stunned and Exposed through Kushimaru’s next turn. Costs 1 random chakra per marked enemy.',
      2, 'wire-crucifixion.jpg', 'Physical, Instant, Ranged.'),
    skill('Kushimaru Sword Parry',
      'Kushimaru becomes invulnerable for 1 turn.',
      4, 'sword-parry.jpg', 'Physical, Instant.', 'random'),
    skill('Wire Strings',
      'Wire Crucifixion adds a stack to each enemy it hits. Stitching Spider adds a stack to each enemy whose effects it extends. Each permanent stack adds 5 damage from Kushimaru’s skills.',
      'Passive', 'wire-strings.jpg', 'Physical, Instant.'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-anbu-of-the-mists-past');
  if (mission) {
    mission.name = 'The Stitching Needle';
    // kito: the goal uses the Seven Swordsmen of the Mist (any one of them wins it), not the site's automatic pick.
    // Only swordsmen everyone owns: the locked Kisame (S) and Kisame (Shark Form) are left out.
    mission.relatedFighters = ['momochi-zabuza', 'edo-tensei-zabuza-(s)', 'hoshigaki-kisame', 'kisame-body-double-(s)',
      'edo-tensei-mangetsu-(s)', 'edo-tensei-jinpachi-(s)', 'edo-tensei-jinin-(s)', 'edo-tensei-ameyuri-(s)',
      'edo-tensei-fuguki-(s)', 'chojuro-(s)'].map(slug => '/chars/' + slug);
  }
})();
