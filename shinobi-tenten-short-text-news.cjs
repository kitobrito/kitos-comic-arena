'use strict';

const title = 'Shinobi Arena: Shorter skill text for Tenten';
const key = 'shinobi-tenten-short-text-news-v1';
const id = '6a211c110000000000000048';
const paragraphs = [
    'Tenten\'s four skill descriptions are now about half as long and easier to read. Every number is still there, including the odds for each weapon Weapon Scroll: Endless Arsenal can throw. Her skills work exactly as before.',
];

module.exports = async function publishShinobiTentenShortTextNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/tenten', allSkills: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
