'use strict';

(() => {
  const bee = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/shinobi-alliance-bee-(s)');
  const block = bee?.skills.find(skill => skill.name === 'Bee Block');
  if (block) {
    block.name = 'Hachibi Cloak Version 1';
    block.description = 'For 3 turns, Bee gains 15 unpierceable damage reduction and ignores stun effects.';
  }
})();
