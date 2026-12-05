'use strict';

const title = 'Shinobi Arena: Easier battle icons and a Soul Steal fix';
const key = 'shinobi-battle-icon-news-v2';
const id = '6a211c110000000000000023';
const paragraphs = [
    'Tap a battle effect or queued skill icon to read its details. Effect details show who applied it and how long it has left. On touchscreens, tapping a skill in the details panel opens a larger, readable description. Effect and queued skill icons clear when a fighter is defeated.',
    'Human Path Pain’s Soul Steal now finishes a target at 5 HP or less even if a survival effect would keep them at 1 HP.',
    'The battle header and opponent panel show the opponent’s name without a label after it.',
];

module.exports = async function publishShinobiBattleIconNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/human-path-pein-(s)', skills: ['Soul Steal'] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
