'use strict';

// News for Might Guy (8th Gate): Evening Elephant Final Step no longer stuns, and Night Guy deals 300 damage
// (kito, December 20).
const title = 'Might Guy (8th Gate) update: Final Step no longer stuns, Night Guy deals 300';
const key = 'shinobi-guy-final-step-news-v1';
const id = '6a211c110000000000000096';
const paragraphs = [
    'Evening Elephant Final Step no longer stuns. It still destroys one enemy’s Shield and deals 40 piercing damage to them.',
    'Night Guy now deals 300 damage instead of 1000. Guy still dies after using it, and it still can’t reach Untargetable enemies.',
    'Everything else about Might Guy (8th Gate) stays the same.',
];

module.exports = async function publishShinobiGuyFinalStep(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/might-guy-8th-gate', skills: ['Evening Elephant Final Step', 'Night Guy'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
