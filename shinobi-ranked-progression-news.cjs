'use strict';

const title = 'Ranked levels now take half the XP';
const key = 'shinobi-ranked-progression-v1';
const id = '6a211c1100000000000000a2';
const paragraphs = [
    'Shinobi Arena now takes half as much XP to reach each ranked level. One same-level win takes a new player to level 2. Genin starts at 1,500 XP, ANBU at 14,750 XP, and Kage at 64,750 XP.',
    'XP you have already earned counts toward the new thresholds immediately. The rules for earning and losing ranked XP are the same, and mission objectives keep their current win requirements.',
];

module.exports = async function publishShinobiRankedProgression(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
