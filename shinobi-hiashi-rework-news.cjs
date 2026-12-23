'use strict';

const title = 'Hiashi Hyuuga (S) rework and ANBU mission updates';
const key = 'shinobi-hiashi-rework-v1';
const id = '6a211c1100000000000000a1';
const paragraphs = [
    'Hiashi starts the battle with three Kyuubi Cloak stacks. His cloak boosts Air Vacuum Palm and Hiashi Defense and lets him use Kyuubi-Enhanced Air Vacuum Palm.',
    'Air Vacuum Palm Wall reflects a new harmful skill at half damage. Each enemy hit by the reflection gains a permanent, stacking cooldown penalty.',
    'The Master Hyuuga is now an ANBU mission. Win 8 battles with Neji to unlock Hiashi. Chouza’s Stand with the Alliance mission also moves to ANBU, with its eight-win objective intact.',
];

module.exports = async function publishShinobiHiashiRework(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/hyuuga-hiashi-(s)', allSkills: true },
        { type: 'image', src: '/shinobi/art/hiashi-rework/mission.jpg', alt: 'Hiashi activating his Byakugan',
            href: '/shinobi-missions?mission=the-master-hyuuga' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
