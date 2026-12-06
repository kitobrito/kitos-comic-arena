'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/monster-form-kakuzu-(s)';
  const mission = 'The Monster Behind the Threads';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/monster-kakuzu/' + file + '.jpg') - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const kakuzu = roster.findIndex(fighter => fighter.id === '/chars/kakuzu-(s)');
  roster.splice(kakuzu < 0 ? roster.length : kakuzu + 1, 0, {
    id, name: 'Monster Form Kakuzu (S)',
    bio: 'Kakuzu lets his threads and stolen masks loose to overwhelm anyone who attacks him.',
    unlock: 'Mission: ' + mission, images: [picture('portrait', 'pageborda')],
    skills: [
      skill('Monster Unleashed', 'For 1 turn, taunts the enemy team and forces their new harmful skills to target only Kakuzu. Kakuzu gains 20 destructible defense for 1 turn.',
        3, 'monster-unleashed', 'Physical, Ranged, Instant.', 'bloodline'),
      skill('Earth Grudge Threads', 'Deals 15 damage to one enemy. Each use permanently increases this skill’s damage by 5. If it defeats an enemy, Kakuzu heals for the skill’s current damage.',
        0, 'earth-grudge-threads', 'Physical, Ranged, Instant.', 'taijutsu'),
      skill('Fire and Air Masks', 'Deals 20 piercing damage to one enemy. For 3 turns, when an enemy uses a new harmful skill on Kakuzu, his masks retaliate, alternating between 15 affliction damage and 20 piercing damage. Each time Kakuzu uses another skill during this effect, the masks also alternate attacks on a random enemy.',
        5, 'fire-and-air-masks', 'Affliction, Ranged, Instant.', 'ninjutsu', 'genjutsu', 'random'),
      skill('Threads Defense', 'Kakuzu becomes invulnerable for 1 turn.',
        4, 'threads-defense', 'Physical, Instant.', 'random'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-monster-behind-the-threads',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jounin'],
    rankGated: true,
    objectives: ['Win 8 battles with Kakuzu (S) or Edo Tensei Kakuzu (S).'],
    rewards: ['Monster Form Kakuzu (S)'],
    unlocks: [id],
    image: picture('mission', 'mission'),
  });
})();
