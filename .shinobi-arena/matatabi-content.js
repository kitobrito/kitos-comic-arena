'use strict';

// Matatabi: the Two-Tailed Beast. Like Kurama and Shukaku, she starts with only two skills: The Matatabi Sealed seals
// her into an ally, and The Matatabi Unleashed frees her tails and brings out her alternates (Matatabi Fire, Matatabi
// Claw and Matatabi Tailed Beast Bomb), keeping itself as her 4th skill. Fire and Claw grow stronger with every use (by 15 instead
// of 5 on an enemy marked by the bomb). The alternates carry a `group`, so the Characters & Skills page can fold them
// away. Unlocked by "The Two-Tailed Cat" (Jinchuuriki rank). Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/matatabi';
  const missionName = 'The Two-Tailed Cat';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/matatabi/' + file) - 1, kind, alt: '', title: '' });
  const unleashed = 'The Matatabi Unleashed';
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    ...(name.startsWith('The Matatabi ') ? {} : { group: unleashed }),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  const matatabi = {
    id,
    name: 'Matatabi',
    bio: 'The Two-Tailed Beast, a giant cat made of blue flames. Once her two tails are free, she scorches and claws her enemies, and every blow burns hotter than the last.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      // Matatabi's own two skills (the only boxes she has in battle until she uses one of them).
      skill('The Matatabi Sealed',
        'Matatabi is sealed within one ally permanently. Matatabi dies and cannot be revived by other characters. The ally is granted 50 points of destructible defense and 1 extra random chakra every turn, and gains 15 points of unpierceable damage reduction.',
        0, 'the-matatabi-sealed.jpg', 'Chakra, Instant.', 'random'),
      skill('The Matatabi Unleashed',
        'Matatabi joins the battlefield herself and swaps her skills to her alternates. From then on, stun effects on her last 1 less turn and she has 15 points of unpierceable damage reduction. Used again, it gives 1 ninjutsu or bloodline chakra (free, cooldown 4).',
        0, 'the-matatabi-unleashed.jpg', 'Chakra, Instant.', 'random'),
      // Her alternates, The Matatabi Unleashed (after she uses The Matatabi Unleashed).
      skill('Matatabi Fire',
        'Deals 25 affliction damage to one enemy and lowers the damage they deal by 10 for 1 turn. Each use permanently adds 5 damage to this skill.',
        1, 'matatabi-fire.jpg', 'Affliction, Instant, Ranged.', 'ninjutsu', 'random'),
      skill('Matatabi Claw',
        'Deals 15 piercing damage to one enemy and 5 to the others. Each use permanently adds 5 damage to this skill (once per turn).',
        1, 'matatabi-claw.jpg', 'Physical, Instant, Ranged.', 'bloodline'),
      skill('Matatabi Tailed Beast Bomb',
        'Deals 40 damage to one enemy and marks them for 4 turns. Matatabi Fire and Matatabi Claw used on a marked enemy add 15 damage instead of 5.',
        2, 'tailed-beast-bomb.jpg', 'Chakra, Instant, Ranged.', 'bloodline', 'ninjutsu'),
    ],
  };
  // Listed right after Shukaku.
  const after = roster.findIndex(fighter => fighter.id === '/chars/shukaku');
  roster.splice(after >= 0 ? after + 1 : roster.length, 0, matatabi);

  globalThis.shinobiMissions.push({
    id: '/mission/the-two-tailed-cat',
    name: missionName,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 10 battles with Nii Yugito (S).'],
    rewards: ['Matatabi'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
