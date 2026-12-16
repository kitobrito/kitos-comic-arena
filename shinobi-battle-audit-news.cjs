'use strict';

const title = 'More battle fixes: matches end on time, and one broken skill can no longer freeze a match';
const key = 'shinobi-battle-audit-news-v1';
const id = '6a211c110000000000000070';
const paragraphs = [
    'We played tens of thousands of test battles with every character and fixed what they turned up, on top of yesterday\'s battle fixes.',
    'A match now ends as soon as a whole team is down. Before, it could keep going for several turns when the last character fell to a start-of-turn effect (Chomei\'s strikes, for one), or while an effect of a fallen character was still waiting to land, such as Madara Uchiha (Reanimated Rinnegan)\'s Heaven Concealed or the Toad Confrontation Chant. Tobi\'s Hidden Izanagi still keeps his team in the match until he comes back.',
    'If a skill ever fails part-way, it now stops with a line in the battle log instead of stopping the whole turn, which could leave an online match stuck or out of sync after a reconnect.',
    'Fuu (Reanimated): reading Rinnegan Awareness before she has used a skill no longer breaks the skill panel, and a copied Rinnegan Awareness can no longer recast itself forever.',
    'A few more copied or mirrored skills no longer error out: Flying Thunder God, Lightning Beast Fang, Animal Path Summoning (used twice) and a cleansed Nano infection.',
    'Lowering a character\'s maximum health below their current health now lowers their health too.',
    'Rock Lee (Drunken Fist): Drunken Fist\'s text now says the 30 damage it has always dealt (it said 25).',
];

module.exports = async function publishShinobiBattleAudit(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/drunken-lee', skills: ['Drunken Fist'] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
