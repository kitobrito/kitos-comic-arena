'use strict';

const title = 'Hachibi Cloak Version 1 now reduces damage and ignores stuns';
const key = 'shinobi-hachibi-bee-defense-v1';
const id = '6a211c1100000000000000a5';
const paragraphs = [
    'Killer Bee (Hachibi Cloak) now gains 15 unpierceable damage reduction and ignores stun effects for 3 turns when he uses his fourth skill, Hachibi Cloak Version 1. The skill costs 1 random chakra and has a 4-turn cooldown.',
];

module.exports = async function publishShinobiHachibiBeeDefense(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/shinobi-alliance-bee-(s)', skills: ['Hachibi Cloak Version 1'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
