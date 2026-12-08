'use strict';

const title = 'Fukasaku (S) and Shima (S) rework';
const key = 'shinobi-fukasaku-shima-rework-v1';
const id = '6a211c11000000000000002f';
const paragraphs = [
    'The two Sages of Mount Myoboku now fight as separate characters who always come as a pair: adding one puts both in your squad, taking two of its three slots.',
    'When Fukasaku’s Frog Song and Shima’s Frog Chant hit the same enemy on the same turn, they merge into Song of the Frogs: 25 affliction damage and 1 random chakra removed each turn for 2 turns. Shima’s Fighting Tongue Bind paralyzes the target’s cooldowns and increases them by 2 for 1 turn and sets up Fukasaku’s Fighting Tongue Slash, their Toad Confrontation Chants take hold on the whole enemy team if neither Sage is stunned or defeated for 2 turns, and using both Chakra Replenishments on the same turn heals each Sage for 20 and gives 1 shared random chakra.',
    'Complete The Sages of Mount Myoboku to unlock both of them together, or buy the pair in the store for twice the price of a normal character.',
];

module.exports = async function publishShinobiFukasakuShima(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/fukasaku-(s)', allSkills: true },
        { type: 'character', id: '/chars/shima-(s)', allSkills: true },
        { type: 'image', src: '/shinobi/art/missions/the-sages-of-mount-myoboku.jpg', alt: 'The Sages of Mount Myoboku',
            href: '/shinobi-missions?mission=the-sages-of-mount-myoboku' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
