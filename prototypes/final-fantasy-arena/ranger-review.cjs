'use strict';

const ranger = require('./ranger.cjs');

// Private approvals save a full kit. Bring older reviews forward while keeping
// their balance values, artwork and approval history.
module.exports = function refreshRangerReview(fighter) {
    if (fighter?.id !== ranger.id) return fighter;
    const updated = structuredClone(fighter);
    // Saved reviews also need the current skill 3 art and animation assets.
    updated.sprite = structuredClone(ranger.sprite);
    const mark = updated.skills.find(skill => skill.id === 'ranger-mark');
    if (mark) Object.assign(mark, { icon: ranger.skills[2].icon, anim: ranger.skills[2].anim });
    if (updated.passive?.rotateArrows && mark) return updated;

    updated.passive = { ...updated.passive, rotateArrows: true, description: ranger.passive.description };
    const markSlot = updated.skills.findIndex(skill => skill.id === 'ranger-boomerang');
    if (markSlot !== -1) updated.skills[markSlot] = structuredClone(ranger.skills[2]);
    const arrow = updated.skills.find(skill => skill.id === 'ranger-aimed-arrow');
    if (arrow) arrow.description = ranger.skills[0].description;
    const barrage = updated.skills.find(skill => skill.id === 'ranger-barrage');
    if (barrage) barrage.cooldown = 3;
    if (barrage && markSlot !== -1) {
        barrage.classes = barrage.classes.map(kind => ['Ongoing', 'Control', 'Instant'].includes(kind) ? 'Channeled' : kind);
        barrage.description = barrage.description.replaceAll('by Boomerang', 'by Ranger’s Mark').replace(
            'Each consecutive turn an enemy receives damage from this skill, its damage against them increases by 10.',
            'Consecutive hits on the same enemy gain a single bonus of up to 10 damage, capped at 20 total.'
        ) + ' The barrage ends if the Ranger uses another skill or is stunned out of it.';
    }
    updated.description = updated.description.replace('switches ammunition after every shot', 'switches ammunition every turn')
        .replace('uses a returning boomerang to guide his arrows', 'marks enemies to guide his arrows');
    delete updated.allowIron;
    delete updated.immediateBounce;
    return updated;
};
