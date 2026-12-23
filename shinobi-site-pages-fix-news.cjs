'use strict';

// December 23: a typo in the site script (an apostrophe in the Game Manual's points text, from #390) stopped every
// Shinobi website page from filling in, the News page included. Fixed by escaping it.
const title = 'Fix: the News page and the other Shinobi pages load again';
const key = 'shinobi-site-pages-fix-v1';
const id = '6a211c1100000000000000ab';
const paragraphs = [
    'For a short while on December 23, the Shinobi website pages, News & Updates included, showed their menus but nothing else. A typing mistake in the new Game Manual text about points stopped the pages from loading. It is fixed, and every page shows its content again.',
    'Nothing about the game itself changed. Battles, missions, points and your account were not affected.',
];

module.exports = async function publishShinobiSitePagesFix(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
