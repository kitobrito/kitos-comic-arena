'use strict';

const title = 'Gyuki, the Eight-Tailed Beast, joins Shinobi Arena';
const key = 'shinobi-gyuki-news-v1';
const id = '6a211c110000000000000066';
const paragraphs = [
    'Gyuki joins the roster after Chomei. Gyuki Tailed Beast Bomb deals 35 affliction damage to one enemy and silences their harmful skills for 2 turns, and it cannot be reflected.',
    'Tailed Beast Lariat deals 35 damage to a silenced enemy and executes them if their health falls to 10 or below. Black Chakra Mass makes Gyuki Tailed Beast Bomb free, with no cooldown, on Gyuki\'s next turn.',
    'Gyuki Eight Tails gives Gyuki 10 unpierceable damage reduction and heals 10 health per turn for 3 turns. During that time, Tailed Beast Lariat can be used on enemies that are not silenced.',
    'To unlock Gyuki through The Eight-Tailed Ox, reach Jinchuuriki and win 6 battles in a row with Killer Bee (S), Hachibi Bee (S) or Shinobi War Bee (S). Gyuki is also in the store.',
];

module.exports = async function publishShinobiGyuki(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/gyuki/mission.jpg', alt: 'Gyuki, the Eight-Tailed Beast',
            href: '/shinobi-missions?mission=the-eight-tailed-ox' },
        { type: 'character', id: '/chars/gyuki', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
