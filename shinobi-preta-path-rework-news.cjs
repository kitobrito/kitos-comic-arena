'use strict';

const title = 'Pein (Preta Path) skill rework';
const key = 'shinobi-preta-path-rework-news-v1';
const id = '6a211c11000000000000009a';
const paragraphs = [
    'Chakra Blast is free, has no cooldown, and deals 5 piercing damage. Rinnegan Absorption and Chakra Pin each add a stacking 10 damage to his next Chakra Blast.',
    'Rinnegan Absorption adds a ninjutsu chakra to one enemy’s skill costs for two turns. It also makes Chakra Blast remove a random enemy chakra on Preta Path’s next turn. Chakra Pin adds a bloodline chakra to an enemy’s costs for two turns, and makes Chakra Blast steal health on his next turn.',
    'Energy Reversal lets Preta Path or an ally ignore all non-physical skills for one turn. Each harmful, non-physical enemy skill used on the protected fighter adds 10 damage to his next Chakra Blast.',
    'Complete the Preta Path mission again to unlock the reworked fighter.',
];

module.exports = async function publishShinobiPretaPathRework(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/preta-path-pein-(s)', allSkills: true },
        { type: 'image', src: '/shinobi/art/missions/preta-path.jpg', alt: 'Preta Path mission', href: '/shinobi-missions?mission=preta-path' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
