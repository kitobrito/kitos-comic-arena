'use strict';

const title = 'Ongoing battle effects show at the right time';
const key = 'shinobi-effect-timing-v1';
const id = '6a211c11000000000000009d';
const paragraphs = [
    'More ongoing effects now have an icon while they are active. They include Torune’s infections, Obito’s Space-Time Rifts, summoned animals, delayed damage and healing, and Madara’s Susanoo defenses.',
    'Next-turn combo bonuses appear when they become usable. Alternate skills that share a button can show separate effects. Hidden effects stay concealed until the game reveals them.',
];

module.exports = async function publishShinobiEffectTiming(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
