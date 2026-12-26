'use strict';

// News for unlock missions in the Shinobi Arena Character Maker (shinobi-maker.cjs, .shinobi-arena/made-characters.js).
const title = 'Shinobi Arena: Character Maker missions';
const key = 'shinobi-maker-missions-news-v1';
const id = '6a211c1100000000000000c8';
const paragraphs = [
    'Characters made in the Character Maker can now come with their own unlock mission, set up right on the maker page: its name, its category, the rank it needs, and its goal, winning a number of battles, or winning them in a row, with any of up to three characters.',
    'A made character with a mission is unlocked only by finishing it, and the mission shows on the Missions page straight away. Without one, everyone has the character from the start. Characters reworked from the game keep the mission they have now.',
];

module.exports = async function publishShinobiMakerMissions(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
