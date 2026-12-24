'use strict';

// The Final Fantasy Arena announcement, with the same words as the arena's own News window
// (prototypes/final-fantasy-arena/news.js). The arena is private for now, so this post is not published
// yet: when it goes public, add require('./prototypes/final-fantasy-arena/publish-news.cjs') to the startup news list in server.js (with the Shinobi posts).
const [post] = require('./news.js');

const id = '6a211c1100000000000000f1';

module.exports = async function publishFinalFantasyArenaPrototype(news, appState, ObjectId) {
    if (await appState.findOne({ key: post.key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...post.paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: post.link.text, href: post.link.href },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title: post.title, paragraphs: post.paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key: post.key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
