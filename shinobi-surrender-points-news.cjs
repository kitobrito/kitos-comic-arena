'use strict';

const title = 'Points update: ranked pays more, and trading surrenders pays less';
const key = 'shinobi-surrender-points-news-v1';
const id = '6a211c110000000000000076';
const paragraphs = [
    'Ranked games now pay more: a win earns 15 points and a loss earns 5 points (up from 10 and 3).',
    'Quick and private games still pay 5 points for a win and 1 point for a loss.',
    'Taking turns surrendering no longer pays. If two players\' last game against each other ended in a surrender, and their next game against each other ends in a surrender too, both players only get 1 point for it, whichever of them surrendered. A game the two of them play out to the end starts this over. Ranked wins, losses and experience still count as usual.',
    'As before, surrendering a game right after surrendering your last one also pays both players only 1 point.',
];

module.exports = async function publishShinobiSurrenderPoints(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
