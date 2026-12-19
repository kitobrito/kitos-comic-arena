'use strict';

// News for the Characters & Skills page: skills shown two to a row with thin lines between them, and a Classic
// terms switch beside the open character's Skills heading (the one in the filter row is now a switch too).
const title = 'Characters & Skills: two skills per row and an easy Classic terms switch';
const key = 'shinobi-skills-two-per-row-news-v1';
const id = '6a211c11000000000000007f';
const paragraphs = [
    'On the Characters & Skills page, a character\'s skills now sit two to a row, split by thin lines, so you see more of a kit at once. Each skill keeps its picture, name, text, classes, cooldown and chakra. Skills shown in news posts use the same layout.',
    'A Classic terms switch now sits right next to the Skills heading of the character you have open, and the one in the filter row is a switch too. Turn it on to read skill text and classes in the old wording (destructible defense, damage reduction and so on); turn it off for the new terms. Both switches move together, and your choice is saved on your device along with the game\'s Settings > Terms.',
    'Nothing about how any character or skill works has changed.',
];

module.exports = async function publishShinobiSkillsTwoPerRow(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
