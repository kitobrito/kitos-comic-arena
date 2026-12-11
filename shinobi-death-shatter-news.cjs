'use strict';

const title = 'Fallen characters now shatter';
const key = 'shinobi-death-shatter-news-v1';
const id = '6a211c110000000000000046';
const paragraphs = [
    'When a character dies in battle, their portrait now lifts up, cracks down the middle and shatters into pieces that fade away. Afterwards their greyed-out portrait stays on the board with a painted red X, so you can still see who has fallen.',
];

module.exports = async function publishShinobiDeathShatterNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
