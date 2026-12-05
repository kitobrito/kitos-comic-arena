'use strict';

const title = 'Shinobi Arena: Ten-Tailed Obito (S) joins the roster';
const key = 'shinobi-ten-tailed-obito-news-v4';
const id = '6a211c110000000000000022';
const paragraphs = [
    'Ten-Tailed Obito (S) joins the Shinobi roster as a Scaler. Truth-Seeking Rod permanently caps enemy health and grows stronger and more expensive with each cast. Sword of Nunoboku gives him three free Rod casts.',
    'Six Red Yang Formation costs 1 Bloodline, 1 Genjutsu and 1 random chakra. It grants allies destructible defense and weakens enemy attacks with Barrier for 3 turns. While the Formation remains, he can use Flower Tailed Beast Bombs to hit both teams. Divine Flower restores his health and grants 5 chakra on his eighth turn if he survives.',
    'Shinobi War Tobi and the later Obito forms now sit together after Serious Tobi in the roster.',
    'To unlock Ten-Tailed Obito, reach Jinchuuriki and win 6 battles in a row with Serious Tobi (S), Shinobi War Tobi (S) or Uchiha Obito (S).',
];

module.exports = async function publishShinobiTenTailedObitoNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/ten-tailed-obito/mission.jpg', alt: 'Obito as the Ten-Tails Jinchuuriki',
            href: '/shinobi-missions?mission=birth-of-the-ten-tails-jinchuuriki' },
        { type: 'character', id: '/chars/ten-tailed-obito-(s)', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
