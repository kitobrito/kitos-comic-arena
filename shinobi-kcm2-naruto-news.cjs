'use strict';

const title = 'Shinobi Arena: Naruto Uzumaki (Kurama Chakra Mode II) joins the battle';
const key = 'shinobi-kcm2-naruto-news-v1';
const id = '6a211c11000000000000006b';
const narutoId = '/chars/kurama-chakra-mode-ii-naruto';
const kuramaPostId = '6a211c110000000000000068';
const paragraphs = [
    'Naruto Uzumaki (Kurama Chakra Mode II) joins Shinobi Arena. Naruto and Kurama fight as partners now: he shares Kurama\'s chakra with his allies to shield and heal them, and calls on Kurama\'s full avatar to protect his whole team.',
    'To unlock him, reach Jinchuuriki and win 6 battles in a row with Naruto Uzumaki (Shinobi War), Naruto Uzumaki (Sage Mode) or Kurama in his mission, Naruto and Kurama. He is also in the store.',
    'While Tailed Beast Avatar Protection is out, his portrait in battle shows Kurama\'s avatar, until he uses Kurama Tailed Beast Bomb.',
    'Kurama also gets a new look: once he uses The Fox Unleashed, the rank hat on his portrait in battle becomes the Nine-Tailed Fox.',
];
// The Kurama launch post still said he ignores stun effects; since December 14 they last 1 less turn on him.
const oldStunText = 'The Fox Unleashed brings Kurama onto the battlefield himself. He ignores stun effects, gains 15% unpierceable damage reduction and swaps to The Kyuubi Unleashed skills: Tailed Beast Bomb Heavy Cannon, Kyuubi Devastation, Mass Chakra Stockpile and Kyuubi Nine Tails.';
const newStunText = 'The Fox Unleashed brings Kurama onto the battlefield himself. Stun effects on him last 1 less turn, he gains 15% unpierceable damage reduction and he swaps to The Kyuubi Unleashed skills: Tailed Beast Bomb Heavy Cannon, Kyuubi Devastation, Mass Chakra Stockpile and Kyuubi Nine Tails.';

module.exports = async function publishShinobiKcm2Naruto(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 2).map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/kurama-chakra-mode-ii-naruto/mission.jpg', alt: 'Naruto and Kurama',
            href: '/shinobi-missions?mission=naruto-and-kurama' },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'character', id: narutoId, allSkills: true, newDrop: true },
        { type: 'paragraph', text: paragraphs[3] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await news.updateOne({ _id: new ObjectId(kuramaPostId), 'paragraphs.1': oldStunText },
        { $set: { 'paragraphs.1': newStunText, 'blocks.1.text': newStunText } });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
