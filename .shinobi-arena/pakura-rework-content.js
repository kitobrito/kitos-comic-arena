'use strict';

// Edo Tensei Pakura (S) rework (December 11): Incinerate, Orb Conjuration (1)-(4), Great Steaming Explosive
// Blast, Extremely Steaming Murder and Block, with a new portrait and skill pictures. Each orb heals her, makes
// Incinerate and Extremely Steaming Murder stronger for good and burns enemies who hit her that turn. She is now
// unlocked by "The Kind Kunoichi of the Past" (ANBU rank). Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/edo-tensei-pakura-(s)';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/pakura/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const orb = (n, next) => skill(`Orb Conjuration (${n})`,
    `Pakura conjures a scorch style orb, healing her ${5 * n} health and permanently improving her skills. ` +
    `For 1 turn, any enemy who uses a new non-mental skill on Pakura will take ${5 * n} affliction damage. ` +
    `Becomes '${next}'.`,
    0, `orb-${n}.jpg`, 'Affliction, Instant.', ...(n === 1 ? [] : ['random']));

  const pakura = roster.find(fighter => fighter.id === id);
  if (!pakura) return;
  pakura.bio = 'Resurrected by Kabuto, Pakura was a renowned kunoichi whose skills earned her enough fame during her life that Kabuto chose to reincarnate her to fight for Akatsuki. She possesses a kekkei genkai known as Scorch Release, and is the only known person to have it. By combining two chakra natures, hinted to be fire and wind, she can create heat orbs that "mummify" her enemies, killing them seemingly by evaporating all the moisture in their bodies.';
  pakura.unlock = 'Mission: The Kind Kunoichi of the Past';
  pakura.images = [picture('portrait.jpg', 'pageborda')];
  pakura.skills = [
    skill('Incinerate',
      'Deals 15 affliction damage to one enemy, plus 5 for every orb Pakura has created. Pakura also gains the healing and 1-turn counter of her current \'Orb Conjuration\' (\'Orb Conjuration (4)\' after it becomes the blast), without creating an orb. This skill cannot be reflected.',
      0, 'incinerate.jpg', 'Affliction, Ranged, Instant.', 'bloodline'),
    orb(1, 'Orb Conjuration (2)'),
    skill('Extremely Steaming Murder',
      'Deals 40 affliction damage to one enemy. If the target falls to 5 health or less, they die. This skill\'s execution threshold increases by 5 health for every orb Pakura has created using \'Orb Conjuration\'. If the target survives, their maximum health is permanently capped at the health they have left. This skill cannot be reflected.',
      1, 'extremely-steaming-murder.jpg', 'Affliction, Ranged, Instant.', 'bloodline', 'bloodline'),
    skill('Block', 'This skill makes Pakura invulnerable for 1 turn.', 4, 'block.jpg', 'Physical, Instant.', 'random'),
    orb(2, 'Orb Conjuration (3)'),
    orb(3, 'Orb Conjuration (4)'),
    orb(4, 'Great Steaming Explosive Blast'),
    skill('Great Steaming Explosive Blast',
      'Deals 25 affliction damage to all enemies and heals Pakura 25 health. For 1 turn, any enemy who uses a new non-mental skill on Pakura will take 25 affliction damage.',
      3, 'great-steaming-explosive-blast.jpg', 'Affliction, Ranged, Instant.', 'bloodline', 'random', 'random'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-kind-kunoichi-of-the-past');
  if (mission) {
    mission.requirements = ['Rank: At least ANBU'];
    mission.rewards = [pakura.name];
    mission.image = picture('mission.jpg', 'mission');
  }
})();
