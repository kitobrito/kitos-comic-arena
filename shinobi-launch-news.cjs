'use strict';

// The Shinobi Arena news post: the launch announcement plus the December 1 update.
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena launch and December 1 update';
const key = 'shinobi-arena-launch-news-v16';
const releases = [
    ['comic', '6a211c110000000000000001'],
    ['pokemon', '6a211c110000000000000002'],
];

const launch = [
    'Shinobi Arena is open. Use your existing account to build a three-shinobi squad, play Ranked or Quick games, or challenge a friend by username.',
    'The launch adds seven fighters, character unlocks through missions or ranked points, in-match chat, and recovery for active battles after a server restart.',
    'Shinobi battles show both players’ rank hats, let you inspect enemy skills, and include click and battle sounds with background music off by default.',
    'In the Naruto Arena layout for Comic and Pokémon, Confirm Turn now accepts taps when no random energy remains, and full HP fills the green health bar.',
];

// The December 1 update: [text, picture or null, character change(s) or nothing]. A character change shows
// that character's face (linking to their character page) and the changed skills exactly as they
// appear on the Characters & Skills page.
const character = (slug, ...skills) => ({ type: 'character', id: '/chars/' + slug, skills });
const update = [
    ['December 1 update', null],
    ['New character, Rehabilitated Obito (S): Left-Eye Kamui and Right-Eye Kamui send enemy skills into a Space-Time Rift, which the enemy must spend a turn escaping or lose that skill for good (and it costs more each turn they wait). Abandoned and Forgotten then removes a character who lost a skill from the battle for 3 turns, and Kamui Save protects Obito or an ally, all at a cost to Obito’s own health. Unlock him with the Jinchuuriki-rank mission Obito’s Redemption, played with Uchiha Obito (S).',
        ['/assets/images/ShinobiArena/news/obitos-redemption.jpg', 'Obito’s Redemption mission: Obito and Sakura'],
        character('rehabilitated-obito-(s)', 'Left-Eye Kamui', 'Right-Eye Kamui', 'Abandoned and Forgotten', 'Kamui Save',
            'Passive: Mangekyo Overexertion', 'Space-Time Rift')],
    ['New character, Uchiha Obito (S): Wood Style Absorb steals health (and chakra if the enemy keeps acting), Kamui Transport hits through invulnerability and seals an enemy away from every skill until the end of Obito’s next turn, Wild Wave Blast Dance burns invulnerable enemies for 35 affliction, and Uchiha Style Barrier punishes the next 3 attacks on Obito or an ally. Unlock him with the Sannin-rank mission The Man Behind the Mask, or buy him with points.',
        ['/assets/images/ShinobiArena/news/man-behind-the-mask.jpg', 'The Man Behind the Mask mission: Uchiha Obito unmasked'],
        character('uchiha-obito-(s)', 'Wood Style Absorb', 'Kamui Transport', 'Wild Wave Blast Dance', 'Uchiha Style Barrier')],
    ['New character, 5th Gate Rock Lee: Skyward Kick leaves an enemy unable to reduce damage or become invulnerable for 2 turns, Airborne Taijutsu protects Lee from non-affliction skills, Bandage Wrap Catch sets up an 80-damage Final Lotus, 5th Gate Agility dodges one skill, and Muscle Destruction makes every skill cost Lee a growing share of his health. Unlock him through the new Genin mission, The Hidden Lotus, or buy him in the Store.',
        ['/assets/images/ShinobiArena/news/hidden-lotus.jpg', 'The Hidden Lotus mission: Rock Lee opening the gates'],
        character('5th-gate-rock-lee', 'Skyward Kick', 'Airborne Taijutsu', 'Bandage Wrap Catch', '5th Gate Agility',
            'Final Lotus', 'Passive: Muscle Destruction')],
    ['Levels and ranks: ladder games now earn experience, and experience raises your level from 1 to 50, the same way as Comic and Pokémon Arena. Every 5 levels is a new rank: Academy Student, Genin, Chuunin, Missing-Nin, ANBU, Jounin, the returning Sannin, Jinchuuriki, Akatsuki and Kage. The six best Kage on the ladder earn their own titles and hats: #1 Ten-Tails Jinchuuriki, #2 Hokage, #3 Tsuchikage, #4 Raikage, #5 Mizukage and #6 Kazekage. Every rank has its own hat, 16 in all. Existing records were converted to experience.',
        ['/assets/images/ShinobiArena/news/rank-hats-by-rank.jpg', 'All 16 Shinobi Arena hats in rank order, shown on Naruto']],
    ['Mission ranks: Edo Tensei Torune is a Jounin mission; Shinobi Alliance Ohnoki, Darui and A are Sannin missions; ET Mokuton Madara and Edo Tensei Susanoo Madara are Jinchuuriki missions.', null],
    ['Rock Lee rework: Drop Kick replaces Fifth Gate Opening and Final Lotus. High Speed Taijutsu costs 1 random chakra, stacks, and powers up Front Lotus and Drop Kick (not itself); Front Lotus and Drop Kick have a 1-turn cooldown.',
        null, character('rock-lee', 'High Speed Taijutsu', 'Front Lotus', 'Drop Kick')],
    ['Shinobi Alliance Ohnoki: Stone Golem Guardian gives him 50% unpierceable damage reduction for 2 turns while redirecting and costs 2 turns less when it rebuilds the golem; a Skyscraper kill rebuilds the golem at 15 destructible defense; Massive Cube now says Skyscraper costs 1 random chakra instead of 1 genjutsu after it; Skyscraper is a Control skill, so it is cancelled if the enemy becomes invulnerable or Ohnoki is stunned before the mark ends.',
        null,
        character('shinobi-alliance-ohnoki-(s)', 'Stone Golem Guardian', 'Dust Release: Massive Cube', 'Dust Release: Skyscraper')],
    ['Shinobi War Might Guy: Twin Dragons is now Elbow Combo and Nunchuku Defense is now Gate Opening (same effects, new pictures); Elbow Combo costs 1 random chakra, and his 7th Gate lasts 2 turns and then deals 20 affliction damage.',
        null, character('shinobi-war-might-guy-(s)', 'Elbow Combo', 'Daytime Tiger', 'Gate Opening', '7th Gate')],
    ['Shinobi Alliance Darui: Soul Cutter deals 20 damage.', null, character('shinobi-alliance-darui-(s)', 'Soul Cutter')],
    ['Edo Tensei Torune: infected fighters now spread a weaker infection when they use a Melee skill, and to anyone who uses a helpful skill on them. Beetle Armor’s damage reduction stacks up to 2 times, and all of his skill text is simpler.',
        null, character('edo-tensei-torune-aburame-(s)', 'Nano Beetles Cloud', 'Kunai Swipe', 'Beetle Armor', 'Insect Retrieval',
            'Passive: Venomous Nano-Sized Insects')],
    ['Shinobi Alliance A: Shocking Rush now deals piercing damage, and Lightning Straight deals normal damage.', null,
        character('shinobi-alliance-a-(s)', 'Shocking Rush', 'Lightning Straight')],
    ['Hoshigaki Kisame (S) rework: 1000 Hungry Sharks gives Kisame 5 permanent unpierceable damage reduction and deals 10 piercing damage to any enemy who attacks him or loses chakra, then turns into Samehada Ravage (25 piercing damage and removes a bloodline or ninjutsu chakra). Shark Bomb punishes an enemy’s harmful skills for 2 turns, Super Shark Bomb hits every enemy and drains their chakra, and Samehada Guard is now Samehada Heal: invulnerable for 1 turn, healing 15 health if Kisame drained chakra last turn. New face, Samehada Heal and Samehada Ravage pictures.',
        null, character('hoshigaki-kisame-(s)', '1000 Hungry Sharks', 'Shark Bomb', 'Super Shark Bomb', 'Samehada Heal',
            'Samehada Ravage')],
    ['Samehada Fusion Kisame (S) is now Shark Form Kisame (S), with a new kit: Predatory Bite, Shark Spines (steals health and helpful effects and stuns chakra drain skills), Super Explosive Water Shockwave (delays the enemy team’s harmful skills), Whirlwind Spin (throws Kisame’s harmful effects onto an enemy, or cleanses Kisame and an ally, with 35% damage reduction) and the new Passive: Samehada Fusion. After the Shockwave, Predator Hunting takes its place until used: it marks a random enemy and steals 15 health from them each turn for 3 turns, through invulnerability, while Kisame ignores stuns. New face and skill pictures.',
        null, character('samehada-fusion-kisame-(s)', 'Predatory Bite', 'Shark Spines', 'Super Explosive Water Shockwave',
            'Whirlwind Spin', 'Passive: Samehada Fusion', 'Predator Hunting')],
    ['Uchiha Itachi rework: Mangekyou Sharingan now lets Itachi and an ally reflect 30% of enemy damage for 2 turns and improves his other skills. Amaterasu burns one enemy for 2 turns and grows permanently each turn they use a new skill. Tsukuyomi halves an enemy’s damage, makes their skills cost 1 extra genjutsu and punishes every turn they don’t use a new skill. Sharingan Insight is now Exploding Shadow Clone: a counter on Itachi, or a delayed bomb on an enemy. New Exploding Shadow Clone picture.',
        null, character('uchiha-itachi', 'Mangekyou Sharingan', 'Amaterasu', 'Tsukuyomi', 'Exploding Shadow Clone')],
    ['ET Mokuton Madara: Great Forest Fire deals normal damage that cannot be increased, instead of affliction damage.', null,
        character('et-mokuton-madara-(s)', 'Great Forest Fire')],
    ['Roles: every character’s role now names their play style instead of a generic Damage label: Assassin, Spiker (one skill deals 50+ damage), AoE, Afflicter, Piercer, Scaler, Drainer, Remover, Controller, Counter, Disruptor, Healer, Protector, Support, Bruiser, Tank, Damage or Hybrid. Every character was checked by hand against their skills. The Characters & Skills page can filter by role, and the manual explains each one.', null],
    ['Art: new face pictures for Edo Tensei Susanoo Madara, ET Mokuton Madara and Shinobi Alliance Ohnoki, and mission pictures for The Forest Reborn and The Hidden Lotus. Every mission on the Missions page now shows its picture.', null,
        [character('edo-tensei-susanoo-madara-(s)'), character('et-mokuton-madara-(s)')]],
    ['Missions and menus: missions progress from every finished match, including local, quick, ladder, private and bot games and wins by surrender. The Missions and Store panels close when you tap outside them, and long names in the character window shrink to fit.', null],
    ['Phones: a double tap no longer zooms the page, a two-finger pinch zooms on every screen in all three arenas, and the game no longer shrinks away while you are zoomed in.', null],
];

module.exports = async function publishShinobiLaunchNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;

    const publishedAt = new Date();
    const paragraphs = [...launch, ...update.map(([text]) => text).filter(Boolean)];
    const blocks = [
        ...launch.map(text => ({ type: 'paragraph', text })),
        { type: 'divider' },
        ...update.flatMap(([text, picture, change]) => [
            ...(text ? [{ type: 'paragraph', text }] : []),
            ...(picture ? [{ type: 'image', src: picture[0], alt: picture[1] }] : []),
            ...(change ? [change].flat() : []),
        ]),
        { type: 'link', text: 'See every character and role', href: '/shinobi-charactersandskills' },
        { type: 'link', text: 'Read about ranks and roles in the manual', href: '/shinobi-manual' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    for (const [arena, id] of releases) {
        await news.updateOne({ _id: new ObjectId(id) }, {
            $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
            $setOnInsert: { arena, author: 'Arena Team', createdAt: publishedAt },
        }, { upsert: true });
    }
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
