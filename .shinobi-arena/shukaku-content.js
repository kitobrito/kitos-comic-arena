'use strict';

// Shukaku: the One-Tailed Beast. Like Kurama, he starts with only two skills: The Shukaku Sealed seals him into an
// ally, and The Shukaku Unleashed brings him onto the battlefield with his alternates (Sand Buckshot, Drilling Air
// Bullet, Shukaku Tailed Beast Bomb, which swaps to Grand Sand Mausoleum Seal for 2 turns, and Shukaku Tail Defense).
// The alternates carry a `group`, so the Characters & Skills page can fold them away. Unlocked by "The One-Tailed
// Beast" (Jinchuuriki rank). Battle rules are in combat-kits.js; the banish win rule is in combat.js (checkWinner).
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/shukaku';
  const missionName = 'The One-Tailed Beast';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/shukaku/' + file) - 1, kind, alt: '', title: '' });
  const unleashed = 'The Shukaku Unleashed';
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    ...(name.startsWith('The Shukaku ') ? {} : { group: unleashed }),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });

  const shukaku = {
    id,
    name: 'Shukaku',
    bio: 'The One-Tailed Beast, a giant tanuki made of sand. It blasts enemies with sand and wind that throw off their jutsu, shields itself with a tail of sand that crumbles under attack, and can seal a foe away in a tomb of sand.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      // Shukaku's own two skills (the only boxes he has in battle until he uses one of them).
      skill('The Shukaku Sealed',
        'The Shukaku is sealed within one ally permanently. Shukaku dies and cannot be revived by other characters. The ally is granted 80 points of destructible defense and 1 extra random chakra every turn, and 5 destructible defense every turn for the rest of the game.',
        0, 'the-shukaku-sealed.jpg', 'Chakra, Instant.', 'random'),
      skill('The Shukaku Unleashed',
        'Shukaku joins the battlefield himself and swaps his skills to his alternates. From then on, stun effects on Shukaku last 1 less turn and he gains 5 points of destructible defense every time he uses a new skill.',
        0, 'the-shukaku-unleashed.jpg', 'Chakra, Instant.', 'random'),
      // His alternates, The Shukaku Unleashed (after he uses The Shukaku Unleashed).
      skill('Sand Buckshot',
        'Deals 15 piercing damage to one enemy and 5 piercing damage to the others. Delays the target\'s new harmful skills by 1 turn.',
        0, 'sand-buckshot.jpg', 'Physical, Ranged, Instant.', 'bloodline'),
      skill('Drilling Air Bullet',
        'Deals 35 piercing damage to one enemy and cancels any delayed skills of theirs.',
        1, 'drilling-air-bullet.jpg', 'Physical, Ranged, Instant.', 'genjutsu', 'random'),
      skill('Shukaku Tailed Beast Bomb',
        'Deals 20 damage to all enemies and delays their new harmful skills by 2 turns. Becomes Grand Sand Mausoleum Seal for 2 turns.',
        2, 'tailed-beast-bomb.jpg', 'Chakra, Ranged, Instant.', 'bloodline', 'ninjutsu'),
      skill('Shukaku Tail Defense',
        'Shukaku permanently gains 35 damage reduction. Each new non-affliction harmful skill used on him lowers it by 5, and at 0 this ends. Using it again refreshes it to 35. Every 3 turns, a random enemy takes damage equal to the reduction left.',
        4, 'tail-defense.jpg', 'Physical, Instant, Melee.', 'random', 'random'),
      skill('Grand Sand Mausoleum Seal',
        'Banishes one enemy for 2 turns, counting them as dead. Cannot be countered or reflected.',
        5, 'grand-sand-mausoleum-seal.jpg', 'Physical, Instant, Ranged.', 'bloodline', 'genjutsu', 'random'),
    ],
  };
  // The tailed beasts close the roster, in tailed-beast order, starting with Shukaku.
  roster.push(shukaku);

  globalThis.shinobiMissions.push({
    id: '/mission/the-one-tailed-beast',
    name: missionName,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 10 battles with Shukaku Gaara or Gaara of the Desert.'],
    rewards: ['Shukaku'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
