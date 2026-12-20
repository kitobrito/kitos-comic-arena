'use strict';

const title = 'Ameyuri Ringo (Reanimated) is reworked';
const key = 'shinobi-ameyuri-ringo-rework-news-v1';
const id = '6a211c110000000000000099';
const paragraphs = [
    'Ameyuri Ringo (Reanimated) has a new portrait and five reworked skills. Ground Current and Thunder Gate spread Electricity, and Depth Charge hits harder for every enemy still affected.',
    'When an enemy with Electricity uses a skill, their cooldowns pause for one turn and every electrified enemy takes 5 piercing damage. The damage bypasses invulnerability.',
    'Unlock Ameyuri through The Thunder Swordswoman. The renamed mission keeps your existing progress.',
];

module.exports = async function publishShinobiAmeyuriRingo(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/edo-tensei-ameyuri-(s)', allSkills: true },
        { type: 'image', src: '/shinobi/art/missions/the-mists-deadly-kunoichi.png',
            alt: 'The Thunder Swordswoman mission', href: '/shinobi-missions?mission=the-mists-deadly-kunoichi' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
