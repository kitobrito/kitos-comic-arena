'use strict';

const title = 'Clearer 2-for-1 chakra exchanges';
const key = 'shinobi-chakra-exchange-v1';
const id = '6a211c1100000000000000a3';
const paragraphs = [
    'Exchange Chakra spends two chakra of the same color to gain one chakra of a different color. The dialog now starts on a color you can spend, shows your totals before and after the trade, and tells you when you need another pair.',
];

module.exports = async function publishShinobiChakraExchange(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
