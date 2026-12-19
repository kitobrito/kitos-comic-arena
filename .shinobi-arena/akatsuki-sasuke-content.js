'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/akatsuki-sasuke';
  const mission = 'The Hunt for the Eight-Tails';
  const chakra = { bloodline: 24, ninjutsu: 5, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/akatsuki-sasuke/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, cost) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: cost ? '' : 'None',
    images: [picture(file + '.jpg', 'skill'), ...(cost ? [{ asset: chakra[cost], kind: 'page-energy', alt: cost, title: cost }] : [])],
  });
  const sasuke = {
    id, name: 'Sasuke Uchiha (Akatsuki)',
    bio: 'Sasuke leads Taka into a hunt for the Eight-Tails. He relies on his Mangekyou Sharingan to control Amaterasu and turns enemy attacks against their users with Chidori.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Wild Amaterasu', 'Deals 10 affliction damage to a random enemy. Each use permanently adds 10 affliction damage to future uses. This stacks.',
        0, 'wild-amaterasu', 'Affliction, Instant, Ranged.', 'bloodline'),
      skill('Mangekyou Genjutsu', 'Fully stuns one enemy and paralyzes their cooldowns for 1 turn. They take 5 more damage from affliction for 2 turns.',
        2, 'mangekyou-genjutsu', 'Mental, Ranged, Instant.', 'random'),
      skill('Amaterasu Mastery', 'Sasuke gains 25 permanent Shield. For 2 turns, he chooses the target of Wild Amaterasu and also casts Amaterasu Burnout on that target.',
        3, 'amaterasu-mastery', 'Mental, Instant.', 'random'),
      skill('Channeled Chidori', 'For 1 turn, Sasuke counters enemy skills used against him. Each counter deals 15 piercing damage to the attacker and reduces his active cooldowns by 1 turn. This skill is invisible.',
        3, 'channeled-chidori', 'Chakra, Instant.', 'ninjutsu'),
      skill('Amaterasu Burnout', 'Deals 5 affliction damage per turn and reduces healing received by 75% for 2 turns.',
        0, 'amaterasu-burnout', 'Affliction, Instant.'),
    ],
  };
  const previousForm = roster.findIndex(fighter => fighter.id === '/chars/mangekyou-sasuke-(s)');
  roster.splice(previousForm < 0 ? roster.length : previousForm + 1, 0, sasuke);
  globalThis.shinobiMissions.push({
    id: '/mission/the-hunt-for-the-eight-tails', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Akatsuki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Hebi Sasuke (S).'],
    rewards: [sasuke.name], unlocks: [id], image: picture('mission.png', 'mission'),
  });
})();
