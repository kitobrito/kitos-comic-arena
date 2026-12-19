'use strict';

// News for Gedo Mazo's Lightning Apocalypse no longer being Bypassing (kito, December 19).
const title = 'Gedo Mazo update: Lightning Apocalypse is no longer Bypassing';
const key = 'shinobi-gedo-lightning-news-v1';
const id = '6a211c110000000000000085';
const paragraphs = [
    'Lightning Apocalypse no longer reaches Untargetable enemies: it now passes over them like other skills that hit the whole enemy team.',
    'Everything else stays the same. It still deals 5 piercing damage to the enemy team plus 10 for every stack of Phantom Dragons Nine Consuming Seal, with no limit on stacks, and it still cannot be countered or reflected.',
];

module.exports = async function publishShinobiGedoLightning(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/gedo-mazo', skills: ['Lightning Apocalypse'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
