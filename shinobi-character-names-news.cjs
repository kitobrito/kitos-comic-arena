'use strict';

const title = 'Shinobi Arena: Character names now put the fighter first';
const key = 'shinobi-character-names-news-v1';
const id = '6a211c11000000000000006a';
const paragraphs = [
    'Character variants now put the fighter’s name first, followed by their form or title. For example, Shinobi War Might Guy (S) is now Might Guy (Shinobi War), and Edo Tensei Pakura (S) is now Pakura (Reanimated).',
    'The New Releases and Reworks page counts the cards it displays. The latest entries appear at the top, and the original Susanoo and Wood Style Madaras stay at the bottom.',
];

module.exports = async function publishShinobiCharacterNames(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Browse Characters & Skills', href: '/shinobi-charactersandskills' },
        { type: 'link', text: 'See New Releases and Reworks', href: '/shinobi-newreleases' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
