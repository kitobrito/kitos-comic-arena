'use strict';

// New battle face pictures (December 20): Killer Bee (Hachibi Cloak) during his third skill and Madara Uchiha
// (Reanimated Susanoo) during Passive: Perfect Susanoo. v3 (December 22): the post uses the names the live site shows
// (the character editor renamed Bee and his third skill, Hachibi Cloak Version 2), so Bee's skill card appears.
const title = 'New battle faces for Killer Bee (Hachibi Cloak) and Madara Uchiha (Reanimated Susanoo)';
const key = 'shinobi-battle-faces-news-v3';
const id = '6a211c110000000000000097';
const paragraphs = [
    'Killer Bee (Hachibi Cloak) now wears his Hachibi cloak face while Hachibi Cloak Version 2 is active. It stays until the cloak’s Shield is gone.',
    'Madara Uchiha (Reanimated Susanoo) now wears his Perfect Susanoo face while Passive: Perfect Susanoo is active, for the 3 turns his skills become Mountain Cutter.',
    'Both go back to their usual faces when the effect ends.',
];

module.exports = async function publishShinobiBattleFaces(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'image', src: '/shinobi/art/battle-faces/war-bee-hachibi-cloak.jpg', alt: 'Killer Bee (Hachibi Cloak) during Hachibi Cloak Version 2' },
        { type: 'character', id: '/chars/shinobi-alliance-bee-(s)', skills: ['Hachibi Cloak Version 2'] },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'image', src: '/shinobi/art/battle-faces/susanoo-madara-perfect-susanoo.jpg', alt: 'Madara Uchiha (Reanimated Susanoo) during Perfect Susanoo' },
        { type: 'character', id: '/chars/edo-tensei-susanoo-madara-(s)', skills: ['Passive: Perfect Susanoo'] },
        { type: 'paragraph', text: paragraphs[2] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
