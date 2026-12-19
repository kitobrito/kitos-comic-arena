'use strict';

const title = 'Border update: newer characters count toward five borders';
const key = 'shinobi-border-missions-news-v1';
const id = '6a211c110000000000000083';
const paragraphs = [
    'Five borders now let newer characters win their streaks. Each border still needs the same number of streaks and the same number of wins in a row. Where an objective lists more than one character, a win with any of them counts.',
    'Orochimaru’s Snakes Border: win 8 battles in a row with Orochimaru, and 8 battles in a row with Orochimaru (S), Orochimaru (White Snake) or Orochimaru (Eight-Headed Serpent).',
    'Mount Myoboku Toads Border: win 8 battles in a row with Jiraiya (Sage Mode), Fukasaku (S) or Shima (S), and 8 battles in a row with Naruto Uzumaki (Sage Mode).',
    'Rasenshuriken Border: win 8 battles in a row with Naruto Uzumaki (Wind Style), and 8 battles in a row with Naruto Uzumaki (Shinobi War) or Naruto Uzumaki (Kurama Chakra Mode II).',
    'Truth-Seeking Orbs Border: win 9 battles in a row with Naruto Uzumaki (Shinobi War), and 9 battles in a row with Obito Uchiha (Shinobi War) or Obito Uchiha (Ten-Tailed).',
    'Gedo Mazo Border: win 9 battles in a row with Obito Uchiha (Shinobi War) or Gedo Mazo, and 9 battles in a row with Nagato (Reanimated).',
    'Ohnoki Stone Border: the second objective now uses the character’s current name, Ohnoki (Shinobi War). Nothing else about it changed.',
    'Streaks you already have going keep counting, and borders you already earned stay yours.',
];

module.exports = async function publishShinobiBorderMissions(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
