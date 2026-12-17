'use strict';

const title = 'Hidan (S) rework: Jashin is pleased';
const key = 'shinobi-hidan-rework-news-v1';
const id = '6a211c110000000000000076';
const paragraphs = [
    'Hidan (S) has been reworked around pleasing Jashin. Many of his skills now say "Jashin is pleased", and his new passive, Gift of Immortality, rewards him for pleasing Jashin on two turns in a row.',
    'Gift of Immortality: when Jashin is pleased 2 turns in a row, or twice in one turn, Hidan gains a stack. Each stack stops the next skill that would kill him and leaves him at 1 health instead. Stacks build up and only go away when they save him.',
    'Blood Curse Ritual links Hidan to an enemy who is bleeding from Bloodletting for 3 turns. Any damage or effect either of them receives is also received by the other, and damage Hidan deals to himself heals him instead. Effects passed through the link do not pass back again. While the ritual is active, Hidan wears his ritual face and Blood Curse Ritual becomes Jashin\'s Sacrifice until the ritual ends or the cursed enemy dies.',
    'Blood Symbol now gives 1 random chakra and heals 15, and turns into Blood Curse Ritual for the rest of the battle. Self-Mutilate and Prayer are new, and Prayer also clears what it removes from the cursed enemy.',
];

module.exports = async function publishShinobiHidanRework(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        ...paragraphs.slice(0, 3).map(text => ({ type: 'paragraph', text })),
        { type: 'character', id: '/chars/hidan-(s)', allSkills: true },
        { type: 'paragraph', text: paragraphs[3] },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
