'use strict';

const title = 'Isobu update: Three Tailed Defense now has a cooldown of 2';
const key = 'shinobi-isobu-cooldown-news-v1';
const id = '6a211c110000000000000058';
const paragraphs = [
    'Isobu\'s Three Tailed Defense now has a cooldown of 2 instead of 3, so he can shield himself and draw enemy attacks more often.',
];

module.exports = async function publishShinobiIsobuCooldown(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/isobu', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
