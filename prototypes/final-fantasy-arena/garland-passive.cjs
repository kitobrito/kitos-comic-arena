'use strict';

// Older releases and rework drafts carry a copy of the kit. Normalize them for new
// battles while allowing existing battles to replay their original snapshot.
module.exports = function refreshGarlandPassive(fighter) {
    if (fighter?.id !== 'garland' || !fighter.passive?.chaos) return fighter;
    const { reduction, ...chaos } = fighter.passive.chaos;
    const description = fighter.passive.description.replace(/ Each stack also grants \d+ damage reduction\./, '');
    if (reduction == null && description === fighter.passive.description) return fighter;
    return { ...fighter, passive: { ...fighter.passive, description, chaos } };
};
