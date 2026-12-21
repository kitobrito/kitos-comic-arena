'use strict';

const title = 'Chouza Akimichi (Shinobi War) joins Shinobi Arena';
const key = 'shinobi-war-chouza-v1';
const id = '6a211c1100000000000000a0';
const paragraphs = [
    'Chouza Akimichi (Shinobi War) joins Shinobi Arena. Chouza Guard lets him take single-target attacks for a teammate.',
    'Chouza Giant Multi-Size strengthens Titan Grapple and Gigantic Staff Sweep and swaps Chouza Guard for Barrier Guard, which keeps one enemy from targeting his teammates.',
    'Unlock him through Stand with the Alliance. Reach ANBU and win 8 battles with Akimichi Chouza (S).',
];

module.exports = async function publishShinobiWarChouza(news, appState, ObjectId) {
    if (await appState.findOne({ key })) {
        await news.updateOne({
            _id: new ObjectId(id),
            'paragraphs.2': 'Unlock him through Stand with the Alliance. Reach Jounin and win 8 battles with Akimichi Chouza (S).',
        }, { $set: { 'paragraphs.2': paragraphs[2], 'blocks.2.text': paragraphs[2] } });
        return;
    }
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/war-chouza/mission.jpg', alt: 'Chouza standing with the Shinobi Alliance',
            href: '/shinobi-missions?mission=stand-with-the-alliance' },
        { type: 'character', id: '/chars/war-chouza', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
