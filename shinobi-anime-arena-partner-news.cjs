'use strict';

// News for our partner Anime Arena joining the Partners box on the left side of every Shinobi page.
const title = 'New partner: Anime Arena';
const key = 'shinobi-anime-arena-partner-news-v1';
const id = '6a211c110000000000000084';
const paragraphs = [
    'Anime Arena, already a partner on the Comic and Pokémon pages, now has its banner in the Partners box on the left side of every Shinobi page too, right under Soul-Arena Remake.',
    'Click the banner (here or on the left) to try Anime Arena. It opens in a new tab, so your Shinobi Arena page stays right where you left it.',
    'Fixed: the Anime Arena banner on the Comic and Pokémon home page now goes to Anime Arena\'s new site too, instead of its old page.',
];

module.exports = async function publishShinobiAnimeArenaPartner(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 1).map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/assets/images/animearenalogo.png', alt: 'Anime Arena', href: 'https://anime-arena.live/' },
        ...paragraphs.slice(1).map(text => ({ type: 'paragraph', text })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
