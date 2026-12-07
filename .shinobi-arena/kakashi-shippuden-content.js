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

  kakashi.images = kakashi.images.map(ref => ref.kind === 'pageborda' ? picture('portrait', 'pageborda') : ref);
  kakashi.skills = [
    skill('Lightning Beast Fang', 'Deals 30 piercing damage to one enemy and stuns their harmful skills for 1 turn. On its next use, it costs 1 less random chakra, deals 10 less damage, and stuns helpful skills instead, then returns to its original effect. Against an enemy marked by Lightning Release: Shadow Clone, either version deals 10 more damage, fully stuns them for 1 turn, and consumes the mark.',
      0, 'lightning-beast-fang', 'Chakra, Ranged, Instant.', 'ninjutsu', 'random'),
    skill('Lightning Release: Shadow Clone', 'For 1 turn, counters the next harmful enemy skill used on Kakashi. A successful counter deals 25 piercing damage to the attacker and marks them permanently. Lightning Beast Fang consumes the mark to deal 10 more damage and fully stun them for 1 turn. This skill is invisible.',
      2, 'lightning-shadow-clone', 'Chakra, Instant.', 'ninjutsu'),
    skill('Kakashi Mangekyou Sharingan', 'Activates Kakashi’s Mangekyou Sharingan until he uses this skill again. While active, he takes 3 affliction damage each turn, gains 10% unpierceable damage reduction, and replaces Lightning Beast Fang and Lightning Release: Shadow Clone with Space-Time Amputation and Space-Time Defense. Canceling does not reset the extra self-damage from Space-Time Amputation.',
      0, 'mangekyou-sharingan', 'Affliction, Instant.'),
    skill('Earth Release Mud Wall', 'Kakashi becomes invulnerable for 1 turn.',
      4, 'earth-mud-wall', 'Physical, Instant.', 'random'),
    skill('Space-Time Amputation', 'Deals 35 piercing damage to one enemy. On their next turn, their new harmful skills are delayed by 1 turn. This skill cannot be reflected. Each use increases the damage Kakashi takes from Kakashi Mangekyou Sharingan by 2.',
      0, 'space-time-amputation', 'Chakra, Ranged, Instant.', 'bloodline', 'random'),
    skill('Space-Time Defense', 'Targets one enemy for 1 turn. Their harmful skills deal 100% less damage during this time. This skill is invisible.',
      2, 'space-time-defense', 'Chakra, Ranged, Instant.', 'bloodline'),
  ];
})();
