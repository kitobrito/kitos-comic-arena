const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokemon Arena: only kito launches characters from the Character Maker (maker-owners.cjs).
// Synced at server startup; also by hand:
//   node sync_maker_launch_owner_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });

const blocks = (arenaName, who) => [
    p(`Only kito can now put ${who} from ${arenaName}'s Character Maker into the game: launching a new one or a Rework, rolling a Rework back, and taking a made character out.`),
    p('Other administrators can still build new characters, start Reworks and save their drafts. The Launch button is replaced by a note that kito launches it, and kito launches it with its own news post as before.'),
];

const post = (arena, arenaName, who) => {
    const newsPost = { title: `${arenaName}: Only kito launches made characters`, arena, blocks: blocks(arenaName, who), changes: [], author: 'kito' };
    newsPost.paragraphs = newsPost.blocks.map((block) => block.text);
    return newsPost;
};

const comicNewsPost = post('comic', 'Comic Arena', 'characters');
const pokemonNewsPost = post('pokemon', 'Pokemon Arena', 'Pokemon');
const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncMakerLaunchOwnerNews(db, options = {}) {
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
        await syncMakerLaunchOwnerNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokemon Arena maker launch news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { comicNewsPost, pokemonNewsPost, newsPosts, syncMakerLaunchOwnerNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
