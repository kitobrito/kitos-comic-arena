const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena: the battle audit of December 16, 2026. Synced at server startup; also by hand:
//   node sync_comic_battle_audit_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });
const divider = { type: 'divider', text: '' };

const blocks = [
    p('We put Comic Arena\'s battles through a full audit. A computer played thousands of test battles with random teams, using the same rules as real matches, and checked every turn for errors, broken health numbers and matches that did not end when they should. We also cast every skill on a blank target and compared the damage it dealt, turn by turn, with its description. Here is everything we fixed.'),
    divider,
    p('Matches no longer freeze on the winning turn. When a fighter fell during their own team\'s turn on the turn that decided the match, for example to Boba Fett\'s Missile Backpack going off or to damage their own skill cost them, that turn could not be ended and the match froze on the final blow. The match now ends normally.'),
    p('A match now ends the moment the last fighter of a team falls, even when it happens at the start of a turn (to a burn such as Doctor Strange\'s Flames of the Faltine). Before, the beaten team was still handed the turn and the match only ended after it.'),
    p('Health is always a whole number. Healing that an effect lowers, such as a character with Walker\'s Infected Bite receiving 25% less healing, could leave health like 74.25. It now rounds to the nearest point.'),
    p('Doctor Fate\'s Ankh of Protection could freeze a match. When it was on Carnage and Carnage used a skill that costs him health, the Ankh treated Carnage as his own attacker and hit him back over and over without end. The Ankh now only strikes back at enemies, and its counter-damage never sets off another Ankh.'),
    divider,
    p('Some skills did not do what their description says. These now match it, and the full list of skill fixes is below.'),
];

const change = (characterId, skillId, text) => ({ characterId, skillId, changeType: 'fix', text });
const changes = [
    change('rage-infected', 'rage-infected-eye-gouge', 'The 5 follow-up bleed damage now lands at the end of Rage Infected\'s next turn, as the text says. It used to land at once, together with the first hit.'),
    change('rick-grimes', 'rick-grimes-throat-slit', 'The 5 bleed damage now lands the following turn, at the end of Rick\'s next turn. It used to land at once, together with the 20 piercing damage.'),
    change('xenomorph-drone', 'xenomorph-drone-cystic-acid-spit', 'When the target had no damage reduction or destructible defense, the extra turn of 15 affliction damage now comes at the end of Xenomorph Drone\'s next turn. It used to land at once, together with the first hit.'),
    change('doctor-strange', 'doctor-strange-bolts-of-balthakk', 'Flames of the Faltine now burns for 15 affliction damage at the start of each of the enemies\' next 2 turns, 30 in all. It used to hit a third time on cast.'),
    change('ghost-rider', 'ghost-rider-infernal-ride', 'The chased enemy now takes the 5 affliction damage each turn for 2 turns that the skill describes. It never took it before.'),
    change('space-marine-medic', 'space-marine-medic-pump-shotgun', 'All 4 bleed hits of 3 now land, one on cast and one at the end of each of Lieutenant Seraphina Vale\'s next 3 turns. One of them used to go missing.'),
    change('doctor-fate', 'doctor-fate-ankh-of-protection', 'Only enemies who damage the protected character take the counter-damage. Health a character\'s own skill costs them no longer counts, and the counter-damage no longer sets off another Ankh.'),
    change('invincible', 'invincible-head-smash', 'Text fixed: Head Smash says 20 piercing damage, the damage it has always dealt.'),
    change('doctor-octopus', 'doctor-octopus-tentacle-manipulation', 'Text fixed: Tentacle Manipulation says 24 damage to all enemies, the damage it has always dealt.'),
];

const newsPost = {
    title: 'Comic Arena: Battle Bug Fixes',
    arena: 'comic',
    blocks,
    paragraphs: blocks.filter((block) => block.type === 'paragraph').map((block) => block.text),
    changes,
    author: 'kito',
};

async function syncComicBattleAuditNews(db, options = {}) {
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
        await syncComicBattleAuditNews(client.db(dbName));
        console.log('Synced the Comic Arena battle bug fixes news post.');
    } finally {
        await client.close();
    }
}

module.exports = { newsPost, syncComicBattleAuditNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
