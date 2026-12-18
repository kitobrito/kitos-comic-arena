'use strict';

const title = 'Battle update: your opponent\'s details in the info box';
const key = 'shinobi-opponent-info-news-v1';
const id = '6a211c110000000000000077';
const paragraphs = [
    'The info box at the bottom of the battle screen is no longer empty when a match starts. Until you click a character or a skill, it now shows who you are fighting: their avatar, username, rank and level, clan, ladder place, ranked wins and losses, and their team.',
    'Click one of their team pictures in the box to read about that character. Click your opponent\'s avatar in the top bar to bring their details back after reading about a character or skill.',
    'A computer opponent now shows up like any other player, with a rank that matches their level, and their wins and losses.',
];

module.exports = async function publishShinobiOpponentInfo(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
