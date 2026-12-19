const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokemon Arena: skill pictures in the Character and Skill Changes part of news posts
// are 75x75, the same size as on Characters & Skills. Synced at server startup; also by hand:
//   node sync_news_skill_pictures_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const post = (title, arena, paragraphs) => ({
    title,
    arena,
    blocks: paragraphs.map((text) => ({ type: 'paragraph', text })),
    paragraphs,
    changes: [],
    author: 'kito',
});

const comicPost = post('Comic Arena: Skill Pictures in News Posts Are 75x75', 'comic', [
    'Skill pictures in the Character and Skill Changes part of news posts are now 75x75, the same size as on the Characters & Skills page. Before, they filled most of each change box and squeezed the text beside them to one word per line.',
    'The change label, the skill name and the description now sit next to the picture and read in full lines. On phones and on the narrow news column of the home page, the character\'s face and name share one row, with their changes below at full width so the text keeps room.',
]);

const pokemonPost = post('Pokemon Arena: Skill Pictures in News Posts Are 75x75', 'pokemon', [
    'Skill pictures in the Character and Skill Changes part of news posts are now 75x75, the same size as on Comic Arena and the Characters & Skills page, so the change text beside them has more room.',
]);

const newsPosts = [comicPost, pokemonPost];

async function syncNewsSkillPicturesNews(db, options = {}) {
    if (!db) throw new Error('A MongoDB database connection is required.');
    const timestamp = options.now instanceof Date ? options.now : new Date();
    for (const item of newsPosts) {
        await db.collection(newsCollectionName).updateOne(
            { title: item.title },
            { $set: { ...item, updatedAt: timestamp }, $setOnInsert: { createdAt: timestamp } },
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
        await syncNewsSkillPicturesNews(client.db(dbName));
        console.log('Synced the news skill pictures news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { newsPosts, comicPost, pokemonPost, syncNewsSkillPicturesNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
