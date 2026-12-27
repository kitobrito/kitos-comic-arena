'use strict';

// Final Fantasy Arena's posts for the site's news feed, with the same words as the arena's own News window
// (prototypes/final-fantasy-arena/news.js). The arena is private for now, so these are not published yet:
// when it goes public, add require('./prototypes/final-fantasy-arena/publish-news.cjs') to the startup news
// list in server.js (with the Shinobi posts). Each post is published once, oldest first.
const posts = require('./news.js');
const { roster, aether } = require('./roster.js');

const costText = costs => (costs.length ? costs.map(cost => `1 ${aether[cost].name}`).join(', ') : 'None');

// Pickpocket's items are pictures in the arena; the site's news spells each one out.
const itemText = skill => (skill.items || []).map(item => ` ${item.name}: ${item.text}`).join('');

// The site's news can't draw Final Fantasy characters, so a post that shows kits lists every skill in full.
function kitParagraphs(id, only = null) {
    const fighter = roster.find(entry => entry.id === id);
    if (!fighter) return [];
    const lines = [`${fighter.name}: ${fighter.description}`];
    // A post about a skill change (`skills` on its section) lists only the changed skills.
    if (only) {
        for (const skill of fighter.skills.filter(entry => only.includes(entry.id))) {
            lines.push(`${fighter.name}, ${skill.name}. ${skill.description}${itemText(skill)} Cost: ${costText(skill.cost)}. ` +
                `Cooldown: ${skill.cooldown}. Classes: ${skill.classes.join(', ')}.`);
        }
        return lines;
    }
    if (fighter.passive) lines.push(`${fighter.name}, Passive: ${fighter.passive.name}. ${fighter.passive.description}`);
    if (fighter.mission) lines.push(`${fighter.name}, Unlock: ${fighter.mission.text}`);
    // Red Mage's other slot 1 skills and Flee's Swarm of Bats are listed after the four slots.
    for (const skill of [...fighter.skills, ...fighter.skills.flatMap(entry => [...Object.values(entry.jack || {}), ...(entry.swap ? [entry.swap] : [])])]) {
        lines.push(`${fighter.name}, ${skill.name}. ${skill.description}${itemText(skill)} Cost: ${costText(skill.cost)}. ` +
            `Cooldown: ${skill.cooldown}. Classes: ${skill.classes.join(', ')}.`);
    }
    return lines;
}

module.exports = async function publishFinalFantasyArenaNews(news, appState, ObjectId) {
    for (const post of posts.slice().reverse()) {
        if (await appState.findOne({ key: post.key })) continue;
        const publishedAt = new Date();
        // A post split into sections: each section's title, its line or points, then the character's kit.
        const sectionBlocks = (post.sections || []).flatMap(section => {
            const fighter = section.character && roster.find(entry => entry.id === section.character);
            return [
                ...(section.title || fighter ? [{ type: 'heading', text: section.title || fighter.name }] : []),
                ...(section.text ? [{ type: 'paragraph', text: section.text }] : []),
                ...(section.items ? [{ type: 'list', items: section.items }] : []),
                ...(section.character ? kitParagraphs(section.character, section.skills).map(text => ({ type: 'paragraph', text })) : []),
            ];
        });
        const kitBlocks = (post.characters || []).flatMap(kitParagraphs).map(text => ({ type: 'paragraph', text }));
        const blocks = [
            ...post.paragraphs.map(text => ({ type: 'paragraph', text })),
            ...sectionBlocks,
            ...kitBlocks,
            { type: 'link', text: post.link.text, href: post.link.href },
        ];
        const paragraphs = blocks.flatMap(block => block.type === 'paragraph' || block.type === 'heading' ? [block.text]
            : block.type === 'list' ? block.items : []);
        await news.updateOne({ _id: new ObjectId(post.id) }, {
            $set: { title: post.title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
            $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
        }, { upsert: true });
        await appState.updateOne({ key: post.key }, { $setOnInsert: { publishedAt } }, { upsert: true });
    }
};
