'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/goofy-tobi-(s)';
  const name = 'Goofy Tobi (S)';
  const mission = 'Tobi Is a Good Boy';
  const chakra = { taijutsu: 11, bloodline: 24, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/goofy-tobi/' + file) - 1, kind, alt: '', title: '' });

  function skill(name, description, cooldown, file, classes, ...costs) {
    return { name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
      images: [picture(file, 'skill'), ...costs.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))] };
  }

  const tobiIndex = roster.findIndex(fighter => fighter.id === '/chars/tobi-(s)');
  const seriousTobi = roster[tobiIndex];
  seriousTobi.name = 'Serious Tobi (S)';
  const portrait = seriousTobi.images.find(ref => ref.kind === 'pageborda');
  portrait.asset = art.push('art/serious-tobi/portrait.jpg') - 1;

  roster.splice(tobiIndex, 0, {
    id,
    name,
    bio: 'A self-proclaimed evil mastermind with the attention span of a goldfish. Tobi bumbles across the battlefield digging holes, setting traps, and somehow turning his own blunders into devastating counterattacks. Beneath the childish laughter and pranks lies a shinobi so unpredictable that even his enemies can’t tell if they’re being toyed with or tactically dismantled.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Severed Arm Toss', 'Tobi removes one harmful effect from himself, then deals 25 damage to one enemy. If that enemy has a stack of Explosive Land Mines, the removed effect is transferred to them.',
        0, 'severed-arm-toss.png', 'Physical, Ranged, Instant.', 'random', 'random'),
      skill('Body Slip', 'For 1 turn, the first new harmful enemy skill that targets Tobi is reflected onto the chosen enemy. This skill is invisible.',
        1, 'body-slip.png', 'Chakra, Ranged, Instant.', 'bloodline'),
      { ...skill('Frilled-Neck Lizard', 'Choose the chakra color for this skill when you confirm your turn. One enemy loses 1 chakra of that color. Their harmful skills cost 1 extra chakra of that color for 1 turn. If they have a stack of Explosive Land Mines, Tobi steals that chakra instead.',
        2, 'frilled-neck-lizard.png', 'Mental, Ranged, Instant.', 'random'), usesRandomPayment: true },
      skill('Underground Hiding', 'Tobi ignores enemy Physical and Chakra damage for 1 turn. Every enemy gains a stack of Explosive Land Mines. This skill becomes Wack-a-Mole on Tobi’s next turn.',
        3, 'underground-hiding.png', 'Chakra, Instant.', 'genjutsu'),
      skill('Explosive Land Mines', 'Passive. Every time Tobi gains Underground Hiding, each enemy gains a stack. When an enemy with a stack uses a new skill, they lose one stack and take 5 piercing damage that ignores invulnerability.',
        0, 'explosive-land-mines.png', 'Chakra, Ranged, Instant.'),
      skill('Wack-a-Mole', 'Stuns one enemy and makes them take 5 additional damage from all sources for 1 turn. Tobi reapplies Underground Hiding. He cannot target the same enemy with Wack-a-Mole on consecutive turns. If unused, it reverts to Underground Hiding.',
        0, 'wack-a-mole.png', 'Physical, Melee, Instant.', 'taijutsu'),
    ],
  });

  globalThis.shinobiMissions.push({
    id: '/mission/tobi-is-a-good-boy',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least ANBU'],
    objectives: ['Win 8 battles with Serious Tobi (S) or Deidara (S).'],
    rewards: [name],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
