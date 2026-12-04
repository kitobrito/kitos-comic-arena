'use strict';

const title = 'Shinobi Arena: Human Path Pain balance update';
const key = 'shinobi-brain-plunder-news-v3';
const id = '6a211c110000000000000013';
const paragraphs = [
    'Brain Plunder now becomes Soul Steal on Human Path Pain’s next turn. The replacement lasts one turn and targets the enemy hit by Brain Plunder.',
];

module.exports = async function publishShinobiBrainPlunderNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/human-path-pein-(s)', skills: ['Brain Plunder'] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
