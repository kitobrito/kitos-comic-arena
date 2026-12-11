'use strict';

const title = 'Shinobi Arena: Mother and Father Puppeteer Chiyo joins, and Chiyo (S) becomes Ten Puppets Chiyo';
const key = 'shinobi-puppeteer-chiyo-news-v3';
const id = '6a211c110000000000000047';
const paragraphs = [
    'Mother and Father Puppeteer Chiyo (S) joins the Shinobi roster, right before Ten Puppets Chiyo (S). She fights with the puppets of Sasori\'s mother and father. Razor Cutting Wire deals 20 piercing damage to one enemy each turn for 2 turns. Wooden Spike Strip deals 5 damage to all enemies, and for 1 turn any enemy that uses a new skill on Chiyo\'s team takes 15 piercing damage (once per turn). Hug With Swords secretly guards Chiyo or an ally for 1 turn: the first new enemy skill used on them is countered, and that enemy takes 40 piercing damage and is executed if their health falls to 10 or below. Parental Protection gives her whole team 15 destructible defense for 1 turn.',
    'After each of those skills, its slot becomes String Mastery for her next turn. String Mastery is free, gives Chiyo 10 unpierceable damage reduction for 1 turn and extends the skill she just used by 1 turn, so Razor Cutting Wire cuts once more and Wooden Spike Strip and Parental Protection are cast again. After Hug With Swords, String Mastery instead deals 20 piercing damage to one enemy, who is executed if their health falls to 10 or below.',
    'To unlock her through the mission Mother and Father, reach ANBU and win 8 battles with Haruno Sakura (S), Kankuro or Gaara Rehabilitated.',
    'Chiyo (S) is now Ten Puppets Chiyo (S), with a new portrait and new skill pictures. Sanbou Kyuukai is now Sealing Lion Head, Ally Puppetry is now The Chikamatsu Collection of Ten Puppets and Chakra Shield is now Chakra Buzz Saw. White Secret Attack Rampage and One\'s Own Life Reincarnation keep their names. All of her skills work exactly as before, and she is still unlocked by Coming Out of Retirement.',
];

module.exports = async function publishShinobiPuppeteerChiyoNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'image', src: '/shinobi/art/puppeteer-chiyo/mission.webp', alt: 'Chiyo with the puppets of Sasori\'s mother and father',
            href: '/shinobi-missions?mission=mother-and-father' },
        { type: 'character', id: '/chars/mother-and-father-puppeteer-chiyo-(s)', allSkills: true, newDrop: true },
        { type: 'divider' },
        { type: 'paragraph', text: paragraphs[3] },
        { type: 'character', id: '/chars/chiyo-(s)', allSkills: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
