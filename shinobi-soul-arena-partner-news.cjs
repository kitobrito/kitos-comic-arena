'use strict';

// News for our new partner site, Soul-Arena Remake. Its banner now sits on the left side of every Shinobi page.
const title = 'New partner: Soul-Arena Remake';
const key = 'shinobi-soul-arena-partner-news-v1';
const id = '6a211c110000000000000082';
const paragraphs = [
    'Shinobi Arena has a new partner: Soul-Arena Remake! You can find its banner in the new Partners box on the left side of every Shinobi page.',
    'Click the banner (here or on the left) to visit Soul-Arena Remake. It opens in a new tab, so your Shinobi Arena page stays right where you left it.',
    'On phones, the left-side panel moves below the news, and the Partners box is at the end of it.',
];

module.exports = async function publishShinobiSoulArenaPartner(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 1).map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/assets/images/ShinobiArena/partners/soul-arena.webp', alt: 'Soul-Arena Remake',
            href: 'https://soul-arena.online/' },
        ...paragraphs.slice(1).map(text => ({ type: 'paragraph', text })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
