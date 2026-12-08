'use strict';

const title = 'New character: White Snake Orochimaru (S)';
const key = 'shinobi-white-snake-orochimaru-v1';
const id = '6a211c110000000000000030';
const paragraphs = [
    'Orochimaru sheds his skin and fights in his true form. White Snake Orochimaru (S) spreads Neurotoxin: every third stack on an enemy stuns their non-mental skills for 1 turn, and anyone who hurts him with a new skill gains a stack from his Toxic Blood.',
    'Living Corpse Reanimation drains one enemy for 3 turns. If it finishes them off, Orochimaru takes over their body, and that skill slot becomes one of their skills, picked at random each turn, for the rest of the game.',
    'Complete The True Form of the White Snake to unlock him.',
];

module.exports = async function publishShinobiWhiteSnakeOrochimaru(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/white-snake-orochimaru-(s)', allSkills: true, newDrop: true },
        { type: 'image', src: '/shinobi/art/white-snake-orochimaru/mission.jpg', alt: 'The True Form of the White Snake',
            href: '/shinobi-missions?mission=the-true-form-of-the-white-snake' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
