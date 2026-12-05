'use strict';

const title = 'Shinobi Arena: Chiriku (S) joins the roster';
const key = 'shinobi-chiriku-news-v2';
const id = '6a211c110000000000000017';
const paragraphs = [
    'Chiriku (S) joins the Shinobi roster. Raging Fist marks an enemy for a one-turn reflection when Chiriku enters Face of Rage. Peaceful Palm shields allies and punishes attacks, while Face of Tranquility heals him on his own turns.',
    'Thousand-Armed Murder widens Raging Fist to hit all enemies and lets Peaceful Palm protect allies and damage enemies in the same cast.',
    'To unlock Chiriku through Guardian of the Fire Temple, reach ANBU and win 8 battles with Sarutobi Asuma or Sarutobi Asuma (S).',
];

module.exports = async function publishShinobiChirikuNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/chiriku/mission.jpg', alt: 'Chiriku at the Fire Temple using Thousand-Armed Murder',
            href: '/shinobi-missions?mission=guardian-of-the-fire-temple' },
        { type: 'character', id: '/chars/chiriku-(s)', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
