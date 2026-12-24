const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena: the Hulk's rage meter in battle, and Anger Management giving destructible defense
// instead of damage reduction. Synced at server startup; also by hand:
//   node sync_hulk_rage_meter_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const characters = require('./characters');

const hulk = characters.find((entry) => entry && entry.id === 'the-hulk');
const angerManagement = hulk.skills.find((skill) => skill.id === 'the-hulk-passive-anger-management');

const p = (text) => ({ type: 'paragraph', text });

const blocks = [
    p('The Hulk\'s rage now has its own meter in battle. A green tank sits right under his health bar and fills with bubbling gamma fluid as his rage builds from 0 to 100. It flashes when he gains rage, dims when he loses it, and glows and boils over at 100. The number on the tank is his exact rage. It shows in every battle layout, on computers and on phones, for your Hulk and your opponent\'s.'),
    p('Anger Management no longer gives the Hulk damage reduction. Instead, at the start of each of his turns he gains 10 points of destructible defense for every 25 rage he has: 10 at 25 rage, 20 at 50, 30 at 75 and 40 at 100. Rage in between counts down to the last full 25, so 49 rage gives 10. The defense lasts through the enemy\'s next turn, and at the start of his following turn it is replaced by a fresh amount instead of adding up.'),
];

const changes = [
    {
        characterId: 'the-hulk',
        skillId: angerManagement.id,
        changeType: 'quality',
        text: 'Hulk\'s rage now shows as a green tank of bubbling fluid under his health bar in battle.',
    },
    {
        characterId: 'the-hulk',
        skillId: angerManagement.id,
        changeType: 'character',
        // Shown as it reads on Characters & Skills.
        text: angerManagement.skilldescription,
    },
];

const newsPost = {
    title: 'Comic Arena: The Hulk\'s Rage Meter and a New Anger Management',
    arena: 'comic',
    blocks,
    paragraphs: blocks.map((block) => block.text),
    changes,
    author: 'kito',
};

async function syncHulkRageMeterNews(db, options = {}) {
    if (!db) throw new Error('A MongoDB database connection is required.');
    const timestamp = options.now instanceof Date ? options.now : new Date();
    await db.collection(newsCollectionName).updateOne(
        { title: newsPost.title },
        { $set: { ...newsPost, updatedAt: timestamp }, $setOnInsert: { createdAt: timestamp } },
        { upsert: true }
    );
    return { posts: 1 };
}

async function run() {
    if (!uri) throw new Error('MONGODB_URI is required.');
    const client = new MongoClient(uri, { family: 4 });
    await client.connect();
    try {
        await syncHulkRageMeterNews(client.db(dbName));
        console.log('Synced the Hulk rage meter news post.');
    } finally {
        await client.close();
    }
}

module.exports = { newsPost, syncHulkRageMeterNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
