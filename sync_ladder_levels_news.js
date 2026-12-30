const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokémon Arena: ranked levels and XP follow the table every arena now shares (ladder-levels.cjs,
// kito Dec 30), and every rank covers 5 levels. Synced at server startup; also by hand:
//   node sync_ladder_levels_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });

const blocks = (ranks, top) => [
    p('Ranked levels now work the same way in every arena. Level 2 takes 200 XP, each level takes more than the one before, and level 50 takes 50,000 XP.'),
    p('A ladder win gives 15 to 600 XP: a lot for beating a much higher level, a little for beating a much lower one. A loss takes 0 to 600 XP the same way, so losing to a much lower level costs the most, and players in their first 25 levels lose half as much. Only ladder games change XP, and XP never drops while you are away.'),
    p(`Every rank now covers 5 levels: ${ranks}. ${top} goes to the number 1 player on the ladder once they reach level 46.`),
    p('Nobody loses a level: the XP you had moved to the same place inside your level in the new table.'),
];

const post = (arena, arenaName, ranks, top) => {
    const newsPost = { title: `${arenaName}: New ranked levels, and a new rank every 5 levels`, arena, blocks: blocks(ranks, top), changes: [], author: 'kito' };
    newsPost.paragraphs = newsPost.blocks.map((block) => block.text);
    return newsPost;
};

const comicNewsPost = post('comic', 'Comic Arena',
    'Civilian (levels 1-5), Sidekick (6-10), Vigilante (11-15, it started at 12 before), Hero (16-20), Defender (21-25), Guardian (26-30), Legend (31-35), Avenger (36-40), Cosmic (41-45) and Omega (46-50)',
    'Supreme');
const pokemonNewsPost = post('pokemon', 'Pokémon Arena',
    'Youngster (levels 1-5), Bug Catcher (6-10), Trainer (11-15, it started at 12 before), Ace Trainer (16-20), Gym Challenger (21-25), Gym Leader (26-30), Pokémon Ranger (31-35), Elite Four (36-40), Champion (41-45) and Pokémon Master (46-50)',
    'World Champion');
const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncLadderLevelsNews(db, options = {}) {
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
        await syncLadderLevelsNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokémon Arena ladder level news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { comicNewsPost, pokemonNewsPost, newsPosts, syncLadderLevelsNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
