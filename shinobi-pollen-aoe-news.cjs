'use strict';

const title = 'Edo Tensei Wood Style Madara (S): new name and update';
const key = 'shinobi-pollen-aoe-v2';
const id = '6a211c110000000000000039';
const paragraphs = [
    'ET Mokuton Madara (S) is now called Edo Tensei Wood Style Madara (S).',
    'Sleeping Forest Pollen now hits all enemies, dealing 5 affliction damage to each of them every turn for 3 turns, and costs 1 genjutsu and 1 random chakra. Enemies already affected are skipped. Affliction skills used by affected enemies are now stunned too, like physical, chakra and mental ones.',
];

module.exports = async function publishShinobiPollenAoe(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/et-mokuton-madara-(s)', skills: ['Sleeping Forest Pollen'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
