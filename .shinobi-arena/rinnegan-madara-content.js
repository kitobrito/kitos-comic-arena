'use strict';

// Edo Tensei Rinnegan Madara (S): Rinnegan paths, and Heaven Concealed, a meteor that lands after up to 10 turns
// (sooner the more skills he uses: The Second Meteor). Unlocked by "The Rinnegan Awakened" (Jinchuuriki rank).
// Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/edo-tensei-rinnegan-madara-(s)';
  const missionName = 'The Rinnegan Awakened';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/rinnegan-madara/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const madara = {
    id,
    name: 'Edo Tensei Rinnegan Madara (S)',
    bio: 'Madara, revived by Edo Tensei with the Rinnegan. He absorbs and turns back enemy techniques with the Six Paths and calls down meteors on the battlefield.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Madara Preta Path',
        'Deals 30 damage to one enemy and makes Madara ignore all enemy skills that use a bloodline or ninjutsu chakra for 1 turn.',
        1, 'madara-preta-path.png', 'Chakra, Instant, Melee.', 'ninjutsu', 'random'),
      skill('Madara Human Path',
        'Deals 10 affliction damage to one enemy. For 1 turn, their non-damage effects are nullified and Madara heals for any damage they deal with their new harmful skills.',
        2, 'madara-human-path.png', 'Mental, Melee, Instant.', 'genjutsu'),
      skill('Heaven Concealed',
        'Marks an enemy for 10 turns. At the end of the 10th turn, the target is dealt 65 piercing damage and is fully stunned for 1 turn. This skill cannot be countered or reflected, and ignores invulnerability.',
        10, 'heaven-concealed.png', 'Physical, Ranged, Instant.', 'taijutsu', 'random'),
      skill('Edo Tensei Rinnegan',
        'Madara removes 1 bloodline, genjutsu or ninjutsu chakra from one enemy. For 2 turns, he gains 35% unpierceable damage reduction.',
        4, 'edo-tensei-rinnegan.png', 'Mental, Ranged, Instant.', 'random'),
      skill('The Second Meteor',
        'Every time Madara uses a new skill while Heaven Concealed is active, its mark and its cooldown both end 1 turn sooner.',
        0, 'the-second-meteor.png', 'Passive, Instant.'),
    ],
  };
  // Listed right after Edo Tensei Susanoo Madara (S).
  const after = roster.findIndex(fighter => fighter.id === '/chars/edo-tensei-susanoo-madara-(s)');
  roster.splice(after >= 0 ? after + 1 : roster.length, 0, madara);

  globalThis.shinobiMissions.push({
    id: '/mission/the-rinnegan-awakened',
    name: missionName,
    category: 'Shippuuden Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 6 battles in a row with Edo Tensei Wood Style Madara (S) or Edo Tensei Susanoo Madara (S).'],
    rewards: ['Edo Tensei Rinnegan Madara (S)'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
