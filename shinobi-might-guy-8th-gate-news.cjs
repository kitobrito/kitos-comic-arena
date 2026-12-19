'use strict';

// News for Might Guy (8th Gate) and his Akatsuki mission, The Eighth Gate of Death.
const title = 'Might Guy (8th Gate) opens the Gate of Death in Shinobi Arena';
const key = 'shinobi-might-guy-8th-gate-news-v1';
const id = '6a211c110000000000000085';
const paragraphs = [
    'Might Guy (8th Gate) joins the roster, right after the other Might Guys. Evening Elephant First Step deals 20 piercing damage to one enemy and stuns their harmful skills, then swaps to Evening Elephant Next Steps for his next turn. Next Steps lets you choose: 20 piercing damage to the enemy team, or 20 piercing damage to one enemy every turn for 3 turns. Either way it stuns harmful skills and swaps to Evening Elephant Final Step, which destroys one enemy’s Shield and deals 40 piercing damage.',
    'Pressing Next Steps opens a pop-up with the two choices: The Enemy Team, or One Enemy, after which you click the enemy you want.',
    'Final Stance gives him 50% unpierceable Armor, makes him ignore enemy non-damage effects and swaps to Night Guy: 1000 damage to one enemy, after which Guy dies. Death Gate Rage stops enemy damage from killing him for 1 turn, and Air Running makes him Untargetable, up to 3 times per match. The gate burns him up, though: Passive: Burn Out kills him after 8 turns, and nothing can stop it.',
    'To unlock Might Guy (8th Gate) through The Eighth Gate of Death, reach Akatsuki, then win 6 battles in a row with Might Guy (Twin Dragons) and 6 battles in a row with Might Guy (Shinobi War).',
];

module.exports = async function publishShinobiMightGuy8thGate(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/might-guy-8th-gate/mission.jpg', alt: 'Might Guy opens the Eighth Gate',
            href: '/shinobi-missions?mission=the-eighth-gate-of-death' },
        { type: 'character', id: '/chars/might-guy-8th-gate', allSkills: true, newDrop: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
