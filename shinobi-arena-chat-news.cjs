'use strict';

// News: Arena Chat (arena-chat.cjs, scripts/arena-chat.js), the Chat button shared by every arena (kito, Dec 31).
const title = 'Shinobi Arena: Arena Chat, one chat for every arena';
// v2: the post says where the Chat button is (Dec 31). v3: direct messages and buddies (Dec 31).
const key = 'shinobi-arena-chat-news-v3';
const id = '6a211c110000000000000165';
const paragraphs = require('./sync_arena_chat_news').paragraphs('the OPEN CHAT button in battle');

module.exports = async function publishShinobiArenaChat(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
module.exports.paragraphs = paragraphs;
module.exports.title = title;
