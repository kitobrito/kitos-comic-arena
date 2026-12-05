'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/chiriku-(s)';
  const mission = 'Guardian of the Fire Temple';
  const chakra = { taijutsu: 11, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/chiriku/' + file + '.jpg') - 1, kind, alt: '', title: '',
  });
  function skill(name, description, cooldown, file, classes, ...costs) {
    return { name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
      images: [picture(file, 'skill'), ...costs.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }

  const asuma = roster.findIndex(fighter => fighter.id === '/chars/sarutobi-asuma-(s)');
  roster.splice(asuma < 0 ? roster.length : asuma + 1, 0, {
    id,
    name: 'Chiriku (S)',
    bio: 'A monk of the Fire Temple and a former member of the Twelve Guardian Ninja, Chiriku shifts between a guardian’s calm and the fury of his Thousand-Armed Murder technique.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait-v2', 'pageborda')],
    skills: [
      skill('Raging Fist', 'Deals 30 damage to an enemy. If Chiriku was outside Face of Rage, he secretly marks that enemy for 1 turn. The first new harmful enemy skill used on Chiriku in that time is reflected onto the marked enemy. Enters Face of Rage unless Thousand-Armed Murder is active.',
        0, 'raging-fist', 'Mental, Ranged, Instant.', 'taijutsu', 'random'),
      skill('Peaceful Palm', 'Gives Chiriku or one ally 15 destructible defense for 1 turn. Each enemy that uses a new skill on the protected ally takes 15 damage. The target is invisible. Enters Face of Tranquility. In Face of Tranquility, it can instead deal 15 damage to an enemy and grant Chiriku 15 destructible defense for 1 turn. During Thousand-Armed Murder, it protects every ally and deals 15 damage to every enemy.',
        0, 'peaceful-palm', 'Mental, Ranged, Instant.', 'genjutsu'),
      skill('Thousand-Armed Murder', 'Enters Face of Tranquility for Chiriku’s next 3 turns. During that window, Raging Fist hits all enemies and reflects to a marked attacker when possible. Peaceful Palm gives each ally, including Chiriku, 15 destructible defense for 1 turn and deals 15 damage to all enemies.',
        6, 'thousand-armed-murder', 'Mental, Instant.', 'taijutsu', 'genjutsu'),
      skill('Monk Reflexes', 'Chiriku becomes invulnerable for 1 turn.',
        4, 'monk-reflexes', 'Physical, Instant.', 'random'),
      skill('Face of Rage', 'Passive stance. Chiriku ignores stuns. Casting Raging Fist while already in this stance does not set up a new reflection. Face of Rage ends when he enters Face of Tranquility.',
        0, 'face-of-rage', 'Passive, Instant.'),
      skill('Face of Tranquility', 'Passive stance. Chiriku heals 5 health at the start of his own turns. Peaceful Palm can target an enemy. Face of Tranquility ends when he enters Face of Rage.',
        0, 'face-of-tranquility', 'Passive, Instant.'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/guardian-of-the-fire-temple',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least ANBU'],
    rankGated: true,
    objectives: ['Win 8 battles with Sarutobi Asuma or Sarutobi Asuma (S).'],
    rewards: ['Chiriku (S)'],
    unlocks: [id],
    image: picture('mission', 'mission'),
  });
})();
