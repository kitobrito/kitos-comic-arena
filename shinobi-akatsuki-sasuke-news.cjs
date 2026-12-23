'use strict';

const title = 'Sasuke Uchiha (Akatsuki) joins Shinobi Arena';
const key = 'shinobi-akatsuki-sasuke-news-v1';
const id = '6a211c110000000000000091';
const paragraphs = [
    'Sasuke Uchiha (Akatsuki) joins with Wild Amaterasu, which grows stronger with each use. Amaterasu Mastery lets him pick the target and apply Amaterasu Burnout, dealing 5 affliction damage per turn and cutting healing for 2 turns.',
    'Unlock him through The Hunt for the Eight-Tails. Reach Akatsuki rank and win 6 battles in a row with Sasuke Uchiha (Hebi).',
    'Kushimaru Kuriarare (Reanimated) and Sasuke Uchiha (Mangekyou) also have shorter skill descriptions.',
];

module.exports = async function publishShinobiAkatsukiSasuke(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/akatsuki-sasuke/mission.png', alt: 'The Hunt for the Eight-Tails',
            href: '/shinobi-missions?mission=the-hunt-for-the-eight-tails' },
        { type: 'character', id: '/chars/akatsuki-sasuke', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
