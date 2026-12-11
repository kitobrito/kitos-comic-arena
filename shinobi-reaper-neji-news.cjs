'use strict';

const title = 'Shinobi Arena: The Reaper of Death joins, and Hyuuga Neji is reworked';
const key = 'shinobi-reaper-neji-news-v2';
const id = '6a211c110000000000000043';
const paragraphs = [
    'The Reaper of Death joins the Shinobi roster. Soul Snatch tears health out of an enemy, lowers their maximum health for the rest of the battle and gives the Reaper 10 destructible defense for 1 turn. Spirit Grasp makes him invulnerable while he takes a third of the damage aimed at an ally, Reaper\'s Hand takes health from an ally to store it and gives him 25% damage reduction for 2 turns, and Reaper Sealing hands everything he stored to an ally or turns it on an enemy. As an Ethereal Being, all damage to him counts as normal damage, he can\'t be killed instantly and only he can protect or heal himself. Soul Snatch, Reaper Sealing and Reaper\'s Hand are affliction skills.',
    'To unlock The Reaper of Death through The Dead Demon Consuming Seal, reach Jinchuuriki and win 10 battles with Namikaze Minato, Yondaime Hokage or Uzumaki Kushina.',
    'Hyuuga Neji is reworked with a new portrait and new skill pictures. Chakra Chop breaks him out of stuns. 8-Trigrams 64-Palms doubles its damage each time it is used and becomes 8-Trigrams 128-Palms after the 32 damage hit. 8-Trigrams Circle stops an enemy from reducing damage or becoming invulnerable and makes the palms hit them harder, and Rotation hits all enemies while keeping Neji safe for a turn. Neji is still a starter.',
];

module.exports = async function publishShinobiReaperNejiNews(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'image', src: '/shinobi/art/reaper-of-death/mission.webp', alt: 'The Reaper of Death behind the Dead Demon Consuming Seal',
            href: '/shinobi-missions?mission=the-dead-demon-consuming-seal' },
        { type: 'character', id: '/chars/the-reaper-of-death', allSkills: true, newDrop: true },
        { type: 'divider' },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'character', id: '/chars/hyuuga-neji', allSkills: true },
        { type: 'link', text: 'Open Shinobi Arena', href: '/shinobi-arena' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
