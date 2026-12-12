'use strict';

// Matatabi: the Two-Tailed Beast. Matatabi Fire, Matatabi Claw and Matatabi Tailed Beast Bomb need Matatabi Two Tails
// first; Fire and Claw grow stronger with every use (by 15 instead of 5 on an enemy marked by the bomb). Unlocked by
// "The Two-Tailed Cat" (Jinchuuriki rank). Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/matatabi';
  const missionName = 'The Two-Tailed Cat';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/matatabi/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  const matatabi = {
    id,
    name: 'Matatabi',
    bio: 'The Two-Tailed Beast, a giant cat made of blue flames. Once her two tails are free, she scorches and claws her enemies, and every blow burns hotter than the last.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('Matatabi Fire',
        'Deals 25 affliction damage to one enemy and lowers the damage they deal by 10 for 1 turn. Each use permanently adds 5 damage to this skill. Requires Matatabi Two Tails.',
        1, 'matatabi-fire.jpg', 'Affliction, Instant, Ranged.', 'ninjutsu', 'random'),
      skill('Matatabi Claw',
        'Deals 15 piercing damage to one enemy and 5 to the others. Each use permanently adds 5 damage to this skill (once per turn). Requires Matatabi Two Tails.',
        1, 'matatabi-claw.jpg', 'Physical, Instant, Ranged.', 'bloodline'),
      skill('Matatabi Tailed Beast Bomb',
        'Deals 40 damage to one enemy and marks them for 4 turns. Matatabi Fire and Matatabi Claw used on a marked enemy add 15 damage instead of 5. Requires Matatabi Two Tails.',
        2, 'tailed-beast-bomb.jpg', 'Chakra, Instant, Ranged.', 'bloodline', 'ninjutsu'),
      skill('Matatabi Two Tails',
        'Matatabi permanently gains 15 unpierceable damage reduction and can use her other skills. Using it again gives 1 ninjutsu or bloodline chakra instead.',
        4, 'two-tails.jpg', 'Chakra, Instant.'),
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
