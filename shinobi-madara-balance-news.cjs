'use strict';

const title = 'Madara balance update';
const key = 'shinobi-madara-balance-v1';
const id = '6a211c110000000000000038';
const paragraphs = [
    'ET Mokuton Madara (S): Sleeping Forest Pollen now costs 1 genjutsu chakra and deals 10 affliction damage each turn for 3 turns (was 1 genjutsu and 1 random, 15 damage).',
    'Edo Tensei Rinnegan Madara (S): Edo Tensei Rinnegan now removes the enemy’s chakra instead of stealing it.',
];

module.exports = async function publishShinobiMadaraBalance(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/et-mokuton-madara-(s)', skills: ['Sleeping Forest Pollen'] },
        { type: 'character', id: '/chars/edo-tensei-rinnegan-madara-(s)', skills: ['Edo Tensei Rinnegan'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
