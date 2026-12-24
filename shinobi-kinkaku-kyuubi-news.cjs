'use strict';

// News for Kinkaku (Edo Tensei Kyuubi) and his rage meter (December 24).
const title = 'Kinkaku (Edo Tensei Kyuubi) lets the Kyuubi rage in Shinobi Arena';
// v2: kito's correction on rage from skills that hit more than once (the post text is updated to match).
const key = 'shinobi-kinkaku-kyuubi-news-v2';
const id = '6a211c1100000000000000ae';
const paragraphs = [
    'Kinkaku (Edo Tensei Kyuubi) joins the roster, right after the Gold and Silver Brothers. He unlocks with a new Jinchuuriki-rank Tales mission, The Nine-Tailed Gold Horn: win 6 battles in a row with Kinkaku (Reanimated) or Ginkaku (Reanimated).',
    'Passive: Kyuubi Rage gives him a bubbling red rage meter under his health bar, from 0 to 100. He gains 25 rage the first time an enemy skill damages him, 10 for each extra hit of that skill, 10 each time damage from an earlier turn hits him, and 10 for every enemy he targets with a new skill. At the start of each of his turns he gets 10 Shield for every full 25 rage, until his next turn. If he ends a turn without using a new skill, he loses 35 rage. At 100 rage, red chakra tails bubble up over his portrait.',
    'Blazing Tail Swipe deals 20 damage and 10 affliction damage to one enemy, then consumes all his rage to heal 5 health per 25 rage, and at 100 rage it also removes every harmful effect on him. Fire Whip deals 20 piercing damage plus 5 per 25 rage consumed, and at 100 rage it stuns the enemy for 1 turn. Burning Chakra Claw deals 10 affliction damage to all enemies.',
    'Wide-Area Taunt makes all enemies use their new harmful skills only on Kinkaku for 1 turn, and he heals 5 health the first time each enemy damages him that turn. At 100 rage it consumes all rage, heals 10 per enemy instead and the taunt lasts 1 more turn (the healing still only happens on the first turn).',
];

module.exports = async function publishShinobiKinkakuKyuubi(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/kinkaku-kyuubi/rage-meter.jpg',
            alt: 'Kinkaku at 100 rage: red chakra tails over his face and a full red rage meter under his health bar' },
        { type: 'character', id: '/chars/kinkaku-edo-tensei-kyuubi', allSkills: true, newDrop: true },
        { type: 'image', src: '/shinobi/art/kinkaku-kyuubi/mission.jpg',
            alt: 'The Nine-Tailed Gold Horn mission', href: '/shinobi-missions?mission=the-nine-tailed-gold-horn' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
