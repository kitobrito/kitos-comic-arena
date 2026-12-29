const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokemon Arena: the Character Maker (arena-maker.cjs), for administrators.
// Synced at server startup; also by hand:
//   node sync_character_maker_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });
const divider = { type: 'divider', text: '' };

const makerBlocks = (arenaName, who, energy) => [
    p(`${arenaName} has a Character Maker. Administrators can now build new ${who} on the site, or rework one already in the game, and kito launches them straight into battles.`),
    divider,
    p(`Every skill is built from the effects the battles already use: damage, affliction, health steal, stuns that can stop only some classes, silence, invulnerability, damage reduction, destructible defense, damage over time, healing, counters, reflects, dodging, taunts, cleansing, ${energy} and cooldown effects, and more.`),
    p('Each effect can land on the target, the user, every enemy, the other enemies, a random enemy, a random different enemy or the user\'s whole team, and can wait on conditions like a chance or the target having a state another skill put on them.'),
    p('Every effect, target and class comes with a short explanation, and a ? beside a field explains it in more detail.'),
    divider,
    p('A Rework starts from the character as they play now. The game keeps that version until the Rework launches, and it can be rolled back. Every launch, Rework and roll back gets its own news post with the skills.'),
];

const comicNewsPost = {
    title: 'Comic Arena: The Character Maker',
    arena: 'comic',
    blocks: makerBlocks('Comic Arena', 'characters', 'energy'),
    changes: [],
    author: 'kito',
};
comicNewsPost.paragraphs = comicNewsPost.blocks.filter((block) => block.type === 'paragraph').map((block) => block.text);

const pokemonNewsPost = {
    title: 'Pokemon Arena: The Character Maker',
    arena: 'pokemon',
    blocks: [
        ...makerBlocks('Pokemon Arena', 'Pokemon', 'energy'),
        p('A made Pokemon picks its own one or two types, and each move picks its type, so matchups and weather work for it like any other Pokemon.'),
    ],
    changes: [],
    author: 'kito',
};
pokemonNewsPost.paragraphs = pokemonNewsPost.blocks.filter((block) => block.type === 'paragraph').map((block) => block.text);

const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncCharacterMakerNews(db, options = {}) {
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
        await syncCharacterMakerNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokemon Arena Character Maker news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { comicNewsPost, pokemonNewsPost, newsPosts, syncCharacterMakerNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
