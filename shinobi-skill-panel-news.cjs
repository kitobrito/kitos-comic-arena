'use strict';

const title = 'Shinobi Arena: Classic battle skill titles are easier to read';
const key = 'shinobi-skill-panel-news-v1';
const id = '6a211c110000000000000016';
const paragraphs = [
    'The bottom fighter’s skill row now sits above the skill details panel in the landscape Classic battle layout, so you can read the full skill name.'
];

module.exports = async function publishShinobiSkillPanelNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
