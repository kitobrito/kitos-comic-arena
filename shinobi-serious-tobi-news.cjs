'use strict';

const title = 'Shinobi Arena: Tobi (S) becomes Serious Tobi (S)';
const key = 'shinobi-serious-tobi-news-v1';
const id = '6a211c110000000000000020';
const paragraphs = [
    'Tobi (S) is now Serious Tobi (S) and has a new portrait.',
];

module.exports = async function publishShinobiSeriousTobiNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/tobi-(s)' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
