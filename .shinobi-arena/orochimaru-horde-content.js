'use strict';

(() => {
  const orochimaru = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/orochimaru-(s)');
  const horde = orochimaru?.skills.find(skill => skill.name === 'Snake Horde');
  if (horde) horde.description = horde.description.replace('uses a new harmful skill', 'uses a new skill');
})();
