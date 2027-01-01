'use strict';

const template = require('./ranger.cjs');
const arrowDetails = require('./arrow-details.js');
const updateBarrageText = require('./ranger-barrage.cjs');

// Kito: "5 wins in a row with ninja, 5 wins in a row with thief".
// The existing each-mission tracker keeps completed streaks when another streak resets.
const mission = {
    id: 'ranger', name: 'On the Trail', minLevel: 1, each: true, wins: 5,
    characters: ['ninja', 'thief'], modes: ['ranked', 'quick'],
    text: 'Win 5 Ranked or Quick battles in a row with Ninja and 5 in a row with Thief. Wins with both count toward both streaks.',
};

// Use the approval record itself as the one-time release marker. Never revive a
// retired fighter or replace a later rework when the server starts again.
module.exports = async function releaseRanger(store, now, newsPost) {
    const _id = 'approval-ranger';
    const saved = await store.findOne({ _id });
    if (saved && !['pending', 'waiting', 'changes', 'scheduled'].includes(saved.status)) return;
    if (await store.findOne({ status: 'live', 'fighter.id': 'ranger' })) return;

    const fighter = updateBarrageText(structuredClone(saved?.fighter || template));
    fighter.mission ??= structuredClone(mission);
    fighter.unlock = 'Mission: ' + fighter.mission.name;
    // Kito: "Iron can return, ricochet hits and marks next turn".
    fighter.allowIron ??= true;
    fighter.immediateBounce ??= false;
    if (fighter.allowIron && fighter.passive.description === template.passive.description) {
        fighter.passive.description = fighter.passive.description.replace('a random elemental arrow',
            'a random arrow (including Iron)');
    }
    fighter.skills[0].ammunition = arrowDetails(fighter.skills[0].effects[0]);
    const date = now().toISOString();
    const entry = {
        ...saved, _id, kind: 'new', status: 'live', fighter, revision: (saved?.revision || 0) + 1,
        updatedAt: date, launchedAt: date, launchedBy: 'kito', updatedBy: 'kito',
    };
    delete entry.batch;
    delete entry.releaseAt;
    entry.news = newsPost(entry, fighter, date);
    entry.news.paragraphs.push('Arrow Barrage deals 10 damage on the first hit and up to 20 on consecutive hits against the same enemy. Its bonus resets after a turn without a hit.');
    if (saved) {
        const result = await store.replaceOne({ _id, status: saved.status, revision: saved.revision }, entry);
        if (!result.matchedCount) throw new Error('Ranger review changed during release. Retry with the latest review.');
    } else {
        await store.insertOne(entry);
    }
};
