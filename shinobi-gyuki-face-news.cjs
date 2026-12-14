'use strict';

const title = 'Shinobi Arena: Gyuki has a new face picture';
const key = 'shinobi-gyuki-face-news-v1';
const id = '6a211c110000000000000067';
const paragraphs = [
    'Gyuki, the Eight-Tailed Beast, has a new face picture. It shows on the character select, in battle, on the Characters & Skills page and in the news. His skills are unchanged.',
];

module.exports = async function publishShinobiGyukiFace(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/gyuki', skills: [] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
