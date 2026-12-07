'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const kakashi = roster.find(fighter => fighter.id === '/chars/hatake-kakashi-(s)');
  const chakra = { bloodline: 24, ninjutsu: 5, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/kakashi-shippuden/' + file + '.jpg') - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/from-teacher-to-partner');
  mission.progressKey = '/mission/from-teacher-to-partner-rework';

  kakashi.images = kakashi.images.map(ref => ref.kind === 'pageborda' ? picture('portrait', 'pageborda') : ref);
  kakashi.skills = [
    skill('Lightning Beast Fang', 'Deals 30 piercing damage and stuns one enemy’s harmful skills for 1 turn. Every other use costs 1 less random chakra, deals 10 less damage, and stuns helpful skills instead. Consumes a Shadow Clone mark for 10 extra damage and a full 1-turn stun.',
      0, 'lightning-beast-fang', 'Chakra, Ranged, Instant.', 'ninjutsu', 'random'),
    skill('Lightning Release: Shadow Clone', 'For 1 turn, counters the first harmful skill used on the chosen ally (including Kakashi) or by the chosen enemy. Deals 25 piercing damage to the attacker and marks them for Lightning Beast Fang permanently. Invisible.',
      2, 'lightning-shadow-clone', 'Chakra, Instant.', 'ninjutsu'),
    skill('Kakashi Mangekyou Sharingan', 'Toggles Mangekyou Sharingan. While active, Kakashi takes 3 affliction damage each turn, gains 10% unpierceable damage reduction, and swaps his first two skills for his Space-Time skills. Turning it off preserves Amputation’s extra self-damage.',
      0, 'mangekyou-sharingan', 'Affliction, Instant.'),
    skill('Earth Release Mud Wall', 'Kakashi becomes invulnerable for 1 turn.',
      4, 'earth-mud-wall', 'Physical, Instant.', 'random'),
    skill('Space-Time Amputation', 'Deals 35 piercing damage to one enemy and delays new harmful skills they use next turn by 1 turn. Cannot be reflected. Each use adds 2 to Sharingan’s self-damage.',
      0, 'space-time-amputation', 'Chakra, Ranged, Instant.', 'bloodline', 'random'),
    skill('Space-Time Defense', 'For 1 turn, one enemy’s harmful skills deal 100% less damage. Invisible.',
      2, 'space-time-defense', 'Chakra, Ranged, Instant.', 'bloodline'),
  ];
})();
