'use strict';

const title = 'Kakashi’s Shadow Clone can target either team';
const key = 'shinobi-kakashi-shadow-clone-targets-v1';
const id = '6a211c11000000000000002c';
const summary = 'Lightning Release: Shadow Clone now targets Kakashi, a teammate, or an enemy. It counters the first harmful skill used on the chosen ally or by the chosen enemy.';

module.exports = async function publishShinobiKakashiShadowClone(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs: [summary], blocks: [
            { type: 'paragraph', text: summary },
            { type: 'character', id: '/chars/hatake-kakashi-(s)', skills: ['Lightning Release: Shadow Clone'] },
        ], changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
