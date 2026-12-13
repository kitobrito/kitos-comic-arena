'use strict';

const title = 'Chomei, the Seven-Tailed Beast, joins Shinobi Arena';
const key = 'shinobi-chomei-news-v1';
const id = '6a211c110000000000000062';
const paragraphs = [
    'Chomei joins the roster after Saiken. Spear Attack Shining Horn deals 25 damage to one enemy, makes them ignore helpful effects and paralyzes their cooldowns for 1 turn.',
    'Cocoon fully stuns Chomei for 2 turns. Each turn it heals 25 health and gains 1 random chakra, and it ignores physical, affliction and mental skills until an enemy uses a new chakra skill on it. Chomei Tailed Beast Bomb deals 20 piercing damage to the enemy team and permanently adds 1 turn to their cooldowns. This stacks. While Seven Tails makes Chomei invulnerable, it hits a single enemy for 40 piercing damage and adds 2 turns instead.',
    'Chomei Seven Tails makes Chomei invulnerable to enemy ranged skills for 1 turn and casts Spear Attack Shining Horn on the lowest health enemy, then repeats every 2 turns for the rest of the game. It can be cancelled by a stun and cannot be used while active.',
    'To unlock Chomei through The Seven-Tailed Beetle, reach Jinchuuriki and win 6 battles in a row with Edo Tensei Fuu (S).',
];

module.exports = async function publishShinobiChomei(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/chomei/mission.jpg', alt: 'Chomei, the Seven-Tailed Beast',
            href: '/shinobi-missions?mission=the-seven-tailed-beetle' },
        { type: 'character', id: '/chars/chomei', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
