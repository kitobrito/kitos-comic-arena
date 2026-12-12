'use strict';

const title = 'Shinobi Arena: Shorter skill text for eight new characters';
const key = 'shinobi-short-skill-text-news-v1';
const id = '6a211c110000000000000054';
const characters = ['/chars/shukaku', '/chars/true-form-sasori', '/chars/sasori-of-the-red-sand-(s)',
    '/chars/the-reaper-of-death', '/chars/edo-tensei-pakura-(s)', '/chars/mother-and-father-puppeteer-chiyo-(s)',
    '/chars/drunken-lee', '/chars/hyuuga-neji'];
const paragraphs = [
    'The skill descriptions for Shukaku, True Form Sasori (S), Kazekage Puppeteer Sasori (S), The Reaper of Death, Edo Tensei Pakura (S), Mother and Father Puppeteer Chiyo (S), Drunken Lee and Hyuuga Neji are now shorter and easier to read. Every number is still there, and their skills work exactly as before.',
];

module.exports = async function publishShinobiShortSkillTextNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        ...characters.map(character => ({ type: 'character', id: character, allSkills: true })),
        { type: 'link', text: 'Open Shinobi Characters and Skills', href: '/shinobi-charactersandskills' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
