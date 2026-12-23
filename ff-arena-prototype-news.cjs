'use strict';

// December 23: the Final Fantasy Arena prototype (final-fantasy-arena/). Posted on the Shinobi news feed,
// where game updates go, with the same words as the arena's own News window (final-fantasy-arena/news.js).
const [post] = require('./final-fantasy-arena/news.js');

const id = '6a211c1100000000000000f1';

module.exports = async function publishFinalFantasyArenaPrototype(news, appState, ObjectId) {
    if (await appState.findOne({ key: post.key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'image', src: post.image.src, alt: post.image.alt, href: post.image.href },
        ...post.paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: post.link.text, href: post.link.href },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title: post.title, paragraphs: post.paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key: post.key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
