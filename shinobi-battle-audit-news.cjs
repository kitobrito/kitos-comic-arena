'use strict';

// The battle audit of December 16: a full write-up of every bug it fixed, in sections.
const title = 'Battle audit: every bug we fixed';
const key = 'shinobi-battle-audit-news-v1';
const id = '6a211c110000000000000070';

const section = (heading, ...texts) => [
    { type: 'divider' },
    { type: 'paragraph', text: heading },
    ...texts.map(text => ({ type: 'paragraph', text })),
];

const blocks = [
    { type: 'paragraph', text: 'We put Shinobi Arena\'s battles through a full audit. A computer played about 70,000 test battles with random teams drawn from every character, using the same rules as real online matches, and checked every turn for anything that went wrong: a turn that failed, health or defense that made no sense, a match that kept going after a team was beaten, or a match that played out differently when it was reloaded after a reconnect. We also checked every skill\'s description against what the skill really does. Here is everything that turned up, and how it now works.' },
    { type: 'paragraph', text: 'This comes on top of the battle fixes posted earlier today (copied skills, Deidara (S), Fuu (Reanimated), Sasori (True Form) and half points of defense).' },

    ...section('Matches end on time',
        'A match now ends the moment a whole team is down.',
        'Before, a team that lost its last character to a start-of-turn effect stayed in the match. Chomei Seven Tails, for example, casts Spear Attack Shining Horn at the start of Chomei\'s turn: if that finished off the last enemy, the match carried on for another turn with one side already beaten.',
        'Some effects also kept a fallen team in the match while they were still waiting to land: Madara Uchiha (Reanimated Rinnegan)\'s Heaven Concealed, the Fukasaku Toad Confrontation Chant, Orochimaru (Eight-Headed Serpent)\'s Serpent Strangle and Giant Serpent Strike, and a few others. A team whose characters were all dead could stay in the match for up to 7 or more turns, with the winner left passing their turns. Those effects no longer count: once everyone on a team is down, the other team wins.',
        'The one exception is a revive that is on its way: Tobi (Serious)\'s Hidden Izanagi still keeps his team in the match until he comes back, as it always has.'),
    { type: 'character', id: '/chars/chomei', skills: ['Chomei Seven Tails'] },
    { type: 'character', id: '/chars/edo-tensei-rinnegan-madara-(s)', skills: ['Heaven Concealed'] },
    { type: 'character', id: '/chars/tobi-(s)', skills: ['Hidden Izanagi'] },

    ...section('No more frozen matches',
        'Some characters can use other characters\' skills: Hatake Kakashi copies them, Zetsu (S) and Ino Yamanaka (Shinobi War) take them over, Fuu (Reanimated) recasts, and Yagura Karatachi (Reanimated) stores them in his mirror and fires them back. A few skills only work for the character who built them up, so when someone else used them, the turn could stop with an error. In an online match that left the battle stuck, and after a reconnect the two players could end up seeing different battles.',
        'These now work at their base strength when someone else uses them: Armored Susanoo Assault, Susano\'o Arrow, Animal Path Summoning, Izanami and the Edo Tensei Mangekyou Sharingan, Flying Thunder God, Lightning Beast Fang, Killer Bee\'s tail attacks, Deidara (S)\'s clay skills and Ino\'s copied skills. Some of them could even turn the target\'s health or defense into "NaN" (not a number); that can\'t happen any more either.',
        'And as a safety net, if any skill ever fails part-way again, it now stops there with a line in the battle log instead of stopping the whole turn. The battle carries on, and both players still see the same match.'),

    ...section('Fuu (Reanimated)',
        'Clicking Fuu: Rinnegan Awareness to read it before Fuu had used a skill broke the skill panel: it stayed empty and the page showed an error. It now reads normally.',
        'A copied Fuu: Rinnegan Awareness (for example in Hatake Kakashi\'s hands) could also try to recast itself over and over, forever. It now never recasts itself.'),
    { type: 'character', id: '/chars/edo-tensei-fuu-(s)', skills: ['Fuu: Rinnegan Awareness'] },

    ...section('Health and maximum health',
        'When a skill lowers a character\'s maximum health below the health they have (Soul Snatch, Extremely Steaming Murder and others), their health now drops to the new maximum right away.',
        'A character who transforms in battle (into Orochimaru (Eight-Headed Serpent), or brought back by Kabuto Yakushi (White Snake)\'s Edo Tensei) lost their maximum-health limit and the usual destructible defense rules after the change. They now keep them like everyone else.',
        'A Nano infection from Torune Aburame (Reanimated) that was cleansed just before its last tick no longer errors out.'),

    ...section('Skill text',
        'Rock Lee (Drunken Fist)\'s Drunken Fist said it deals 25 damage, but it has always dealt 30. A recent pass that shortened skill text got the number wrong; it now says 30. Nothing about the skill itself changed.'),
    { type: 'character', id: '/chars/drunken-lee', skills: ['Drunken Fist'] },

    ...section('Keeping it fixed',
        'Every future update now has to pass the same kind of check: 150 random battles that must stay sane, end as soon as a team falls and replay the same way, plus a test for each bug above.',
        'If you still run into something odd in a battle, tell us which characters were in it and what happened.'),
    { type: 'link', text: 'Play Shinobi Arena', href: '/shinobi-arena' },
];

const paragraphs = blocks.filter(block => block.type === 'paragraph').map(block => block.text);

module.exports = async function publishShinobiBattleAudit(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
