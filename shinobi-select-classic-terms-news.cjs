'use strict';

// From #429 (December 20): a Classic terminology checkbox in the Arena character select.
const title = 'Character select: a Classic terminology checkbox';
const key = 'shinobi-select-classic-terms-v1';
const id = '6a211c1100000000000000aa';
const paragraphs = [
    'The Arena character select now has a Classic terminology checkbox under its heading. Tick it to read skill text and classes in the old wording, or untick it for the new terms. A skill description you have open changes right away.',
    'It is the same setting as Terms in the game’s Settings and the Classic terms switch on the Characters & Skills page, so changing one changes them all.',
    'Nothing about how any character or skill works has changed.',
];

module.exports = async function publishShinobiSelectClassicTerms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
