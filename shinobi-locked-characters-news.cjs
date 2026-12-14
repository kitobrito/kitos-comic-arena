'use strict';

const title = 'Shinobi Arena: Which characters need a mission';
const key = 'shinobi-locked-characters-news-v1';
const id = '6a211c110000000000000065';
const paragraphs = [
    'We tidied up which characters are locked. 42 characters now need their mission to unlock (most can also be bought in the store), and every other character is yours from the start. Any locked character you already bought or unlocked stays yours.',
    'Now unlocked for everyone: Young Kushina, Young Nagato (S), Shinobi War Tsunade (S), Edo Tensei Yugito (S) and Shinobi War Kankuro (S).',
    'Now unlocked by mission: Drunken Lee (The Drunken Master) and Serious Tobi (S) (A Nameless Man). Both can also be bought in the store.',
    'The full list of characters that need a mission: Chomei, Saiken, Kokuo, Son Goku, Isobu, Matatabi, Shukaku, True Form Sasori (S), Kazekage Puppeteer Sasori (S), Mother and Father Puppeteer Chiyo (S), Edo Tensei Pakura (S), Drunken Lee, The Reaper of Death, Edo Tensei Sharingan Madara (S), Edo Tensei Rinnegan Madara (S), Eight-Headed Serpent (S), White Snake Orochimaru (S), Fukasaku (S), Shima (S), Hatake Kakashi (S), Monster Form Kakuzu (S), Bird Mask ANBU Captain, Boar Masked ANBU Captain, Zo, Uchiha Obito (S), Rehabilitated Obito (S), Ten-Tailed Obito (S), Serious Tobi (S), Chiriku (S), Goofy Tobi (S), Twin Dragons Might Guy, Shinobi War Might Guy (S), 5th Gate Rock Lee, Hoshigaki Kisame (S), Shark Form Kisame (S), Uchiha Itachi, Edo Tensei Torune Aburame (S), Shinobi War Darui (S), Shinobi War Ohnoki (S), Shinobi War A (S), Edo Tensei Susanoo Madara (S) and Edo Tensei Wood Style Madara (S).',
];

module.exports = async function publishShinobiLockedCharacters(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};

module.exports.paragraphs = paragraphs;
