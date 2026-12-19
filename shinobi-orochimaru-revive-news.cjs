'use strict';

// News for the Eight-Headed Serpent's one-skill bar before it returns, and Orochimaru's Resurrection now making the
// revived Orochimaru (S) Untargetable for 1 turn (kito, December 19).
const title = 'Orochimaru (Eight-Headed Serpent) update: one skill until it returns, and an Untargetable revive';
const key = 'shinobi-orochimaru-revive-news-v1';
const id = '6a211c110000000000000088';
const paragraphs = [
    'When Orochimaru (Eight-Headed Serpent) uses Orochimaru’s Resurrection, the ally it brings back as Orochimaru (S) is now Untargetable (invulnerable in Classic terms) for 1 turn. Enemy skills can’t target him during their next turn (only Bypassing skills still reach him), so he gets a turn to act before they can strike.',
    'In battle, Orochimaru (Eight-Headed Serpent) now shows only Eight-Headed Serpent Unleashed on its skill bar until it bursts back out of the ally it hid in. Once it comes back, its other skills appear: Giant Serpent Regeneration, Serpent Strangle, Giant Serpent Strike and Orochimaru’s Resurrection.',
    'Everything else stays the same. The revived Orochimaru (S) still comes back with 30 health and his own skills, and Orochimaru’s Resurrection still becomes Resurrected Kusanagi while Orochimaru (S) is alive on your team.',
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
