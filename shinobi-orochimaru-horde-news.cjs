'use strict';

const title = 'Snake Horde now triggers Wave of Swords correctly';
const key = 'shinobi-orochimaru-horde-v1';
const id = '6a211c1100000000000000a4';
const paragraphs = [
    'When an enemy affected by Orochimaru (S)’s Snake Horde uses a new skill, Wave of Swords hits that enemy for 5 affliction damage per turn and prevents healing for 3 turns. Both helpful and harmful skills can trigger it.',
    'Wave of Swords now appears as its own battle effect. Snake Horde applied through Shadow Snake Ultimate works the same way.',
];

module.exports = async function publishShinobiOrochimaruHorde(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/orochimaru-(s)', skills: ['Snake Horde', 'Wave of Swords'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
