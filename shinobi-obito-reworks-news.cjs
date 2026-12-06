'use strict';

const title = 'Three Obito reworks in Shinobi Arena';
const key = 'shinobi-obito-reworks-v1';
const id = '6a211c110000000000000025';
const entries = [
    [
        'Uchiha Obito (S) can steal chakra with Wood Style Absorb against invulnerable enemies. Kamui Transport makes its target invulnerable to everyone except Obito for two turns. Blast Wave Wild Dance deals double damage against invulnerable targets. Uchiha Style Barrier triggers once after Obito or a protected ally receives a harmful skill, granting one turn of invulnerability and dealing 20 affliction damage to the attacker.',
        '/chars/uchiha-obito-(s)',
        ['Wood Style Absorb', 'Kamui Transport', 'Blast Wave Wild Dance', 'Uchiha Style Barrier'],
    ],
    [
        'Rehabilitated Obito (S) can keep one active Space-Time Rift per enemy. Left-Eye Kamui advances an existing Rift by one turn. Right-Eye Kamui still counters when a Rift is already active. After a Rift permanently removes a skill, Obito can open another as long as the enemy keeps at least one original skill.',
        '/chars/rehabilitated-obito-(s)',
        ['Left-Eye Kamui', 'Right-Eye Kamui', 'Space-Time Rift'],
    ],
    [
        'Sword of Nunoboku now costs Ten-Tailed Obito (S) 2 Bloodline chakra and has a four-turn cooldown. Each cast gives him 15 destructible defense that lasts until broken and permanently lowers Truth-Seeking Rod’s cost by 3 random chakra. The cost reduction stacks.',
        '/chars/ten-tailed-obito-(s)',
        ['Sword of Nunoboku'],
    ],
];

module.exports = async function publishShinobiObitoReworks(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const paragraphs = entries.map(([text]) => text);
    const blocks = entries.flatMap(([text, id, skills]) => [
        { type: 'paragraph', text },
        { type: 'character', id, skills },
    ]);
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
