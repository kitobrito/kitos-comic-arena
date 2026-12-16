'use strict';

const title = 'Battle fixes: matches end on time, and rare skill combinations no longer freeze a match';
const key = 'shinobi-battle-audit-news-v1';
const id = '6a211c11000000000000006e';
const paragraphs = [
    'We played tens of thousands of test battles with every character and fixed the problems they turned up.',
    'A match now ends as soon as a whole team is down. Before, it could keep going for several turns when the last character fell to a start-of-turn effect (Chomei\'s strikes, for one), or while an effect of a fallen character was still waiting to land, such as Edo Tensei Rinnegan Madara\'s Heaven Concealed or Toad Confrontation Chant. Tobi\'s Hidden Izanagi still keeps his team in the match until he comes back.',
    'Copied and recast skills no longer break a match. When Kakashi, Zetsu, Shinobi War Ino, Edo Tensei Fuu or Edo Tensei Yagura used another character\'s skill that depends on that character (Armored Susanoo Assault, Susano\'o Arrow, Animal Path Summoning, Izanami, the Hachibi\'s attacks, Deidara\'s clay skills and others), the turn could fail, leaving the match stuck or showing health as "NaN". Those skills now work at their base strength, and a skill that still can\'t finish stops without stopping the battle.',
    'Reading Edo Tensei Fuu\'s Rinnegan Awareness before she has used a skill no longer breaks the skill panel.',
    'Damage cut by a percentage is now rounded before destructible defense soaks it up, so defense and Isobu\'s shell stay whole numbers, and lowering a character\'s maximum health below their current health now lowers their health too.',
    'Drunken Fist\'s text now says the 30 damage it has always dealt (it said 25).',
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
