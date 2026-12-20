'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const preta = roster.find(fighter => fighter.id === '/chars/preta-path-pein-(s)');
  if (!preta) return;
  const picture = (file, kind = 'skill') => ({
    asset: art.push('art/preta-path/' + file + '.jpg') - 1, kind, alt: '', title: '',
  });
  const energy = (asset, type) => ({ asset, kind: 'page-energy', alt: type, title: type });
  const [blast, absorption, pin, reversal] = preta.skills;
  preta.images = [...preta.images.filter(ref => ref.kind !== 'pageborda'), picture('portrait', 'pageborda')];

  Object.assign(blast, {
    name: 'Chakra Blast',
    classes: 'Chakra, Ranged, Instant.',
    cooldown: 'None',
    chakra: 'None',
    description: 'Deals 5 piercing damage to one enemy. Each use of Rinnegan Absorption or Chakra Pin adds 10 damage to the next Chakra Blast. This bonus stacks.',
    images: [picture('chakra-blast')],
  });
  Object.assign(absorption, {
    cooldown: '2',
    description: 'For 2 turns, one enemy’s skills cost 1 extra ninjutsu chakra. On Preta Path’s next turn, Chakra Blast also removes 1 random chakra from the enemy team. Adds 10 damage to the next Chakra Blast. This bonus stacks.',
    images: [picture('rinnegan-absorption'), energy(3, 'random')],
  });
  Object.assign(pin, {
    cooldown: '2',
    description: 'For 2 turns, one enemy’s skills cost 1 extra bloodline chakra. On Preta Path’s next turn, Chakra Blast steals health from its target instead of dealing piercing damage. Adds 10 damage to the next Chakra Blast. This bonus stacks.',
    images: [picture('chakra-pin'), energy(3, 'random')],
  });
  Object.assign(reversal, {
    name: 'Energy Reversal',
    classes: 'Chakra, Instant.',
    cooldown: '2',
    description: 'For 1 turn, Preta Path or one ally ignores all non-physical skills. Each new harmful, non-physical enemy skill used on them adds 10 damage to the next Chakra Blast. This bonus stacks. This skill is invisible.',
    images: [picture('energy-reversal'), energy(5, 'ninjutsu')],
  });

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/preta-path');
  if (mission) mission.progressKey = '/mission/preta-path-rework';
})();
