'use strict';

const title = 'Shinobi Arena: Goofy Tobi (S) joins the roster';
const key = 'shinobi-goofy-tobi-news-v5';
const id = '6a211c110000000000000014';
const paragraphs = [
    'Goofy Tobi (S) joins the roster just before Serious Tobi (S). Body Slip reflects an incoming skill, Frilled-Neck Lizard disrupts chakra, and Underground Hiding plants Explosive Land Mines and opens up Wack-a-Mole.',
    'To unlock him through the mission “Tobi Is a Good Boy,” reach ANBU and win 8 battles with Serious Tobi (S) or Deidara (S).',
];

module.exports = async function publishShinobiGoofyTobiNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/goofy-tobi/mission.jpg',
            alt: 'Tobi Is a Good Boy mission artwork', href: '/shinobi-missions?mission=tobi-is-a-good-boy' },
        { type: 'character', id: '/chars/goofy-tobi-(s)', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
