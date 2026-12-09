'use strict';

const title = 'New character: Eight-Headed Serpent (S)';
const key = 'shinobi-eight-headed-serpent-v1';
const id = '6a211c110000000000000031';
const paragraphs = [
    'Orochimaru’s eight-headed serpent joins the fight. It starts by sacrificing itself into one of your allies: the next time that ally would die, they turn into the Serpent instead, with the health it had when it went in.',
    'Once back, the Serpent strangles and poisons enemies, regenerates past full health into permanent destructible defense, and can bring a fallen ally back as Orochimaru (S). While Orochimaru (S) is alive, it fights beside him with Resurrected Kusanagi.',
    'It is the first character with the new Specialist role, for kits built around one unusual mechanic that changes how the team plays. Complete The Eight-Headed Serpent (Jinchuuriki rank) to unlock it.',
];

module.exports = async function publishShinobiEightHeadedSerpent(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/eight-headed-serpent-(s)', allSkills: true, newDrop: true },
        { type: 'image', src: '/shinobi/art/eight-headed-serpent/mission.jpg', alt: 'The Eight-Headed Serpent',
            href: '/shinobi-missions?mission=the-eight-headed-serpent' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
