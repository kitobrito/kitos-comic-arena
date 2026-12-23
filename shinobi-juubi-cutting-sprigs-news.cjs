'use strict';

// Juubi - Ten-Tails balance update (kito, December 20): Juubi Cutting Sprigs deals 25 piercing damage instead of 20.
// The character block shows the changed skill the way it looks on the Characters & Skills page.
const title = 'Juubi - Ten-Tails update: Juubi Cutting Sprigs deals 25 damage';
const key = 'shinobi-juubi-cutting-sprigs-news-v1';
const id = '6a211c110000000000000094';
const paragraphs = [
    'Juubi Cutting Sprigs now deals 25 piercing damage to one enemy, up from 20. In his third stage it deals 30.',
    'Everything else about it stays the same: for 1 turn, the Juubi still heals 5 health whenever a Fission uses Wood Javelin on that enemy.',
];

module.exports = async function publishShinobiJuubiCuttingSprigs(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/juubi', skills: ['Juubi Cutting Sprigs'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
