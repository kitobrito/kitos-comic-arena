'use strict';

// News for Orochimaru's Resurrection now making the revived Orochimaru (S) Untargetable for 1 turn (kito, December 19).
const title = 'Orochimaru (Eight-Headed Serpent) update: the revived Orochimaru (S) is Untargetable for 1 turn';
const key = 'shinobi-orochimaru-revive-news-v1';
const id = '6a211c110000000000000088';
const paragraphs = [
    'When Orochimaru (Eight-Headed Serpent) uses Orochimaru’s Resurrection, the ally it brings back as Orochimaru (S) is now Untargetable (invulnerable in Classic terms) for 1 turn. Enemy skills can’t target him during their next turn (only Bypassing skills still reach him), so he gets a turn to act before they can strike.',
    'Everything else stays the same. He still comes back with 30 health and his own skills, and the skill still becomes Resurrected Kusanagi while Orochimaru (S) is alive on your team.',
];

module.exports = async function publishShinobiOrochimaruRevive(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/eight-headed-serpent-(s)', skills: ['Orochimaru’s Resurrection'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
