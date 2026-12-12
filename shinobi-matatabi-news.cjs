'use strict';

const title = 'Shinobi Arena: Matatabi, the Two-Tailed Beast, joins';
const key = 'shinobi-matatabi-news-v1';
const id = '6a211c110000000000000055';
const paragraphs = [
    'Matatabi, the Two-Tailed Beast, joins the Shinobi roster next to Shukaku. She starts locked: Matatabi Two Tails frees her, gives her 15 points of unpierceable damage reduction for good, and lets her use her other skills. Using it again gives 1 ninjutsu or bloodline chakra instead.',
    'Matatabi Fire deals 25 affliction damage to one enemy and lowers the damage they deal by 10 for 1 turn. Matatabi Claw deals 15 piercing damage to one enemy and 5 to the others. Each use permanently adds 5 damage to either skill (Claw once per turn).',
    'Matatabi Tailed Beast Bomb deals 40 damage to one enemy and marks them for 4 turns. Matatabi Fire and Matatabi Claw used on a marked enemy add 15 damage instead of 5.',
    'To unlock Matatabi through The Two-Tailed Cat, reach Jinchuuriki and win 6 battles in a row with Nii Yugito (S).',
];

module.exports = async function publishShinobiMatatabiNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/matatabi/mission.webp', alt: 'Matatabi, the blue flame cat',
            href: '/shinobi-missions?mission=the-two-tailed-cat' },
        { type: 'character', id: '/chars/matatabi', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
