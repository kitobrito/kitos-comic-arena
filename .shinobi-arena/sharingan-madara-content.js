'use strict';

// Edo Tensei Sharingan Madara (S): the first of the Edo Tensei Madaras. One Shinobi Army fights the whole enemy
// team for the rest of the match and grows stronger as his allies fall; Battlefield Assassinate finishes enemies off.
// Unlocked by "The Ghost of the Uchiha" (Sannin rank). Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/edo-tensei-sharingan-madara-(s)';
  const missionName = 'The Ghost of the Uchiha';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/sharingan-madara/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const madara = {
    id,
    name: 'Edo Tensei Sharingan Madara (S)',
    bio: 'Reanimated by Kabuto for the Fourth Shinobi World War, Madara faces the Shinobi Alliance alone with his Sharingan, his staff and his fire jutsu, and grows deadlier as his comrades fall.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('One Shinobi Army',
        'For the rest of the match, Madara gains 5 unpierceable damage reduction and a 10% chance to dodge enemy skills, and deals 10 damage to all enemies every turn. Each time one of his allies dies, the reduction and damage go up by 5 for good (twice at most). This skill is replaced by Battlefield Assassinate.',
        0, 'one-shinobi-army.jpg', 'Physical, Action, Melee.', 'random', 'random', 'random'),
      skill('Spinning Staff Smash',
        'For 2 turns, Madara gains a 30% chance to dodge enemy skills, ignores stuns, and One Shinobi Army deals piercing damage. At the end of the 2nd turn, all enemies take 15 piercing damage.',
        3, 'spinning-staff-smash.jpg', 'Physical, Control, Instant.', 'taijutsu'),
      skill('Majestic Destroyer Flame',
        'Deals 15 affliction damage to all enemies. For each dead ally, this deals 10 more damage and costs 1 more random chakra.',
        2, 'majestic-destroyer-flame.jpg', 'Affliction, Ranged, Instant.', 'ninjutsu'),
      skill('Battlefield Genjutsu',
        'One enemy cannot target Madara until they use 2 new skills on his allies, or both his allies die. Cannot target an enemy already affected.',
        2, 'battlefield-genjutsu.jpg', 'Mental, Ranged, Instant.', 'random'),
      skill('Battlefield Assassinate',
        'Deals 25 damage to one enemy and executes them if their health falls to 10 or below. For each dead ally, this deals 5 more damage and executes at 10 more health.',
        1, 'battlefield-assassinate.jpg', 'Physical, Melee, Instant.', 'random', 'random'),
    ],
  };
  // The first of the Edo Tensei Madaras: listed right before Edo Tensei Wood Style Madara (S).
  const before = roster.findIndex(fighter => fighter.id === '/chars/et-mokuton-madara-(s)');
  roster.splice(before >= 0 ? before : roster.length, 0, madara);

  globalThis.shinobiMissions.push({
    id: '/mission/the-ghost-of-the-uchiha',
    name: missionName,
    category: 'Shippuuden Missions',
    requirements: ['Rank: At least Sannin'],
    objectives: ['Win 10 battles with Uchiha Madara or Sennin Kabuto (S).'],
    rewards: ['Edo Tensei Sharingan Madara (S)'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
