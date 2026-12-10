'use strict';

const title = 'Lower mission ranks: Itachi at Missing-Nin, nothing above Sannin';
const key = 'shinobi-itachi-mission-rank-v1';
const id = '6a211c110000000000000041';
const paragraphs = [
    'S-Rank Criminal Itachi!, the mission that unlocks Uchiha Itachi, has moved down from Akatsuki rank to Missing-Nin rank. The objective is now 6 wins with Uchiha Sasuke or Uchiha Obito instead of 6 wins in a row, and Itachi costs 150 points in the store (plus 75 for each rank you are below Missing-Nin).',
    'There are no more Akatsuki or Kage rank missions. Every mission that was above Sannin is now a Sannin mission, except the few Jinchuuriki missions (The Forest Reborn, The Mountain-Cutting Susanoo, Obito’s Redemption, Birth of the Ten-Tails Jinchuuriki, The Eight-Headed Serpent and The Rinnegan Awakened). The Loyal Soldiers Last Stand (Hoshigaki Kisame (S)) is now 10 wins instead of 6 in a row, and costs 225 points instead of 275.',
    'The in-game Missions window now only lists missions you still have to do. Missions you have completed, or whose characters you already have, are hidden there but still appear on the Missions page.',
];

module.exports = async function publishShinobiItachiMissionRank(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/missions/s-rank-criminal-itachi.jpg', alt: 'S-Rank Criminal Itachi! mission',
            href: '/shinobi-missions?mission=s-rank-criminal-itachi!' },
        { type: 'character', id: '/chars/uchiha-itachi', allSkills: true },
        { type: 'link', text: 'Open the Missions page', href: '/shinobi-missions' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
