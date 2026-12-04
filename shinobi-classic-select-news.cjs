'use strict';

// Shinobi Arena news: the skills scroll in the Classic character select sits where you can read it.
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena: the skills scroll is easier to read';
const key = 'shinobi-classic-select-news-v1';
const id = '6a211c110000000000000012';
const paragraphs = [
    'Fixed: in the Classic character select, tapping or clicking a character opened their skills and description up at the very top of the screen, over the logo, where on a phone it was often cut off. It now opens over the Select Your Character panel, just under the header, on computers and phones.',
];

module.exports = async function publishShinobiClassicSelectNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
