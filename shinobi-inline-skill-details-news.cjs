'use strict';

const title = 'Character select: skill details in the portrait panel';
const key = 'shinobi-inline-skill-details-news-v1';
const id = '6a211c110000000000000098';
const paragraphs = [
    'In the Arena character select, tap a skill icon to see its picture, description, chakra cost, cooldown and classes where the character portrait usually sits.',
    'Tap another icon to switch skills. Tap the active icon again or use the close button to bring the portrait back.',
];

module.exports = async function publishShinobiInlineSkillDetails(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
