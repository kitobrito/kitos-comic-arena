'use strict';

const title = 'Shinobi Arena: Chiriku (S) stance switching fix';
const key = 'shinobi-chiriku-stance-news-v1';
const id = '6a211c110000000000000019';
const paragraphs = [
    'Thousand-Armed Murder activates Face of Tranquility when cast. Raging Fist still switches Chiriku into Face of Rage during its three-turn area window, and switching stances leaves the area effects active.',
];

module.exports = async function publishShinobiChirikuStanceNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/chiriku-(s)', skills: ['Raging Fist', 'Thousand-Armed Murder'] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
