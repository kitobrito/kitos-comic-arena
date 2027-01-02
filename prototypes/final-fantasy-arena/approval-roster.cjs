'use strict';

const { sora, refreshSora } = require('./sora.cjs');
const ranger = require('./ranger.cjs');
const garland = require('./garland.cjs');
const viking = require('./viking.cjs');
const refreshGarlandPassive = require('./garland-passive.cjs');
const refreshRangerReview = require('./ranger-review.cjs');
const arrowDetails = require('./arrow-details.js');
const { withArt, launchProblems } = require('./maker-art.cjs');

const candidates = [sora, ranger, garland, viking];
const reviewStatuses = ['art', 'pending', 'waiting', 'changes', 'scheduled'];

async function readApprovals(store, { fallback = false } = {}) {
    const options = { timeoutMS: 1200 };
    const onError = (error, alternate) => {
        if (!fallback) throw error;
        return alternate;
    };
    const [saved, rows] = await Promise.all([
        Promise.all(candidates.map(fighter => store?.findOne({ _id: `approval-${fighter.id}` }, options)
            .catch(error => onError(error, null)))),
        store?.find?.({ status: { $in: reviewStatuses } }, options).toArray()
            .catch(error => onError(error, [])) || [],
    ]);
    const entries = candidates.flatMap((fighter, i) => {
        const entry = saved[i];
        if (fighter.id === 'ranger') {
            const kit = refreshRangerReview(entry?.fighter || fighter);
            kit.skills[0].ammunition = arrowDetails(kit.skills[0].effects[0]);
            return [{ ...entry, fighter: kit, privateReview: true, revision: entry?.revision || 0,
                status: entry?.rangerReview ? entry.status : 'pending' }];
        }
        if (!entry) return [{ fighter, status: 'pending', revision: 0 }];
        if (!entry.fighter) return [];
        const reviewed = refreshGarlandPassive(refreshSora(entry.fighter));
        if (fighter.mission?.each && (reviewStatuses.includes(entry.status) ||
            (entry.status === 'live' && !reviewed.mission?.each))) {
            const { mission, unlock, missionOptional } = fighter;
            return [{ ...entry, fighter: { ...reviewed, mission, unlock, missionOptional } }];
        }
        return [{ ...entry, fighter: reviewed }];
    });
    const drafts = rows.filter(entry => entry.kind === 'new' && entry.fighter &&
        !candidates.some(fighter => fighter.id === entry.fighter.id) && reviewStatuses.includes(entry.status) &&
        (entry.status !== 'art' || (!launchProblems(entry).length && entry.art?.sheets?.idle)));
    for (const draft of drafts) entries.push({
        ...draft,
        revision: draft.revision || 0,
        fighter: draft.status === 'art' ? withArt(draft.fighter, draft.art) : draft.fighter,
    });
    return { entries, drafts };
}

module.exports = { candidates, readApprovals };
