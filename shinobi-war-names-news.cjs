'use strict';

const title = 'Shinobi Alliance characters renamed to Shinobi War';
const key = 'shinobi-war-names-v1';
const id = '6a211c110000000000000033';
const paragraphs = [
    'Every “Shinobi Alliance” character is now named “Shinobi War”, to match Shinobi War Tobi (S) and Shinobi War Might Guy (S). For example, Shinobi Alliance Naruto (S) is now Shinobi War Naruto (S).',
    'Only the names changed: their skills, missions and your unlocks and saved squads stay the same.',
];

module.exports = async function publishShinobiWarNames(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
