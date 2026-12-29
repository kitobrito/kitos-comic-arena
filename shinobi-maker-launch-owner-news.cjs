'use strict';

// News: only kito launches characters from the Shinobi Arena Character Maker (shinobi-maker.cjs, maker-owners.cjs).
const title = 'Shinobi Arena: Only kito launches made characters';
const key = 'shinobi-maker-launch-owner-news-v1';
const id = '6a211c1100000000000000cb';
const paragraphs = [
    'Only kito can now put characters from the Character Maker into the game: launching a new character or a Rework, rolling a Rework back, and taking a made character out.',
    'Other admins can still build new characters, start Reworks and save their drafts. The Launch button is replaced by a note that kito launches it, and kito launches it with its own news post as before.',
];

module.exports = async function publishShinobiMakerLaunchOwner(news, appState, ObjectId) {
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
