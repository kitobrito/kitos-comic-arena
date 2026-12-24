'use strict';

// Kinkaku (Edo Tensei Kyuubi) (December 24): kito's correction to Passive: Kyuubi Rage. New damage gives 25 rage;
// ongoing damage, and each extra hit of a skill that hits him more than once in a turn, gives 10.
const title = 'Kinkaku (Edo Tensei Kyuubi): rage from skills that hit more than once';
const key = 'shinobi-kinkaku-rage-hits-v1';
const id = '6a211c1100000000000000af';
const paragraphs = [
    'Passive: Kyuubi Rage now counts every hit. The first time an enemy skill damages Kinkaku in a turn he still gains 25 rage, and each extra hit from that same skill now gives him 10 more. Before, a skill that hit him more than once only gave 25 in total.',
    'Damage over time from an earlier turn still gives 10 rage each time it hits. Nothing else about Kinkaku has changed.',
];

module.exports = async function publishShinobiKinkakuRageHits(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/kinkaku-edo-tensei-kyuubi', skills: ['Passive: Kyuubi Rage'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
