'use strict';

// Hidan (S) gets a new face picture for while his Blood Curse Ritual is active (December 20). It shows in battle
// for as long as the ritual lasts and goes back to his usual face when it ends.
const title = 'Hidan (S) has a new Blood Curse Ritual face';
const key = 'shinobi-hidan-ritual-face-news-v1';
const id = '6a211c110000000000000095';
const paragraphs = [
    'Hidan (S) now wears a new face picture while his Blood Curse Ritual is active. It shows for as long as the ritual lasts, and his usual face comes back when it ends.',
];

module.exports = async function publishShinobiHidanRitualFace(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/hidan-s/ritual-portrait-v2.jpg', alt: 'Hidan (S) during Blood Curse Ritual' },
        { type: 'character', id: '/chars/hidan-(s)', skills: ['Blood Curse Ritual'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
