'use strict';

// Older releases and rework drafts carry a copy of the kit. Normalize them for new
// battles while allowing existing battles to replay their original snapshot.
module.exports = function refreshGarlandPassive(fighter) {
    if (fighter?.id !== 'garland' || !fighter.passive?.chaos) return fighter;
    const { reduction, ...chaos } = fighter.passive.chaos;
    const description = fighter.passive.description.replace(/ Each stack also grants \d+ damage reduction\./, '')
        .replace(/At the end of every turn, Garland gains 1 Chaos stack, up to (\d+), and heals (\d+) HP per stack\./,
            'At the end of each of his own turns, Garland gains 1 Chaos stack, up to $1. At the end of every turn, he heals $2 HP per stack.');
    if (chaos.stackOnOwnTurn && reduction == null && description === fighter.passive.description) return fighter;
    return { ...fighter, passive: { ...fighter.passive, description, chaos: { ...chaos, stackOnOwnTurn: true } } };
};
