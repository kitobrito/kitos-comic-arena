'use strict';

/* Final Fantasy Arena news, shown in the arena's own News window. Newest first.
   `characters` lists the fighters whose full kits the post shows, the way the character select shows them.
   The arena is private for now. publish-news.cjs holds these posts for the site's news feed:
   add it to server.js's startup news list when the arena is announced. */
(function (root, factory) {
  const news = factory();
  if (typeof module === 'object' && module.exports) module.exports = news;
  else root.FFArenaNews = news;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => [
  {
    key: 'ff-arena-starter-kits-v1',
    id: '6a211c1100000000000000f2',
    date: '2026-12-24',
    title: 'Final Fantasy Arena: Warrior, Monk, Thief and Black Mage',
    paragraphs: [
      'Four of the six starters now have their full kits: the Warrior, the Monk, the Thief and the Black Mage. All four are unlocked from the start.',
      'The Warrior swings between big single hits and Dual Wield Mode, which makes Sword Slash and Sword Stab strike twice and cheaper for 3 turns. Sword Stab, his biggest single hit, has a 1 turn cooldown. The Monk builds up to 5 combo points with Punch and Flurry of Punches and cashes them in with Strong Uppercut. The Black Mage rolls a new affinity every turn, Fire, Frost or Lightning, and a matching spell hits 10 harder. The Thief starts with 1 Luck point and stores up to 3: Dagger Stab makes the enemy’s skills cost 1 more random aether and spends a Luck point to make them bleed, Pickpocket steals one of five items (a Health Potion, Mana Potion, Knife Sharpener, Iron Ring or Lucky Coin), Thief Gloves make Pickpocket steal two items with no cooldown, and Backflip makes him invulnerable and gives him a Luck point when it ends.',
      'The Monk takes the Black Belt\'s place. The Red Mage and White Mage are still blank while their kits are made.',
      'All four have their own pixel art: a face picture for the roster and battle, a full body picture when you pick them on character select, each standing on a rocky ledge in front of a coloured sky, and a picture for every skill and passive. On phones and other tall screens, character select has a new look in a pixel font: a Select a Character title bar, the full body picture framed beside each character\'s details and skills, every character\'s face and name in one row, Your Team beside Match Options and a full-width Start Match bar. On computers and phones turned sideways it has the same look on one screen: a castle banner behind the arena buttons, a big Select a Character box with a scrolling list of every character (face, name and main aether) beside their details and skills, and Your Characters, Your Team, Match Options and a large Start Match button on the right. Battles have a phone layout too: both teams face each other across the screen and the whole battle fits on one screen, with no scrolling.',
      'Battles have a brand new look on every screen, in a pixel font with classic blue menu boxes. The turn timer sits at the top between you and your opponent, with your aether under it in its colours. Your team is on the left, the enemy team on the right, and in the middle a castle battlefield where the Warrior, Monk and Black Mage stand facing their enemies and act out every skill: the Warrior slashes, lunges and draws a second sword for Dual Wield Mode, the Monk punches, kicks through a flurry and uppercuts, the Black Mage casts fire, ice, thunder and sleep and opens his spellbook when a spell matches his affinity, and the Thief stabs with his dagger, picks pockets and holds up what he stole, pulls on his gloves and backflips out of reach. The Warrior, Monk and Thief dash over to whoever they hit, even someone who isn’t across from them, and come back, and the Black Mage’s spells fly across the battlefield to their targets. They flinch when hit, fall when defeated and celebrate a win. Under the battlefield are the selected move, the four skills and passive of the character you are looking at, and View Ally Moves, View Enemy Moves and Confirm. The menu button in your box at the top has Exchange Aether, Battle Log and Surrender. Random aether costs now show as a black crystal instead of a purple one. A skill’s cooldown counter counts the turns you still have to wait and no longer shows one extra while your opponent is moving, and pictures stay loaded during a battle instead of being downloaded again every time the screen changes. On phones, the bottom of the Selected Move box lists the last four moves, newest first: who used which skill, on whom and their health before, the damage and their health after (for example 100, minus 15, leaving 85), marked blue for yours and red for your opponent’s, so you can see what just happened during the opponent’s turn. Recurring damage from earlier moves stays in the Battle Log instead of being counted as damage from a different skill in the recap. Until you pick a skill or a character, the Selected Move box shows who you are fighting: their avatar and name, their record against you, their team’s health, how many are still standing and their aether, and their three characters, which you can press to read about. Press their box at the top to bring it back. On phones the battlefield is wider than it is tall, with slim team panels beside it where each character’s face sits next to their effect boxes and the name and health go underneath, and everything fits on one screen: the timer and your aether take up less room so all three characters on each side show, and the Black Mage stands facing his enemies. On computers and phones turned sideways, each character’s six effect boxes sit in one row so all three characters on each side fit. Skill, passive and character descriptions are easier to read: numbers like 20 damage or 3 turns stand out in bold white, and skill names and game terms like stun, combo point and affinity in white italics. Once you aim a skill at someone, all of that character\'s skills grey out so it\'s clear they already have a move this turn (press the skill\'s icon in their boxes to cancel it and pick again), and the skill\'s picture waits in the target\'s effect boxes with a dashed gold edge until you press Confirm. A skill that hits every enemy shows on each of them. On phones, the effect boxes beside each face no longer sit on top of the picture.',
    ],
    characters: ['warrior', 'monk', 'thief', 'black-mage'],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-prototype-v1',
    id: '6a211c1100000000000000f1',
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
