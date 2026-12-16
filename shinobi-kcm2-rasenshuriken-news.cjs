'use strict';

const title = 'Naruto Uzumaki (Kurama Chakra Mode II) update: Repeated Rasenshuriken now hits twice';
const key = 'shinobi-kcm2-rasenshuriken-news-v1';
const id = '6a211c11000000000000006d';
const paragraphs = [
    'Repeated Rasenshuriken now hits one enemy twice. The first hit deals 20 piercing damage and lowers all of their damage by 25% for 1 turn. The second deals 15 piercing damage and lowers it by another 25% for 1 turn, so one use cuts their damage by 50%.',
    'It still costs 1 genjutsu and 1 random chakra and has no cooldown. It used to deal 15 piercing damage and lower the enemy\'s damage by 30% for 2 turns.',
];

module.exports = async function publishShinobiKcm2Rasenshuriken(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/kurama-chakra-mode-ii-naruto', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
