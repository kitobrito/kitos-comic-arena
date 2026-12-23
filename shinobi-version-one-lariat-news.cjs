'use strict';

const title = 'Hachibi Cloak Version 1 unlocks Version 1 Lariat';
const key = 'shinobi-version-one-lariat-v1';
const id = '6a211c1100000000000000a6';
const paragraphs = [
    'Killer Bee’s fourth skill becomes Version 1 Lariat while Hachibi Cloak Version 1 is active. Lariat deals 25 piercing damage, or 35 if the target is marked by Lightning-Infused Pencil. It cannot be countered or reflected.',
    'Version 1 Lariat costs 1 taijutsu chakra and has its own 1-turn cooldown.',
];

module.exports = async function publishShinobiVersionOneLariat(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/shinobi-alliance-bee-(s)', skills: ['Hachibi Cloak Version 1', 'Version 1 Lariat'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
