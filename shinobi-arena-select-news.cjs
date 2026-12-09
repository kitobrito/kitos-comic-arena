'use strict';

// Shinobi Arena news: the character select now matches Comic Arena and Pokémon Arena, with game tabs.
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena: a new character select, and tabs for every Arena';
const key = 'shinobi-arena-select-news-v1';
const id = '6a211c110000000000000035';
const paragraphs = [
    'The Shinobi Arena character select now looks and works like Comic Arena and Pokémon Arena: a big stage for the character you pick (with your rank, record, points, clan and ladder place), your characters beside it, your team below, and Match Options with one Start Match button.',
    'Click a character to put them on the stage, use the arrows to flip through, press the i button to read their skills, and double-click the stage (or the character) to add them to your team. Filters, Missions, Store, Styles and the other options are under Settings.',
    'New on all three Arenas: Comic, Pokémon and Shinobi tabs sit right under the header, so you can jump between games in one tap without opening Settings or Games.',
    'Prefer the old screens? Settings > User Interface still has Classic and Naruto-Arena.',
];

module.exports = async function publishShinobiArenaSelectNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
