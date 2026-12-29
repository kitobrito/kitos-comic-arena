'use strict';

/* Final Fantasy Arena news, shown in the arena's own News window. Newest first.
   `characters` lists the fighters whose full kits the post shows, the way the character select shows them.
   `sections` (optional) splits a post into short parts, each with a title, a line of text or a few `items`,
   and an `image` or a `character` (that fighter's full body picture and kit).
   The arena is private for now. publish-news.cjs holds these posts for the site's news feed:
   add it to server.js's startup news list when the arena is announced. */
(function (root, factory) {
  const news = factory();
  if (typeof module === 'object' && module.exports) module.exports = news;
  else root.FFArenaNews = news;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => [
  // Characters launched from the character maker bring their own posts (maker.cjs, sent with editor/edits.js), newest first.
  ...((typeof globalThis !== 'undefined' && Array.isArray(globalThis.FFArenaMadeNews)) ? globalThis.FFArenaMadeNews : []),
  {
    key: 'ff-arena-knight',
    id: '6a211c110000000000000117',
    date: '2026-12-29',
    title: 'The Knight joins Final Fantasy Arena',
    paragraphs: [
      'The Knight is a new job, the next step for the Warrior. Sword Lunge deals 15 damage to one enemy and, for 1 turn, they can only use new harmful skills on the Knight, even skills that hit the whole team. If he has his shield, he raises it for 15 destructible defense for 1 turn.',
      'Shield Slam deals 35 damage and stuns the enemy\'s harmful skills for 1 turn, and the first enemy skill used on him before his next turn is sure to miss him. Shield Throw deals 20 damage, silences the enemy for 1 turn and cancels their harmful skills that aren\'t Instant. As the Knight ends his next turn, the shield bounces and does the same to a different enemy at random. Until then he has no shield: Shield Slam and Shield Guard can\'t be used, and Sword Lunge gives no defense.',
      'Shield Guard gives his whole team 50% damage reduction for 1 turn, even against piercing damage. His passive, Ruse, gives each enemy skill used on him a 20% chance to miss him for 1 turn after he uses a new skill, once a turn. When a skill misses him he dodges it as it comes in, with or without his shield.',
      'Unlock the Knight by winning 5 battles with the Warrior on your team. Practice, Quick and Ranked wins count. Admins and testers can play him right away. His portrait, full-body art and skill pictures come in both the Pixel and Smooth art settings, and in battle he fights with his shield until he throws it.',
    ],
    sections: [{ character: 'knight' }],
    link: { text: 'View the Knight in Characters & Skills', href: '/final-fantasy/characters?character=knight' },
  },
  {
    key: 'ff-arena-master-full-body',
    id: '6a211c110000000000000116',
    date: '2026-12-29',
    title: 'Master: new full-body art',
    paragraphs: [
      'The Master has new full-body art: him standing in his blue gi with his gold trim and headband, on a dark navy background. It shows in the character select, Characters & Skills and his news posts, in both the Smooth and Pixel art settings. His face and skill pictures and his battle animations are unchanged.',
    ],
    sections: [{ character: 'master' }],
    link: { text: 'View the Master in Characters & Skills', href: '/final-fantasy/characters?character=master' },
  },
  {
    key: 'ff-arena-master',
    id: '6a211c110000000000000115',
    date: '2026-12-29',
    title: 'The Master joins Final Fantasy Arena',
    paragraphs: [
      'The Master is a new job, the next step for the Black Belt. Reflecting Strike deals 30 damage to one enemy and secretly marks them for 1 turn: the first new enemy harmful skill used on the Master in that time is reflected onto the marked enemy. Everyone can see that he used Reflecting Strike, by its icon on him, but only his own team can see who is marked.',
      'Awakening Breath lasts 2 turns and can be used even while he is stunned. He ignores enemy non-damage effects, deals 5 more damage, and his health can\'t drop below 1. Reflecting Strike costs 2 random Aether and Retaliatory Strikes costs 1 random Aether while it lasts, and he fights with a blue aura around him the whole time.',
      'Retaliatory Strikes gives his whole team 20 destructible defense for 2 turns. Any enemy who uses a new skill on someone whose defense still holds takes 15 damage, once. Evasion Guard is invisible: for 1 turn, the next physical skill used on him or an ally misses and its user takes 15 damage. During Awakening Breath it makes a skill of any class miss.',
      'Unlock the Master by winning 5 battles with the Black Belt on your team. Practice, Quick and Ranked wins count. Admins and testers can play him right away. His portrait, full-body art and skill pictures come in both the Pixel and Smooth art settings, and his battle animations use the frames of both his sprite sheets.',
      'The Ninja\'s mission is now 5 wins with the Thief on your team, with no wins in a row needed. Wins you already have still count, so 5 or more unlock her straight away.',
    ],
    sections: [{ character: 'master' }, { character: 'ninja' }],
    link: { text: 'View the Master in Characters & Skills', href: '/final-fantasy/characters?character=master' },
  },
  {
    key: 'ff-arena-ninja-fukiya-5',
    id: '6a211c110000000000000114',
    date: '2026-12-29',
    title: 'Ninja: Fukiya deals 5 affliction damage, 10 from Stealth, and Kaginawa costs 1 Aether',
    paragraphs: [
      'Fukiya, the blowgun that takes Shuriken\'s place once her throws run out, now deals 5 affliction damage each turn for 2 turns, down from 10. Used from Stealth it deals 10 each turn instead. The rest is unchanged: the enemy\'s non-affliction damage is lowered by 10, and it removes Aether from that enemy. Its text now says "from that enemy", the way stolen Aether is worded everywhere else.',
      'Kaginawa, one of her Ninja Tools, now costs 1 random Aether instead of 2. It still removes the enemy effects on her and puts her in Stealth, with its 3-turn cooldown.',
    ],
    sections: [{ character: 'ninja' }],
    link: { text: 'View the Ninja in Characters & Skills', href: '/final-fantasy/characters?character=ninja' },
  },
  {
    key: 'ff-arena-ninja-fukiya-aether',
    id: '6a211c11f0a159d7261a4df2',
    date: '2026-12-29',
    title: 'Ninja: Fukiya removes Aether instead of paralyzing cooldowns',
    paragraphs: [
      'Fukiya now removes 1 random Aether from the enemy team on its first turn, instead of paralyzing cooldowns. If used from Stealth, it removes 1 random Aether on both turns. Its damage, non-affliction damage penalty, cost and cooldown are unchanged.',
    ],
    sections: [{ character: 'ninja', skills: ['ninja-fukiya'] }],
    link: { text: 'View the Ninja in Characters & Skills', href: '/final-fantasy/characters?character=ninja' },
  },
  {
    key: 'ff-arena-ninja-katana-smoke',
    id: '6a211c110000000000000113',
    date: '2026-12-29',
    title: 'Ninja: a Katana kill throws another Smoke Bomb, and Stealth looks the part',
    paragraphs: [
      'When Katana takes an enemy down, the Ninja now tosses another Smoke Bomb at her feet: the same throw, smoke cloud and sound as the skill, and she slips back into Stealth. It works as before: the kill counts if the enemy is down by the end of her turn, even when an ally finishes them.',
      'While she is in Stealth she is faded out and surrounded by drifting puffs of smoke from her Smoke Bomb, some behind her and some in front. The "Stealth" over her head is now written in shiny silver-grey letters with a light shine passing over them, instead of a pink box.',
    ],
    sections: [{ character: 'ninja' }],
    link: { text: 'View the Ninja in Characters & Skills', href: '/final-fantasy/characters?character=ninja' },
  },
  {
    key: 'ff-arena-tester-unlocks',
    id: '6a211c110000000000000112',
    date: '2026-12-29',
    title: 'Mission characters get an Unlocked for testers switch',
    paragraphs: [
      'Every mission character\'s page in Characters & Skills now has an Unlocked for testers switch under Unlocked for admins. Switched on, invited testers can play that character without doing the mission. Switched off, testers unlock them with the mission like everyone else. Every mission character starts switched on for testers, so nothing changes until an admin switches one off.',
      'The line under a locked character\'s mission bar now says who they are open to: "Unlocked for admins and testers" when both switches are on, or "Unlocked for admins" or "Unlocked for testers" when only one is. The cards in Characters & Skills show an Admin tag, a Tester tag or both.',
    ],
    sections: [
      { title: 'The two switches and the mission box', image: { src: 'art/news-tester-unlocks.jpg', alt: 'The Unlocked for admins and Unlocked for testers switches on the Ninja\'s page, and the mission box saying Unlocked for admins and testers' } },
    ],
    link: { text: 'Open Characters & Skills', href: '/final-fantasy/characters' },
  },
  {
    key: 'ff-arena-ninja-metsubushi',
    id: '6a211c110000000000000111',
    date: '2026-12-29',
    title: 'Ninja: Metsubushi blinds for 2 turns, or until they use a new skill',
    paragraphs: [
      'Metsubushi\'s blind now lasts 2 turns, or until the blinded enemy uses a new skill. If that skill is harmful, it misses, of any class, and either way the blind ends there. The blind\'s icon counts the turns down. Metsubushi still deals 5 affliction damage.',
      'Metsubushi can\'t be used on an enemy who is already affected by it. Once their blind ends, she can throw it at them again.',
    ],
    sections: [{ character: 'ninja' }],
    link: { text: 'View the Ninja in Characters & Skills', href: '/final-fantasy/characters?character=ninja' },
  },
  {
    key: 'ff-arena-streak-team',
    id: '6a211c110000000000000110',
    date: '2026-12-29',
    title: 'Missions: only battles with the right character count toward a win streak',
    paragraphs: [
      'A mission that asks for wins in a row now only looks at battles with its character on your team. A battle without them, won or lost, no longer counts or breaks the streak. For example, a game without the Thief leaves the Ninja\'s Class Change mission exactly where it was. A loss with them on your team still starts the streak again.',
      'This applies to every mission with a streak: Lich, Marilith, Kraken, Tiamat and the Ninja, and to "In a row" missions made in the Character Maker.',
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-ninja',
    id: '6a211c110000000000000109',
    date: '2026-12-29',
    title: 'The Ninja joins Final Fantasy Arena',
    paragraphs: [
      'The Ninja is a new job, the next step for the Thief. She fights from Stealth, a new kind of invulnerability: nothing can get through it, Bypassing skills included, and it ends as soon as she uses a new skill. Smoke Bomb and Kaginawa put her in Stealth for 1 turn, and it stays on through her next turn so she can strike from it. "Stealth" shows over her head while she has it.',
      'Katana deals 33 piercing damage and can only be used from Stealth. If the enemy it hits is down by the end of her turn, Smoke Bomb\'s Stealth goes back on her. Shuriken deals 10 damage then 10 piercing damage, 5 more each from Stealth. She has 3 Shuriken a battle, and once they are gone that slot turns into Fukiya for good, a blowgun dart that deals 10 affliction damage, lowers their non-affliction damage by 10, now and again next turn, and removes 1 random Aether on the first turn (both turns from Stealth).',
      'Her passive, Ninja Tools, gives her slot 3 a different tool every turn, never the same one twice in a row: Caltrops (every enemy takes 3 piercing damage each time they use a new harmful skill, for the rest of the battle, and it stacks), Metsubushi (one enemy is fully blinded for 1 turn: every harmful skill they use misses, of any class, and they take 5 affliction damage) or Kaginawa. You see her take out each new tool with its own equip animation, and her blowgun when Shuriken runs out. "Blinded" shows over the heads of enemies she blinds.',
      'Unlock the Ninja by winning 10 battles with the Thief on your team, including 6 wins in a row. Practice, Quick and Ranked wins count. Admins can play her right away. Her portrait, full-body art and skill pictures come in both the Pixel and Smooth art settings, and her battle animations use every frame of her sprite sheet.',
    ],
    sections: [{ character: 'ninja' }],
    link: { text: 'View the Ninja in Characters & Skills', href: '/final-fantasy/characters?character=ninja' },
  },
  {
    key: 'ff-arena-select-taps',
    id: '6a211c110000000000000108',
    date: '2026-12-29',
    title: 'Character select: one tap picks a game mode, and every character fits',
    paragraphs: [
      'Picking a game mode in Match options now takes one tap and switches straight away on phones and tablets. The pointing glove no longer appears when you touch a mode, which made some phones treat the first tap as a hover, and the page no longer redraws the whole character select every few seconds while it checks for private battle invites.',
      'On computers, tablets and phones held sideways, every card in Your characters now fits in the box: all eleven characters sit in one row with their faces and names showing, and a second row, when more characters arrive, scrolls inside the box. The Ranked record and the aether key take less room, to leave the cards theirs.',
    ],
    sections: [
      { title: 'Your characters on a computer', image: { src: 'art/news-select-fit.jpg', alt: 'The Your characters box on a computer with all eleven character cards showing in one row' } },
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-thief-empty-potions',
    id: '6a211c110000000000000107',
    date: '2026-12-29',
    title: 'The Thief\'s potion drinking is redrawn, and the Mana Potion names the Aether it steals',
    paragraphs: [
      'When the Thief steals a Health Potion or a Mana Potion, he now drinks it with new frames from a redrawn sheet. He lifts the potion, drinks it, and finishes holding the empty grey bottle. The empty bottle stays in his hand while +15 HEALTH or the +1 Aether shows. When he steals both potions, he drinks them together and ends holding two empty bottles.',
      'When both labels show at once, +1 Aether now appears under +15 HEALTH instead of on top of it.',
      'The Mana Potion now steals 1 random Aether of any color from that enemy, not from "the enemy team". Stealing Aether always takes it from one enemy unless the skill hits every enemy. When the Thief steals a Mana Potion, its line in the Selected Move box now says which Aether he took, for example "Stole 1 Blue Aether from Red Mage", or that the enemy had no Aether to steal.',
    ],
    sections: [
      { title: 'Red, blue and both', image: { src: 'art/news-thief-empty-potions.png', alt: 'The Thief drinking a red potion, a blue potion and both at once, each ending with an empty grey bottle' } },
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-sprite-recut',
    id: '6a211c110000000000000106',
    date: '2026-12-29',
    title: 'Cleaner battle sprites for Tiamat, the Thief and five more',
    paragraphs: [
      'Tiamat and the Thief have been cut out again from their original sprite sheets, so their battle animations look the way they were drawn. Tiamat no longer has white and grey patches between his heads or a pale outline around him, and his claws and fangs are kept. The Thief no longer has a white rim or grey floor shadows, and his KO, Steal and Dagger Stab poses no longer have his cape cut off in a straight line: the whole cape shows now. He still stands in the same spot.',
      'The Warrior no longer has a faint see-through box around him, and the Vampire Lord, Black Belt, Black Mage and White Mage have crisp edges with no pale outline. Every character stays the same size and in the same place in battle. Your browser fetches the new pictures straight away.',
    ],
    sections: [
      { title: 'Before and after', image: { src: 'art/news-sprite-recut.jpg', alt: 'Tiamat, the Thief knocked out and the Warrior, before and after: no white patches, the Thief\'s whole cape, no box around the Warrior' } },
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-end-of-turn-effects',
    id: '6a211c110000000000000105',
    date: '2026-12-29',
    title: 'Effects that last several turns now act at the end of their user\'s turn',
    paragraphs: [
      'Skills that keep working over several turns used to act again at the start of their user\'s next turn. Now every later hit, heal or steal happens when their user ends their turn, the same moment as the first one. This is the same for you and for the other team.',
      'For example, Regen heals when the White Mage uses it and again when she ends her next turn, not when that turn begins. The Lich\'s Drain, Decay and Deathfrost hit when he uses them and again as he ends each of his next two turns. The same goes for Fire, Poison Gas, Tri-Attack\'s and Flame Sword\'s burns, Dagger Stab\'s bleed, Flurry of Punches, Thunder\'s chain, Hydra Strike\'s extra hits, Vampire Claw, Swarm of Bats and Marilith\'s Coil.',
      'These effects act before the new skills used that turn, so each one still acts the same number of times as before. A Channeled effect, like the Lich\'s, still gets that turn\'s hit before a new skill ends it. A stunned user still pauses or ends their Ongoing, Control and Channeled effects as before, and a sleeping character\'s cooldowns stay paused.',
      'The Lich\'s Drain, Decay and Deathfrost beams now come straight from the Lich and land on the character they hit, on the first hit and every hit after it. Before, an enemy Lich\'s beam started lower down the battlefield, between Marilith and Tiamat, and could end on the wrong character.',
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-scroll-boxes',
    id: '6a211c110000000000000104',
    date: '2026-12-29',
    title: 'Long skill text scrolls inside its box',
    paragraphs: [
      'Long skill descriptions no longer run out past the bottom of the Selected Move box, or the info box in the Classic layout. When a skill\'s text doesn\'t fit, it scrolls inside the box: swipe it or use the mouse wheel to read the rest. The Cost, Cooldown and Classes line always stays at the bottom of the box, under the text, and so does a tip like "Pick a highlighted character", so you never have to scroll to find them.',
      'This works on phones held upright or sideways, tablets and computers. On phones, Recent moves keeps its place under the skill text and scrolls too when there are more moves than fit. On tablets held upright, the skills box is a little smaller so the Selected Move box has room for a few lines of the skill\'s text, and the skill text takes the whole box while a skill is shown. On computers and phones held sideways the music and sound sliders in the box\'s title row shrink to fit instead of running past its edge.',
    ],
    sections: [
      { title: 'A long skill on a phone, sideways and on a tablet', image: { src: 'art/news-scroll-boxes.jpg', alt: 'The Selected Move box showing Dagger Stab on a phone, a phone held sideways and a tablet, with its text scrolling and the Cost line inside the box' } },
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-private-battles',
    id: '6a211c110000000000000103',
    date: '2026-12-29',
    title: 'Private battles: invite another player by name',
    paragraphs: [
      'Private Battle is a new choice in Match options. Pick your team, type part of a player\'s name under Your team, pick them from the list and press Invite. The list shows each player\'s level and whether they are online or already in a battle. With nothing typed, it shows the players on the arena right now.',
      'The other player sees your invite at the top of their character select, wherever they are on it. They pick their own team and press Accept, and the battle starts for both of you, or they press Decline and you are told. You can cancel an invite while you wait, and an invite nobody answers ends after 3 minutes. If you both invite each other, the battle starts straight away.',
      'Private battles change no Ranked level, record or experience, and their wins don\'t count toward missions. While the arena is private, only admins and invited testers can be found and invited.',
    ],
    sections: [
      { title: 'Finding a player, the invite, and the battle', image: { src: 'art/news-private-battles.jpg', alt: 'Searching for a player under Your team, the invite with Accept and Decline, and the private battle starting' },
        text: 'Turns, the timer and surrendering work as they do in Ranked and Quick games.' },
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-kraken',
    id: '6a211c110000000000000100',
    date: '2026-12-29',
    title: 'Kraken joins Final Fantasy Arena',
    paragraphs: [
      'Kraken, the tentacled fiend of water, is the newest boss. Tentacle Slam hits one enemy 4 times for 5 damage, Waterga floods the whole enemy team for 10 and makes them take 5 more damage from Magical skills for 1 turn (10 more on a blinded enemy, since it hits them twice), and Ink Defense draws every enemy attack on his team onto him for 1 turn, with 20% less damage, blinding whoever hits him.',
      'His passive, Ink Supremacy, blinds every enemy his harmful skills land on for 2 turns. A blinded character\'s next Physical skill misses and does nothing, and then the blind is gone. If Kraken blinds them again while they are still blinded, the 2 turns start over (it doesn\'t stack). Kraken hits blinded enemies twice as often: Tentacle Slam hits 8 times and Waterga hits twice. "Blinded" shows over a character\'s head while they are blinded.',
      'Tentacle Counter is invisible: the enemy team can\'t see him use it or see it on them. The first harmful skill the chosen enemy uses is countered: it is stopped before it lands and does nothing at all, and then they take 20 damage and are blinded. You see them start the skill, Kraken strikes back, and they step back without it reaching anyone. That blind makes their next harmful skill of any class miss, not only a Physical one, and it lasts until they miss. Only the character it counters is blinded. This is now the rule for every counter in the game, Tentacle Counter and the Counter effect on characters made in the Character Maker alike: the countered skill is stopped before it does anything (it doesn\'t even end Marilith\'s earlier Coil or use up Fast Channel), and then the counter does what it says.',
      'Unlock Kraken by winning 10 battles with Marilith on your team, including 4 in a row. Wins with Kraken now unlock Tiamat in place of Marilith. Admins can play Kraken right away. His portrait, full-body art and skill pictures come in both the Pixel and Smooth art settings, and his battle animations include his Tentacle Slam, Waterga\'s fountain and his ink. He stays the same size in every animation, so he no longer shrinks a little when he casts, counters, gets hit or wins. A blind\'s effect icon now shows how many turns are left (Ink Supremacy\'s blind) or 1× and "Until they miss" (the counter\'s and Ink Defense\'s blinds) instead of a stray number.',
    ],
    sections: [{ character: 'kraken' }],
    link: { text: 'View Kraken in Characters & Skills', href: '/final-fantasy/characters?character=kraken' },
  },
  {
    key: 'ff-arena-thief-potions',
    id: '6a211c110000000000000101',
    date: '2026-12-28',
    title: 'Thief: he drinks the potions he steals',
    paragraphs: [
      'When the Thief steals a Health Potion or a Mana Potion, he now drinks it on the battlefield. When he finishes, +15 HEALTH shows over him for the Health Potion, and +1 with the colour of the Aether he took for the Mana Potion. If he steals both in one go, he drinks them both together.',
    ],
    sections: [
      { title: 'Drinking a Health Potion, a Mana Potion, and both', image: { src: 'art/news-thief-potions.png', alt: 'The Thief raising, drinking and lowering a red Health Potion, a blue Mana Potion, and both at once' },
        text: 'The other items are still held up when he steals them.' },
      { character: 'thief', skills: ['thief-pickpocket', 'thief-mug'], text: 'Pickpocket and Mug, the two skills that steal the potions.' },
    ],
    link: { text: 'View Thief in Characters & Skills', href: '/final-fantasy/characters?character=thief' },
  },
  {
    key: 'ff-arena-red-mage-slot-cooldown',
    id: '6a211c1100000000000000ff',
    date: '2026-12-28',
    title: 'Red Mage: her first skill slot keeps its cooldown',
    paragraphs: [
      'When Red Mage uses the skill in her first slot, the slot itself now goes on that skill\'s cooldown. If her Aether changes the slot to a different skill next turn, the slot stays on cooldown until the cooldown ends.',
      'For example, after Blizzard (1 turn cooldown), her first slot sits out her next turn even if it has become Sword Slice, Fira or Thundera. Sword Slice, Fira and Thundera have no cooldown, so they still leave the slot ready for her next turn.',
    ],
    sections: [{ character: 'red-mage', text: 'Jack of All Trades now says that slot 1 goes on the cooldown of whichever skill she used there, even if it changes to a different skill.' }],
    link: { text: 'View Red Mage in Characters & Skills', href: '/final-fantasy/characters?character=red-mage' },
  },
  {
    key: 'ff-arena-thief-items',
    id: '6a211c1100000000000000fe',
    date: '2026-12-28',
    title: 'Thief: Luck buys an extra item, a lasting Iron Ring, and Mug hits for 15',
    paragraphs: [
      'Pickpocket and Mug now steal 1 more item when the Thief has a Luck point, and he consumes the point to do it. Pickpocket steals 2 instead of 1, and Mug 3 instead of 2.',
      'The Iron Ring\'s 15 destructible defense is now permanent and lasts until it is broken. The Mana Potion can steal Aether of any color, not only Red or White. Mug deals 15 damage instead of 10.',
    ],
    sections: [{ character: 'thief', skills: ['thief-pickpocket', 'thief-mug', 'thief-gloves'], text: 'Pickpocket and Mug spend a Luck point for 1 more item. The Iron Ring and Mana Potion pictures under them show their new effects, and Mug now deals 15 damage.' }],
    link: { text: 'View Thief in Characters & Skills', href: '/final-fantasy/characters?character=thief' },
  },
  {
    key: 'ff-arena-tester-access',
    id: '6a211c1100000000000000fd',
    date: '2026-12-28',
    title: 'Invited testers can play Final Fantasy Arena',
    paragraphs: [
      'Invited testers can sign in with their regular account, play Practice, Quick and Ranked matches, and pick from the full roster right away.',
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-aether-animation',
    id: '6a211c1100000000000000fc',
    date: '2026-12-28',
    title: 'Aether gain plays once per turn',
    paragraphs: [
      'The Aether gain animation and turn sound now play once when your turn starts, even if the battle resyncs. You still gain the same amount of Aether.',
    ],
    link: { text: 'Play Final Fantasy Arena', href: '/final-fantasy-arena/' },
  },
  {
    key: 'ff-arena-red-mage-temper',
    id: '6a211c1100000000000000fb',
    date: '2026-12-28',
    title: 'Red Mage: Temper boosts the next hit and has no cooldown',
    paragraphs: [
      'Temper no longer lasts 3 turns. Instead, the ally’s next non-affliction hit is increased by 5, and Temper now has no cooldown. Use it again before they attack and it stacks: each stack boosts one hit by 5. The stacks stay until the ally uses them, and the ally’s effect shows how many are left.',
      'If the ally’s skill hits more than once, each hit uses a stack, so two stacks make both hits of a two-hit skill 5 higher. A skill that hits once uses one stack and leaves the rest for later. Affliction damage neither uses a normal Temper stack nor gets its extra damage.',
      'Improved Temper no longer reaches both allies. Instead it still goes on one ally, and its stack boosts any damage type on their next hit, affliction damage included.',
    ],
    sections: [{ character: 'red-mage', skills: ['red-mage-temper'], text: 'Temper now boosts the ally’s next non-affliction hit by 5 (stacks) instead of lasting 3 turns, each hit of a multi-hit skill uses a stack, its cooldown is now 0, and improved it boosts any damage type on one ally instead of reaching both allies.' }],
    link: { text: 'View Red Mage in Characters & Skills', href: '/final-fantasy/characters?character=red-mage' },
  },
  {
    key: 'ff-arena-thief-mug',
    id: '6a211c1100000000000000fa',
    date: '2026-12-28',
    title: 'Thief: Mug, and Dagger Stab pierces with Luck',
    paragraphs: [
      'While Thief Gloves is on, Pickpocket becomes Mug. Mug has the same cost, picture and animation as Pickpocket, deals 10 damage, steals two items and has no cooldown. When the gloves come off, the slot is Pickpocket again.',
      'When Dagger Stab spends a Luck point on its critical strike, its 20 damage is now piercing damage, so damage reduction doesn\'t lower it.',
    ],
    sections: [{ character: 'thief', skills: ['thief-dagger-stab', 'thief-mug', 'thief-gloves'], text: 'Mug is new in Pickpocket\'s slot while Thief Gloves is on. Dagger Stab and Thief Gloves now say so too.' }],
    link: { text: 'View Thief in Characters & Skills', href: '/final-fantasy/characters?character=thief' },
  },
  {
    key: 'ff-arena-white-mage-regen',
    id: '6a211c1100000000000000f7',
    date: '2026-12-28',
    title: 'White Mage: Regen heals more and shields the team',
    paragraphs: [
      'Regen now heals your whole team 20 health each turn instead of 15, and on the turn the White Mage uses it, everyone it reaches also gets 15 destructible defense for 1 turn.',
    ],
    sections: [{ character: 'white-mage', skills: ['white-mage-regen'], text: 'Regen heals 5 more each turn, and the turn it is used it also gives your team 15 destructible defense for 1 turn.' }],
    link: { text: 'View White Mage in Characters & Skills', href: '/final-fantasy/characters?character=white-mage' },
  },
  {
    key: 'ff-arena-marilith',
    id: '6a211c1100000000000000f6',
    date: '2026-12-28',
    title: 'Marilith joins Final Fantasy Arena',
    paragraphs: [
      'Marilith, the six-armed snake queen, is the newest boss. Sword Slash cuts one enemy, Coil crushes one enemy every turn until she is stunned, put to sleep or dies, Flame Sword sets her swords on fire so Sword Slash hits the whole enemy team and burns them on her next turn, and Slither Away makes her invulnerable.',
      'Her passive, Wrath of a Snake, gives her a sword stack each time an enemy skill damages her: +5 damage on her hits, Coil included (not Flame Sword’s burn), up to 5 stacks, and her face turns angry. Her battle animations change to flaming swords while Flame Sword is on.',
      'Unlock Marilith by winning 10 battles with Lich on your team, including four in a row. Admins can play Marilith right away. Her portrait, full-body art and skills support both Pixel and Smooth. In the character list she comes right before Kraken. First added as Marlith, her name is now spelled Marilith. Wins with Marilith now unlock Kraken.',
    ],
    sections: [{ character: 'marilith' }],
    link: { text: 'View Marilith in Characters & Skills', href: '/final-fantasy/characters?character=marilith' },
  },
  {
    key: 'ff-arena-tiamat',
    id: '6a211c1100000000000000f5',
    date: '2026-12-28',
    title: 'Tiamat joins Final Fantasy Arena',
    paragraphs: [
      'Tiamat is a six-headed Boss. Admins can play Tiamat right away. To unlock Tiamat, win 10 battles with Kraken on your team, including 4 in a row (it was Marilith before Kraken joined). Hydra Strike keeps attacking on later turns, and Wind Crystal sends a gust at a random enemy whenever Tiamat uses a new skill.',
      'See Tiamat’s teal sky and stone platform in both Pixel and Smooth art settings.',
      'Tiamat’s name now ends with (FFI), like every other Final Fantasy I character.',
    ],
    sections: [{ character: 'tiamat' }],
    link: { text: 'View Tiamat in Characters & Skills', href: '/final-fantasy/characters?character=tiamat' },
  },
  {
    key: 'ff-arena-thief-gloves-luck',
    id: '6a211c1100000000000000f8',
    date: '2026-12-27',
    title: 'Thief: Thief Gloves gives a Luck point',
    paragraphs: [
      'Using Thief Gloves now gives the Thief 1 Luck point straight away, on top of its 4 turns of better stealing. He still stores up to 3 Luck points, so the gloves give nothing extra when he is full.',
    ],
    sections: [{ character: 'thief', skills: ['thief-gloves'], text: 'Thief Gloves now says that the Thief generates 1 Luck point when it is used.' }],
    link: { text: 'View Thief in Characters & Skills', href: '/final-fantasy/characters?character=thief' },
  },
  {
    key: 'ff-arena-lich-stop-time',
    id: '6a211c1100000000000000f4',
    date: '2026-12-27',
    title: 'Lich: Stop Time makes his other skills cost more',
    paragraphs: [
      'While Stop Time is waiting for Lich’s next harmful skill, Lich Drain, Decay and Deathfrost each cost 1 extra random Aether. Their pictures show a gold +1 and their cost shows the extra Aether while it lasts. Stop Time itself costs the same.',
    ],
    sections: [{ character: 'lich', skills: ['lich-stop-time'], text: 'Stop Time now says that his other skills cost 1 extra random Aether until his next harmful skill.' }],
    link: { text: 'View Lich in Characters & Skills', href: '/final-fantasy/characters?character=lich' },
  },
  {
    key: 'ff-arena-lich',
    id: '6a211c1100000000000000f3',
    date: '2026-12-26',
    title: 'Lich joins Final Fantasy Arena',
    paragraphs: [
      'Lich drains health, weakens enemies with Decay, and freezes them with Deathfrost. Stop Time stuns everyone else and brings his next spell’s damage forward. His portrait, full-body art and skills support both Pixel and Smooth.',
      'Unlock Lich by winning 10 battles with the Vampire Lord on your team, including four in a row. Admins can play Lich right away.',
    ],
    sections: [{ character: 'lich' }],
    link: { text: 'View Lich in Characters & Skills', href: '/final-fantasy/characters?character=lich' },
  },
  {
    key: 'ff-arena-starter-kits-v1',
    id: '6a211c1100000000000000f2',
    date: '2026-12-24',
    title: 'Final Fantasy Arena: Warrior, Black Belt, Thief, Red Mage, White Mage, Black Mage and the Vampire Lord',
    // Kept short on purpose (kito, Dec 25): one or two sentences per section, the pictures do the rest.
    // A section with `character` shows that fighter's full body picture and every skill, as character select does.
    paragraphs: [
      'All six starters now have their full kits, and all six are unlocked from the start. The Vampire Lord is the first mission character. Ranked and Quick games are in. Skills now have three kinds of class. Cleanse is the new word for taking effects off someone.',
    ],
    sections: [
      { character: 'warrior', text: 'Big single hits, or Dual Wield Mode: for 3 turns Sword Slash and Sword Stab strike twice and cost less. Sword Stab has a 1 turn cooldown.' },
      { character: 'monk', text: 'Now stores up to 10 combo points from Punch and Flurry of Punches for Strong Uppercut. Flurry costs 1 Strength, Uppercut 1 Vitality and 1 Strength. First added under the name Monk, he is now called the Black Belt everywhere in the arena.' },
      { character: 'thief', text: 'Starts with 1 Luck point and stores up to 3. Dagger Stab makes enemy skills cost more and spends Luck to make them bleed, Pickpocket steals one of five items (now shown as pictures), Thief Gloves steal two, and Backflip makes him invulnerable.' },
      { character: 'red-mage', text: 'Her first skill changes with her aether: Sword Slice for green, Fira for red, Thundera for blue, Blizzard for white (1 turn cooldown). Damage skills improve her other skills next turn and the others improve her damage. Cure now cleanses afflictions.' },
      { character: 'white-mage', text: 'The healer: Silence shuts down an enemy\'s non-damage effects, Regen heals and cleanses your whole team for 2 turns (3 turn cooldown), Life can bring back a fallen ally and Blink makes her or an ally invulnerable.' },
      { character: 'black-mage', text: 'Rolls a new affinity every turn, Fire, Frost or Lightning, and a spell that matches it hits 10 harder.' },
      { character: 'vampire-lord', text: 'The first boss and the first mission character. The new Missions button shows how far you are. He steals health, and enemies at 50 health or less suffer more from his skills.' },
      {
        title: 'Final Fantasy I names',
        image: { src: 'art/news-ffi-names.jpg', alt: 'Character select and a battle on a phone, with (FFI) after every Final Fantasy I name' },
        text: 'Every character from Final Fantasy I now has (FFI) at the end of their name, so the six job characters are Warrior (FFI), Black Belt (FFI), Thief (FFI), Red Mage (FFI), White Mage (FFI) and Black Mage (FFI), and the boss is Vampire Lord (FFI).',
      },
      {
        title: 'Music',
        image: { src: 'art/news-music.jpg', alt: 'On a phone: the sound box on character select, and the note and speaker button in battle that opens the same controls in a window' },
        text: 'Character select plays Moonwell Sanctuary, battles a new battle theme, and a win or loss a victory or defeat fanfare. Music and sounds each have mute and volume on character select and in battle, where phones open them from the note and speaker button.',
      },
      {
        title: 'Sounds',
        image: { src: 'art/news-sounds.jpg', alt: 'The sound box on character select and the victory screen with a finished mission, both of which now play Final Fantasy I sounds' },
        text: 'Buttons and menus now play Final Fantasy I sounds: taps, the equip sound as someone joins your team, a buzz for what you can\'t do, the encounter sound as a battle starts, and victory, defeat and mission sounds.',
      },
      {
        title: 'Skill sounds',
        image: { src: 'art/news-skill-sounds.jpg', alt: 'The Warrior using Sword Slash in a battle on a phone' },
        text: 'Every skill now plays its own Final Fantasy I sound as it\'s used: Fire, Blizzard, Thunder, Cure, Life and the other spells sound like the originals, swords slash, fists hit and the Vampire Lord turns into bats.',
      },
      {
        title: 'Confirm turn',
        image: { src: 'art/news-confirm-turn.jpg', alt: 'The Confirm turn window on a phone: two random costs paid with aether picked by hand, and three skills in a row in the order they will be used' },
        text: 'Ending a turn now always opens the Confirm turn window. You pick which aether pays each random cost yourself (press a picked one to put it back), and drag your skills left or right to set their order: the one on the left is used first.',
      },
      {
        title: 'Effect names over heads',
        image: { src: 'art/news-effect-names.jpg', alt: 'A battle on a phone: Costs Up over the Warrior, and Stunned over the sleeping Red Mage and the enemy Thief' },
        text: 'When an enemy puts a harmful effect on a character, like Stunned (sleep shows as Stunned too), Silenced or Bleeding, its name now pops up over their head and stays until it ends. With more than one, the names take turns, marked 1/3, 2/3.',
      },
      {
        title: 'Classic battle layout and rank hats',
        image: { src: 'art/news-classic-layout.jpg', alt: 'The classic battle layout on a phone and a computer, with rank hats on every face, and the eleven rank hats' },
        text: 'Battles have a second layout: the classic arena screen in blue boxes. Pick Modern or Classic under Match options or in the battle menu. Faces wear their player\'s rank hat, a new one every 5 levels, and the Crystal Sovereign for the number one player.',
      },
      {
        title: 'Enemy rank hats',
        image: { src: 'art/news-enemy-hats.jpg', alt: 'Practice battles in the classic layout on a phone and a computer, with Red Mage rank hats on both teams\' faces' },
        text: 'In the classic layout the enemy team now wears rank hats too. Ranked and Quick opponents wear the hat of their level, and the computer in Practice wears the same hat as you.',
      },
      {
        title: 'Smooth character art',
        image: { src: 'art/news-smooth-art.jpg', alt: 'The White Mage on character select on a phone, with Character art set to Pixel and then to Smooth' },
        text: 'Pick Pixel or Smooth art under Match options, in the battle menu or on Characters & Skills. Smooth shows faces, skill pictures, full bodies and rank hats from the original art. Battle animations stay pixel art.',
      },
      {
        title: 'Hide the battlefield',
        image: { src: 'art/news-hide-battlefield.jpg', alt: 'Battles on phones with the battlefield hidden in the modern and classic layouts, and the Battlefield switch under Match options' },
        text: 'Battles can now be played without the characters fighting on the battlefield: pick Battlefield Hide under Match options, or press Hide Battlefield in the battle menu. Effect names like Stunned then show on the character\'s face instead of over their head.',
      },
      {
        title: 'Enemy aether is hidden',
        image: { src: 'art/news-hidden-aether.jpg', alt: 'The opponent box on a phone in the modern and classic layouts, showing the enemy\'s record, team health and characters with no aether' },
        text: 'You no longer see how much aether your opponent has. Their box still shows their record, team health and characters, and your own aether shows as before.',
      },
      {
        title: 'Stolen aether',
        image: { src: 'art/news-aether-steal.jpg', alt: 'A battle on a phone: a big glowing Red Aether gem flying from the enemy Thief to your aether bar as your Thief\'s Mana Potion steals it, with "You stole 1 Red Aether" in the info box' },
        text: 'When a skill steals or removes aether, like Mana Potion, Lich Drain or Vampire Bite, the gem itself now flies across, labelled with its colour, and that colour flashes in your aether bar. Recent moves name it too. The enemy\'s aether stays hidden.',
      },
      {
        title: 'Titles: Job and Boss',
        image: { src: 'art/news-titles.jpg', alt: 'Character select on a phone with Warrior titled Job, and Vampire Lord and Lich titled Boss under their names' },
        text: 'Every character now has a title under their name: the six heroes are Job, and Vampire Lord and Lich are Boss. It shows on character select, in battle when you press a character, on Characters & Skills and in news posts. Missions now call them bosses too.',
      },
      {
        title: 'Sleep',
        character: 'black-mage',
        skills: ['black-mage-sleep'],
        text: 'A sleeping character\'s skills are stunned and their cooldowns are paralyzed: turns spent asleep don\'t count, and cooldowns pick up where they stopped once they wake. The next damaging skill still deals 10 more, and any damage wakes them.',
      },
      {
        title: 'Skill classes',
        image: { src: 'art/news-classes.jpg', alt: 'The Vampire Lord\'s effects paused while he is stunned, and the class picker in the character editor' },
        items: [
          'Every skill now has a damage class (Physical, Magical, Mental, Affliction or Tactical), an action type (Instant, Ongoing, Control or Channeled) and any tags. Each character\'s page explains the classes their skills use.',
          'Instant effects keep going even if their user is stunned or the target becomes invulnerable. Ongoing (the new name for Action) pauses instead, Control ends, and Channeled also ends when its user uses a new skill.',
          'Ongoing, Control and Channeled effects end when their user dies. Soulbound ones do too. Bypassing ignores invulnerability, Uncounterable and Unreflectable get past counters and reflects, True can\'t be ignored and Invisible is hidden from the enemy.',
          'Flurry of Punches now keeps hitting an enemy who becomes invulnerable. Vampire Claw ends if its target becomes invulnerable or the Vampire Lord is stunned, and Regen ends if the White Mage is stunned or dies.',
          'Swarm of Bats pauses while the Vampire Lord is stunned. Sleep is Bypassing, improved Thundera becomes Bypassing and improved Sword Slice becomes Uncounterable and Unreflectable.',
        ],
      },
      {
        title: 'Characters & Skills page',
        image: { src: 'art/news-characters.jpg', alt: 'The Characters & Skills page on a phone, and the character editor open on the Black Mage\'s Ice' },
        items: [
          'Every character has a page of their own at Characters & Skills: their story, how to unlock them, their passive and every skill with its aether, cooldown and classes. Open it from Characters on the homepage or SKILLS in the arena.',
          'Administrators can edit any character there: pictures, names, descriptions, aether costs, cooldowns, classes and the numbers skills use, like damage, healing and turns.',
          'Saved changes reach new battles and every page straight away. Changing a number changes it in the description too, and Undo all saved changes puts a character back as they were first made.',
          'Every mission character has Unlocked for admins and Unlocked for testers switches there. Switched on, that group can play the character without doing the mission; everyone else still unlocks them with it. Testers start with every switch on.',
        ],
      },
      {
        title: 'Character Maker',
        image: { src: 'art/news-maker.jpg', alt: 'The Character Maker on a phone: the list of characters, and a skill\'s effects with who each one lands on' },
        items: [
          'Administrators can build new characters at Character Maker: every effect in the game, who each one lands on (one enemy, two, a random enemy, a random different enemy, all enemies, your team, yourself and more) and the skill classes.',
          'Every effect and target has a short explanation, and a ? beside a field explains it in more detail. Effects can wait on conditions, like the target having an effect, and skills can aim at two or random enemies.',
          'Try it starts a practice battle with the draft. When it is ready it waits for art, and kito adds the pictures and animations before launching it into the game with a news post.',
          'Rework any character in the game from how they play now. The game keeps the current version until the Rework launches, and kito can roll it back. Made characters can have a mission with objectives set right there.',
          'Only kito can add the art, launch a character or a Rework, roll a Rework back or take a made character out. Other administrators can still make, rework, save and send characters to kito.',
        ],
      },
      {
        title: 'Ranked and Quick games',
        image: { src: 'art/news-online.jpg', alt: 'A Ranked game on a phone, with the opponent\'s level and record in the box under the battlefield' },
        items: [
          'Ranked Game and Quick Game now sit beside Practice and Local Game. You are matched with another player searching for the same kind of game, and Cancel takes you out of the search.',
          'If nobody else is searching after 20 seconds, you meet one of the opponents from the other arenas\' queues, with their name, picture, level and record.',
          'Ranked wins and losses give or take experience, the same amounts as Shinobi Arena, and your Ranked level and record show under Match options. Quick games keep no record.',
          'Practice, Quick and Ranked wins with a job character all count toward the Vampire Lord\'s mission. If you close the page during a battle, opening it again puts you back in.',
          'Every turn still has 60 seconds, and a turn that runs out passes with nothing used. You can surrender on either player\'s turn.',
        ],
      },
      {
        title: 'Character select',
        image: { src: 'art/news-character-select.jpg', alt: 'Character select on a phone, with the Warrior\'s full body picture and skills' },
        text: 'Every starter has pixel art: a face, a full body picture and a picture for every skill. Character select has a new pixel look. On computers the character details now scroll, so long kits can be read in full, and all seven faces fit in one row.',
      },
      {
        title: 'Battles',
        image: { src: 'art/news-battle.jpg', alt: 'A battle on a phone: both teams facing each other on the castle battlefield' },
        items: [
          'Both teams face each other on a castle battlefield and act out every skill.',
          'Classic blue menus in a pixel font, with the timer and your aether at the top.',
          'Aim a skill and that character\'s other skills grey out. Its picture waits on the target with a gold edge until you press Confirm.',
          'While you aim a skill, press anywhere on a character\'s card to pick them: their face, effect boxes, name or health bar.',
          'Health bars fade from green through yellow to red.',
          'Random aether is a black crystal, cooldowns count only your own turns and pictures stay loaded.',
          'A skill on cooldown shows the turns left as a big number in the middle of its picture.',
          'Numbers and game terms stand out in every description.',
          'On computers, each character\'s six effect boxes sit in one row.',
          'A character now falls only after the hit that finishes them has landed and their health bar has dropped.',
        ],
      },
      {
        title: 'On phones',
        image: { src: 'art/news-battle-phone.jpg', alt: 'The skills and the Confirm button under a phone battle' },
        items: [
          'The whole battle fits on one screen, with slim team panels beside the battlefield.',
          'The last four moves show under the Selected Move box, blue for yours and red for theirs.',
          'Recurring damage shows under the skill that caused it in Recent Moves. The Battle Log still records every hit.',
          'Press any character to see every effect on them, who it came from and how many turns are left. Effects they put on themselves say From self.',
          'Before you pick, that box shows your opponent: their record and team health.',
          'Every character, and the enemy team\'s faces, look toward the other team.',
        ],
      },
      {
        title: 'A homepage of its own',
        image: { src: 'art/news-homepage.jpg', alt: 'The Final Fantasy Arena homepage on a phone' },
        text: 'Final Fantasy Arena has its own homepage at /final-fantasy, laid out like the other arenas\' homepages, and every arena switch has a Final Fantasy button. Its blue menus are now plain, without the fine diagonal lines, so they are easier on the eyes.',
      },
    ],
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
