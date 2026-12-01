'use strict';

const title = 'Shinobi Arena launch and battle fixes';
const key = 'shinobi-arena-launch-news-v2';
const releases = [
    ['comic', '6a211c110000000000000001'],
    ['pokemon', '6a211c110000000000000002'],
];

module.exports = async function publishShinobiLaunchNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;

    const publishedAt = new Date();
    const paragraphs = [
        'Shinobi Arena is open. Use your existing account to build a three-shinobi squad, play Ranked or Quick games, or challenge a friend by username.',
        'The launch adds seven fighters, character unlocks through missions or ranked points, in-match chat, and recovery for active battles after a server restart.',
        'Shinobi battles show both players’ rank hats, let you inspect enemy skills, and include click and battle sounds with background music off by default.',
        'In the Naruto Arena layout for Comic and Pokémon, Confirm Turn now accepts taps when no random energy remains, and full HP fills the green health bar.',
    ];
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Read the Shinobi launch post', href: '/shinobi-events' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    for (const [arena, id] of releases) {
        await news.updateOne({ _id: new ObjectId(id) }, {
            $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
            $setOnInsert: { arena, author: 'Arena Team', createdAt: publishedAt },
        }, { upsert: true });
    }
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
