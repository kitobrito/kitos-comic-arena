'use strict';

const title = 'Shinobi Arena: Kurama gets a Jinchuuriki mission and skill changes';
const key = 'shinobi-kurama-mission-news-v1';
const id = '6a211c110000000000000069';
const kuramaPostId = '6a211c110000000000000068';
const paragraphs = [
    'Kurama, the Nine-Tailed Fox, is now unlocked through his own Jinchuuriki mission, The Nine-Tailed Fox, instead of being available to everyone from the start.',
    'To unlock Kurama, reach Jinchuuriki and win 6 battles in a row with Kyuubi Naruto, Four Tail Kyuubi Naruto (S) or Shinobi War Naruto (S). Kurama is also in the store.',
    'The Fox Unleashed no longer makes Kurama ignore stuns. Instead, stun effects on him last 1 less turn, so a 1 turn stun does nothing and a 2 turn stun lasts 1 turn.',
    'Kyuubi Devastation is now an Action skill instead of Instant, and its turn by turn hits end if Kurama dies.',
];
// The Kurama launch post said he was available to everyone; it now points to his mission.
const oldLaunchText = 'Kurama, the Nine-Tailed Fox, joins Shinobi Arena and is available to everyone from the start. He starts each battle with only two skills, so his skill row in battle has just two boxes.';
const newLaunchText = 'Kurama, the Nine-Tailed Fox, joins Shinobi Arena. He is unlocked through his Jinchuuriki mission, The Nine-Tailed Fox. He starts each battle with only two skills, so his skill row in battle has just two boxes.';

module.exports = async function publishShinobiKuramaMission(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/kurama/mission.jpg', alt: 'Kurama, the Nine-Tailed Fox',
            href: '/shinobi-missions?mission=the-nine-tailed-fox' },
        { type: 'character', id: '/chars/kurama', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await news.updateOne({ _id: new ObjectId(kuramaPostId), 'paragraphs.0': oldLaunchText },
        { $set: { 'paragraphs.0': newLaunchText, 'blocks.0.text': newLaunchText } });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
