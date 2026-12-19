'use strict';

const title = 'Border update: Akatsuki, Gaara’s Sand, Shino’s Bugs and Eighth Gate borders count newer characters';
const key = 'shinobi-border-missions-2-news-v1';
const id = '6a211c110000000000000087';
const paragraphs = [
    'Four more borders now let newer characters win their streaks. Each border still needs the same number of streaks and the same number of wins in a row. Where an objective lists more than one character, a win with any of them counts.',
    'Akatsuki Border: win 8 battles in a row with Uchiha Itachi (S), 8 battles in a row with Hoshigaki Kisame (S) or Hidan (S), and 8 battles in a row with Deidara (S), Sasori (Kazekage Puppeteer) or Sasori (True Form).',
    'Gaara’s Sand Border: win 8 battles in a row with Gaara (of the Desert) or Shukaku, and 8 battles in a row with Gaara (Shinobi War).',
    'Shino’s Bugs Border: win 8 battles in a row with Aburame Shino, and 8 battles in a row with Shino Aburame (Shinobi War) or Torune Aburame (Reanimated).',
    'Eighth Gate Border: win 9 battles in a row with Might Guy (Shinobi War) or Might Guy (8th Gate), and 9 battles in a row with Rock Lee (Shinobi War).',
    'Streaks you already have going keep counting, and borders you already earned stay yours.',
];

module.exports = async function publishShinobiBorderMissions2(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
