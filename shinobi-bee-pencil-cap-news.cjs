'use strict';

// Killer Bee (Hachibi Cloak): Lightning-Infused Pencil limits the target's damage to 25 for 1 turn instead of giving Bee
// a Nullify. The character block shows the changed skill the way the Characters & Skills page does.
const title = 'Killer Bee (Hachibi Cloak): Lightning-Infused Pencil limits damage instead of nullifying';
const key = 'shinobi-bee-pencil-cap-v1';
const id = '6a211c1100000000000000ac';
const paragraphs = [
    'Lightning-Infused Pencil no longer nullifies the next physical or chakra skill used on Killer Bee. Instead, the enemy it hits deals a maximum of 25 non-affliction damage for 1 turn, a lighter version of Version 2 Lariat’s limit.',
    'Everything else about the skill is the same: 15 piercing damage, the 3-turn mark, and it still cannot be used on an already marked enemy.',
];

module.exports = async function publishShinobiBeePencilCap(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/shinobi-alliance-bee-(s)', skills: ['Lightning-Infused Pencil'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
