'use strict';

const title = 'Shinobi Arena: Parental Protection costs 1 random chakra again';
const key = 'shinobi-parental-protection-cost-news-v1';
const id = '6a211c110000000000000049';
const paragraphs = [
    'Parental Protection, Mother and Father Puppeteer Chiyo\'s team shield, costs 1 random chakra again. A slip in the character editor had made it free. Everything else about the skill is the same.',
    'Behind the scenes, the character editor no longer adds or removes a chakra by mistake when you click next to the chakra buttons instead of on them.',
];

module.exports = async function publishShinobiParentalProtectionCostNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/mother-and-father-puppeteer-chiyo-(s)', allSkills: true },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
