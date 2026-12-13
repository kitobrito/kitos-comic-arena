'use strict';

const title = 'Saiken, the Six-Tailed Beast, joins Shinobi Arena';
const key = 'shinobi-saiken-news-v1';
const id = '6a211c110000000000000060';
const paragraphs = [
    'Saiken joins the roster after Kokuo. Slug Goo covers the enemy team for 3 turns, halving the damage of their physical and affliction skills, dealing 5 damage per turn and making affliction-only skills hit them for 5 more.',
    'Wisdom Wolf Decay deals 20 affliction damage to the enemy team through invulnerability and heals Saiken for half of the damage dealt to enemies in Slug Goo. Saiken Tailed Beast Bomb deals 25 damage to the enemy team and permanently makes affliction-only skills deal 3 more to them. This stacks. Saiken Six Tails heals Saiken for 25% of its missing health each turn for 4 turns, with 10 unpierceable damage reduction.',
    'To unlock Saiken through The Six-Tailed Slug, reach Jinchuuriki and win 6 battles in a row with Utakata (S).',
];

module.exports = async function publishShinobiSaiken(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/saiken/mission.jpg', alt: 'Saiken, the Six-Tailed Beast',
            href: '/shinobi-missions?mission=the-six-tailed-slug' },
        { type: 'character', id: '/chars/saiken', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
