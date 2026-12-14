'use strict';

// Rehabilitated Obito (S): Obito redeemed, unlocked by the Jinchuuriki-rank mission "Obito's Redemption", which comes
// after Uchiha Obito (S)'s mission (its objective is played with Uchiha Obito (S)).
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/rehabilitated-obito-(s)';
  const mission = 'Obito’s Redemption';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/rehabilitated-obito/' + file) - 1, kind, alt: '', title: '' });
  function skill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  roster.push({
    id,
    name: 'Rehabilitated Obito (S)',
    bio: 'After a lifetime of mistakes and tragedy, Obito finally casts aside the darkness that consumed him. Wielding the Mangekyō Sharingan not for conquest but for redemption, he bends space with Kamui to shield allies and tear down enemies. Though his power is unmatched, every use of his eyes erodes his body, forcing him to balance salvation and self-destruction.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Left-Eye Kamui', 'Deals 20 piercing damage to one enemy, ignoring invulnerability. If that enemy already has an active Space-Time Rift, it advances by 1 turn. Otherwise, their last used skill is replaced by Space-Time Rift.',
        0, 'left-eye-kamui.png', 'Chakra, Instant, Ranged.', 'bloodline'),
      skill('Right-Eye Kamui', 'For 1 turn, the first new harmful skill an enemy uses on Obito or one ally is countered. If that enemy has no active Space-Time Rift, the countered skill is replaced by Space-Time Rift. This skill is invisible.',
        2, 'right-eye-kamui.png', 'Chakra, Instant.', 'genjutsu'),
      skill('Abandoned and Forgotten', 'Can only be used on a character who has lost a skill to Space-Time Rift for good. Banishes that character for 2 turns, treating them as if they were dead. Ignores invulnerability, and cannot be countered or reflected.',
        6, 'abandoned-and-forgotten.png', 'Chakra, Instant, Ranged.', 'bloodline', 'genjutsu'),
      skill('Kamui Save', 'For 1 turn, Obito or one ally nullifies the next new harmful enemy skill used on them. Obito takes 5 affliction damage. Each use in a row costs 1 more random chakra (stacks).',
        0, 'kamui-save.png', 'Chakra, Instant, Affliction.', 'random'),
      skill('Passive: Mangekyo Overexertion', 'Obito takes 5 affliction damage each time he uses Left-Eye Kamui. After Left-Eye Kamui has been used once, it costs 1 more random chakra, deals 10 more damage, and Obito takes 5 more affliction damage when he uses it (does not stack).',
        null, 'mangekyo-overexertion.png', 'Mental, Instant, Affliction.'),
      skill('Space-Time Rift', 'Replaces one of an enemy’s skills. Using it removes the Rift and gives the skill back. Each turn it is left unused, it costs 1 more random chakra; after 3 unused turns, the skill is lost for good and the Rift can no longer be used. Each enemy can have only one active Rift at a time and always keeps at least one of their original skill slots.',
        null, 'space-time-rift.png', 'Chakra, Instant.'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/obitos-redemption',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki', 'Missions Completed: The Man Behind the Mask.'],
    objectives: ['Win 6 battles in a row with Uchiha Obito (S).'],
    rewards: ['Rehabilitated Obito (S)'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
