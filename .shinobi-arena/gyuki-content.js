'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/gyuki';
  const mission = 'The Eight-Tailed Ox';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/gyuki/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length || !name.endsWith(' Unleashed') ? '' : 'None',
    ...(name.startsWith('The Gyuki ') ? {} : { group: 'The Gyuki Unleashed' }),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const gyuki = {
    id, name: 'Gyuki',
    bio: 'The Eight-Tailed Beast is a giant ox with eight octopus tentacles, sealed inside Killer Bee, who fights side by side with him.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait-2', 'pageborda')],
    skills: [
      // Gyuki's own two skills (the only boxes in battle until one of them is used).
      skill('The Gyuki Unleashed',
        'Gyuki joins the battlefield and swaps to Gyuki\'s own skills. From then on, stun effects on Gyuki last 1 less turn and Gyuki has 10 points of unpierceable damage reduction.',
        0, 'the-gyuki-unleashed', 'Chakra, Instant.'),
      skill('The Gyuki Sealed',
        'Gyuki is sealed within one ally permanently. Gyuki dies and cannot be revived by other characters. The ally is granted 55 points of destructible defense and 1 extra random chakra every turn, and gains 5 points of destructible defense every turn.',
        0, 'the-gyuki-sealed', 'Chakra, Instant.', 'random'),
      // Gyuki's alternates, The Gyuki Unleashed (after The Gyuki Unleashed is used).
      skill('Black Chakra Mass',
        'For 1 turn, Gyuki Tailed Beast Bomb will have no cost or cooldown.',
        2, 'black-chakra-mass', 'Chakra, Control.', 'random'),
      skill('Tailed Beast Lariat',
        'May only target a silenced enemy. Deals 35 damage to them and executes them if their health falls to 10HP or below.',
        0, 'tailed-beast-lariat', 'Physical, Instant.', 'taijutsu', 'random'),
      skill('Gyuki Tailed Beast Bomb',
        'Deals 35 affliction damage to one enemy and silences their harmful skills for 2 turns. This skill cannot be reflected.',
        1, 'tailed-beast-bomb', 'Affliction, Instant, Ranged.', 'bloodline', 'ninjutsu'),
      skill('Gyuki Eight Tails',
        'Gyuki gains 10 unpierceable damage reduction and heals 10HP per turn for 3 turns. Tailed Beast Lariat may be used on non-silenced enemies during this time.',
        4, 'eight-tails', 'Physical, Instant.', 'random'),
    ],
  };
  // The tailed beasts close the roster in order, so Gyuki comes right after Chomei.
  const after = roster.findIndex(fighter => fighter.id === '/chars/chomei');
  roster.splice(after < 0 ? roster.length : after + 1, 0, gyuki);
  globalThis.shinobiMissions.push({
    id: '/mission/the-eight-tailed-ox', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Killer Bee (S), Hachibi Bee (S) or Shinobi War Bee (S).'],
    rewards: ['Gyuki'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
