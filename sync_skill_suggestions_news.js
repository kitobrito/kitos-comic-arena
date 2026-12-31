const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokémon Arena: balance suggestions (skill-suggestions.cjs, scripts/skill-suggest.js), the button on
// each skill of the Characters & Skills pages (kito, Dec 31). Shinobi Arena's post (shinobi-skill-suggestions-news.cjs)
// uses the same paragraphs. Synced at server startup; also by hand:
//   node sync_skill_suggestions_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const paragraphs = [
    'Think a skill is too strong or too weak? Open any character on the Characters & Skills page. Every skill now has a small balance-scale button in its top-right corner. Tap it, write what you would change and why, and press Send.',
    'Your suggestion goes straight to the admins, and only they can read it. You need to be signed in. Each suggestion can be up to 1,000 characters, and each player can send up to 8 an hour and 30 a day.',
    'Admins read every suggestion on their own page and mark it handled once they have looked at it.',
];

const post = (arena, arenaName) => ({
    title: `${arenaName}: suggest balance changes from the Characters page`, arena,
    blocks: paragraphs.map((text) => ({ type: 'paragraph', text })), paragraphs, changes: [], author: 'kito',
});

const comicNewsPost = post('comic', 'Comic Arena');
const pokemonNewsPost = post('pokemon', 'Pokémon Arena');
const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncSkillSuggestionsNews(db, options = {}) {
    if (!db) throw new Error('A MongoDB database connection is required.');
    const timestamp = options.now instanceof Date ? options.now : new Date();
    for (const newsPost of newsPosts) {
        await db.collection(newsCollectionName).updateOne(
            { title: newsPost.title },
            { $set: { ...newsPost, updatedAt: timestamp }, $setOnInsert: { createdAt: timestamp } },
            { upsert: true }
        );
    }
    return { posts: newsPosts.length };
}

async function run() {
    if (!uri) throw new Error('MONGODB_URI is required.');
    const client = new MongoClient(uri, { family: 4 });
    await client.connect();
    try {
        await syncSkillSuggestionsNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokémon Arena balance suggestion news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { paragraphs, comicNewsPost, pokemonNewsPost, newsPosts, syncSkillSuggestionsNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
