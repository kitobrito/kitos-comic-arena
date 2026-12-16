'use strict';

const title = 'Shinobi Arena: Double-click a queued skill to take it back';
const key = 'shinobi-queue-cancel-news-v1';
const id = '6a211c11000000000000006c';
const paragraphs = [
    'In battle, double-click the skill box to the left of a character’s skills to cancel the skill in it. This works for a skill already queued for your turn and for one you are still aiming.',
    'Double-tapping the box now does the same on phones and tablets, and it still works if the board updates between your two clicks.',
];

module.exports = async function publishShinobiQueueCancel(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
