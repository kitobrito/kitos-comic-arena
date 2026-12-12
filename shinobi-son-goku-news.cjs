'use strict';

const title = 'Son Goku, the Four-Tailed Beast, joins Shinobi Arena';
const key = 'shinobi-son-goku-news-v1';
const id = '6a211c110000000000000057';
const paragraphs = [
    'Son Goku joins the roster after Isobu. Green Monkey Flame marks enemies so his damage can apply stacking burns. Monkey Bite swaps with Flower-Fruit Mountain, which deals extra damage when the target skips a skill.',
    'Son Goku Four Tails lets an ally apply affliction damage with new harmful skills. That damage can also trigger Green Monkey Flame.',
    'To unlock Son Goku through The Four-Tailed Monkey, reach Jinchuuriki and win 6 battles in a row with Edo Tensei Roshi (S).',
];

module.exports = async function publishShinobiSonGoku(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/son-goku/mission.jpg', alt: 'Son Goku, the Four-Tailed Beast',
            href: '/shinobi-missions?mission=the-four-tailed-monkey' },
        { type: 'character', id: '/chars/son-goku', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
