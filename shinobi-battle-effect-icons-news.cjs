'use strict';

const title = 'Missing battle effect icons restored';
const key = 'shinobi-battle-effect-icons-v1';
const id = '6a211c11000000000000009c';
const paragraphs = [
    'Shigure’s Umbrella Toss now shows an icon on each protected teammate. Fuguki’s Hair Spikes shows how many stacks each affected enemy has, and Hardened Spikes shows while its shield holds.',
    'Other visible effects across the roster now show their battle icons too, including some counters, shields, buffs, and repeated hits. Hover over or tap an icon to read its effect. Skills described as invisible stay hidden.',
];

module.exports = async function publishShinobiBattleEffectIcons(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
