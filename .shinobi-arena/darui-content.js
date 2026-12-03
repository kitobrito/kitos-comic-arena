'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/shinobi-alliance-darui-(s)';
  const mission = 'The Sacred Treasures of the Cloud';
  const chakra = { taijutsu: 11, bloodline: 24, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/alliance-darui/' + file) - 1, kind, alt: '', title: '' });
  function skill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: String(cooldown), classes, chakra: '',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  roster.push({
    id,
    name: 'Shinobi Alliance Darui (S)',
    bio: 'Darui uses the Cloud’s sacred treasures to expose and sever an opponent’s soul, then punishes openings with Black Lightning.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Kokinjo Touch', 'Darui gains 5 damage reduction and secretly targets one enemy for 1 turn. If they use a new skill, Darui gains 1 random chakra and inflicts Exposed Soul for 2 turns.',
        2, 'soul-cutter.png', 'Chakra, Melee, Instant.'),
      skill('Soul Cutter', 'Deals 20 damage to one enemy. Consumes Exposed Soul to deal 10 extra affliction damage, mark the target for Soul-Body Absorption, and refresh the nullification for 3 turns.',
        0, 'absorption.png', 'Physical, Melee, Instant, Affliction.', 'taijutsu'),
      skill('Soul-Body Absorption', 'Deals 25 affliction damage to one enemy, ignoring invulnerability. If marked by Soul Cutter, that enemy takes 15 additional damage, loses 1 random chakra, and is fully stunned for 1 turn.',
        1, 'spark.png', 'Affliction, Ranged, Instant.', 'genjutsu', 'random'),
      skill('Black Lightning Spark', 'Darui becomes invulnerable for 1 turn. Replaced by Double Black Lightning Panthers until it is used.',
        4, 'exposed-soul.png', 'Chakra, Instant.', 'random'),
      skill('Exposed Soul', 'The marked fighter’s non-damage effects are nullified for 2 turns. Soul Cutter can consume the mark.',
        0, 'panthers.jpg', 'Chakra, Instant.'),
      skill('Double Black Lightning Panthers', 'Deals 30 piercing damage to one enemy and nullifies their non-damage effects for 1 turn. On Darui’s next turn it deals 15 piercing damage to the closest other enemy, or both if equally close.',
        2, 'double-panthers.png', 'Chakra, Instant, Ranged.', 'bloodline', 'random'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-sacred-treasures-of-the-cloud',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Sannin'],
    objectives: ['Win 10 battles with Young Kakashi or Darui (S).'],
    rewards: ['Shinobi Alliance Darui (S)'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
