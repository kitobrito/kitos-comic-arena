'use strict';

const title = 'Shinobi Arena: Edo Tensei Pakura is reworked';
const key = 'shinobi-pakura-rework-news-v1';
const id = '6a211c110000000000000045';
const paragraphs = [
    'Edo Tensei Pakura (S) is reworked with a new portrait and new skill pictures, and is now unlocked by the ANBU mission The Kind Kunoichi of the Past.',
    'Orb Conjuration builds scorch orbs. Each orb heals her, permanently powers up Incinerate and Extremely Steaming Murder, and for 1 turn burns any enemy who uses a new non-mental skill on her: Orb Conjuration (1) heals and burns for 5, (2) for 10, (3) for 15 and (4) for 20. Orb Conjuration (1) is free and the others cost 1 random chakra. After the fourth orb it becomes Great Steaming Explosive Blast: 25 affliction damage to all enemies, 25 healing and a 25 damage burn for 1 turn (3 turn cooldown).',
    'Incinerate deals 15 affliction damage plus 5 for every orb, and also gives Pakura the healing and burn of the Orb Conjuration she is on (Orb Conjuration (4) once she has the blast), without making a new orb. Extremely Steaming Murder deals 40 affliction damage, kills an enemy left at 5 health or less (5 more per orb), and permanently caps a survivor\'s maximum health at what they have left. Neither can be reflected. Block makes her invulnerable for 1 turn.',
];

module.exports = async function publishShinobiPakuraReworkNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/pakura/mission.jpg', alt: 'Pakura conjuring her scorch orbs',
            href: '/shinobi-missions?mission=the-kind-kunoichi-of-the-past' },
        { type: 'character', id: '/chars/edo-tensei-pakura-(s)', allSkills: true, newDrop: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
