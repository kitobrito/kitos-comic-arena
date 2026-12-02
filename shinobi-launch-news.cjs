'use strict';

// The Shinobi Arena news post: the launch announcement plus the December 1 update.
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena launch and December 1 update';
const key = 'shinobi-arena-launch-news-v7';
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

// The December 1 update: [text, picture or null]. Character changes show that character's skills
// exactly as they appear on the Characters & Skills page.
const skills = file => `/assets/images/ShinobiArena/news/skills-${file}.jpg`;
const update = [
    ['December 1 update', null],
    ['New character, 5th Gate Rock Lee: Skyward Kick leaves an enemy unable to reduce damage or become invulnerable for 2 turns, Airborne Taijutsu protects Lee from non-affliction skills, Bandage Wrap Catch sets up an 80-damage Final Lotus, 5th Gate Agility dodges one skill, and Muscle Destruction makes every skill cost Lee a growing share of his health. Unlock him through the new Genin mission, The Hidden Lotus, or buy him in the Store.',
        ['/assets/images/ShinobiArena/news/hidden-lotus.jpg', 'The Hidden Lotus mission: Rock Lee opening the gates']],
    ['', [skills('5th-gate-rock-lee'), '5th Gate Rock Lee’s skills']],
    ['Levels and ranks: ladder games now earn experience, and experience raises your level from 1 to 50, the same way as Comic and Pokémon Arena. Every 5 levels is a new rank: Academy Student, Genin, Chuunin, Missing-Nin, ANBU, Jounin, the returning Sannin, Jinchuuriki, Akatsuki and Kage. The six best Kage on the ladder earn their own titles and hats: #1 Ten-Tails Jinchuuriki, #2 Hokage, #3 Tsuchikage, #4 Raikage, #5 Mizukage and #6 Kazekage. Every rank has its own hat, 16 in all. Existing records were converted to experience.',
        ['/assets/images/ShinobiArena/news/rank-hats-by-rank.jpg', 'All 16 Shinobi Arena hats in rank order, shown on Naruto']],
    ['Mission ranks: Edo Tensei Torune is a Jounin mission; Shinobi Alliance Ohnoki, Darui and A are Sannin missions; ET Mokuton Madara and Edo Tensei Susanoo Madara are Jinchuuriki missions.', null],
    ['Rock Lee rework: Drop Kick replaces Fifth Gate Opening and Final Lotus. High Speed Taijutsu costs 1 random chakra, stacks, and powers up Front Lotus and Drop Kick (not itself); Front Lotus and Drop Kick have a 1-turn cooldown.',
        [skills('rock-lee'), 'Rock Lee’s skills']],
    ['Shinobi Alliance Ohnoki: Stone Golem Guardian gives him 50% unpierceable damage reduction for 2 turns while redirecting and costs 2 turns less when it rebuilds the golem; a Skyscraper kill rebuilds the golem at 15 destructible defense; Massive Cube now says Skyscraper costs 1 random chakra instead of 1 genjutsu after it.',
        [skills('alliance-ohnoki'), 'Shinobi Alliance Ohnoki’s skills']],
    ['Shinobi War Might Guy: Twin Dragons costs 1 random chakra, and his 7th Gate lasts 2 turns and then deals 20 affliction damage.',
        [skills('war-might-guy'), 'Shinobi War Might Guy’s skills']],
    ['Shinobi Alliance Darui: Soul Cutter deals 20 damage.', [skills('alliance-darui'), 'Shinobi Alliance Darui’s skills']],
    ['Edo Tensei Torune: infected fighters now spread a weaker infection when they use a Melee skill, and to anyone who uses a helpful skill on them.',
        [skills('edo-torune'), 'Edo Tensei Torune’s skills']],
    ['Shinobi Alliance A: Lightning Straight deals piercing damage.', [skills('alliance-a'), 'Shinobi Alliance A’s skills']],
    ['Hoshigaki Kisame (S) rework: 1000 Hungry Sharks gives Kisame 5 permanent unpierceable damage reduction and deals 10 piercing damage to any enemy who attacks him or loses chakra, then turns into Samehada Ravage (25 piercing damage and removes a bloodline or ninjutsu chakra). Shark Bomb punishes an enemy’s harmful skills for 2 turns, Super Shark Bomb hits every enemy and drains their chakra, and Samehada Guard is now Samehada Heal: invulnerable for 1 turn, healing 15 health if Kisame drained chakra last turn. New face, Samehada Heal and Samehada Ravage pictures.',
        [skills('hoshigaki-kisame-s'), 'Hoshigaki Kisame (S)’s skills']],
    ['Samehada Fusion Kisame (S) is now Shark Form Kisame (S), with a new kit: Predatory Bite, Shark Spines (steals health and helpful effects and stuns chakra drain skills), Super Explosive Water Shockwave (delays the enemy team’s harmful skills), Whirlwind Spin (throws Kisame’s harmful effects onto an enemy, or cleanses Kisame and an ally, with 35% damage reduction) and the new Passive: Samehada Fusion. New face and skill pictures.',
        [skills('shark-form-kisame-s'), 'Shark Form Kisame (S)’s skills']],
    ['Roles: every character’s role now names their play style instead of a generic Damage label: Assassin, Spiker (one skill deals 50+ damage), AoE, Afflicter, Piercer, Scaler, Drainer, Remover, Controller, Counter, Disruptor, Healer, Protector, Support, Bruiser, Tank, Damage or Hybrid. Every character was checked by hand against their skills. The Characters & Skills page can filter by role, and the manual explains each one.', null],
    ['Art: new face pictures for Edo Tensei Susanoo Madara, ET Mokuton Madara and Shinobi Alliance Ohnoki, and mission pictures for The Forest Reborn and The Hidden Lotus. Every mission on the Missions page now shows its picture.', null],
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
        ...update.flatMap(([text, picture]) => [
            ...(text ? [{ type: 'paragraph', text }] : []),
            ...(picture ? [{ type: 'image', src: picture[0], alt: picture[1] }] : []),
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
