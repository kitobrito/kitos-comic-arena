'use strict';

// News for the Arena character select: a skill bar above the featured character, a 75x75 picture, and the
// player's stats no longer drawn over the picture in landscape.
const title = 'Character select: skill bar and a cleaner preview';
const key = 'shinobi-select-skill-bar-news-v1';
const id = '6a211c11000000000000007e';
const paragraphs = [
    'The character preview on the select screen has a new skill bar. Every skill of the character you are looking at shows as an icon above their picture, and tapping one opens that skill\'s description, worded the way your Terms setting says.',
    'The character\'s picture in the preview is now 75x75, with the skill bar above it and their name below.',
    'Fixed: in landscape, your rank, record, points, clan and ladder no longer sit on top of the character\'s picture. A long rank now wraps onto a second line instead of being cut off.',
    'Nothing about how any character or skill works has changed.',
];

module.exports = async function publishShinobiSelectSkillBar(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
