'use strict';

/* Final Fantasy Arena news, shown in the arena's own News window. Newest first.
   The arena is private for now. ff-arena-prototype-news.cjs holds the same post for the site's news feed:
   add it to server.js's startup news list when the arena is announced. */
(function (root, factory) {
  const news = factory();
  if (typeof module === 'object' && module.exports) module.exports = news;
  else root.FFArenaNews = news;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => [
  {
    key: 'ff-arena-prototype-v1',
    date: '2026-12-23',
    title: 'New prototype: Final Fantasy Arena',
    image: { src: 'art/character-select-background.jpg', alt: 'The castle town behind Final Fantasy Arena\'s character select', href: '/final-fantasy-arena/' },
    paragraphs: [
      'A new arena is in the works: Final Fantasy Arena. An early prototype is playable now. It has a look of its own, Final Fantasy\'s classic blue menus with the pointing glove on the arena layout you know, and a castle town behind character select.',
      'Instead of chakra, Final Fantasy Arena uses aether, in four colours based on Final Fantasy stats: Strength is red, Intelligence is blue, Vitality is green and Wisdom is white. Random costs take any of them, and Exchange trades 2 of one aether for 1 of another.',
      'Six starters are in: Warrior, Black Belt, Thief, Red Mage, White Mage and Black Mage. They are blank for now while their real skills are made. Each has Attack (20 damage to one enemy, 1 aether of their stat) and Guard (invulnerable for 1 turn, 1 random aether, 4 turn cooldown), plus two empty skill slots.',
      'The prototype has practice games against the computer and local games for two players on one device. Ladder, quick and private games, missions and accounts come later. Shinobi Arena, Comic Arena and Pokémon Arena are not changed.',
    ],
    link: { text: 'Play the Final Fantasy Arena prototype', href: '/final-fantasy-arena/' },
  },
]));
