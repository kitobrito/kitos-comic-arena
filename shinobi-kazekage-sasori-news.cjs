'use strict';

const title = 'Shinobi Arena: Sasori of the Red Sand is reworked into Kazekage Puppeteer Sasori';
const key = 'shinobi-kazekage-sasori-news-v1';
const id = '6a211c110000000000000050';
const paragraphs = [
    'Sasori of the Red Sand (S) is now Kazekage Puppeteer Sasori (S), with a new portrait, new skill pictures and a whole new kit built around Iron Sand and Barrier. Barrier is given to enemies and soaks up the damage they deal, and many of his skills hit harder the more Barrier the enemy has from him.',
    'Passive: Iron Sand gives him 1 stack every turn, up to 30, and each stack is 1 point of unpierceable damage reduction. Chakra Overload gives him 20 more stacks for 2 turns and lets him go past 30. Five Sun Nails deals piercing damage equal to his stacks plus the target\'s Barrier from him, with 10 more if only one of the two counts. Iron Sand Block gives one enemy 15 permanent Barrier, then hits them for their Barrier plus his stacks and uses 5 stacks.',
    'Thousand Hands gives the whole enemy team 5 Barrier each turn for 2 turns, and their skills get 1 more turn of cooldown while it lasts. It turns into Poison Gas Trap, which adds 5 more Barrier for 2 turns, deals affliction damage equal to their Barrier from Sasori each turn and paralyzes their cooldowns for 1 turn each turn. At 30 stacks Iron Sand Block turns into Iron Sand World Method, which gives the enemy team 10 Barrier each turn for 3 turns and hits them for their Barrier plus his stacks, using 10 stacks each turn.',
    'He keeps his mission, Master of Puppets, but everyone has to complete it again to unlock him, even players who already had him: reach Sannin and win 10 battles with Ten Puppets Chiyo (S).',
];

module.exports = async function publishShinobiKazekageSasoriNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/sasori-of-the-red-sand-(s)', allSkills: true },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'divider' },
        { type: 'paragraph', text: paragraphs[3] },
        { type: 'link', text: 'Open the Master of Puppets mission', href: '/shinobi-missions?mission=master-of-puppets' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
