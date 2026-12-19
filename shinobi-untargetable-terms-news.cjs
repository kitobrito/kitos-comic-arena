'use strict';

// News for the new terms calling invulnerable Untargetable (Classic terms keeps invulnerable).
const title = 'New terms: Invulnerable is now Untargetable';
const key = 'shinobi-untargetable-terms-news-v1';
const id = '6a211c110000000000000080';
const examples = ['uzumaki-naruto', 'tobi-(s)', 'uchiha-obito-(s)'];
const paragraphs = [
    'In the new terms, invulnerable is now called Untargetable, because that says better what the effect does: an Untargetable character can\'t be targeted by new enemy skills, or by the kind of skills named, such as "Untargetable to helpful skills".',
    'Skill text, effect notes in battle, the Glossary and the Characters & Skills page all say Untargetable now. Bypassing skills still reach Untargetable characters, and an Exposed character can\'t reduce damage or become Untargetable.',
    'Classic terms still says invulnerable, as before. Nothing about how any skill works has changed.',
    'Here are a few characters in the new wording:',
];

module.exports = async function publishShinobiUntargetableTerms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        ...examples.map(slug => ({ type: 'character', id: '/chars/' + slug, allSkills: true })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
