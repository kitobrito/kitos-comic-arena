'use strict';

// Profiles and ladder (December 24): kito asked for the computer opponents to have real-looking profiles and
// stats, games played included, and to be on the ladder, mixed in by experience with no tag. Profiles also gained a
// Games played line for everyone.
const title = 'Profiles show games played, and every queue opponent is on the ladder';
const key = 'shinobi-bot-profiles-v1';
const id = '6a211c1100000000000000b1';
const paragraphs = [
    'Every Shinobi profile now shows Games played: your ranked wins and losses added together.',
    'Every opponent you can meet in the queue now has a full profile, with an avatar, rank, level, ranked record, games played, current squad, unlocked characters and completed missions, and a place on the ladder and the home page Top 10 by experience. In battle, their opponent card now shows their clan, ladder place and record too.',
    'The six Kage titles and hats work as before.',
];

module.exports = async function publishShinobiBotProfiles(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
