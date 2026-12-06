'use strict';

const title = 'Monster Form Kakuzu (S) joins Shinobi Arena';
const key = 'shinobi-monster-kakuzu-news-v1';
const id = '6a211c110000000000000029';
const paragraphs = [
    'Monster Form Kakuzu (S) draws enemy attacks with Monster Unleashed. Earth Grudge Threads grows stronger with each use and heals him when it defeats a target. Fire and Air Masks alternate between affliction and piercing damage when Kakuzu uses a skill or an enemy targets him with a harmful skill.',
    'Reach Jounin rank and win 8 battles with Kakuzu (S) or Edo Tensei Kakuzu (S) to unlock him.',
];

module.exports = async function publishShinobiMonsterKakuzu(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/monster-form-kakuzu-(s)', allSkills: true, newDrop: true },
        { type: 'image', src: '/shinobi/art/monster-kakuzu/mission.jpg', alt: 'Monster Form Kakuzu with his masks',
            href: '/shinobi-missions?mission=the-monster-behind-the-threads' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
