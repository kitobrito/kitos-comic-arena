'use strict';

const title = 'New character: Edo Tensei Sharingan Madara (S)';
const key = 'shinobi-sharingan-madara-v1';
const id = '6a211c110000000000000037';
const paragraphs = [
    'The first of the Edo Tensei Madaras takes the battlefield alone. One Shinobi Army fights the whole enemy team for the rest of the match: 10 damage to every enemy each turn, plus damage reduction and a chance to dodge, and it grows stronger each time one of his allies falls. After that, it becomes Battlefield Assassinate, a strike that executes weakened enemies.',
    'Spinning Staff Smash lets him dodge more, shrug off stuns and pierce with One Shinobi Army. Majestic Destroyer Flame burns every enemy, and Battlefield Genjutsu stops an enemy from targeting him until they turn on his allies.',
    'Complete The Ghost of the Uchiha (Sannin rank) to unlock him.',
];

module.exports = async function publishShinobiSharinganMadara(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/edo-tensei-sharingan-madara-(s)', allSkills: true, newDrop: true },
        { type: 'image', src: '/shinobi/art/sharingan-madara/mission.jpg', alt: 'The Ghost of the Uchiha',
            href: '/shinobi-missions?mission=the-ghost-of-the-uchiha' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
