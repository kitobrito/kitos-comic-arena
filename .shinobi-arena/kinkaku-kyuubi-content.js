'use strict';

// Kinkaku (Edo Tensei Kyuubi) (December 24): built from kito's kit sheet, with kito's pictures. Passive: Kyuubi Rage
// fills a rage meter (0 to 100) under his health bar; Blazing Tail Swipe, Fire Whip and Wide-Area Taunt consume it.
// At 100 rage his portrait shows bubbling red chakra tails (match.js). The battle side is in combat-kits.js
// ('kinkaku-edo-tensei-kyuubi'). kito asked for a Jinchuuriki-rank mission: The Nine-Tailed Gold Horn.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/kinkaku-edo-tensei-kyuubi';
  const mission = 'The Nine-Tailed Gold Horn';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/kinkaku-kyuubi/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const kinkaku = {
    id, name: 'Kinkaku (Edo Tensei Kyuubi)',
    bio: 'Swallowed by the Kyuubi long ago, Kinkaku came out carrying its chakra. Reanimated by Edo Tensei, he lets ' +
      'the fox take over: every wound feeds his rage, and his rage turns into burning tails, claws and whips of chakra.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('Blazing Tail Swipe',
        'Kinkaku swipes one enemy with his burning chakra tails, dealing 20 physical damage and 10 affliction damage. ' +
        'Kinkaku consumes all rage, healing 5 health per 25 rage consumed. If 100 rage is consumed, Kinkaku also ' +
        'removes all harmful effects currently affecting him.',
        0, 'blazing-tail-swipe.png', 'Physical, Instant, Melee, Affliction.', 'taijutsu', 'random'),
      skill('Burning Chakra Claw',
        'Kinkaku unleashes burning chakra claws against all enemies, dealing 10 affliction damage to each enemy.',
        0, 'burning-chakra-claw.png', 'Chakra, Ranged, Instant.', 'bloodline'),
      skill('Fire Whip',
        'Kinkaku lashes one enemy with a whip of burning chakra, dealing 20 piercing damage. Kinkaku consumes all ' +
        'rage, dealing 5 additional piercing damage per 25 rage consumed. If 100 rage is consumed, the enemy is also ' +
        'stunned for 1 turn.',
        1, 'fire-whip.png', 'Chakra, Instant, Ranged.', 'bloodline', 'random'),
      skill('Wide-Area Taunt',
        'For 1 turn, all enemies may only use new harmful skills on Kinkaku. During the first turn of this skill, ' +
        'Kinkaku heals 5 health the first time each enemy damages him. If Kinkaku has 100 rage, he consumes all ' +
        'rage, increasing the healing to 10 health per enemy and extending the taunt by 1 turn. The healing only ' +
        'occurs during the initial turn.',
        3, 'wide-area-taunt.png', 'Mental, Ranged, Instant.', 'random', 'random'),
      skill('Passive: Kyuubi Rage',
        'Kinkaku has a rage meter beneath his health bar (0 to 100). Whenever Kinkaku takes new damage, he gains 25 ' +
        'rage. Recurring damage, and each additional hit from a skill that hits him more than once in a turn, gives ' +
        '10 rage. Each turn, Kinkaku gains 10 destructible defense per 25 rage he has ' +
        'for 1 turn. For each enemy Kinkaku targets with a new skill, he gains 10 rage after any rage consumption has ' +
        'been resolved. At the end of each turn, if Kinkaku did not use a new skill, he loses 35 rage.',
        0, 'kyuubi-rage.png', 'Passive, Instant.'),
    ],
  };
  // He sits right after the Gold and Silver Brothers (Edo Tensei Kinkaku (S), then Edo Tensei Ginkaku (S)).
  const ginkaku = roster.findIndex(fighter => fighter.id === '/chars/edo-tensei-ginkaku-(s)');
  const kinkakuS = roster.findIndex(fighter => fighter.id === '/chars/edo-tensei-kinkaku-(s)');
  const after = ginkaku >= 0 ? ginkaku : kinkakuS;
  roster.splice(after < 0 ? roster.length : after + 1, 0, kinkaku);
  globalThis.shinobiMissions.push({
    id: '/mission/the-nine-tailed-gold-horn', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Edo Tensei Kinkaku (S) or Edo Tensei Ginkaku (S).'],
    rewards: ['Kinkaku (Edo Tensei Kyuubi)'], unlocks: [id], image: picture('mission.jpg', 'mission'),
  });
})();
