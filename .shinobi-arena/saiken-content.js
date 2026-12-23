'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/saiken';
  const mission = 'The Six-Tailed Slug';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/saiken/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length || !name.endsWith(' Unleashed') ? '' : 'None',
    ...(name.startsWith('The Saiken ') ? {} : { group: 'The Saiken Unleashed' }),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const saiken = {
    id, name: 'Saiken',
    bio: 'The Six-Tailed Beast is a giant slug whose corrosive slime and acid weaken enemies over time.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda')],
    skills: [
      // Saiken's own two skills (the only boxes in battle until one of them is used).
      skill('The Saiken Unleashed',
        'Saiken joins the battlefield and swaps to Saiken\'s own skills. From then on, stun effects on Saiken last 1 less turn and Saiken has 10 points of unpierceable damage reduction.',
        0, 'the-saiken-unleashed', 'Chakra, Instant.'),
      skill('The Saiken Sealed',
        'Saiken is sealed within one ally permanently. Saiken dies and cannot be revived by other characters. The ally is granted 50 points of destructible defense and 1 extra random chakra every turn, and gains 10 points of unpierceable damage reduction.',
        0, 'the-saiken-sealed', 'Chakra, Instant.', 'random'),
      // Saiken's alternates, The Saiken Unleashed (after The Saiken Unleashed is used).
      skill('Slug Goo',
        'For 3 turns, all enemy physical and affliction skills deal half damage, they take 5 damage per turn, and receive 5 additional damage from affliction-only skills.',
        3, 'slug-goo', 'Chakra, Instant, Ranged.', 'ninjutsu', 'random'),
      skill('Wisdom Wolf Decay',
        'Deals 20 affliction damage to the enemy team. If they are affected by Slug Goo, Saiken heals for half of the damage dealt. This skill ignores invulnerability.',
        0, 'wisdom-wolf-decay', 'Affliction, Instant, Ranged.', 'genjutsu', 'random'),
      skill('Saiken Tailed Beast Bomb',
        'The enemy team will permanently take 3 additional damage from affliction-only skills (stacks) and takes 25 damage.',
        3, 'tailed-beast-bomb', 'Chakra, Instant, Ranged.', 'bloodline', 'ninjutsu'),
      skill('Saiken Six Tails',
        'For 4 turns, Saiken heals 25% of its current missing health per turn. Saiken gains 10 unpierceable damage reduction while active.',
        5, 'six-tails', 'Chakra, Control.', 'random', 'random'),
    ],
  };
  const after = roster.findIndex(fighter => fighter.id === '/chars/kokuo');
  roster.splice(after < 0 ? roster.length : after + 1, 0, saiken);
  globalThis.shinobiMissions.push({
    id: '/mission/the-six-tailed-slug', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Utakata (S).'],
    rewards: ['Saiken'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
