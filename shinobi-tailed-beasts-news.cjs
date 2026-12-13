'use strict';

const title = 'The tailed beasts now close the roster';
const key = 'shinobi-tailed-beasts-news-v1';
const id = '6a211c110000000000000061';
const beasts = ['/chars/shukaku', '/chars/matatabi', '/chars/isobu', '/chars/son-goku', '/chars/kokuo', '/chars/saiken'];
const paragraphs = [
    'The tailed beasts have moved to the end of the character roster, in order: Shukaku, Matatabi, Isobu, Son Goku, Kokuo and Saiken.',
    'You will find them last on Characters & Skills and in character select. Their skills and missions have not changed.',
];

module.exports = async function publishShinobiTailedBeasts(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        ...beasts.map(beast => ({ type: 'character', id: beast })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
