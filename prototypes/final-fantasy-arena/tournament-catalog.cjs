'use strict';

const { DAMAGING } = require('./engine.js');
const { allSkills } = require('./maker-catalog.js');

const categories = [
    { id: 'area-damage', label: 'Area damage', help: 'Counts AoE fighters who can damage multiple opponents at once, including splash or delayed area damage.' },
    { id: 'stun', label: 'Stuns', help: 'Counts fighters with full or partial stuns, including sleep and conditional stuns.' },
    { id: 'aether-steal', label: 'Aether stealing', help: 'Counts fighters who take Aether from the opponent and give it to their own team.' },
    { id: 'aether-remove', label: 'Aether removal', help: 'Counts fighters who remove opposing Aether without gaining it.' },
    { id: 'aether-control', label: 'Aether stealing or removal', help: 'Sets one shared limit for both abilities. A fighter with both counts once.' },
];

const groupTarget = new Set(['enemies', 'otherEnemies', 'everyone', 'everyoneElse', 'twoEnemies', 'randomEnemies']);
const stunEffect = new Set(['stun', 'sleep', 'boltStun']);

function classify(fighter) {
    const tags = new Set();
    function readEffects(effects, target) {
        for (const effect of effects || []) {
            const recipient = effect.on && effect.on !== 'target' ? effect.on : target;
            if ((DAMAGING.has(effect.type) || effect.type === 'timedHit') && effect.side !== 'ally'
                && (groupTarget.has(recipient) || (['randomEnemy', 'otherEnemy'].includes(effect.on) && effect.count > 1))) {
                tags.add('area-damage');
            }
            if (stunEffect.has(effect.type) || effect.stun > 0 || effect.hitStun > 0) tags.add('stun');
            // The engine's item steal can roll a Mana Potion. Its list of items is independent of the skill's text.
            if (effect.type === 'stealAether' || effect.type === 'steal') tags.add('aether-steal');
            if (effect.type === 'burnAether' || effect.burnFromStealth) tags.add('aether-remove');
            readEffects(effect.finish, recipient);
        }
    }
    for (const skill of allSkills(fighter)) {
        readEffects(skill.effects, skill.target);
        for (const mode of Object.values(skill.modes || {})) readEffects(mode.effects ?? skill.effects, mode.target ?? skill.target);
    }
    readEffects(fighter.passive?.effects, undefined);
    const areaMode = fighter.passive?.revisedBreaths ? 'voltaic-fangs' : 'tempest-breath';
    if (fighter.passive?.sixfold && fighter.skills.some(skill =>
        skill.effects.some(effect => effect.type === 'mode' && effect.mode === areaMode))) tags.add('area-damage');
    if (tags.has('aether-steal') || tags.has('aether-remove')) tags.add('aether-control');
    return [...tags];
}

function tournamentFighters(roster) {
    return roster.map(fighter => ({ id: fighter.id, name: fighter.name, portrait: fighter.portrait,
        rank: fighter.job || 'Job', categories: classify(fighter) }));
}

module.exports = { categories, tournamentFighters };
