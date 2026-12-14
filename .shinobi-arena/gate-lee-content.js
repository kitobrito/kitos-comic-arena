'use strict';

// 5th Gate Rock Lee: catalog entry and unlock mission. His battle kit is in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { taijutsu: 11, random: 3 };
  function picture(file, kind) {
    return { asset: art.push('art/gate-lee/' + file) - 1, kind, alt: '', title: '' };
  }
  function skill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: String(cooldown), classes, chakra: '',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  const id = '/chars/5th-gate-rock-lee';
  const mission = 'The Hidden Lotus';
  // Sits in the roster right before Drunken Lee.
  const before = roster.findIndex(fighter => fighter.id === '/chars/drunken-lee');
  roster.splice(before < 0 ? roster.length : before, 0, {
    id,
    name: '5th Gate Rock Lee',
    bio: 'With the first five gates forced open, Lee moves faster than the eye can follow, launching his opponent skyward and binding them for the Hidden Lotus, even as the strain tears his own muscles apart.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Skyward Kick', 'Lee deals 30 damage to one enemy and makes them unable to reduce damage or become invulnerable for 2 turns. The following turn, Airborne Taijutsu is improved on them.',
        'None', 'skyward-kick.jpg', 'Physical, Melee, Instant.', 'random', 'random'),
      skill('Airborne Taijutsu', 'Deals 20 damage to one enemy and makes Lee invulnerable to non-affliction skills for 1 turn. If used on an enemy affected by Skyward Kick, this deals 5 additional damage, extends the non-damage effect of Skyward Kick by 1 turn, and resets this skill’s cooldown.',
        1, 'airborne-taijutsu.jpg', 'Physical, Melee, Instant.', 'taijutsu'),
      skill('Bandage Wrap Catch', 'May only be used if Airborne Taijutsu was used last turn. Refreshes the invulnerability effect on Lee, stuns one enemy’s non-mental skills for 1 turn and marks them. Swaps to Final Lotus next turn, which can always be used on the marked enemy.',
        2, 'bandage-wrap-catch.jpg', 'Physical, Ranged, Instant.', 'random'),
      skill('5th Gate Agility', 'For 1 turn, Lee nullifies the next harmful enemy skill used on him. Next turn, Skyward Kick costs 1 less random chakra.',
        4, 'gate-agility.jpg', 'Physical, Instant.', 'random'),
      skill('Final Lotus', 'Lee deals 80 damage to the enemy marked by Bandage Wrap Catch.',
        2, 'final-lotus.jpg', 'Physical, Instant, Melee.', 'taijutsu', 'taijutsu', 'random'),
      skill('Passive: Muscle Destruction', 'Every time Lee uses a new skill he takes 5% of his current HP as affliction damage that increases by 5% with each consecutively used skill. This cannot kill Lee.',
        'None', 'muscle-destruction.jpg', 'Passive.'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-hidden-lotus',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Genin'],
    objectives: ['Win 10 battles with Rock Lee.'],
    rewards: ['5th Gate Rock Lee'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
