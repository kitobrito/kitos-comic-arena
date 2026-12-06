'use strict';

const title = 'Obito and ANBU battle balance update';
const key = 'shinobi-obito-balance-v1';
const id = '6a211c11000000000000002a';
const paragraphs = [
    'Sword of Nunoboku reduces Truth-Seeking Rod’s current random chakra cost by up to 3, down to zero. The Rod gains 1 random chakra cost after its next use as usual.',
    'Rehabilitated Obito’s Abandoned and Forgotten now banishes the target for 2 turns.',
    'Boar Masked ANBU Captain’s Dropping Lid now stuns for 1 turn.',
];

module.exports = async function publishShinobiObitoBalance(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/ten-tailed-obito-(s)', skills: ['Sword of Nunoboku'] },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'character', id: '/chars/rehabilitated-obito-(s)', skills: ['Abandoned and Forgotten'] },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'character', id: '/chars/boar-masked-anbu-captain', skills: ['Dropping Lid'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
