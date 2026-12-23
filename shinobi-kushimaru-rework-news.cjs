'use strict';

// News for the Kushimaru Kuriarare (Reanimated) rework (kito's kit sheet, December 19). The character block shows his
// whole new kit the way it looks on the Characters & Skills page.
const title = 'Kushimaru Kuriarare (Reanimated) is reworked';
// v2: kito locked him behind The Stitching Needle after the post first went out (same post, updated).
// v3: the mission's goal now uses the Seven Swordsmen of the Mist (kito).
const key = 'shinobi-kushimaru-rework-news-v3';
const id = '6a211c110000000000000090';
const paragraphs = [
    'Kushimaru Kuriarare (Reanimated) has a whole new kit built around Nuibari, his needle sword, along with a new face picture and new skill pictures. His unlock mission is now called The Stitching Needle.',
    'Kushimaru is now locked: finish the mission The Stitching Needle to unlock him. Reach Jounin and win 8 battles with any of the Seven Swordsmen of the Mist: Zabuza Momochi (either version), Kisame Hoshigaki or his Body Double, Mangetsu Hozuki, Jinpachi Munashi, Jinin Akebino, Ameyuri Ringo, Fuguki Suikazan or Chojuro. You can also buy him for 200 points.',
    'Needle Sewing deals 20 piercing damage to one enemy and marks them for 1 turn. The mark lasts into Kushimaru’s next turn so his other skills can use it, and a marked enemy can’t use new skills on him. Marking a new enemy while another is marked refreshes every mark. Wire Crucifixion then strikes every marked enemy at once: 15 damage, a full stun for 1 turn, and they become Exposed (they can’t reduce damage or become invulnerable, in Classic terms). It costs 1 random chakra for each marked enemy.',
    'Stitching Spider deals 15 piercing damage to all enemies and makes the marks of Needle Sewing and the effects of Wire Crucifixion last 1 turn longer. Kushimaru Sword Parry makes him Untargetable (invulnerable in Classic terms) for 1 turn.',
    'His passive, Wire Strings, rewards combining his skills: every time Wire Crucifixion or Stitching Spider works off another of his skills, the enemies it reaches gain a Wire Strings stack for the rest of the game. Each stack makes them take 5 more damage from his skills, and there is no limit on stacks.',
];

module.exports = async function publishShinobiKushimaruRework(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/edo-tensei-kuriarare-(s)', allSkills: true },
        { type: 'link', text: 'Open The Stitching Needle mission', href: '/shinobi-missions?mission=the-anbu-of-the-mists-past' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
