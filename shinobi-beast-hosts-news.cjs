'use strict';

// News for the rule that tailed beasts themselves can't become jinchuuriki.
const title = 'Tailed beast rule: a tailed beast can\'t be sealed inside another';
const key = 'shinobi-beast-hosts-news-v1';
const id = '6a211c11000000000000007b';
const beasts = ['kurama', 'shukaku', 'matatabi', 'isobu', 'son-goku', 'kokuo', 'saiken', 'chomei', 'gyuki'];
const paragraphs = [
    'Tailed beasts themselves can no longer become jinchuuriki. The Sealed skill of every tailed beast (The Fox Sealed, The Shukaku Sealed, The Matatabi Sealed, The Isobu Sealed, The Son Goku Sealed, The Kokuo Sealed, The Saiken Sealed, The Chomei Sealed and The Gyuki Sealed) can no longer pick another tailed beast on your team.',
    'A Sealed skill can still pick any other living ally, as long as that ally doesn\'t already have a tailed beast sealed inside them. The Glossary entry for sealed tailed beasts now says this too.',
];

module.exports = async function publishShinobiBeastHosts(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        ...beasts.map(slug => ({ type: 'character', id: '/chars/' + slug, allSkills: true })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
