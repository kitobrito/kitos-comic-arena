'use strict';

// Fukasaku (S) and Shima (S): the two Sages of Mount Myoboku, reworked from the single "Fukasaku and Shima (S)".
// They are a pair: picking one puts both in the squad (two of the three slots), and the mission "The Sages of
// Mount Myoboku" unlocks both. Their combos (Song of the Frogs, Fighting Tongue, Chakra Replenishment) are in
// combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const oldId = '/chars/fukasaku-and-shima-(s)';
  const fukasakuId = '/chars/fukasaku-(s)';
  const shimaId = '/chars/shima-(s)';
  const missionId = '/mission/the-sages-of-mount-myoboku';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/fukasaku-and-shima/' + file + '.jpg') - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });
  const song = () => skill('Song of the Frogs',
    'Deals 25 affliction damage to one enemy and removes 1 random chakra from them each turn for 2 turns.',
    0, 'song-of-the-frogs', 'Affliction, Ranged, Instant.');
  const unlock = 'Mission: The Sages of Mount Myoboku';

  const fukasaku = {
    id: fukasakuId, name: 'Fukasaku (S)', pair: shimaId, unlock,
    bio: 'The elder Sage of Mount Myoboku. Fukasaku fights side by side with his wife Shima: picking him puts both Sages in your squad.',
    images: [picture('fukasaku-portrait', 'pageborda')],
    skills: [
      skill('Fighting Tongue Slash', 'Deals 20 damage to one enemy. If they are marked by Fighting Tongue Bind, this deals 5 more damage, becomes piercing, and removes all helpful skills from them.',
        0, 'fighting-tongue-slash', 'Chakra, Ranged, Instant.', 'ninjutsu'),
      skill('Frog Song', 'Deals 10 affliction damage to one enemy each turn for 2 turns. If Shima uses Frog Chant on the target this same turn, this becomes Song of the Frogs.',
        2, 'frog-song', 'Affliction, Ranged, Control.', 'bloodline'),
      skill('Fukasaku Toad Confrontation Chant', 'Fukasaku targets the enemy team for 2 turns. If this skill is not cancelled, every targetable enemy has their helpful skills stunned and becomes unable to reduce damage or become invulnerable for 2 turns.',
        4, 'toad-confrontation-chant', 'Mental, Ranged, Control.', 'bloodline', 'random'),
      skill('Sage Chakra Replenishment', 'Heals Fukasaku for 10 health. If Shima uses her version of this skill on the same turn, both of them are healed for 20 instead and they gain 1 random chakra (only 1 shared chakra is generated).',
        1, 'sage-chakra-replenishment', 'Chakra, Instant.'),
      song(),
    ],
  };
  const shima = {
    id: shimaId, name: 'Shima (S)', pair: fukasakuId, unlock,
    bio: 'The Sage of Mount Myoboku and Fukasaku’s wife. Shima fights side by side with her husband: picking her puts both Sages in your squad.',
    images: [picture('shima-portrait', 'pageborda')],
    skills: [
      skill('Fighting Tongue Bind', 'Deals 20 piercing damage to one enemy and marks them for 1 turn. For 1 turn, their cooldowns will be paralyzed and increased by 2. This skill ignores invulnerability.',
        0, 'fighting-tongue-bind', 'Physical, Ranged, Instant.', 'taijutsu'),
      skill('Frog Chant', 'Deals 10 affliction damage to one enemy each turn for 2 turns. If Fukasaku uses Frog Song on the target this same turn, this becomes Song of the Frogs.',
        2, 'frog-chant', 'Affliction, Ranged, Control.', 'genjutsu'),
      skill('Shima Toad Confrontation Chant', 'Shima targets the enemy team for 2 turns. If this skill is not cancelled, every targetable enemy has their harmful skills stunned for 2 turns.',
        4, 'toad-confrontation-chant', 'Mental, Ranged, Control.', 'genjutsu', 'random'),
      skill('Toad Chakra Replenishment', 'Heals Shima for 10 health. If Fukasaku uses his version of this skill on the same turn, both of them are healed for 20 instead and they gain 1 random chakra (only 1 shared chakra is generated).',
        1, 'toad-chakra-replenishment', 'Chakra, Instant.'),
      song(),
    ],
  };

  // The two Sages take the old combined character's place in the roster.
  const old = roster.findIndex(fighter => fighter.id === oldId);
  if (old >= 0) roster.splice(old, 1, fukasaku, shima);
  else roster.push(fukasaku, shima);

  const mission = globalThis.shinobiMissions.find(entry => entry.id === missionId);
  if (mission) {
    mission.unlocks = [fukasakuId, shimaId];
    mission.rewards = ['Fukasaku (S)', 'Shima (S)'];
  }
})();
