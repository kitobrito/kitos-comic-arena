'use strict';

const title = 'New character: Edo Tensei Rinnegan Madara (S)';
const key = 'shinobi-rinnegan-madara-v1';
const id = '6a211c110000000000000034';
const paragraphs = [
    'Madara returns with the Rinnegan. His Preta Path ignores enemy skills that use bloodline or ninjutsu chakra, his Human Path strips an enemy’s skills down to their damage and heals him for it, and Edo Tensei Rinnegan steals chakra while giving him damage reduction that piercing can’t get past.',
    'Heaven Concealed marks an enemy for a meteor that lands after 10 turns for 65 piercing damage and a full stun. Every new skill Madara uses meanwhile brings it 1 turn closer.',
    'Complete The Rinnegan Awakened (Jinchuuriki rank) to unlock him.',
];

module.exports = async function publishShinobiRinneganMadara(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/edo-tensei-rinnegan-madara-(s)', allSkills: true, newDrop: true },
        { type: 'image', src: '/shinobi/art/rinnegan-madara/mission.jpg', alt: 'The Rinnegan Awakened',
            href: '/shinobi-missions?mission=the-rinnegan-awakened' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
