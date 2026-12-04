'use strict';

const title = 'Shinobi Arena: Choose Frilled-Neck Lizard’s chakra color';
const key = 'shinobi-lizard-color-news-v2';
const id = '6a211c110000000000000015';
const paragraphs = [
    'When you queue Goofy Tobi’s Frilled-Neck Lizard, turn confirmation now asks which chakra color to spend on it. Choose any color you can pay after your other skills’ fixed costs. That color determines what the target loses, what Tobi steals if the target has a mine stack, and what extra chakra their harmful skills cost.',
    'The rest of your random chakra is assigned separately. You can reorder your queued skills without changing Lizard’s color.',
];

module.exports = async function publishShinobiLizardColorNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/goofy-tobi-(s)', skills: ['Frilled-Neck Lizard'] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
