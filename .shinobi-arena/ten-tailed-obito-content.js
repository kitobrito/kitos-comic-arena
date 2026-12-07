'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/ten-tailed-obito-(s)';
  const mission = 'Birth of the Ten-Tails Jinchuuriki';
  const chakra = { bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/ten-tailed-obito/' + file + '.jpg') - 1, kind, alt: '', title: '',
  });
  function skill(name, description, cooldown, file, classes, ...costs) {
    return { name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
      images: [picture(file, 'skill'), ...costs.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }

  roster.push({
    id,
    name: 'Ten-Tailed Obito (S)',
    bio: 'As the Ten-Tails’ jinchuuriki, Obito wields Truth-Seeking Orbs and the Divine Tree against the Shinobi Alliance.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda')],
    skills: [
      skill('Truth-Seeking Rod', 'Deals 15 affliction damage that cannot be ignored to one enemy, then permanently caps their maximum health at their remaining health. Each use permanently adds 10 damage and 1 random chakra to future casts.',
        0, 'truth-seeking-rod', 'Chakra, Ranged, Instant.', 'random'),
      skill('Six Red Yang Formation', 'For 3 turns, each ally including Obito gains 25 destructible defense and each enemy gains 25 Barrier. Barrier absorbs that enemy’s outgoing non-affliction damage. Replaced by Flower Tailed Beast Bombs while any defense or Barrier from this cast remains.',
        6, 'six-red-yang-formation', 'Chakra, Ranged, Instant.', 'bloodline', 'genjutsu', 'random'),
      skill('Sword of Nunoboku', 'Obito gains 15 destructible defense that lasts until destroyed. Permanently reduces the current cost of Truth-Seeking Rod by up to 3 random chakra, to a minimum of zero. The cost reduction stacks.',
        4, 'sword-of-nunoboku', 'Chakra, Instant.', 'bloodline', 'bloodline'),
      skill('Truth-Seeking Shield', 'Obito ignores all enemy skills for 1 turn. Each consecutive use costs 1 additional random chakra.',
        0, 'truth-seeking-shield', 'Chakra, Instant.', 'bloodline'),
      skill('Flower Tailed Beast Bombs', 'Deals 50 damage to every living character, including Obito and his allies. This skill cannot be reflected.',
        4, 'flower-tailed-beast-bombs', 'Chakra, Ranged, Instant.', 'bloodline', 'bloodline', 'ninjutsu'),
      skill('Divine Flower', 'At the start of Obito’s 8th turn, if he is alive, he heals to his current maximum health and gains 5 random chakra. This can happen once per match.',
        0, 'divine-flower', 'Passive, Instant.'),
    ],
  });
  const laterForms = ['/chars/shinobi-war-tobi-(s)', '/chars/uchiha-obito-(s)', id, '/chars/rehabilitated-obito-(s)'];
  const group = laterForms.flatMap(form => {
    const index = roster.findIndex(fighter => fighter.id === form);
    return index < 0 ? [] : roster.splice(index, 1);
  });
  const seriousTobi = roster.findIndex(fighter => fighter.id === '/chars/tobi-(s)');
  roster.splice(seriousTobi < 0 ? roster.length : seriousTobi + 1, 0, ...group);

  globalThis.shinobiMissions.push({
    id: '/mission/birth-of-the-ten-tails-jinchuuriki',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    rankGated: true,
    objectives: ['Win 6 battles in a row with Serious Tobi (S), Shinobi War Tobi (S) or Uchiha Obito (S).'],
    rewards: ['Ten-Tailed Obito (S)'],
    unlocks: [id],
    image: picture('mission', 'mission'),
  });
})();
