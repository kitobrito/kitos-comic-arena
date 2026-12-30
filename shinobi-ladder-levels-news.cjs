'use strict';

// Shinobi Arena: levels and XP follow the table every arena now shares (ladder-levels.cjs, kito Dec 30).
const title = 'New ranked levels: level 50 at 50,000 XP';
const key = 'shinobi-ladder-levels-v2';
const id = '6a211c1100000000000000cc';
const paragraphs = [
    'Ranked levels now work the same way in every arena. Level 2 takes 200 XP, each level takes more than the one before, and level 50 takes 50,000 XP. Genin starts at level 6 (1,960 XP), ANBU at level 21 (14,020 XP) and Kage at level 46 (44,310 XP). A new rank still comes every 5 levels.',
    'A ladder win gives 15 to 600 XP: a lot for beating a much higher level, a little for beating a much lower one. A loss takes 0 to 600 XP the same way, so losing to a much lower level costs the most, and players in their first 25 levels lose half as much. Only ladder games change XP, and XP never drops while you are away.',
    'Nobody loses a level: the XP you had moved to the same place inside your level in the new table. The six best Kage still get their own titles and hats, and the top title still needs level 46.',
];

module.exports = async function publishShinobiLadderLevels(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
module.exports.title = title;
module.exports.paragraphs = paragraphs;
