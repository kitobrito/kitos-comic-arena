'use strict';

// News for the Shinobi Arena Character Maker (shinobi-maker.cjs, .shinobi-arena/made-characters.js), for admins.
const title = 'Shinobi Arena: The Character Maker';
const key = 'shinobi-character-maker-news-v1';
const id = '6a211c1100000000000000c7';
const paragraphs = [
    'Shinobi Arena has a Character Maker. Admins can now build new characters on the site, or rework one already in the game, and launch them straight into battles without waiting for an update.',
    'Every skill is built from effects the battles already know: damage (normal, piercing or affliction), damage every turn, health steal, defeating a low character, healing, healing every turn, stuns that can stop only some classes, ignoring stuns, invulnerability, damage reduction, destructible defense and destroying it, dealing more or less damage, healing blocks, Exposed, ignoring harmful effects, harmful skills costing more, taunts, counters, stealing, removing and gaining chakra, removing harmful effects, and marks.',
    'Each effect can land on the target, the user, every enemy, the other enemies, a random enemy, a random different enemy or the user\'s whole team, and can wait on conditions: a mark another skill put on, the user\'s or the target\'s health, or a chance.',
    'Skills use Shinobi\'s own classes: Physical, Chakra, Mental or Affliction, Melee or Ranged, Instant, Action, Control or Soulbound, and Bypassing, Uncounterable, Unreflectable and Invisible. Every effect, target and class has a short explanation, and a ? beside a field explains more.',
    'A Rework starts from the character as they play now. Each skill can keep how it plays and only change its name, text, picture, classes, cost or cooldown, or be rebuilt from effects. The game keeps the current version until the Rework launches, and it can be rolled back. Every launch, Rework and roll back gets its own news post with the skills shown as on the Characters & Skills page.',
];

module.exports = async function publishShinobiCharacterMaker(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
