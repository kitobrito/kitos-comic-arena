'use strict';

// News for Juubi - Ten-Tails, his Ten-Tails Fissions and his Akatsuki mission, Rebirth of the Ten-Tails (kito's kit
// sheets, December 20; v2 adds the New Releases fix). The character blocks show both kits the way they look on the Characters & Skills page.
const title = 'Juubi - Ten-Tails takes the whole team in Shinobi Arena';
const key = 'shinobi-juubi-news-v2';
const id = '6a211c110000000000000092';
const paragraphs = [
    'Juubi - Ten-Tails joins the roster as a special character: picking him fills your whole team. A Ten-Tails Fission takes the top and bottom slots and the Juubi stands in the middle. The Fissions only come with the Juubi, so they can’t be picked on their own.',
    'The Fissions throw Wood Javelin for 15 piercing damage, and the next damaging skill another Fission or the Juubi uses on that enemy deals 5 more. Spiked Flesh Barrier gives the Fission and the Juubi a 15 Shield for 2 turns, and while the Fission keeps it, Wood Javelin deals 5 more.',
    'The Juubi hits with Juubi Cutting Sprigs, the Ten-Tailed Beast Bomb that lands on all enemies the following turn, and Tailed Beast Bomb Laser. From his 5th turn, Juubi Humanoid Transformation turns him into his second stage: his face changes, he and his Fissions heal 5 health every turn, and Laser becomes Tailed Beast Bomb Artillery.',
    'After 3 turns in that form, Juubi Mature Transformation brings out his third stage: dead Fissions come back with 30 health, the healing stops, and all three deal 5 more damage for the rest of the battle. Artillery becomes the Ultra Massive Tailed Beast Bomb, which deals 5 more to every enemy for each Fission still standing when it lands.',
    'To unlock Juubi - Ten-Tails through Rebirth of the Ten-Tails, reach Akatsuki, then win 6 battles in a row with Gedo Mazo and Ten-Tailed Obito (S) on your team.',
    'Fixed: Juubi - Ten-Tails and Might Guy (8th Gate) now show as new releases on the New Releases/Reworks page.',
];

module.exports = async function publishShinobiJuubi(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/juubi/mission.jpg', alt: 'The Ten-Tails is reborn',
            href: '/shinobi-missions?mission=rebirth-of-the-ten-tails' },
        { type: 'character', id: '/chars/juubi', allSkills: true, newDrop: true },
        { type: 'character', id: '/chars/ten-tails-fission', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
