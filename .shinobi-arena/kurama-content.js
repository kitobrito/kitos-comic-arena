'use strict';

// Kurama, the Nine-Tailed Fox. He has only two skills of his own: The Fox Unleashed turns him into The Kyuubi
// Unleashed (four alternate skills), and The Fox Sealed seals him into an ally, whose skill slots 3 and 4 then
// become The Kyuubi sealed skills. Each alternate set carries a `group`, so the Characters & Skills page can fold
// it away. Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/kurama';
  const mission = 'The Nine-Tailed Fox';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/kurama/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (group, name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    ...(group ? { group } : {}),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const unleashed = 'The Kyuubi Unleashed';
  const sealed = 'The Kyuubi sealed';
  const kurama = {
    id, name: 'Kurama',
    bio: 'The Nine-Tailed Fox, the strongest of the tailed beasts. Kurama can take the battlefield himself, or seal himself inside an ally and lend them his chakra for the rest of the battle.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda'), picture('the-fox-unleashed', 'kyuubi-unleashed')],
    skills: [
      // Kurama's own two skills (the only boxes he has in battle until he uses one of them).
      skill(null, 'The Fox Unleashed',
        'Kurama joins the battlefield himself and swaps his skills to The Kyuubi Unleashed alternates. From then on, stun effects on Kurama last 1 less turn and he has 15% unpierceable damage reduction.',
        0, 'the-fox-unleashed', 'Chakra, Instant.', 'random'),
      skill(null, 'The Fox Sealed',
        'The Kyuubi is sealed within one ally permanently. Kurama dies and cannot be revived by other characters. The ally is granted 60 points of destructible defense and 1 extra random chakra every turn, and their skill slots 3 and 4 swap to Three-Tailed Kyuubi and Kurama Chakra Mode Level I.',
        0, 'the-fox-sealed', 'Chakra, Instant.', 'random'),
      // The Kyuubi Unleashed (after The Fox Unleashed).
      skill(unleashed, 'Tailed Beast Bomb Heavy Cannon',
        'Deals 10 piercing damage to one enemy. This skill cannot be countered or reflected.',
        0, 'heavy-cannon', 'Chakra, Instant, Ranged.', 'ninjutsu'),
      skill(unleashed, 'Kyuubi Devastation',
        'Destroys the enemy team\'s destructible defense and deals 15 damage to them. Every turn after, a random enemy has this effect cast on them again. This skill stacks, and it ends if Kurama dies.',
        1, 'kyuubi-devastation', 'Physical, Melee, Action.', 'taijutsu', 'taijutsu'),
      skill(unleashed, 'Mass Chakra Stockpile',
        'For 3 turns, Tailed Beast Bomb Heavy Cannon deals 20 more damage each turn (up to 60 more) and costs 1 more random chakra each turn (up to 3 more). This ends as soon as the Kyuubi uses another skill, Tailed Beast Bomb Heavy Cannon included.',
        0, 'mass-chakra-stockpile', 'Chakra, Control.', 'random'),
      skill(unleashed, 'Kyuubi Nine Tails',
        'This skill makes the Kyuubi invulnerable for 1 turn.',
        4, 'kyuubi-nine-tails', 'Physical, Instant.', 'random'),
      // The Kyuubi sealed (the ally's skill slots 3 and 4 after The Fox Sealed).
      skill(sealed, 'Three-Tailed Kyuubi',
        'Permanently, this character gains 5 points of unpierceable damage reduction, deals 5 more damage with all skills, and takes 5 affliction damage every time they use a new skill. Their skill slots 3 and 4 swap to Massive Chakra Influx and Four-Tailed Kyuubi.',
        0, 'three-tailed-kyuubi', 'Chakra, Instant.'),
      skill(sealed, 'Kurama Chakra Mode Level I',
        'Permanently, this character gains 15% Evasion and heals 5 health every turn. Their skill slots 3 and 4 swap to Kurama Chakra Share and Kurama Chakra Mode Level II.',
        0, 'chakra-mode-1', 'Chakra, Instant.'),
      skill(sealed, 'Massive Chakra Influx',
        'This character takes 10 affliction damage and deals 5 more damage for 2 turns.',
        2, 'massive-chakra-influx', 'Affliction, Instant.', 'random'),
      skill(sealed, 'Four-Tailed Kyuubi',
        'Permanently doubles the bonuses and self-damage from Three-Tailed Kyuubi and Massive Chakra Influx. Swaps to Six-Tailed Kyuubi.',
        0, 'four-tailed-kyuubi', 'Chakra, Instant.', 'bloodline'),
      skill(sealed, 'Six-Tailed Kyuubi',
        'Permanently triples the bonuses and self-damage from Three-Tailed Kyuubi and Massive Chakra Influx. Swaps to Six Tails Chakra Blast.',
        0, 'six-tailed-kyuubi', 'Chakra, Instant.', 'bloodline', 'random'),
      skill(sealed, 'Kurama Chakra Share',
        'Makes one ally ignore enemy drains and removals (their chakra can\'t be removed or stolen and their helpful skills can\'t be removed), gives them 10 points of unpierceable damage reduction, and heals them 10 health per turn for 2 turns.',
        2, 'chakra-share', 'Chakra, Instant.', 'random'),
      skill(sealed, 'Kurama Chakra Mode Level II',
        'Permanently doubles the bonuses from Kurama Chakra Mode Level I and Kurama Chakra Share. Swaps to Kurama Tailed Beast Mode.',
        0, 'chakra-mode-2', 'Chakra, Instant.', 'ninjutsu'),
      skill(sealed, 'Kurama Tailed Beast Mode',
        'Permanently triples the bonuses from Kurama Chakra Mode Level I and Kurama Chakra Share. Swaps to Kurama Tailed Beast Bomb.',
        0, 'tailed-beast-mode', 'Chakra, Instant.', 'ninjutsu', 'random'),
      skill(sealed, 'Six Tails Chakra Blast',
        'Deals 30 affliction damage to one enemy and 15 affliction damage to the other enemies.',
        1, 'six-tails-chakra-blast', 'Affliction, Instant.', 'ninjutsu', 'ninjutsu'),
      skill(sealed, 'Kurama Tailed Beast Bomb',
        'Removes all helpful skills from one enemy and deals 40 damage to them.',
        1, 'kurama-tailed-beast-bomb', 'Chakra, Instant.', 'bloodline', 'bloodline'),
    ],
  };
  // The tailed beasts close the roster in order, so Kurama comes right after Gyuki.
  const after = roster.findIndex(fighter => fighter.id === '/chars/gyuki');
  roster.splice(after < 0 ? roster.length : after + 1, 0, kurama);
  globalThis.shinobiMissions.push({
    id: '/mission/the-nine-tailed-fox', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Kyuubi Naruto, Four Tail Kyuubi Naruto (S) or Shinobi War Naruto (S).'],
    rewards: ['Kurama'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
