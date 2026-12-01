'use strict';

// The Shinobi Arena news post: the launch announcement plus the December 1 update.
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena launch and December 1 update';
const key = 'shinobi-arena-launch-news-v4';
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

const update = [
    'December 1 update',
    'New character, 5th Gate Rock Lee: Skyward Kick leaves an enemy unable to reduce damage or become invulnerable for 2 turns, Airborne Taijutsu protects Lee from non-affliction skills, Bandage Wrap Catch sets up an 80-damage Final Lotus, 5th Gate Agility dodges one skill, and Muscle Destruction makes every skill cost Lee a growing share of his health. Unlock him through the new Genin mission, The Hidden Lotus, or buy him in the Store.',
    'Levels and ranks: ladder games now earn experience, and experience raises your level from 1 to 50, the same way as Comic and Pokémon Arena. Every 5 levels is a new rank: Academy Student, Genin, Chuunin, Missing-Nin, ANBU, Jounin, the returning Sannin, Jinchuuriki, Akatsuki and Kage. The six best Kage on the ladder earn their own titles and hats: #1 Ten-Tails Jinchuuriki, #2 Hokage, #3 Tsuchikage, #4 Raikage, #5 Mizukage and #6 Kazekage. Every rank has its own hat, 16 in all. Existing records were converted to experience.',
    'Mission ranks: Edo Tensei Torune is a Jounin mission; Shinobi Alliance Ohnoki, Darui and A are Sannin missions; ET Mokuton Madara and Edo Tensei Susanoo Madara are Jinchuuriki missions.',
    'Rock Lee rework: Drop Kick replaces Fifth Gate Opening and Final Lotus. High Speed Taijutsu costs 1 random chakra, stacks, and powers up Front Lotus and Drop Kick (not itself); Front Lotus and Drop Kick have a 1-turn cooldown.',
    'Balance: Shinobi Alliance Ohnoki’s Stone Golem Guardian gives him 50% unpierceable damage reduction for 2 turns while redirecting, costs 2 turns less when it rebuilds the golem, and a Skyscraper kill now rebuilds the golem at 15 destructible defense; Massive Cube now says Skyscraper costs 1 random chakra instead of 1 genjutsu after it. Shinobi War Might Guy’s Twin Dragons costs 1 random chakra, and his 7th Gate lasts 2 turns and then deals 20 affliction damage. Shinobi Alliance Darui’s Soul Cutter deals 20 damage.',
    'Roles: every character’s role now names their play style instead of a generic Damage label: Assassin, Spiker, AoE, Afflicter, Piercer, Scaler, Drainer, Remover, Controller, Counter, Disruptor, Healer, Protector, Support, Bruiser, Tank, Damage or Hybrid. The Characters & Skills page can filter by role, and the manual explains each one.',
    'Art: new face pictures for Edo Tensei Susanoo Madara, ET Mokuton Madara and Shinobi Alliance Ohnoki, and mission pictures for The Forest Reborn and The Hidden Lotus. Every mission on the Missions page now shows its picture.',
    'Missions and menus: missions progress from every finished match, including local, quick, ladder, private and bot games and wins by surrender. The Missions and Store panels close when you tap outside them, and long names in the character window shrink to fit.',
    'Phones: a double tap no longer zooms the page, a two-finger pinch zooms on every screen in all three arenas, and the game no longer shrinks away while you are zoomed in.',
];

module.exports = async function publishShinobiLaunchNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;

    const publishedAt = new Date();
    const paragraphs = [...launch, ...update];
    const blocks = [
        ...launch.map(text => ({ type: 'paragraph', text })),
        { type: 'divider' },
        ...update.slice(0, 2).map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/assets/images/ShinobiArena/news/hidden-lotus.jpg', alt: 'The Hidden Lotus mission: Rock Lee opening the gates' },
        { type: 'paragraph', text: update[2] },
        { type: 'image', src: '/assets/images/ShinobiArena/news/rank-hats-by-rank.jpg', alt: 'All 16 Shinobi Arena hats in rank order, shown on Naruto' },
        ...update.slice(3).map(text => ({ type: 'paragraph', text })),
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
