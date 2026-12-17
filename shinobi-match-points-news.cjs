'use strict';

const title = 'Points update: every game now pays';
const key = 'shinobi-match-points-news-v1';
const id = '6a211c110000000000000075';
const paragraphs = [
    'Every finished game now earns points for the store, not just ranked games.',
    'Ranked: a win earns 10 points and a loss earns 3 points (up from 1).',
    'Quick and Private games: a win earns 5 points and a loss earns 1 point.',
    'Surrendering: if you surrender a game right after surrendering your last one, both players only get 1 point for it. Your first surrender still pays the normal amounts, and finishing a game without surrendering starts the count over. Ranked wins, losses and experience still count as usual.',
    'Games against a bot pay the same as games against a player.',
];

module.exports = async function publishShinobiMatchPoints(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
