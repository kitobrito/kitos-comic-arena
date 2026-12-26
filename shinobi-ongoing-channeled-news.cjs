'use strict';

// News for the Action class being renamed Ongoing and the new Channeled class (../scripts/arena-class-rules.js).
const title = 'Action is now Ongoing, and a new Channeled class';
const key = 'shinobi-ongoing-channeled-news-v1';
const id = '6a211c1100000000000000c9';
const paragraphs = [
    'The Action class is now called Ongoing. It works exactly as before: its lasting effects are interrupted, not cancelled, while its user is stunned for that kind of skill or a harmful one\'s target is invulnerable, and they end when its user dies.',
    'New class, Channeled: it works like Control, so its lasting effects end the moment its user is stunned or a harmful one\'s target becomes invulnerable, and when its user dies. They also end when its user uses a new skill. No skill is Channeled yet.',
    'The Glossary and the Character Maker use the new names. Here is one Ongoing skill:',
];

module.exports = async function publishShinobiOngoingChanneled(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/inuzuka-kiba', skills: ['Double Headed Wolf'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
