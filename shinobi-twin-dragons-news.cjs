'use strict';

// The Shinobi Arena news post announcing Twin Dragons Might Guy.
// Bump the key whenever the text changes so every server publishes the new version once.
const title = 'Shinobi Arena: Twin Dragons Might Guy joins the roster';
const key = 'shinobi-twin-dragons-guy-news-v2';
const id = '6a211c110000000000000010';

const character = (slug, ...skills) => ({ type: 'character', id: '/chars/' + slug, skills });
const paragraphs = [
    'New character, Twin Dragons Might Guy: having mastered the Twin Dragons Nunchaku, Guy pairs relentless strikes with defensive precision, and his passive makes him stronger the longer the fight goes on.',
    'Dragon’s Bite deals 20 damage and gives Guy 10 unpierceable damage reduction for 1 turn. Dragon’s Wings reflects every enemy physical and chakra skill used on him for 1 turn. Dragon’s Claws destroys an enemy’s destructible defense and damage reduction, deals 20 damage and fully stuns them for 1 turn. Dragon’s Tail makes him invulnerable for 1 turn. Bite, Wings and Claws each power up his nunchaku.',
    'Passive: Twin Dragons Nunchaku. After every skill, Guy strikes two random enemies for 5 damage. When both strikes land on the same enemy, his active cooldowns drop by 1 turn and he gains 5 permanent destructible defense.',
    'Unlock him through the new Sannin mission, The Twin Dragons: win battles with Maito Gai or Shinobi War Might Guy. You can also buy him in the Store.',
    'Shinobi War Might Guy has a new face picture.',
];

module.exports = async function publishShinobiTwinDragonsNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;

    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 4).map(text => ({ type: 'paragraph', text })),
        { type: 'image', src: '/shinobi/art/twin-dragons-guy/mission.jpg', alt: 'The Twin Dragons mission: Might Guy swinging his nunchaku', href: '/shinobi-missions?mission=the-twin-dragons' },
        character('twin-dragons-might-guy', 'Dragon’s Bite', 'Dragon’s Wings', 'Dragon’s Claws', 'Dragon’s Tail',
            'Passive: Twin Dragons Nunchaku'),
        { type: 'divider' },
        { type: 'paragraph', text: paragraphs[4] },
        character('shinobi-war-might-guy-(s)'),
        { type: 'link', text: 'See every character and role', href: '/shinobi-charactersandskills' },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
