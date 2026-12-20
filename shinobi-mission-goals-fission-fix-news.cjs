'use strict';

// Fix after the Juubi release (December 20): four unlock missions had picked the Ten-Tails Fission as their goal
// character, but a Fission can only be played with the Juubi, so those goals couldn't be won. They are back to the
// characters they asked for before.
const title = 'Fix: four missions no longer ask for Ten-Tails Fission wins';
const key = 'shinobi-mission-goals-fission-fix-news-v1';
const id = '6a211c110000000000000093';
const paragraphs = [
    'Right after the Juubi joined, four missions briefly asked for wins with Ten-Tails Fission, which can only be played as part of the Juubi’s team. They are back to the goals they had before:',
    'The Elusive Six-Tails (Utakata (S)), Coming Out of Retirement (Chiyo (Ten Puppets)), Eight Tails Released (Killer Bee (Eight-Tailed)) and The Eight-Tails at War (Killer Bee (Hachibi Cloak)).',
];

module.exports = async function publishShinobiMissionGoalsFissionFix(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'link', text: 'Open the Missions page', href: '/shinobi-missions' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
