'use strict';

const title = 'Shukaku update: The Shukaku Sealed and The Shukaku Unleashed';
const key = 'shinobi-shukaku-forms-news-v1';
const id = '6a211c110000000000000070';
const paragraphs = [
    'Shukaku now starts the battle like Kurama, with only two skills, and you choose how he fights.',
    'The Shukaku Sealed seals Shukaku inside one ally for good. Shukaku dies and cannot be revived by other characters, and the ally gets 80 points of destructible defense, 1 extra random chakra every turn and 5 more destructible defense every turn for the rest of the game.',
    'The Shukaku Unleashed brings Shukaku onto the battlefield with his alternates: Sand Buckshot, Drilling Air Bullet, Shukaku Tailed Beast Bomb (which still swaps to Grand Sand Mausoleum Seal) and Shukaku Tail Defense. From then on, stun effects on him last 1 less turn and he gains 5 points of destructible defense every time he uses a new skill.',
    'Both new skills cost 1 random chakra and have no cooldown.',
    'Shukaku also gets his own hat: once he uses The Shukaku Unleashed, or once he is sealed inside an ally, the rank hat on that portrait in battle becomes Shukaku.',
];

module.exports = async function publishShinobiShukakuForms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 4).map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/shukaku', allSkills: true },
        { type: 'paragraph', text: paragraphs[4] },
        { type: 'image', src: '/shinobi/art/rank-hats/shukaku-hat.jpg', alt: 'Shukaku wearing the Shukaku hat' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
