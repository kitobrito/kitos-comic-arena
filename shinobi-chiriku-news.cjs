'use strict';

const title = 'Shinobi Arena: Chiriku (S) joins the roster';
const key = 'shinobi-chiriku-news-v1';
const id = '6a211c110000000000000017';
const paragraphs = [
    'Chiriku (S) is available to everyone. Raging Fist marks an enemy for a one-turn reflection when Chiriku enters Face of Rage. Peaceful Palm shields allies and punishes attacks, while Face of Tranquility heals him on his own turns.',
    'Thousand-Armed Murder widens Raging Fist to hit all enemies and lets Peaceful Palm protect allies and damage enemies in the same cast.',
];

module.exports = async function publishShinobiChirikuNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/chiriku-(s)', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
