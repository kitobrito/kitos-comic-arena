'use strict';

const title = 'Eight-Headed Serpent (S) update';
const key = 'shinobi-serpent-bonus-chakra-v1';
const id = '6a211c110000000000000032';
const paragraphs = [
    'Eight-Headed Serpent Unleashed now gives your team 1 extra random chakra each turn while the Serpent is hiding inside your ally. The bonus ends when the Serpent comes back.',
];

module.exports = async function publishShinobiSerpentBonusChakra(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/eight-headed-serpent-(s)', skills: ['Eight-Headed Serpent Unleashed'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
