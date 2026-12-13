'use strict';

const title = 'Kokuo, the Five-Tailed Beast, joins Shinobi Arena';
const key = 'shinobi-kokuo-news-v3';
const id = '6a211c110000000000000059';
const paragraphs = [
    'Kokuo joins the roster after Son Goku. Breaking Horns deals 30 piercing damage and stops the target from using harmful skills on him, and Steam Headbutt shields him with 20% damage reduction while hitting every enemy.',
    'Use Breaking Horns or Steam Headbutt two turns in a row for a bonus. Kokuo Tailed Beast Bomb gets a cheap follow-up the next turn, and Kokuo Five Tails gives him 10 destructible defense, then each new enemy skill used on him gives him 4 more and deals 4 affliction damage to that enemy and 2 to the others. This stacks.',
    'Update: Steam Headbutt used again now gives his whole team the stun immunity along with the damage reduction. Kokuo Five Tails now starts at 10 destructible defense and triggers when enemies use new skills on him, instead of when he uses one. Each trigger deals 4 affliction damage to the enemy who used the skill and 2 to the other enemies.',
    'To unlock Kokuo through The Five-Tailed Horse, reach Jinchuuriki and win 6 battles in a row with Edo Tensei Yugito (S), Edo Tensei Yagura (S) or Edo Tensei Fuu (S).',
];

module.exports = async function publishShinobiKokuo(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/kokuo/mission.jpg', alt: 'Kokuo, the Five-Tailed Beast',
            href: '/shinobi-missions?mission=the-five-tailed-horse' },
        { type: 'character', id: '/chars/kokuo', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
