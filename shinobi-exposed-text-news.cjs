'use strict';

// Text-only change from #417 and #418 (December 19): three skill descriptions and their battle tips say Exposed
// instead of "can't reduce damage or become invulnerable". No skill works differently.
const title = 'Text update: three skills now say Exposed';
const key = 'shinobi-exposed-text-v1';
const id = '6a211c1100000000000000a9';
const paragraphs = [
    'Three skill descriptions now use the word Exposed instead of spelling out “can’t reduce damage or become invulnerable”. Their battle tooltips say Exposed too. Nothing about how these skills work has changed.',
    'Uchiha Sasuke’s Passive: Cursed Seal Awakening now says his Sharingan Exposes its target. Sasuke Uchiha (Mangekyou)’s Susanoo Squish Exposes one enemy for 1 turn. Kushimaru Kuriarare (Reanimated)’s Wire Crucifixion leaves marked enemies fully stunned and Exposed through his next turn.',
];

module.exports = async function publishShinobiExposedText(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/uchiha-sasuke', skills: ['Passive: Cursed Seal Awakening'] },
        { type: 'character', id: '/chars/mangekyou-sasuke-(s)', skills: ['Susanoo Squish'] },
        { type: 'character', id: '/chars/edo-tensei-kuriarare-(s)', skills: ['Wire Crucifixion'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
