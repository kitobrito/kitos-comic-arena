'use strict';

const title = 'Shinobi Arena: Type any role in the character editor';
const key = 'shinobi-free-text-roles-news-v1';
const id = '6a211c110000000000000052';
const paragraphs = [
    'The character editor\'s Role box now takes any role you type, not only the 19 usual ones like Afflicter or Controller. The usual roles still come up as suggestions while you type, and leaving the box empty puts the character back on their original role.',
    'A typed role shows everywhere a role does: in battle, on the character select and on the Characters & Skills page, where it also gets its own entry in the Role filter. No character\'s skills changed.',
];

module.exports = async function publishShinobiFreeTextRolesNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open Shinobi Characters and Skills', href: '/shinobi-charactersandskills' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
