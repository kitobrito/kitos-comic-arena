'use strict';

const title = 'Shinobi Arena: Kurama joins the battle';
const key = 'shinobi-kurama-news-v1';
const id = '6a211c110000000000000068';
const paragraphs = [
    'Kurama, the Nine-Tailed Fox, joins Shinobi Arena and is available to everyone from the start. He starts each battle with only two skills, so his skill row in battle has just two boxes.',
    'The Fox Unleashed brings Kurama onto the battlefield himself. He ignores stun effects, gains 15% unpierceable damage reduction and swaps to The Kyuubi Unleashed skills: Tailed Beast Bomb Heavy Cannon, Kyuubi Devastation, Mass Chakra Stockpile and Kyuubi Nine Tails.',
    'The Fox Sealed seals Kurama inside an ally for the rest of the battle. Kurama dies and cannot be revived by other characters. The ally gains 60 destructible defense and 1 extra random chakra every turn, and their third and fourth skills become The Kyuubi sealed skills: the tailed path from Three-Tailed Kyuubi to Six Tails Chakra Blast, and the chakra mode path from Kurama Chakra Mode Level I to Kurama Tailed Beast Bomb. When the seal takes hold, the Eight Trigrams Seal is drawn on the ally\'s portrait, a flame burns in its middle for a couple of seconds, and then it fades away with a flash.',
    'Kurama has many skills, so on the Characters & Skills page each alternate set sits in its own box. Tap The Kyuubi Unleashed or The Kyuubi sealed to open it.',
    'The New Releases/Reworks page is also fixed: Uchiha Obito (S), Rehabilitated Obito (S) and Ten-Tailed Obito (S) now show as new characters instead of reworks, and Serious Tobi (S) and Ten Puppets Chiyo (S) are no longer listed.',
];

module.exports = async function publishShinobiKurama(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 4).map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/kurama', allSkills: true, newDrop: true },
        { type: 'paragraph', text: paragraphs[4] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
