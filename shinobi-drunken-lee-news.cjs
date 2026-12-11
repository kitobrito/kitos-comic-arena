'use strict';

const title = 'Shinobi Arena: Drunken Lee is reworked';
const key = 'shinobi-drunken-lee-news-v2';
const id = '6a211c110000000000000044';
const paragraphs = [
    'Drunken Lee is reworked with a new portrait and new skill pictures. Unpredictable Assault now hits a random enemy and gives Lee 25% dodge chance for 1 turn, and it still makes all his damage 5 higher each time he uses it. Drunken Fist is unchanged.',
    'Lee\'n Back gives Lee or one ally 100% dodge chance for 1 turn, and Lee hits the enemy whose skill they dodge with Unpredictable Assault. Sippin\' on Gin and Juice heals 15 health, adds 5% dodge chance to Unpredictable Assault and 5 damage to his attacks, lets his next Drunken Fist cast Lee\'n Back and casts Drunken Frenzy: for 3 turns he ignores stuns, can aim Unpredictable Assault at the enemy he chooses, and damage dealt to him lands over 2 turns. Only one skill can be dodged per turn.',
];

module.exports = async function publishShinobiDrunkenLeeNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'character', id: '/chars/drunken-lee', allSkills: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
