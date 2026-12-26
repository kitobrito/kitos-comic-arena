'use strict';

// Ladder admin marker (December 26): kito asked for admins to see which players on the Shinobi ladder are
// computer opponents. Only admins see the marker, so the post says nothing about who or what it marks.
const title = 'Ladder: a new marker for admins';
const key = 'shinobi-admin-bot-tags-v1';
const id = '6a211c1100000000000000ca';
const paragraphs = [
    'Admins now see an extra marker next to some names on the Shinobi Ladder, to help them look after the ladder.',
    'Nothing changes for players: the ladder, ranks, levels and records look and work exactly as before.',
];

module.exports = async function publishShinobiAdminBotTags(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
