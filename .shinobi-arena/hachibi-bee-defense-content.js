'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const bee = roster.find(fighter => fighter.id === '/chars/shinobi-alliance-bee-(s)');
  const block = bee?.skills.find(skill => skill.name === 'Bee Block');
  if (block) {
    block.name = 'Hachibi Cloak Version 1';
    block.description = 'For 3 turns, Bee gains 15 unpierceable damage reduction, ignores stun effects, and replaces this skill with Version 1 Lariat.';
    bee.skills.push({
      name: 'Version 1 Lariat',
      description: 'Deals 25 piercing damage to one enemy, plus 10 if they are marked by Lightning-Infused Pencil. This skill cannot be countered or reflected.',
      classes: 'Physical, Melee, Instant.',
      cooldown: '1',
      chakra: '',
      images: [
        { asset: art.push('art/hachibi-bee/version-one-lariat.jpg') - 1, kind: 'pageborda', alt: '', title: '' },
        { asset: 11, kind: 'page-energy', alt: 'taijutsu', title: 'taijutsu' },
      ],
    });
  }
})();
