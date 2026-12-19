'use strict';

// Might Guy (8th Gate) (December 19): built from kito's kit sheet. Evening Elephant First Step swaps to Next Steps
// (a choice: the enemy team, or one enemy over 3 turns), which swaps to Final Step. Final Stance swaps to Night Guy and
// shows his Final Stance face picture while it lasts. Air Running can be used 3 times per match, and Passive: Burn Out
// kills him after 8 turns. The battle side is in combat-kits.js ('might-guy-8th-gate'). Unlocked by the Akatsuki
// mission "The Eighth Gate of Death".
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/might-guy-8th-gate';
  const mission = 'The Eighth Gate of Death';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/might-guy-8th-gate/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const unstoppable = 'This skill cannot be countered or reflected.';
  const guy = {
    id, name: 'Might Guy (8th Gate)',
    bio: 'To save his friends, Might Guy opens the Eighth Gate, the Gate of Death, and burns his own life away for ' +
      'power beyond even a Kage. Evening Elephant crushes everything in his path, and Night Guy is his final kick, ' +
      'thrown at the cost of his life.',
    unlock: 'Mission: ' + mission,
    // His face picture, and the one he wears while Final Stance is up (match.js reads the 'final-stance' kind).
    images: [picture('portrait.png', 'pageborda'), picture('final-stance-portrait.png', 'final-stance')],
    skills: [
      skill('Evening Elephant First Step',
        `Deals 20 piercing damage to one enemy and stuns their harmful skills for 1 turn. Swaps to Evening Elephant Next Steps for 1 turn. ${unstoppable}`,
        0, 'evening-elephant-first-step.jpg', 'Physical, Ranged, Instant.', 'genjutsu'),
      skill('Death Gate Rage',
        'For 1 turn, Guy cannot die to enemy damage, and Evening Elephant First Step deals 20 additional damage.',
        3, 'death-gate-rage.png', 'Mental, Instant.', 'bloodline'),
      skill('Final Stance',
        'Guy gains 50% unpierceable damage reduction and ignores enemy non-damage effects for 1 turn. During this time, this skill swaps to Night Guy.',
        3, 'final-stance.jpg', 'Physical, Instant.', 'random'),
      skill('Air Running',
        'This skill makes Guy invulnerable for 1 turn. This skill may only be used 3 times per match.',
        0, 'air-running.png', 'Physical, Instant.', 'random'),
      skill('Evening Elephant Next Steps',
        'Choose one: 1. Deals 20 piercing damage to the enemy team and stuns their harmful skills for 1 turn. ' +
        '2. Deals 20 piercing damage to one enemy and stuns their harmful skills for 1 turn, every turn for 3 turns. ' +
        `Swaps to Evening Elephant Final Step for 1 turn. ${unstoppable}`,
        0, 'evening-elephant-next-steps.jpg', 'Physical, Ranged, Instant.', 'genjutsu', 'random', 'random'),
      skill('Evening Elephant Final Step',
        `Destroys one enemy's destructible defense, deals 40 piercing damage to them, and stuns their non-mental skills for 1 turn. ${unstoppable}`,
        0, 'evening-elephant-final-step.jpg', 'Physical, Melee, Instant.', 'taijutsu', 'genjutsu'),
      skill('Night Guy',
        `Guy deals 1000 damage to one enemy, then dies. ${unstoppable}`,
        0, 'night-guy.jpg', 'Physical, Melee, Instant.', 'taijutsu', 'bloodline', 'bloodline'),
      skill('Passive: Burn Out',
        'Guy will die after 8 turns. This self-death effect cannot be reduced, prevented, or ignored.',
        0, 'burn-out.png', 'Passive, Instant.'),
    ],
  };
  // He sits right after the other Might Guys (Twin Dragons Might Guy follows Shinobi War Might Guy).
  const twinDragons = roster.findIndex(fighter => fighter.id === '/chars/twin-dragons-might-guy');
  const warGuy = roster.findIndex(fighter => fighter.id === '/chars/shinobi-war-might-guy-(s)');
  const after = twinDragons >= 0 ? twinDragons : warGuy;
  roster.splice(after < 0 ? roster.length : after + 1, 0, guy);
  // Two objectives (kito): 6 wins in a row with Twin Dragons Might Guy, and 6 wins in a row with Shinobi War Might
  // Guy (S). `eachInARow` gives each its own streak at the mission's rank goal (missions.js).
  globalThis.shinobiMissions.push({
    id: '/mission/the-eighth-gate-of-death', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Akatsuki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Twin Dragons Might Guy.', 'Win 6 battles in a row with Shinobi War Might Guy (S).'],
    eachInARow: ['/chars/twin-dragons-might-guy', '/chars/shinobi-war-might-guy-(s)'],
    rewards: ['Might Guy (8th Gate)'], unlocks: [id], image: picture('mission.jpg', 'mission'),
  });
})();
