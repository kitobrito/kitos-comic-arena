'use strict';

const title = 'Clearer targeting and turn feedback in battle';
const key = 'shinobi-battle-feedback-v1';
const id = '6a211c11000000000000009e';
const paragraphs = [
    'Targeting prompts now tell you who to pick, including when a move targets a whole team. Press When Ready lists your queued skills and their targets in the order they will resolve.',
    'When a turn resolves, health bars animate and portraits show how much health each fighter gained or lost.',
];

module.exports = async function publishShinobiBattleFeedback(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
