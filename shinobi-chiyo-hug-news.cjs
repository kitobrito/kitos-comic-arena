'use strict';

// News for Mother and Father Puppeteer Chiyo (S)'s Hug With Swords rework and Razor Cutting Wire change.
const title = 'Chiyo (Mother and Father Puppeteer) update: Hug With Swords and Razor Cutting Wire';
const key = 'shinobi-chiyo-hug-news-v1';
const id = '6a211c11000000000000007a';
const paragraphs = [
    'Hug With Swords now targets one enemy instead of an ally. For 1 turn, that enemy\'s new harmful skills deal 0 damage. When it ends, they take 40 piercing damage and are executed at 10 health or less.',
    'Hug With Swords is now a Control skill: it ends with no damage if that enemy becomes invulnerable or Chiyo is stunned. It is still invisible, and String Mastery after it still deals 20 piercing damage to one enemy, executing them at 10 health or less.',
    'Razor Cutting Wire now destroys 10 of its target\'s destructible defense each turn, then deals its 20 piercing damage. The extra cut from String Mastery does the same.',
];

module.exports = async function publishShinobiChiyoHug(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/mother-and-father-puppeteer-chiyo-(s)', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
