'use strict';

// Chiyo (S) becomes Ten Puppets Chiyo (S) (December 11): a new name, portrait and pictures for her first four
// skills, and new names for skills 2 to 4. Her skills work exactly as before (battle side in combat-kits.js), and
// One's Own Life Reincarnation keeps its name and picture. Her unlock mission stays the same.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chiyo = roster.find(entry => entry.id === '/chars/chiyo-(s)');
  if (!chiyo) return;
  const picture = file => art.push('art/ten-puppets-chiyo/' + file) - 1;
  chiyo.name = 'Ten Puppets Chiyo (S)';
  chiyo.images.find(ref => ref.kind === 'pageborda').asset = picture('portrait.jpg');
  const renamed = [
    ['White Secret Attack Rampage', 'white-secret-attack-rampage.jpg'],
    ['Sealing Lion Head', 'sealing-lion-head.jpg'],
    ['The Chikamatsu Collection of Ten Puppets', 'ten-puppets.jpg'],
    ['Chakra Buzz Saw', 'chakra-buzz-saw.jpg'],
  ];
  renamed.forEach(([name, file], index) => {
    const skill = chiyo.skills[index];
    skill.name = name;
    skill.images[0].asset = picture(file);
  });
  chiyo.skills[0].description = chiyo.skills[0].description.replace('\'Sanbou Kyuukai\'', '\'Sealing Lion Head\'');
  chiyo.skills[3].description = chiyo.skills[3].description.replace('Chiyo (S)', 'Ten Puppets Chiyo (S)');
})();
