'use strict';

const title = 'Shinobi Arena: Isobu, the Three-Tailed Beast, joins';
const key = 'shinobi-isobu-news-v1';
const id = '6a211c110000000000000056';
const paragraphs = [
    'Isobu, the Three-Tailed Beast, joins the Shinobi roster next to Matatabi. He is a tank who hides behind his shell, punishes anyone who attacks him and pulls every enemy onto himself.',
    'Spinning Razor Shell gives Isobu 20 points of damage reduction and deals 20 damage to one enemy for 2 turns. Any enemy who uses a new harmful skill on him during that time takes 20 damage. Used the turn before, it makes Great Water Mass Bullet cost 1 less random chakra.',
    'Great Water Mass Bullet hits two different enemies for 20 affliction damage each, and you pick both. Click the first enemy, then click a different enemy as the second. The first enemy has their harmful skills stunned for 1 turn and the second has their helpful skills stunned for 1 turn. If the second enemy dies before the skill goes off, it picks a random other enemy instead, and with only one enemy left it hits just that one. Used the turn before, it makes Spinning Razor Shell last 1 more turn.',
    'Isobu Tailed Beast Bomb gives Isobu 20 destructible defense and marks one enemy for 2 turns. When the 2 turns end, that enemy takes damage equal to the defense Isobu still has from the bomb.',
    'Three Tailed Defense gives Isobu 25 destructible defense for 1 turn, and he heals for whatever is left when it ends. For 1 turn, every enemy must target only Isobu with new harmful skills. Its cooldown is 2.',
    'To unlock Isobu through The Three-Tailed Turtle, reach Jinchuuriki and win 6 battles in a row with Karatachi Yagura.',
];

module.exports = async function publishShinobiIsobuNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/isobu/mission.webp', alt: 'Isobu, the Three-Tailed turtle',
            href: '/shinobi-missions?mission=the-three-tailed-turtle' },
        { type: 'character', id: '/chars/isobu', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
