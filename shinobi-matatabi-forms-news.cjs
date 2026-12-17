'use strict';

const title = 'Matatabi update: The Matatabi Sealed and The Matatabi Unleashed';
const key = 'shinobi-matatabi-forms-news-v1';
const id = '6a211c110000000000000072';
const paragraphs = [
    'Matatabi now starts the battle like Kurama and Shukaku, with only two skills, and you choose how she fights.',
    'The Matatabi Sealed seals Matatabi inside one ally for good. Matatabi dies and cannot be revived by other characters, and the ally gets 50 points of destructible defense, 1 extra random chakra every turn and 15 points of unpierceable damage reduction.',
    'The Matatabi Unleashed brings Matatabi onto the battlefield and frees Matatabi Fire, Matatabi Claw and Matatabi Tailed Beast Bomb. From then on, stun effects on her last 1 less turn and she has 15 points of unpierceable damage reduction. It stays as her 4th skill: used again, it gives 1 ninjutsu or bloodline chakra with no chakra cost and a cooldown of 4. Matatabi Two Tails is gone, since The Matatabi Unleashed now does its job.',
    'Both new skills cost 1 random chakra and have no cooldown the first time they are used.',
    'Matatabi also gets her own hat: once she uses The Matatabi Unleashed, or once she is sealed inside an ally, the rank hat on that portrait in battle becomes Matatabi.',
];

module.exports = async function publishShinobiMatatabiForms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 4).map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/matatabi', allSkills: true },
        { type: 'paragraph', text: paragraphs[4] },
        { type: 'image', src: '/shinobi/art/rank-hats/matatabi-hat.jpg', alt: 'Matatabi wearing the Matatabi hat' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
