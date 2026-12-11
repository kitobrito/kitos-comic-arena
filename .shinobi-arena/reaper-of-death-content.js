'use strict';

// The Reaper of Death: steals health and chakra from enemies and keeps it aside, then gives it all to an ally
// (or to himself) with Reaper Sealing, or turns it against an enemy. His passive (Ethereal Being) makes all damage
// to him plain damage that can't be increased, and stops allies healing or protecting him.
// Unlocked by "The Dead Demon Consuming Seal" (Jinchuuriki rank). Battle rules are in combat-kits.js and combat.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/the-reaper-of-death';
  const missionName = 'The Dead Demon Consuming Seal';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/reaper-of-death/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const reaper = {
    id,
    name: 'The Reaper of Death',
    bio: 'The Shinigami, called by the Dead Demon Consuming Seal. It tears souls out of the living and keeps them, to seal away or to hand back, and no ally can protect or heal it.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('Soul Snatch',
        'Steals 20 health from one enemy, ignoring invulnerability, and lowers their maximum health by the same amount for the rest of the battle. The stolen health is set aside for Reaper Sealing instead of going to the Reaper. The Reaper gains 10 destructible defense for 1 turn.',
        0, 'soul-snatch.jpg', 'Affliction, Ranged, Instant.', 'genjutsu'),
      skill('Spirit Grasp',
        'For 2 turns, the Reaper is invulnerable to enemy skills and takes 1/3 of all damage dealt to one ally. During this time, Soul Snatch also removes 1 taijutsu or genjutsu chakra, and gives the health it steals straight to that ally.',
        4, 'spirit-grasp.jpg', 'Chakra, Instant.', 'random'),
      skill('Reaper Sealing',
        'Gives one ally, or the Reaper, all the health and chakra set aside by his other skills. Used on an enemy, it does the opposite: they take that much affliction damage and lose that much chakra. All stored health and chakra is used up.',
        2, 'reaper-sealing.jpg', 'Affliction, Ranged, Instant.', 'ninjutsu', 'genjutsu'),
      skill('Reaper’s Hand',
        'Steals 15 health from one ally and sets it aside for Reaper Sealing. For 2 turns, the Reaper gains 25% damage reduction, and Soul Snatch steals 5 more health and also removes 1 ninjutsu or bloodline chakra.',
        3, 'reapers-hand.jpg', 'Affliction, Instant.'),
      skill('Passive: Ethereal Being',
        'All damage dealt to the Reaper counts as normal damage (not piercing or affliction) and can’t be increased. The Reaper can’t be killed instantly, and can’t gain damage reduction, destructible defense or healing from allies (only from himself).',
        0, 'ethereal-being.jpg', 'Chakra, Instant.'),
    ],
  };
  // Listed right after Yondaime Hokage.
  const after = roster.findIndex(fighter => fighter.id === '/chars/yondaime-hokage');
  roster.splice(after >= 0 ? after + 1 : roster.length, 0, reaper);

  globalThis.shinobiMissions.push({
    id: '/mission/the-dead-demon-consuming-seal',
    name: missionName,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 10 battles with Namikaze Minato, Yondaime Hokage or Uzumaki Kushina.'],
    rewards: ['The Reaper of Death'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
