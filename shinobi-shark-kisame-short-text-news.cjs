'use strict';

const title = 'Shinobi Arena: Shorter skill text for Kisame Hoshigaki (Shark Form)';
const key = 'shinobi-shark-kisame-short-text-news-v1';
const id = '6a211c1100000000000000a7';
const paragraphs = [
    'Kisame Hoshigaki (Shark Form)\'s skill descriptions are now about a third shorter and quicker to read. Every number, duration and effect is still there, and his skills work exactly as before.',
];

module.exports = async function publishShinobiSharkKisameShortTextNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/samehada-fusion-kisame-(s)', allSkills: true },
        { type: 'link', text: 'Open Shinobi Characters and Skills', href: '/shinobi-charactersandskills' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
