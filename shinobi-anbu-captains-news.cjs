'use strict';

const title = 'Three ANBU captains join Shinobi Arena';
const key = 'shinobi-anbu-captains-news-v1';
const id = '6a211c110000000000000027';
const entries = [
    ['Bird Mask ANBU Captain weakens enemy attacks with Wind Shear and marks targets for Wind Guillotine.',
        '/chars/bird-mask-anbu-captain'],
    ['Boar Masked ANBU Captain delays harmful skills with Sticky Earth Drop. Dropping Lid can cancel an enemy’s delayed skills.',
        '/chars/boar-masked-anbu-captain'],
    ['Zo stacks piercing damage with Sixteen Pillar Bind. Brick Oven absorbs enemy damage and lets Fried Pottery activate with one seal.',
        '/chars/zo'],
];
const summary = 'Bird Mask ANBU Captain, Boar Masked ANBU Captain, and Zo each unlock through a new ANBU-rank mission. Their hand seals work together to activate their marked techniques.';

module.exports = async function publishShinobiAnbuCaptains(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const paragraphs = [summary, ...entries.map(([text]) => text)];
    const blocks = [
        { type: 'paragraph', text: summary },
        ...entries.flatMap(([text, id]) => {
            const slug = id.split('/').at(-1);
            return [
                { type: 'paragraph', text },
                { type: 'character', id, allSkills: true, newDrop: true },
                { type: 'image', src: '/shinobi/art/' + slug + '/mission.jpg', alt: 'ANBU captain mission art',
                    href: '/shinobi-missions?mission=recruit-' + slug },
            ];
        }),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
