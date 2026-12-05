'use strict';

const title = 'Shinobi Arena: Character role review';
const key = 'shinobi-role-audit-news-v1';
const id = '6a211c110000000000000021';
const paragraphs = [
    'Goofy Tobi (S) is a Disruptor. His kit redirects skills, transfers harmful effects, raises chakra costs, and stuns. A single chakra steal by itself does not make a fighter a Drainer.',
];

module.exports = async function publishShinobiRoleAuditNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map((text) => ({ type: 'paragraph', text })),
        { type: 'paragraph', text: 'The role review also updates Aburame Shino and Chiriku (S) to Protector, Naraka Path Pein (S) to Healer, Edo Tensei Mangetsu (S) to Tank, Edo Tensei Chukichi (S) to Hybrid, and Human Path Pein (S) to Disruptor.' },
        { type: 'link', text: 'Read the role definitions', href: '/shinobi-manual' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
