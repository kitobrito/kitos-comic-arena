'use strict';

// Eight-Headed Serpent (S): it sacrifices itself into an ally and comes back in that ally's place when they would
// die. Its fifth and sixth skills replace its first and fourth (Giant Serpent Regeneration once it has come back;
// Resurrected Kusanagi while Orochimaru (S) is alive on its team). Unlocked by "The Eight-Headed Serpent".
// Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/eight-headed-serpent-(s)';
  const missionName = 'The Eight-Headed Serpent';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/eight-headed-serpent/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const serpent = {
    id,
    name: 'Eight-Headed Serpent (S)',
    bio: 'Orochimaru’s eight-headed serpent form. It hides inside an ally and bursts out when they fall, and can bring Orochimaru himself back from the dead.',
    unlock: 'Mission: ' + missionName,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Eight-Headed Serpent Unleashed',
        'The Serpent sacrifices itself into one ally; your team gains 1 extra random chakra each turn. When that ally would die, the bonus ends and they become the Serpent, with the health it had then. Until then this is its only skill; it can’t be revived otherwise. Invisible; can’t be removed. Then becomes Giant Serpent Regeneration.',
        0, 'eight-headed-serpent-unleashed.png', 'Chakra, Instant.'),
      skill('Serpent Strangle',
        'Stuns one enemy’s non-mental skills for 2 turns. At the end of the 2nd turn, the Serpent steals 1 random chakra from them. This ends early if the Serpent is stunned or defeated.',
        3, 'serpent-strangle.png', 'Physical, Control, Ranged.', 'taijutsu', 'genjutsu'),
      skill('Giant Serpent Strike',
        'Destroys one enemy’s destructible defense and deals 20 damage to them, plus 5 affliction damage each turn for 3 turns. At the end of the 3rd turn, they lose 1 random chakra.',
        3, 'giant-serpent-strike.png', 'Physical, Instant, Ranged.', 'genjutsu', 'genjutsu'),
      skill('Orochimaru’s Resurrection',
        'Revives one dead ally with 30 health as Orochimaru (S), with his skills. He is invulnerable for 1 turn. Can’t be used while Orochimaru (S) is alive on your team; while he is, this skill becomes Resurrected Kusanagi.',
        0, 'orochimarus-resurrection.png', 'Chakra, Instant.', 'bloodline', 'genjutsu'),
      skill('Giant Serpent Regeneration',
        'The Serpent heals 15 health each turn for 3 turns. Any healing above 100 health becomes permanent destructible defense instead. At the end of the 3rd turn, the Serpent gains 1 random chakra.',
        5, 'giant-serpent-regeneration.png', 'Physical, Ongoing.', 'ninjutsu', 'genjutsu'),
      skill('Resurrected Kusanagi',
        'Destroys one enemy’s destructible defense, removes 1 random chakra from them and deals 40 damage to them.',
        1, 'resurrected-kusanagi.png', 'Physical, Melee, Instant.', 'taijutsu', 'bloodline'),
    ],
  };
  // Listed right after White Snake Orochimaru (S).
  const after = roster.findIndex(fighter => fighter.id === '/chars/white-snake-orochimaru-(s)');
  roster.splice(after >= 0 ? after + 1 : roster.length, 0, serpent);

  // The face Orochimaru (S) shows when this Serpent brings him back.
  const orochimaru = roster.find(fighter => fighter.id === '/chars/orochimaru-(s)');
  orochimaru?.images.push(picture('resurrected-orochimaru-portrait.png', 'serpent-resurrection'));

  globalThis.shinobiMissions.push({
    id: '/mission/the-eight-headed-serpent',
    name: missionName,
    category: 'Shippuuden Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 8 battles with Orochimaru (S) or White Snake Orochimaru (S).'],
    rewards: ['Eight-Headed Serpent (S)'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
