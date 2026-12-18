'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/son-goku';
  const mission = 'The Four-Tailed Monkey';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/son-goku/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...cost) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: cost.length ? '' : 'None',
    ...(name.startsWith('The Son Goku ') ? {} : { group: 'The Son Goku Unleashed' }),
    images: [picture(file, 'skill'), ...cost.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const sonGoku = {
    id, name: 'Son Goku',
    bio: 'The Four-Tailed Beast is a powerful ape who wields searing flames and Lava Release.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda')],
    skills: [
      // Son Goku's own two skills (the only boxes in battle until one of them is used).
      skill('The Son Goku Unleashed',
        'Son Goku joins the battlefield and swaps to Son Goku\'s own skills. From then on, stun effects on Son Goku last 1 less turn and every new harmful skill Son Goku uses deals 5 affliction damage to its target once.',
        0, 'the-son-goku-unleashed', 'Chakra, Instant.'),
      skill('The Son Goku Sealed',
        'Son Goku is sealed within one ally permanently. Son Goku dies and cannot be revived by other characters. The ally is granted 50 points of destructible defense and 1 extra random chakra every turn, and every new harmful skill the ally uses deals 5 affliction damage to its target once.',
        0, 'the-son-goku-sealed', 'Chakra, Instant.', 'random'),
      // Son Goku's alternates, The Son Goku Unleashed (after The Son Goku Unleashed is used).
      skill('Green Monkey Flame',
        'Deals 20 affliction damage and marks one enemy for 2 turns. When Son Goku’s skills damage a marked enemy, they take 5 affliction damage per turn for 2 turns. Burns stack, up to one new stack per turn. Reapplying the mark refreshes it.',
        0, 'green-monkey-flame', 'Affliction, Ranged, Instant.', 'taijutsu'),
      skill('Monkey Bite',
        'Deals 25 damage to one enemy and stuns their physical and affliction skills for 2 turns. Swaps to Flower-Fruit Mountain after use.',
        2, 'monkey-bite', 'Physical, Instant, Melee.', 'bloodline', 'random'),
      skill('Son Goku Tailed Beast Bomb',
        'Deals 20 damage to one enemy and stuns their non-affliction skills for 2 turns.',
        3, 'tailed-beast-bomb', 'Chakra, Instant, Ranged.', 'bloodline', 'ninjutsu'),
      skill('Son Goku Four Tails',
        'Permanently marks an ally. Their new harmful skills apply 5 affliction damage per turn for 2 turns to their targets per stack. This damage can trigger Green Monkey Flame.',
        4, 'four-tails', 'Affliction, Instant.'),
      skill('Flower-Fruit Mountain',
        'Deals 10 affliction damage per turn to one enemy for 2 turns. Each affected turn they use no new skill, they take 15 more affliction damage. This can trigger Green Monkey Flame. Swaps to Monkey Bite after use.',
        2, 'flower-fruit-mountain', 'Affliction, Ranged, Instant.', 'bloodline'),
    ],
  };
  const after = roster.findIndex(fighter => fighter.id === '/chars/isobu');
  roster.splice(after < 0 ? roster.length : after + 1, 0, sonGoku);
  globalThis.shinobiMissions.push({
    id: '/mission/the-four-tailed-monkey', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Edo Tensei Roshi (S).'],
    rewards: ['Son Goku'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
