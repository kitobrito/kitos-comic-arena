'use strict';

(() => {
  const ranged = {
    '/chars/nii-yugito-(s)': ['Nibi Transformation'],
    '/chars/utakata-(s)': ['Bubble Prision'],
    '/chars/karatachi-yagura': ['Bloodshed'],
    '/chars/hiruko-sasori-(s)': ['Poison Stack'],
    '/chars/shinobi-alliance-ino-(s)': ['Enhanced Proxy Surveillance'],
    '/chars/edo-tensei-fuu-(s)': ['Fuu: Rinnegan Awareness'],
  };
  for (const fighter of globalThis.shinobiRoster.roster) {
    for (const skill of fighter.skills) {
      if (ranged[fighter.id]?.includes(skill.name) && !/\b(?:melee|ranged)\b/i.test(skill.classes)) {
        skill.classes = skill.classes.replace(/\.$/, '') + ', Ranged.';
      }
    }
  }
})();
