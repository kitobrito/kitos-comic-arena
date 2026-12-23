'use strict';

// News for Gedo Mazo, the Demonic Statue of the Outer Path, and his Akatsuki mission.
const title = 'Gedo Mazo, the Demonic Statue of the Outer Path, joins Shinobi Arena';
// v2 (December 19): Titan Statue (Dormant) makes him ignore all skills and effects, not just be Untargetable.
const key = 'shinobi-gedo-mazo-news-v2';
const id = '6a211c110000000000000081';
const paragraphs = [
    'Gedo Mazo joins the roster, just before the tailed beasts. While his allies are alive, Titan Statue (Dormant) makes him ignore all skills and effects, Bypassing ones included, and the only skill he can use is Phantom Dragons Nine Consuming Seal: it deals 15 affliction damage to one ally and stuns their skills for 1 turn, and Gedo Mazo gains 1 stack, or 3 stacks if that ally dies.',
    'Once his allies are dead, Gedo Mazo awakens. Titan Statue (Awakened) gives him 1 random chakra and 5 Shield for every stack, and Phantom Dragons becomes Demonic Statue Chains, which deals 20 affliction damage and steals 1 random chakra from one enemy every turn for 2 turns (3 chakra if that enemy dies). Shockwave Cataclysm fully stuns the enemy team for 1 turn per stack, and Lightning Apocalypse deals 5 piercing damage to the enemy team plus 10 per stack.',
    'To unlock Gedo Mazo through The Demonic Statue of the Outer Path, reach Akatsuki and win 6 battles in a row with Uchiha Obito (S) or Obito Uchiha (Shinobi War) and any Madara Uchiha (Reanimated) on the same team.',
    'Update: Titan Statue (Dormant) now makes Gedo Mazo ignore everything while his allies are alive, instead of making him Untargetable. No skill or effect can target or affect him, not even Bypassing or Unignorable ones, and that includes his own allies\' helpful skills.',
];

module.exports = async function publishShinobiGedoMazo(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/gedo-mazo/mission.jpg', alt: 'Gedo Mazo, the Demonic Statue of the Outer Path',
            href: '/shinobi-missions?mission=the-demonic-statue-of-the-outer-path' },
        { type: 'character', id: '/chars/gedo-mazo', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
