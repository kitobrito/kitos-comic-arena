'use strict';

const title = 'ANBU hand-seal mark update';
const key = 'shinobi-anbu-marks-v1';
const id = '6a211c110000000000000028';
const text = 'Wind Guillotine, Dropping Lid, and Fried Pottery now lose their pending mark if the captain who cast it is defeated. Once activated, each technique’s effects follow their normal durations.';

module.exports = async function publishShinobiAnbuMarks(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text },
        { type: 'character', id: '/chars/bird-mask-anbu-captain', skills: ['Wind Guillotine'] },
        { type: 'character', id: '/chars/boar-masked-anbu-captain', skills: ['Dropping Lid'] },
        { type: 'character', id: '/chars/zo', skills: ['Fried Pottery'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs: [text], blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
