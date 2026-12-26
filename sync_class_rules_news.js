const { MongoClient } = require('mongodb');
require('dotenv').config();

// Comic Arena and Pokemon Arena: every battle now follows the classes shown on each skill
// (scripts/arena-class-rules.js). Synced at server startup; also by hand:
//   node sync_class_rules_news.js
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'comic-arena';
const newsCollectionName = process.env.MONGODB_NEWS_POSTS_COLLECTION || 'news_posts';

const p = (text) => ({ type: 'paragraph', text });
const divider = { type: 'divider', text: '' };

const classBlocks = (arenaName) => [
    p(`Every ${arenaName} battle now follows the classes shown on each skill. A skill's classes decide what stops its lasting effects, so what you read on the skill is what happens in the fight.`),
    divider,
    p('Instant: its effects keep working until they run out, even if its user is stunned or dies, or the target becomes invulnerable.'),
    p('Action: its effects pause while its user is stunned, or while a harmful one\'s target is invulnerable, and pick up again once that passes. They end when the user dies. Before, only the damage and healing paused, and only at the end of the turn; now every part of the effect pauses, and its icon says Paused.'),
    p('Control: its effects end the moment its user is stunned or a harmful one\'s target becomes invulnerable, and when the user dies. Before, this was only checked at the end of the turn.'),
    p('Channeled: works like Control, and also ends when its user uses a new skill.'),
    divider,
    p('A stun only stops the skills it names. A stun on mental skills no longer cuts off a Physical Control skill, and a stun on harmful skills now pauses or ends harmful Action and Control effects too.'),
    p('Bypassing effects keep going through invulnerability. A helpful effect never stops because its own target is invulnerable.'),
    p('Invisible: everything an Invisible skill puts on a character is now hidden from the enemy team. Before, only some Invisible skills were hidden.'),
];

const change = (characterId, skillId, text, changeType = 'fix') => ({ characterId, skillId, changeType, text });

const comicNewsPost = {
    title: 'Comic Arena: Skill Classes Now Run Every Battle',
    arena: 'comic',
    blocks: [
        ...classBlocks('Comic Arena'),
        divider,
        p('These skills already played as Action skills but were labeled otherwise. Their classes now say Action, and they play exactly as before.'),
    ],
    changes: [
        change('iron-man', 'iron-man-repulsor-blast', 'Classes: Energy, Ranged, Action (was Control). It pauses while Iron Man is stunned, as it always has.'),
        change('iron-man', 'iron-man-proton-cannon', 'Classes: Energy, Ranged, Action (was Control). It pauses while Iron Man is stunned, as it always has.'),
        change('poison-ivy', 'poison-ivy-vine-forest-growth', 'Classes: Physical, Ranged, Action (was Instant). It ends if Ivy dies, as it always has.'),
        change('poison-ivy', 'poison-ivy-lashing-thorns', 'Classes: Physical, Ranged, Action, Affliction (was Instant). It ends if Ivy dies, as it always has.'),
        change('poison-ivy', 'poison-ivy-grasping-vines', 'Classes: Physical, Ranged, Action (was Instant). It ends if Ivy dies, as it always has.'),
        change('predator-stalker', 'predator-stalker-bleeder-spear', 'Classes: Physical, Ranged, Action (was Instant). The bleed ends if Predator Stalker dies, as it always has.'),
        change('walker', 'walker-surprise-chomp', 'Classes: Physical, Melee, Action (was Instant). Infected Bite ends if Walker dies, as it always has.'),
    ],
    author: 'kito',
};
comicNewsPost.paragraphs = comicNewsPost.blocks.filter((block) => block.type === 'paragraph').map((block) => block.text);

const pokemonNewsPost = {
    title: 'Pokemon Arena: Skill Classes Now Run Every Battle',
    arena: 'pokemon',
    blocks: [...classBlocks('Pokemon Arena')],
    changes: [
        change('ekans', 'ekans-shed-skin', 'Dig\'s healing now works while Ekans is invulnerable from Dig. Before, its own invulnerability paused the healing.'),
        change('jigglypuff', 'jigglypuff-sing', 'An enemy that Sing stops from using harmful skills now also has their harmful Action skills paused and their harmful Control skills ended, as a stun would.'),
    ],
    author: 'kito',
};
pokemonNewsPost.paragraphs = pokemonNewsPost.blocks.filter((block) => block.type === 'paragraph').map((block) => block.text);

const newsPosts = [comicNewsPost, pokemonNewsPost];

async function syncClassRulesNews(db, options = {}) {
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
        await syncClassRulesNews(client.db(dbName));
        console.log('Synced the Comic Arena and Pokemon Arena skill class news posts.');
    } finally {
        await client.close();
    }
}

module.exports = { comicNewsPost, pokemonNewsPost, newsPosts, syncClassRulesNews };
if (require.main === module) {
    run().catch((error) => { console.error(error); process.exit(1); });
}
