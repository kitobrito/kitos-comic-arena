'use strict';

// Gedo Mazo (December 19): the Demonic Statue of the Outer Path, built from kito's kit sheet. He sleeps behind
// Titan Statue (Dormant) while his allies live, sealing them with Phantom Dragons Nine Consuming Seal for stacks,
// and awakens once they are dead: Titan Statue (Awakened) turns the stacks into chakra and destructible defense,
// and Phantom Dragons becomes Demonic Statue Chains. The battle side is in combat-kits.js ('gedo-mazo').
// Unlocked by the Akatsuki mission "The Demonic Statue of the Outer Path".
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/gedo-mazo';
  const mission = 'The Demonic Statue of the Outer Path';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/gedo-mazo/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const stacks = 'Phantom Dragons Nine Consuming Seal';
  const gedoMazo = {
    id, name: 'Gedo Mazo',
    bio: 'The Demonic Statue of the Outer Path, the empty husk of the Ten-Tails. It sleeps while its allies fight, ' +
      'sealing their strength away, and awakens once they have fallen.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda')],
    skills: [
      skill(stacks,
        'One ally is dealt 15 affliction damage and has their skills stunned for 1 turn. Gedo Mazo gains 1 stack, or 3 stacks if the ally dies. Swaps to Demonic Statue Chains when Gedo Mazo awakens.',
        0, 'phantom-dragons-nine-consuming-seal', 'Affliction, Instant.', 'random'),
      skill('Shockwave Cataclysm',
        `All enemies are fully stunned for 0 turns. This skill lasts 1 additional turn for every stack of ${stacks} it has.`,
        'Duration +2 turns', 'shockwave-cataclysm', 'Physical, Ranged, Instant.', 'random', 'random', 'random'),
      skill('Lightning Apocalypse',
        `Deals 5 piercing damage to the enemy team. This deals 10 additional damage for every stack of ${stacks} it has. This skill ignores invulnerability and cannot be countered or reflected.`,
        2, 'lightning-apocalypse', 'Chakra, Instant, Ranged.', 'ninjutsu', 'ninjutsu', 'random'),
      skill('Titan Statue (Dormant)',
        `Gedo Mazo ignores all skills and effects while its allies are alive, and cannot use any skill except for ${stacks}. When its allies are dead, Gedo Mazo awakens and this swaps to Titan Statue (Awakened).`,
        0, 'titan-statue-dormant', 'Passive, Instant.'),
      skill('Titan Statue (Awakened)',
        `When this skill activates, Gedo Mazo gains 1 random chakra and 5 points of destructible defense for every stack of ${stacks} it has.`,
        0, 'titan-statue-awakened', 'Passive, Instant.'),
      skill('Demonic Statue Chains',
        'Deals 20 affliction damage and steals 1 random chakra from one enemy every turn for 2 turns. If the target dies, they have 3 random chakra stolen that turn instead. Cannot be used on an already affected enemy.',
        0, 'demonic-statue-chains', 'Affliction, Control, Ranged.', 'bloodline', 'genjutsu', 'random'),
    ],
  };
  // The tailed beasts close the roster, so Gedo Mazo goes right before them (before Shukaku).
  const beasts = roster.findIndex(fighter => fighter.id === '/chars/shukaku');
  roster.splice(beasts < 0 ? roster.length : beasts, 0, gedoMazo);
  // Win 6 in a row with Obito (Uchiha Obito (S) or Shinobi War Tobi (S)) and any Edo Tensei Madara on the same team.
  // `together` lists the groups that must each have a character in the starting team (missions.js).
  const obitos = ['/chars/uchiha-obito-(s)', '/chars/shinobi-war-tobi-(s)'];
  const madaras = ['/chars/et-mokuton-madara-(s)', '/chars/edo-tensei-susanoo-madara-(s)',
    '/chars/edo-tensei-rinnegan-madara-(s)', '/chars/edo-tensei-sharingan-madara-(s)'];
  globalThis.shinobiMissions.push({
    id: '/mission/the-demonic-statue-of-the-outer-path', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Akatsuki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Uchiha Obito (S) or Shinobi War Tobi (S) and any Madara Uchiha (Reanimated) on the same team.'],
    together: [obitos, madaras],
    rewards: ['Gedo Mazo'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
