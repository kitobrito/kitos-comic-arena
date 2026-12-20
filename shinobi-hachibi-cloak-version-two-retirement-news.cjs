'use strict';

const title = 'Killer Bee (Hachibi Cloak Version 2) retired';
const key = 'shinobi-hachibi-cloak-version-two-retirement-v1';
const id = '6a211c11000000000000009b';
const paragraphs = [
    'Killer Bee (Hachibi Cloak Version 2) is no longer available for new squads.',
    'The Eight-Tailed Ox mission can still be completed using Killer Bee (S) or Killer Bee (Hachibi Cloak).',
];

module.exports = async function publishShinobiHachibiCloakRetirement(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
