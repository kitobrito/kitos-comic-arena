const { MongoClient } = require('mongodb');
require('dotenv').config();

// Pokemon Arena: the battle audit of December 16, 2026. Synced at server startup; also by hand:
//   node sync_pokemon_battle_audit_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });
const divider = { type: 'divider', text: '' };

const blocks = [
    p('We put Pokemon Arena\'s battles through a full audit. A computer played thousands of test battles with random teams, using the same rules as real matches, and checked every turn for errors, broken health numbers and matches that did not end when they should. We also cast every skill on a blank target and compared the damage it dealt, turn by turn, with its description. Here is everything we fixed.'),
    divider,
    p('A match now ends the moment the last Pokemon of a team faints, even when it happens at the start of a turn (to Beedrill\'s Poison Sting, Meowth\'s Fury Swipes, Dragonite\'s Draco Meteor, Tauros\'s Earthquake and the like). Before, the beaten team was still handed the turn and the match only ended after it.'),
    p('Matches no longer freeze on the winning turn. When a Pokemon fainted during its own team\'s turn on the turn that decided the match, for example from recoil or damage that goes off at the end of the turn, that turn could not be ended and the match froze on the final blow. The match now ends normally.'),
    p('Health is always a whole number. Healing that an effect lowers, or that is worked out as a percentage, could leave health like 87.5. It now rounds to the nearest point.'),
    p('In Lance\'s mission, his Aerodactyl\'s Rock Slide now hits a second time and stuns at the start of its next turn, as described. The second wave never came before.'),
    divider,
    p('Some skills did not do what their description says. These now match it, and the full list of skill fixes is below.'),
];

const change = (characterId, skillId, text) => ({ characterId, skillId, changeType: 'fix', text });
const changes = [
    change('tauros', 'tauros-stampede', 'The second wave now comes: 20 damage to the enemy team and a full stun again at the start of Tauros\'s next turn. It used to stop after the first wave.'),
    change('tauros', 'tauros-earthquake', 'The last hit of 40 damage now lands, after the 10, 20 and 30. It used to stop after the 30.'),
    change('squirtle', 'squirtle-water-gun', 'The 10 damage next turn now lands, at the start of the enemy\'s next turn. It never did before.'),
    change('squirtle', 'wartortle-hydro-pump', 'Wartortle\'s Hydro Pump: the 20 damage next turn now lands, at the start of the enemy\'s next turn. It never did before.'),
    change('squirtle', 'squirtle-bubble', 'Bubble deals 10 damage at the start of each of the target\'s next 5 turns, 50 in all. It used to hit a sixth time on cast.'),
    change('squirtle', 'wartortle-bubblebeam', 'Wartortle\'s Bubblebeam deals 10 damage to each enemy at the start of each of their next 5 turns. It used to hit a sixth time on cast.'),
    change('scraggy', 'scraggy-focus-blast', 'Focus Blast now deals its 40 piercing damage at the start of the target\'s following turn. It used to use up the Focus Energy and deal nothing.'),
    change('clefairy', 'clefairy-double-slap', 'The second 15 damage now lands as Clefairy\'s next turn begins, after the enemy has had their turn. It used to land at once with the first. The same goes for Clefable\'s Double Slap (20 and 20).'),
    change('dragonite', 'dragonite-draco-meteor', 'Draco Meteor deals 15 damage at the start of each of the enemies\' next 2 turns, 30 in all. It used to hit three times.'),
    change('flareon', 'flareon-fire-blast', 'The 5 affliction damage each turn now goes to the other enemies, as the text says. It used to land on the main target instead, and the other enemies took nothing.'),
    change('magikarp', 'gyarados-hydro-pump', 'Gyarados\'s Hydro Pump now deals its 15 damage to the other enemies. It used to add it to the main target instead.'),
    change('mr-mime', 'mr-mime-dazzling-gleam', 'Dazzling Gleam now deals its 10 damage to the other enemies. It used to add it to the main target instead.'),
];

const newsPost = {
    title: 'Pokemon Arena: Battle Bug Fixes',
    arena: 'pokemon',
    blocks,
    paragraphs: blocks.filter((block) => block.type === 'paragraph').map((block) => block.text),
    changes,
    author: 'kito',
};

async function syncPokemonBattleAuditNews(db, options = {}) {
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
        await syncPokemonBattleAuditNews(client.db(dbName));
        console.log('Synced the Pokemon Arena battle bug fixes news post.');
    } finally {
        await client.close();
    }
}

module.exports = { newsPost, syncPokemonBattleAuditNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
