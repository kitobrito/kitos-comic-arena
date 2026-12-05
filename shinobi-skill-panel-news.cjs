'use strict';

const title = 'Shinobi Arena: Classic battle skill titles are easier to read';
const key = 'shinobi-skill-panel-news-v4';
const id = '6a211c110000000000000016';
const paragraphs = [
    'The landscape Classic battle layout has a shorter player bar and a smaller, narrower timer strip. Both teams sit higher, leaving room for the bottom fighter’s skills, the enemy health bar, and the full skill title. Enemy effect icons now sit beside their portraits and below the top bar.'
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
