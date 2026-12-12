'use strict';

const title = 'Shinobi Arena: Shukaku joins, and banished enemies now count toward a win';
const key = 'shinobi-shukaku-news-v1';
const id = '6a211c110000000000000053';
const paragraphs = [
    'Shukaku, the One-Tailed Beast, joins the Shinobi roster. Sand Buckshot deals 15 piercing damage to one enemy, delays their new harmful skills by 1 turn and deals 5 piercing damage to the other enemies. Drilling Air Bullet deals 35 piercing damage to one enemy and cancels any delayed skills of theirs.',
    'Shukaku Tailed Beast Bomb deals 20 damage to all enemies, delays their new harmful skills by 2 turns and swaps to Grand Sand Mausoleum Seal for 2 turns. Grand Sand Mausoleum Seal banishes one enemy for 2 turns, treating them as if they were dead, and cannot be countered or reflected.',
    'Shukaku Tail Defense gives him 35 points of permanent damage reduction. Every new non-affliction harmful skill used on him lowers it by 5, and when it reaches 0 the skill is cancelled and ends. Using it again while it is active refreshes it to 35. While it is active, at the end of every 3 turns a random enemy takes damage equal to the reduction left.',
    'To unlock Shukaku through The One-Tailed Beast, reach Jinchuuriki and win 6 battles in a row with Shukaku Gaara or Gaara of the Desert.',
    'A new win rule comes with him: a banished character counts as dead. If two enemies are dead and the third is banished, the game is won. If one enemy is banished and the other two die before the banish ends, the game is won too.',
];

module.exports = async function publishShinobiShukakuNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 4).map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/shukaku/mission.webp', alt: 'Shukaku rising out of the sand',
            href: '/shinobi-missions?mission=the-one-tailed-beast' },
        { type: 'character', id: '/chars/shukaku', allSkills: true, newDrop: true },
        { type: 'divider' },
        { type: 'paragraph', text: paragraphs[4] },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
