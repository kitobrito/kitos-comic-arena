'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/kokuo';
  const mission = 'The Five-Tailed Horse';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/kokuo/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length || !name.endsWith(' Unleashed') ? '' : 'None',
    ...(name.startsWith('The Kokuo ') ? {} : { group: 'The Kokuo Unleashed' }),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const kokuo = {
    id, name: 'Kokuo',
    bio: 'The Five-Tailed Beast is a horned horse who charges through enemies and boils the battlefield with steam.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda')],
    skills: [
      // Kokuo's own two skills (the only boxes in battle until one of them is used).
      skill('The Kokuo Unleashed',
        'Kokuo joins the battlefield and swaps to Kokuo\'s own skills. From then on, stun effects on Kokuo last 1 less turn and Kokuo heals 5 health every turn.',
        0, 'the-kokuo-unleashed', 'Chakra, Instant.'),
      skill('The Kokuo Sealed',
        'Kokuo is sealed within one ally permanently. Kokuo dies and cannot be revived by other characters. The ally is granted 50 points of destructible defense and 1 extra random chakra every turn, and heals 5 health every turn.',
        0, 'the-kokuo-sealed', 'Chakra, Instant.', 'random'),
      // Kokuo's alternates, The Kokuo Unleashed (after The Kokuo Unleashed is used).
      skill('Breaking Horns',
        'Deals 30 piercing damage to one enemy and fears them for 1 turn, so they cannot use new harmful skills on Kokuo. If used again next turn, the target also ignores all helpful effects for 1 turn.',
        0, 'breaking-horns', 'Physical, Melee, Instant.', 'taijutsu', 'random'),
      skill('Steam Headbutt',
        'Kokuo gains 20% unpierceable damage reduction and ignores enemy stun effects for 1 turn. Deals 20 physical damage to one enemy and 10 affliction damage to all enemies. If used again next turn, the damage reduction and stun immunity are given to Kokuo’s entire team.',
        0, 'steam-headbutt', 'Physical, Melee, Instant.', 'genjutsu', 'random'),
      skill('Kokuo Tailed Beast Bomb',
        'Deals 20 damage to one enemy and 15 affliction damage to all enemies. For 1 turn, this skill costs 1 ninjutsu chakra and only deals 15 affliction damage to all enemies.',
        0, 'tailed-beast-bomb', 'Affliction, Instant, Ranged.', 'bloodline', 'ninjutsu'),
      skill('Kokuo Five Tails',
        'Kokuo gains 10 destructible defense. For the rest of the game, each time a new enemy skill is used on Kokuo, he gains 4 destructible defense and deals 4 affliction damage to that enemy and 2 affliction damage to the other enemies. This stacks.',
        4, 'five-tails', 'Affliction, Instant.', 'random'),
    ],
  };
  const after = roster.findIndex(fighter => fighter.id === '/chars/son-goku');
  roster.splice(after < 0 ? roster.length : after + 1, 0, kokuo);
  globalThis.shinobiMissions.push({
    id: '/mission/the-five-tailed-horse', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Edo Tensei Yugito (S), Edo Tensei Yagura (S) or Edo Tensei Fuu (S).'],
    rewards: ['Kokuo'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
