'use strict';

// The Shinobi Arena news post announcing the two Obitos (moved out of the launch post so it sits at the top).
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena: Uchiha Obito (S) and Rehabilitated Obito (S) join the roster';
const key = 'shinobi-obito-news-v2';
const id = '6a211c110000000000000011';

// [text, picture, character change]: a character change shows the face (linking to the character page) and the
// skills exactly as they appear on the Characters & Skills page.
const character = (slug, ...skills) => ({ type: 'character', id: '/chars/' + slug, skills });
const entries = [
    ['New character, Rehabilitated Obito (S): Left-Eye Kamui and Right-Eye Kamui send enemy skills into a Space-Time Rift, which the enemy must spend a turn escaping or lose that skill for good (and it costs more each turn they wait). Abandoned and Forgotten then removes a character who lost a skill from the battle for 3 turns, and Kamui Save protects Obito or an ally, all at a cost to Obito’s own health. Unlock him with the Jinchuuriki-rank mission Obito’s Redemption, played with Uchiha Obito (S).',
        ['/assets/images/ShinobiArena/news/obitos-redemption.jpg', 'Obito’s Redemption mission: Obito and Sakura', '/shinobi-missions?mission=obitos-redemption'],
        character('rehabilitated-obito-(s)', 'Left-Eye Kamui', 'Right-Eye Kamui', 'Abandoned and Forgotten', 'Kamui Save',
            'Passive: Mangekyo Overexertion', 'Space-Time Rift')],
    ['New character, Uchiha Obito (S): Wood Style Absorb steals health (and chakra if the enemy keeps acting), Kamui Transport hits through invulnerability and seals an enemy away from every skill until the end of Obito’s next turn, Wild Wave Blast Dance burns invulnerable enemies for 35 affliction, and Uchiha Style Barrier punishes the next 3 attacks on Obito or an ally. Unlock him with the Sannin-rank mission The Man Behind the Mask, or buy him with points.',
        ['/assets/images/ShinobiArena/news/man-behind-the-mask.jpg', 'The Man Behind the Mask mission: Uchiha Obito unmasked', '/shinobi-missions?mission=the-man-behind-the-mask'],
        character('uchiha-obito-(s)', 'Wood Style Absorb', 'Kamui Transport', 'Wild Wave Blast Dance', 'Uchiha Style Barrier')],
];

module.exports = async function publishShinobiObitoNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;

    const publishedAt = new Date();
    const paragraphs = entries.map(([text]) => text);
    const blocks = [
        ...entries.flatMap(([text, picture, change], index) => [
            ...(index ? [{ type: 'divider' }] : []),
            { type: 'paragraph', text },
            { type: 'image', src: picture[0], alt: picture[1], href: picture[2] },
            change,
        ]),
        { type: 'link', text: 'See every character and role', href: '/shinobi-charactersandskills' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
