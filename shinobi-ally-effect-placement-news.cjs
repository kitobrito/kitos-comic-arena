'use strict';

const title = 'Ally effects now appear above their skills';
const key = 'shinobi-ally-effect-placement-v1';
const id = '6a211c11000000000000009f';
const paragraphs = [
    'In both Shinobi battle layouts, each member of your team now shows their active effects above their skill row. Hover or tap an icon to read what it does.',
];

module.exports = async function publishShinobiAllyEffectPlacement(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
