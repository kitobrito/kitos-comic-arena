'use strict';

const title = 'Shinobi Arena: Chiriku (S) Peaceful Palm adjustment';
const key = 'shinobi-peaceful-palm-news-v2';
const id = '6a211c110000000000000018';
const paragraphs = [
    'During Thousand-Armed Murder, Peaceful Palm grants each ally, including Chiriku, 15 destructible defense for 1 turn and deals 15 damage to each enemy.',
    'Chiriku also has a new portrait.'
];

module.exports = async function publishShinobiPeacefulPalmNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/chiriku-(s)', skills: ['Peaceful Palm'] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
