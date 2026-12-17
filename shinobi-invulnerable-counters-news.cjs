'use strict';

const title = 'Battle fix: invulnerable characters and counters';
const key = 'shinobi-invulnerable-counters-news-v1';
const id = '6a211c110000000000000074';
const paragraphs = [
    'Invulnerable characters can no longer be picked as targets by enemy skills. Before, you could still aim a skill at them: the skill did nothing, and its chakra and cooldown were wasted. Now they are greyed out when you choose a target, as the rule in Settings > Glossary says.',
    'Skills whose text says they ignore invulnerability still reach them, and so do skills used on a character who has been made unable to become invulnerable. Characters who are only protected from some kinds of skills (for example non-mental skills) can still be targeted by the other kinds.',
    'If a skill you queued can no longer be used because its target became invulnerable earlier in the same turn, it is skipped and its chakra is given back.',
    'Skills that hit all enemies now pass over an invulnerable enemy instead of setting off their counter. Before, a counter on an invulnerable character was used up by a skill that could not hurt them anyway, so it was gone when it was actually needed.',
    'Counters and other effects that react to damage skills now also react to skills that steal or drain health, such as Chakra Leach. Stealing health deals damage, so these skills should always have counted. This fixes the skills below:',
    'The battle log now says so when a counter placed on an enemy stops their skill, for example Maito Gai\'s Counter Punch or Omoi (S)\'s Crescent Moon Reverse Beheading: "Uzumaki Naruto was countered."',
];

module.exports = async function publishShinobiInvulnerableCounters(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 5).map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/kidoumaru', skills: ['Spider Web'] },
        { type: 'character', id: '/chars/omoi-(s)', skills: ['Crescent Moon Reverse Beheading'] },
        { type: 'character', id: '/chars/edo-tensei-tayuya-(s)', skills: ['Demonic Melody', 'Summoning: Doki Demons'] },
        { type: 'character', id: '/chars/nara-shikaku-(s)', skills: ['Problem Analysis'] },
        { type: 'character', id: '/chars/akadou-yoroi', skills: ['Energy Drain'] },
        { type: 'character', id: '/chars/preta-path-pein-(s)', skills: ['Rinnegan Absorption'] },
        { type: 'character', id: '/chars/shinobi-alliance-kakashi-(s)', skills: ['Lightning Transmission Cable'] },
        { type: 'character', id: '/chars/shinobi-alliance-mei-(s)', skills: ['Acid Mud'] },
        { type: 'paragraph', text: paragraphs[5] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
