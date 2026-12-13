'use strict';

const title = 'Shinobi Arena: Characters and New Releases/Reworks in the menu';
const key = 'shinobi-new-releases-menu-news-v1';
const id = '6a211c110000000000000063';
const paragraphs = [
    'The menu at the top left of every Shinobi Arena page has two new buttons. Characters opens the Characters & Skills page, where you can browse every shinobi and read their skills.',
    'New Releases/Reworks shows the faces of the 20 most recently released and reworked characters, newest first. Each face is marked New or Rework, and choosing one opens that character\'s page.',
];

module.exports = async function publishShinobiNewReleasesMenu(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
