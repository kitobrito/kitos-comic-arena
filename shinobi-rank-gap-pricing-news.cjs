'use strict';

const title = 'Buy characters from any rank';
const key = 'shinobi-rank-gap-pricing-v1';
const id = '6a211c110000000000000040';
const paragraphs = [
    'You no longer have to reach a character’s rank before buying them in the store. Characters from a rank above yours cost 75 more points for every rank they are above you, so a Sannin character costs an Academy Student 450 more than it costs a Sannin. As you rank up, the extra cost goes down, and at the character’s rank it is gone.',
    'Paired characters (Fukasaku (S) and Shima (S)) still cost twice as much, extra included. Missions still unlock characters for free.',
];

module.exports = async function publishShinobiRankGapPricing(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open the store', href: '/shinobi-missions' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
