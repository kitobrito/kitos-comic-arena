'use strict';

// Twin Dragons Might Guy: catalog entry. His battle kit is in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { bloodline: 24, taijutsu: 11, random: 3 };
  function picture(file, kind) {
    return { asset: art.push('art/twin-dragons-guy/' + file) - 1, kind, alt: '', title: '' };
  }
  function skill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: String(cooldown), classes, chakra: cost.length ? '' : 'None',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  const physical = 'Physical, Instant.';
  const id = '/chars/twin-dragons-might-guy';
  const mission = 'The Twin Dragons';
  // Sits in the roster right after Shinobi War Might Guy.
  const warGuy = roster.findIndex(fighter => fighter.id === '/chars/shinobi-war-might-guy-(s)');
  roster.splice(warGuy < 0 ? roster.length : warGuy + 1, 0, {
    id,
    name: 'Twin Dragons Might Guy',
    bio: 'Having mastered the Twin Dragons Nunchaku, Might Guy unleashes a relentless barrage of devastating martial arts techniques. Combining overwhelming offense with defensive precision, Guy counters incoming attacks, shatters enemy defenses, and strengthens his own with every successful combination. The longer the battle continues, the more unstoppable his twin dragons become.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Dragon’s Bite', 'Deals 20 damage to one enemy and grants Guy 10 points of unpierceable damage reduction for 1 turn. Increases the damage of Twin Dragons Nunchaku by 5 for 1 turn. This cannot be countered.',
        'None', 'dragons-bite.jpg', physical, 'bloodline'),
      skill('Dragon’s Wings', 'Guy reflects all enemy physical and chakra skills used on him for 1 turn and increases the damage of Twin Dragons Nunchaku by 5 for 2 turns.',
        2, 'dragons-wings.jpg', physical, 'bloodline'),
      skill('Dragon’s Claws', 'Guy destroys one enemy’s destructible defense and damage reduction, then deals 20 damage to them twice and fully stuns them for 1 turn. Increases the damage of Twin Dragons Nunchaku by 10 for 1 turn. This cannot be countered.',
        3, 'dragons-claws.jpg', physical, 'taijutsu', 'bloodline'),
      skill('Dragon’s Tail', 'This skill makes Guy invulnerable for 1 turn.',
        4, 'dragons-tail.jpg', physical, 'random'),
      skill('Passive: Twin Dragons Nunchaku', 'Every time Guy uses a new skill, he strikes two random enemies for 5 damage. If the same enemy is hit both times by this, Guy’s active cooldowns are lowered by 1 turn and he gains 5 permanent destructible defense.',
        'None', 'twin-dragons-nunchaku.jpg', physical),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-twin-dragons',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Sannin'],
    objectives: ['Win 10 battles with Maito Gai or Shinobi War Might Guy (S).'],
    rewards: ['Twin Dragons Might Guy'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
