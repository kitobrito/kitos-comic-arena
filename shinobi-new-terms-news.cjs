'use strict';

// News for the new skill terms and classes (Shield, Armor, Exposed, Bypassing and the rest) and the Classic terms toggle.
const title = 'New skill terms and classes: Shield, Armor, Exposed and more';
const key = 'shinobi-new-terms-news-v1';
const id = '6a211c11000000000000007c';
const examples = ['hyuuga-neji', 'hyuuga-hinata', 'namikaze-minato', 'uchiha-itachi-(s)'];
const paragraphs = [
    'Skill text now uses shorter game terms, and things a skill always does are shown as classes instead of written out in its text. Nothing about how any skill works has changed.',
    'New classes: Bypassing (the skill ignores invulnerability), Uncounterable (it can\'t be countered), Unreflectable (it can\'t be reflected), Unignorable (it can\'t be ignored) and Invisible (the enemy team can\'t see it until it is revealed or triggered). A skill that only ignores invulnerability some of the time, such as during another skill, says Bypassing damage in its text instead, and one that is only invisible on its first turn still says so.',
    'Soulbound: an Instant skill whose effects end when its user dies is now classed Soulbound instead of Instant, and no longer says so in its text.',
    'Renamed: destructible defense is now Shield, and damage reduction is now Armor (unpierceable damage reduction is now unpierceable Armor). Barrier keeps its name. A character who can\'t reduce damage or become invulnerable is now Exposed, and making them so is to Expose them.',
    'Prefer the old wording? Turn on Classic terms in Settings > Glossary, with the Terms button in the character select\'s Settings, or on the Characters & Skills page. It only changes how skills are written, and it is saved on your device.',
    'The Glossary explains every new term. Here are a few characters in the new wording:',
];

module.exports = async function publishShinobiNewTerms(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.map(text => ({ type: 'paragraph', text })),
        ...examples.map(slug => ({ type: 'character', id: '/chars/' + slug, allSkills: true })),
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
