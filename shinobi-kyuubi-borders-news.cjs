'use strict';

const title = 'Border update: One-Tail Kyuubi and Six-Tail Kyuubi borders';
const key = 'shinobi-kyuubi-borders-news-v1';
const id = '6a211c110000000000000078';
const paragraphs = [
    'Two borders now belong to the Kyuubi. The One-Tail Shukaku Border is now the One-Tail Kyuubi Border, and the Six-Tail Saiken Border is now the Six-Tail Kyuubi Border.',
    'One-Tail Kyuubi Border: win 8 battles in a row with Naruto Uzumaki (One-Tailed), and 8 battles in a row with Uzumaki Naruto.',
    'Six-Tail Kyuubi Border: win 9 battles in a row with Kurama, and 9 battles in a row with Naruto Uzumaki (Sage Mode).',
    'If you already earned either border, you keep it. Streaks you had going with Gaara, Utakata or Obito for these two borders start over with the new characters.',
];

module.exports = async function publishShinobiKyuubiBorders(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
