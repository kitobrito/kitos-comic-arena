'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/chomei';
  const mission = 'The Seven-Tailed Beetle';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({ asset: art.push('art/chomei/' + file + '.jpg') - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length || !name.endsWith(' Unleashed') ? '' : 'None',
    ...(name.startsWith('The Chomei ') ? {} : { group: 'The Chomei Unleashed' }),
    images: [picture(file, 'skill'), ...costs.map(type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type }))],
  });
  const chomei = {
    id, name: 'Chomei',
    bio: 'The Seven-Tailed Beast is a giant horned insect that flies on its wings and can wrap itself in a cocoon to recover.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait', 'pageborda')],
    skills: [
      // Chomei's own two skills (the only boxes in battle until one of them is used).
      skill('The Chomei Unleashed',
        'Chomei joins the battlefield and swaps to Chomei\'s own skills. From then on, stun effects on Chomei last 1 less turn and Chomei has 20% Evasion.',
        0, 'the-chomei-unleashed', 'Chakra, Instant.'),
      skill('The Chomei Sealed',
        'Chomei is sealed within one ally permanently. Chomei dies and cannot be revived by other characters. The ally is granted 40 points of destructible defense and 1 extra random chakra every turn, and gains 15% Evasion.',
        0, 'the-chomei-sealed', 'Chakra, Instant.', 'random'),
      // Chomei's alternates, The Chomei Unleashed (after The Chomei Unleashed is used).
      skill('Spear Attack Shining Horn',
        'Deals 25 damage to one enemy, makes them ignore helpful effects, and paralyzes their cooldowns for 1 turn.',
        1, 'spear-attack-shining-horn', 'Physical, Melee, Instant.', 'genjutsu'),
      skill('Cocoon',
        'Chomei is fully stunned for 2 turns. During this time, Chomei heals 25HP and gains 1 random each turn, and will ignore all physical, affliction, and mental skills. If a new chakra skill is used on Chomei during this time, this skill will end.',
        4, 'cocoon', 'Chakra, Instant.', 'taijutsu', 'genjutsu'),
      skill('Chomei Tailed Beast Bomb',
        'Deals 20 piercing damage to all enemies and permanently increases their cooldowns by 1 turn (stacks). If Chomei is invulnerable from Chomei Seven Tails, this only targets a single enemy, deals 20 more damage, and increases cooldowns by 2 turns instead.',
        2, 'tailed-beast-bomb', 'Chakra, Instant, Ranged.', 'bloodline', 'ninjutsu'),
      skill('Chomei Seven Tails',
        'Chomei becomes invulnerable to enemy ranged skills for 1 turn and casts Spear Attack Shining Horn on the lowest HP enemy. For the rest of the game, every 2 turns, Chomei will repeat this effect. This skill can be cancelled and cannot be used while active.',
        0, 'seven-tails', 'Physical, Melee, Control.', 'random', 'random'),
    ],
  };
  // The tailed beasts close the roster in order, so Chomei comes right after Saiken.
  const after = roster.findIndex(fighter => fighter.id === '/chars/saiken');
  roster.splice(after < 0 ? roster.length : after + 1, 0, chomei);
  globalThis.shinobiMissions.push({
    id: '/mission/the-seven-tailed-beetle', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'], rankGated: true,
    objectives: ['Win 6 battles in a row with Edo Tensei Fuu (S).'],
    rewards: ['Chomei'], unlocks: [id], image: picture('mission', 'mission'),
  });
})();
