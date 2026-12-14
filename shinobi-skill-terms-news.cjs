'use strict';

// Evasion on the battle portraits, the Settings > Glossary, and Nullify, Evasion and Silence as official skill terms. The character blocks
// show every changed character's skills the way the Characters & Skills page does.
const title = 'Shinobi Arena: Evasion on portraits, a Glossary, and Nullify, Evasion and Silence';
const key = 'shinobi-skill-terms-news-v2';
const id = '6a211c110000000000000064';
const characters = [
    '/chars/chiyo-(s)', '/chars/shinobi-alliance-bee-(s)', '/chars/et-nidaime-mizukage-(s)', '/chars/edo-tensei-yagura-(s)',
    '/chars/rehabilitated-obito-(s)', '/chars/5th-gate-rock-lee', '/chars/drunken-lee',
    '/chars/edo-tensei-sharingan-madara-(s)', '/chars/shinobi-alliance-a-(s)',
    '/chars/yamanaka-inoichi-(s)', '/chars/kitsuchi-(s)', '/chars/tobi-(s)', '/chars/edo-tensei-hanzo-(s)',
    '/chars/edo-tensei-rinnegan-madara-(s)', '/chars/shinobi-alliance-darui-(s)', '/chars/bird-mask-anbu-captain',
    '/chars/shinobi-alliance-neji-(s)',
];
const paragraphs = [
    'When a character has a chance to evade enemy skills, their portrait in battle now shows it: afterimages slide off the picture like a speed blur, and their evasion chance sits in the middle. You no longer have to open their status icons to find out.',
    'Skill text now uses three official terms, and the Game Manual explains each one. Nullify is a guaranteed block: the character is not affected by the skill at all. Evasion is a chance below 100% to evade a new harmful enemy skill, and an evaded skill is nullified. Silence means a skill still deals its damage, but none of its other effects happen.',
    'There is also a new Glossary button in Settings on the character select, and in the battle menu. It explains every effect in the skill text, from banish, delay, paralyze and fear to stuns, drains, removals, blinds and taunts.',
    'Only the wording changed. Every skill below works exactly as it did before.',
    'Nullify: Ten Puppets Chiyo (S), Shinobi War Bee (S), ET Nidaime Mizukage (S), Edo Tensei Yagura (S), Rehabilitated Obito (S), 5th Gate Rock Lee and Drunken Lee. Evasion: Drunken Lee, Edo Tensei Sharingan Madara (S) and Shinobi War A (S). Silence: Yamanaka Inoichi (S), Kitsuchi (S), Serious Tobi (S), Edo Tensei Hanzo (S), Edo Tensei Rinnegan Madara (S), Shinobi War Darui (S), Bird Mask ANBU Captain and Shinobi War Neji (S)\'s passive.',
];

module.exports = async function publishShinobiSkillTerms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        ...characters.map(character => ({ type: 'character', id: character, allSkills: true })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};

module.exports.characters = characters;
module.exports.key = key;
