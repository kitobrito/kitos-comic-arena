'use strict';

// Face pictures that some characters wear in battle while a skill of theirs is active (December 20, kito's art).
// match.js's portraitKindFor picks the kind:
// - Killer Bee (Shinobi War) wears his Hachibi cloak face while Hachibi Chakra Cloak's destructible defense lasts.
// - Madara Uchiha (Reanimated Susanoo) wears his Perfect Susanoo face while his passive is active (the 3 turns his
//   skills are Mountain Cutter).
// Loaded after madara-content.js, which adds Madara (Reanimated Susanoo) to the roster.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const picture = (file, kind) => ({ asset: art.push('art/battle-faces/' + file) - 1, kind, alt: '', title: '' });
  const faces = [
    ['/chars/shinobi-alliance-bee-(s)', 'war-bee-hachibi-cloak.jpg', 'hachibi-cloak'],
    ['/chars/edo-tensei-susanoo-madara-(s)', 'susanoo-madara-perfect-susanoo.jpg', 'perfect-susanoo'],
  ];
  for (const [id, file, kind] of faces) {
    const fighter = roster.find(entry => entry.id === id);
    if (fighter && !fighter.images.some(ref => ref.kind === kind)) fighter.images.push(picture(file, kind));
  }
})();
