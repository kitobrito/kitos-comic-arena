'use strict';

// Older reviews and releases store a copy of the kit. Update only the old
// stacking explanation so an admin's other edits remain intact.
module.exports = function updateBarrageText(fighter) {
    if (fighter?.id !== 'ranger') return fighter;
    const skill = fighter.skills.find(move => move.id === 'ranger-barrage');
    if (skill?.description) {
        skill.description = skill.description.replace(
            'Each consecutive turn an enemy receives damage from this skill, its damage against them increases by 10.',
            'Consecutive hits on the same enemy gain a single bonus of up to 10 damage, capped at 20 total.'
        );
    }
    return fighter;
};
