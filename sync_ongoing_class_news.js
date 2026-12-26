const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokemon Arena: the Action skill class is now called Ongoing, and Channeled is listed with the
// other action types (scripts/arena-class-rules.js). Synced at server startup; also by hand:
//   node sync_ongoing_class_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });
const divider = { type: 'divider', text: '' };

const blocksFor = (arenaName) => [
    p(`${arenaName}: the Action skill class is now called Ongoing. Nothing about how those skills play has changed.`),
    divider,
    p('These are the four action types, which decide what stops a skill\'s lasting effects:'),
    p('Instant: its effects keep working until they run out, even if its user is stunned or dies, or the target becomes invulnerable.'),
    p('Ongoing (called Action before): its effects pause while its user is stunned, or while a harmful one\'s target is invulnerable, and pick up again once that passes. They end when the user dies.'),
    p('Control: its effects end the moment its user is stunned or a harmful one\'s target becomes invulnerable, and when the user dies.'),
    p('Channeled: works like Control, and also ends when its user uses a new skill.'),
    divider,
    p('The Game Manual now lists these four, and the Character Maker offers Ongoing in place of Action. Characters made or edited before this change that said Action now say Ongoing.'),
];

const renamed = (characterId, skillId, classes) =>
    ({ characterId, skillId, changeType: 'fix', text: `Classes: ${classes} (was Action). Plays exactly as before.` });

const comicNewsPost = {
    title: 'Comic Arena: Action Is Now Ongoing',
    arena: 'comic',
    blocks: blocksFor('Comic Arena'),
    changes: [
        renamed('iron-man', 'iron-man-repulsor-blast', 'Energy, Ranged, Ongoing'),
        renamed('iron-man', 'iron-man-proton-cannon', 'Energy, Ranged, Ongoing'),
        renamed('poison-ivy', 'poison-ivy-vine-forest-growth', 'Physical, Ranged, Ongoing'),
        renamed('poison-ivy', 'poison-ivy-lashing-thorns', 'Physical, Ranged, Ongoing, Affliction'),
        renamed('poison-ivy', 'poison-ivy-grasping-vines', 'Physical, Ranged, Ongoing'),
        renamed('walker', 'walker-infected-horde', 'Physical, Melee, Ongoing, Instant*'),
        renamed('walker', 'walker-surprise-chomp', 'Physical, Melee, Ongoing'),
        renamed('angstrom-levy', 'angstrom-levy-spy-drones', 'Physical, Ranged, Ongoing'),
        renamed('sandman', 'sandman-sand-smothering', 'Physical, Melee, Ongoing'),
        renamed('green-lantern-hal-jordan', 'green-lantern-hal-jordan-willpower-minigun', 'Energy, Ongoing, Ranged'),
        renamed('predator-stalker', 'predator-stalker-bleeder-spear', 'Physical, Ranged, Ongoing'),
        renamed('sinestro', 'sinestro-scary-dragon', 'Energy, Ranged, Ongoing'),
    ],
    author: 'kito',
};
comicNewsPost.paragraphs = comicNewsPost.blocks.filter((block) => block.type === 'paragraph').map((block) => block.text);

const pokemonNewsPost = {
    title: 'Pokemon Arena: Action Is Now Ongoing',
    arena: 'pokemon',
    blocks: blocksFor('Pokemon Arena'),
    changes: [
        renamed('flareon', 'flareon-fire-spin', 'Fire, Special, Affliction, Ongoing'),
        renamed('ekans', 'ekans-shed-skin', 'Poison, Physical, Ongoing'),
        renamed('magikarp', 'gyarados-dragon-rage', 'Dragon, Special, Ongoing'),
        renamed('meowth', 'meowth-fury-swipes', 'Normal, Physical, Affliction, Ongoing'),
        renamed('meowth', 'persian-fury-swipes', 'Normal, Physical, Affliction, Ongoing'),
        renamed('dragonite', 'dragonite-draco-meteor', 'Dragon, Physical, Ongoing'),
        renamed('nincada', 'nincada-struggle-bug', 'Bug, Physical, Affliction, Strategic, Ongoing'),
        renamed('nincada', 'shedinja-feint-attack', 'Dark, Physical, Strategic, Ongoing'),
    ],
    author: 'kito',
};
pokemonNewsPost.paragraphs = pokemonNewsPost.blocks.filter((block) => block.type === 'paragraph').map((block) => block.text);

const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncOngoingClassNews(db, options = {}) {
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
        await syncOngoingClassNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokemon Arena Ongoing class news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { comicNewsPost, pokemonNewsPost, newsPosts, syncOngoingClassNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
