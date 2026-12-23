'use strict';

// News for the fix to broken characters (a box or "?" in place of a letter or space) in skill text and bios.
const title = 'Text fix: broken characters in skill text and bios';
const key = 'shinobi-clean-text-news-v1';
const id = '6a211c11000000000000007d';
const paragraphs = [
    'A few skill descriptions and character bios showed a box or a question mark where a space or a letter belonged. The text had been damaged when it was saved, so it looked broken in both the new terms and Classic terms. It is fixed, and nothing about how any skill works has changed.',
    'Fixed skill text: Hyuuga Hinata\'s Eight Trigrams 64 Palms Protection ("for 2 turns") and Aburame Shino\'s Chakra Leach ("1 taijutsu or genjutsu chakra").',
    'Fixed bios: Zetsu (White), Yota (Reanimated) and Yagura Karatachi (Reanimated).',
];

module.exports = async function publishShinobiCleanText(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/hyuuga-hinata', allSkills: true },
        { type: 'character', id: '/chars/aburame-shino', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
