'use strict';

const title = 'Isobu, the Three-Tailed Beast, joins Shinobi Arena';
const key = 'shinobi-isobu-news-v1';
const id = '6a211c110000000000000056';
const paragraphs = [
    'Isobu joins the roster after Matatabi. His Spinning Razor Shell punishes enemies that attack him, and Three Tailed Defense draws harmful skills to him and heals him for the defense he has left.',
    'Great Water Mass Bullet lets you choose two different enemies in order. It stuns the first enemy’s harmful skills and the second enemy’s helpful skills.',
    'To unlock Isobu through The Three-Tailed Turtle, reach Jinchuuriki and win 6 battles in a row with Karatachi Yagura.',
];

module.exports = async function publishShinobiIsobuNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/isobu/mission.jpg', alt: 'Isobu, the Three-Tailed Beast',
            href: '/shinobi-missions?mission=the-three-tailed-turtle' },
        { type: 'character', id: '/chars/isobu', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
