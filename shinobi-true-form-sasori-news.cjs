'use strict';

const title = 'Shinobi Arena: True Form Sasori is reworked';
const key = 'shinobi-true-form-sasori-news-v2';
const id = '6a211c110000000000000051';
const paragraphs = [
    'True Form Sasori (S) has a new portrait, new skill pictures and a whole new kit. His first skill now runs on charges instead of a cooldown, switching between fire and water, and Poison-Drenched Wire ties his affliction damage together into a stun.',
    'Flamethrower Jets deals 20 affliction damage to one enemy and marks them for 1 turn: the first stun used on them lasts 1 more turn. After 2 charges it switches to High-Pressure Water Jets, which deals 15 affliction damage to the enemy you pick and 10 piercing damage to a different random enemy each turn for 2 turns, with 5 more against stunned enemies. After its 2 charges it switches back.',
    'Poison-Drenched Wire deals 5 affliction damage each turn for 4 turns and stuns the enemy for 1 turn when it ends. Every time that enemy takes other affliction damage, the wire loses a turn and deals 5 more affliction damage. Core Shift gives his first skill 2 more charges and heals all the health he lost over the previous 2 turns, and he can use it while stunned.',
    'Red Secret Technique: Dance of 100 Puppets gives him 100 destructible defense for 4 turns. Every turn he loses 25 of it while a random enemy takes 15 physical and 10 affliction damage that ignores invulnerability, and enemies with Poison-Drenched Wire are picked more often. It ends early if the defense is destroyed, and Core Shift can\'t be used while it lasts.',
    'He keeps his mission, Perfection Achieved, but everyone has to complete it again to unlock him, even players who already had him: reach Sannin and win 10 battles with Kinuta Dosu.',
];

module.exports = async function publishShinobiTrueFormSasoriNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/true-form-sasori', allSkills: true },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'paragraph', text: paragraphs[3] },
        { type: 'divider' },
        { type: 'paragraph', text: paragraphs[4] },
        { type: 'link', text: 'Open the Perfection Achieved mission', href: '/shinobi-missions?mission=perfection-achieved' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
