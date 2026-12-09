'use strict';

const title = 'Edo Tensei Rinnegan Madara (S) update';
const key = 'shinobi-human-path-damage-v1';
const id = '6a211c110000000000000036';
const paragraphs = [
    'Madara Human Path now also deals 10 affliction damage to its target.',
];

module.exports = async function publishShinobiHumanPathDamage(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/edo-tensei-rinnegan-madara-(s)', skills: ['Madara Human Path'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
