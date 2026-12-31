const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokémon Arena: Arena Chat (arena-chat.cjs, scripts/arena-chat.js), the Chat button every arena
// shares (kito, Dec 31). Shinobi Arena's post (shinobi-arena-chat-news.cjs) uses the same paragraphs. Synced at server
// startup; also by hand:
//   node sync_arena_chat_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

// Fantasy Arena is still private, so the public posts name the three open arenas.
const paragraphs = (oldButton) => [
    'Press the Chat button at the bottom right of character select or in battle to open Arena Chat. It is laid out like one Discord server, with a channel for each arena: Pokémon, Comic and Shinobi. Your name is your in-game username.',
    `In a battle against another player, the chat opens on a private room that only the two of you can read. The arena channels stay one tap away, and the room stays open for a few minutes after the battle so you can say gg. Battles against the computer have no private room. ${oldButton[0].toUpperCase()}${oldButton.slice(1)} now opens Arena Chat too.`,
    'Use the smiley button for emojis. Messages can be up to 300 characters.',
    'Moderators can warn, mute and ban in chat. Every third warning comes with a mute or a ban, from 60 seconds up to permanently. Admins are above moderators. Mutes and bans only cover chat, never your battles, and they apply in every arena. A banned player can send an appeal from the Chat window.',
    "Direct messages: tap any player's name and press Message to talk with them one on one, even when you aren't in a battle together. You can also press + next to Direct messages and type their name. Only the two of you can read the conversation.",
    "Press Add buddy on a player's name to send a buddy request. Your buddies show at the top of the member list with who is online and who is offline, and new buddy requests wait there for you to accept. If you only want messages from your buddies, set Messages from to Buddies only. Moderators and admins can still message you about the chat rules, and mutes and bans cover direct messages too.",
];

const post = (arena, arenaName) => {
    const text = paragraphs('the Chat tab in battle');
    return { title: `${arenaName}: Arena Chat, one chat for every arena`, arena, blocks: text.map((line) => ({ type: 'paragraph', text: line })),
        paragraphs: text, changes: [], author: 'kito' };
};

const comicNewsPost = post('comic', 'Comic Arena');
const pokemonNewsPost = post('pokemon', 'Pokémon Arena');
const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncArenaChatNews(db, options = {}) {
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
        await syncArenaChatNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokémon Arena Arena Chat news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { paragraphs, comicNewsPost, pokemonNewsPost, newsPosts, syncArenaChatNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
