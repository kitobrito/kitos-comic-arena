'use strict';

// Kinkaku (Edo Tensei Kyuubi) (December 24): kito's correction to Wide-Area Taunt. It heals him 5 health for each
// enemy it hits (10 at 100 rage), not for each enemy that hits him.
const title = 'Kinkaku (Edo Tensei Kyuubi): Wide-Area Taunt heals for each enemy it hits';
const key = 'shinobi-kinkaku-taunt-heal-v1';
const id = '6a211c1100000000000000b0';
const paragraphs = [
    'Wide-Area Taunt now heals Kinkaku 5 health for each enemy it hits, as soon as he uses it. With all three enemies hit, that is 15 health. Before, he healed 5 the first time each enemy damaged him during the taunt.',
    'At 100 rage it still consumes all his rage and makes the taunt last 1 more turn, and it now heals 10 health for each enemy it hits. The taunt itself works the same: for 1 turn (2 at 100 rage), enemies can only use new harmful skills on Kinkaku.',
];

module.exports = async function publishShinobiKinkakuTauntHeal(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/kinkaku-edo-tensei-kyuubi', skills: ['Wide-Area Taunt'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
