'use strict';

const title = 'Truth-Seeking Shield chakra cost update';
const key = 'shinobi-obito-shield-cost-v1';
const id = '6a211c11000000000000002e';
const summary = 'Ten-Tailed Obito’s Truth-Seeking Shield now costs 1 Bloodline chakra. Each consecutive use adds 1 random chakra to the cost.';

module.exports = async function publishShinobiObitoShieldCost(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs: [summary], blocks: [
            { type: 'paragraph', text: summary },
            { type: 'character', id: '/chars/ten-tailed-obito-(s)', skills: ['Truth-Seeking Shield'] },
        ], changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
