'use strict';

// News: balance suggestions (skill-suggestions.cjs, scripts/skill-suggest.js), the button on each skill of the
// Characters & Skills page (kito, Dec 31). Comic and Pokémon Arena use the same words (sync_skill_suggestions_news.js).
const title = 'Shinobi Arena: suggest balance changes from the Characters page';
const key = 'shinobi-skill-suggestions-news-v1';
const id = '6a211c110000000000000168';
const { paragraphs } = require('./sync_skill_suggestions_news');

module.exports = async function publishShinobiSkillSuggestions(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
module.exports.paragraphs = paragraphs;
module.exports.title = title;
