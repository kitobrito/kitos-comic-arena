'use strict';

// News for Shigure: Sprinkling Needles can be used during Umbrella Toss instead of only after it ends
// (kito, December 22).
const title = 'Shigure fix: Sprinkling Needles works during Umbrella Toss';
const key = 'shinobi-shigure-umbrella-toss-news-v1';
const id = '6a211c1100000000000000a8';
const paragraphs = [
    'Sprinkling Needles now unlocks as soon as Shigure uses Umbrella Toss. He can use it from his next turn until Umbrella Toss ends.',
    'Before, it only unlocked after Umbrella Toss had already ended, which was not how the skill was meant to work.',
    'Everything else about Shigure stays the same.',
];

module.exports = async function publishShinobiShigureUmbrellaToss(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/shigure', skills: ['Umbrella Toss', 'Sprinkling Needles'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
