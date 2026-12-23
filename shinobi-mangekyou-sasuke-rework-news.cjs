'use strict';

// News for the Mangekyou Sasuke (S) rework from kito's kit sheet (December 19), with kito's changes: Susanoo Squish
// makes a stun the target already has last 1 more turn and has no cooldown, and Dark Genjutsu's stun stays on into
// Sasuke's next turn so Squish can extend it.
const title = 'Sasuke Uchiha (Mangekyou) rework: Susanoo Unleashed';
const key = 'shinobi-mangekyou-sasuke-rework-news-v1';
const id = '6a211c110000000000000089';
const paragraphs = [
    'Sasuke Uchiha (Mangekyou) has been reworked around his Susanoo, with new skills, a new face picture and a new bio. His old skills, Amaterasu Wave, Enton Amaterasu, the old Dark Genjutsu and Hawk Summoning, are gone.',
    'Dark Genjutsu deals 20 piercing damage to one enemy and stuns all of their skills for 1 turn, and affliction damage deals 5 more to them during that turn. The stun stays on them into Sasuke\'s next turn, so Susanoo Squish can extend it. Amaterasu deals 15 affliction damage, then 5 a turn for 3 turns, and if the burning enemy uses a new helpful skill on an ally, that ally catches a stack of Amaterasu too. Susanoo Flame Control gives Sasuke 20 Armor for 1 turn, and any enemy who uses a new non-mental skill on him meanwhile takes 5 affliction damage every turn for the rest of the game.',
    'Susanoo Unleashed is Invisible until it triggers. The next time Sasuke uses Dark Genjutsu or Amaterasu, he gains a 40 Shield for 1 turn, and on his next turn Susanoo Unleashed becomes Susanoo Squish (after Dark Genjutsu) or Susanoo Arrow (after Amaterasu). Susanoo Arrow deals 35 damage, is Bypassing, and deals affliction damage to an enemy burning from Amaterasu or Susanoo Flame Control.',
    'Susanoo Squish Exposes one enemy for 1 turn and deals 20 damage to them. If they are already stunned, their stun lasts 1 more turn. It has no cooldown. Used right after Dark Genjutsu, it keeps that enemy stunned through their next turn too.',
    'His unlock mission is now called The Dark Avenger. Its goal stays the same.',
];

module.exports = async function publishShinobiMangekyouSasukeRework(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/mangekyou-sasuke-(s)', allSkills: true },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
