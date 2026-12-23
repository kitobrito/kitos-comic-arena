'use strict';

// News for The X Unleashed and The X Sealed on Isobu, Son Goku, Kokuo, Saiken, Chomei and Gyuki.
const title = 'Tailed beast update: Unleashed and Sealed for six more beasts';
const key = 'shinobi-beast-forms-news-v1';
const id = '6a211c110000000000000079';
const beasts = ['/chars/isobu', '/chars/son-goku', '/chars/kokuo', '/chars/saiken', '/chars/chomei', '/chars/gyuki'];
const paragraphs = [
    'Isobu, Son Goku, Kokuo, Saiken, Chomei and Gyuki now start the battle like Kurama, Shukaku and Matatabi, with only two skills. Their Unleashed skill is the first skill and costs no chakra. Their Sealed skill is the second and costs 1 random chakra.',
    'Unleashed: the beast joins the battlefield with its own four skills, and stun effects on it last 1 less turn. Each one also gets a lasting bonus. Isobu has 15 points of unpierceable damage reduction. Son Goku\'s new harmful skills deal 5 affliction damage to their target once. Kokuo heals 5 health every turn. Saiken and Gyuki have 10 points of unpierceable damage reduction. Chomei has 20% Evasion.',
    'Sealed: the beast is sealed inside one ally for the rest of the match. The beast dies and can\'t be revived, and the ally gets 1 extra random chakra every turn and destructible defense. Isobu gives 70 defense. Son Goku gives 50, and the ally\'s new harmful skills deal 5 affliction damage to their target once. Kokuo gives 50 and heals the ally 5 health every turn. Saiken gives 50 and 10 points of unpierceable damage reduction. Chomei gives 40 and 15% Evasion. Gyuki gives 55 and 5 more defense every turn.',
    'A character can still hold only one tailed beast per match. Each beast\'s own skills are unchanged, and they now sit under its Unleashed skill on the Characters & Skills page.',
];

module.exports = async function publishShinobiBeastForms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 3).map(text => ({ type: 'paragraph', text })),
        ...beasts.map(beast => ({ type: 'character', id: beast, allSkills: true })),
        { type: 'paragraph', text: paragraphs[3] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
