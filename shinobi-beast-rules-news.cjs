'use strict';

const title = 'Tailed beast update: free Unleashed skills and one beast per character';
const key = 'shinobi-beast-rules-news-v1';
const id = '6a211c110000000000000073';
const paragraphs = [
    'Kurama, Shukaku and Matatabi now all start the battle the same way: their Unleashed skill is always the first skill and their Sealed skill is always the second.',
    'The Fox Unleashed, The Shukaku Unleashed and The Matatabi Unleashed no longer cost any chakra. The Fox Sealed, The Shukaku Sealed and The Matatabi Sealed still cost 1 random chakra.',
    'A character can now hold only one tailed beast per match. The Sealed skills can no longer pick an ally who already has a tailed beast sealed inside them. If two of these skills are queued on the same ally in one turn, the second one cannot be used and its chakra is given back.',
    'The rule is also in Settings > Glossary, under Sealed tailed beast.',
];

module.exports = async function publishShinobiBeastRules(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 3).map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/kurama', allSkills: true },
        { type: 'character', id: '/chars/shukaku', allSkills: true },
        { type: 'character', id: '/chars/matatabi', allSkills: true },
        { type: 'paragraph', text: paragraphs[3] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
