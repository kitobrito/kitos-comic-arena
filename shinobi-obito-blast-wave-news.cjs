'use strict';

const title = 'Blast Wave Wild Dance balance update';
const key = 'shinobi-obito-blast-wave-v1';
const id = '6a211c11000000000000002d';
const summary = 'Blast Wave Wild Dance now deals 15 bonus affliction damage to invulnerable enemies, for 35 total.';

module.exports = async function publishShinobiObitoBlastWave(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs: [summary], blocks: [
            { type: 'paragraph', text: summary },
            { type: 'character', id: '/chars/uchiha-obito-(s)', skills: ['Blast Wave Wild Dance'] },
        ], changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
