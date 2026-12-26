'use strict';

// News for skill classes deciding how lasting effects behave in every Shinobi battle (../scripts/arena-class-rules.js).
const title = 'Skill classes now decide every battle';
const key = 'shinobi-class-rules-news-v1';
const id = '6a211c1100000000000000b2';
const paragraphs = [
    'Every battle now follows the classes on each skill. A skill\'s classes decide what can stop its lasting effects, so the class on the skill is what happens in the fight.',
    'Instant: its lasting effects keep working until they run out, even if its user is stunned or dies, or the target becomes invulnerable. Before, a full stun paused them and they stopped when the user died.',
    'Action: its lasting effects pause while its user is stunned for that kind of skill, or while a harmful one\'s target is invulnerable, and pick up again once that passes. They end when the user dies. Before, only a full stun paused them, and only their turn by turn hits.',
    'Control: its lasting effects end the moment its user is stunned for that kind of skill or a harmful one\'s target becomes invulnerable, and when the user dies.',
    'Soulbound: an Instant skill whose lasting effects end when its user dies.',
    'A stun only counts for the skills it names, so a stun on physical and mental skills leaves a Chakra skill running. A stun from your own team, like Chomei\'s Cocoon, never stops your skills. A paused effect says so on its icon. The Glossary in Settings now explains Instant, Action and Control too.',
    'A few of the characters this changes:',
];

module.exports = async function publishShinobiClassRules(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/inuzuka-kiba', skills: ['Double Headed Wolf'] },
        { type: 'character', id: '/chars/nara-shikamaru', skills: ['Shadow Imitation'] },
        { type: 'character', id: '/chars/shizune', skills: ['Poison Mist'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
