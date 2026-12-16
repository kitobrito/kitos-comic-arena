'use strict';

const title = 'Kurama update: new hats for every Kyuubi Sealed form';
const key = 'shinobi-kyuubi-sealed-hats-news-v1';
const id = '6a211c11000000000000006f';
const paragraphs = [
    'Kurama\'s The Fox Sealed now changes how its host looks. Once an ally carrying Kurama picks a form from his sealed skills, the rank hat on their portrait in battle becomes that form.',
    'Three-Tailed Kyuubi, Four-Tailed Kyuubi and Six-Tailed Kyuubi each have their own fox, and so do Kurama Chakra Mode Level I, Kurama Chakra Mode Level II and Kurama Tailed Beast Mode. The hats only come from Kurama\'s sealed skills, and the host keeps the hat of the last form they picked.',
];

module.exports = async function publishShinobiKyuubiSealedHats(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/rank-hats/kyuubi-sealed-hats.jpg',
            alt: 'The six Kyuubi Sealed hats: Three-, Four- and Six-Tailed Kyuubi, then Kurama Chakra Mode Level I, Level II and Kurama Tailed Beast Mode' },
        { type: 'character', id: '/chars/kurama', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
