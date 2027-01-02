'use strict';

const { ART } = require('./maker-catalog.js');
const { skillsOf } = require('./character-edits.js');
const ANIMATIONS = ['idle', 'attack', 'cast', 'hurt', 'ko', 'victory', 'stun', 'heavy', 'special'];

// The art kito adds before a launch, laid on the character.
function withArt(fighter, art = {}) {
    const out = structuredClone(fighter);
    if (art.portrait) out.portrait = art.portrait;
    if (art.render) out.render = art.render;
    for (const skill of skillsOf(out)) if (art.icons?.[skill.id]) skill.icon = art.icons[skill.id];
    // Every alternate version is a copy inside its slot (jack, swap): keep their pictures in step.
    for (const skill of out.skills || []) {
        for (const alt of Object.values(skill.jack || {})) if (art.icons?.[alt.id]) alt.icon = art.icons[alt.id];
        if (skill.swap && art.icons?.[skill.swap.id]) skill.swap.icon = art.icons[skill.swap.id];
    }
    const sheets = Object.fromEntries(Object.entries(art.sheets || {}).filter(([name, file]) => ANIMATIONS.includes(name) && ART.test(file)));
    if (Object.keys(sheets).length && art.frame?.w && art.frame?.h) {
        out.sprite = {
            base: '', sheets, w: art.frame.w, h: art.frame.h, ax: art.frame.ax ?? Math.round(art.frame.w / 2), feet: art.frame.feet ?? art.frame.h - 8,
            faces: art.frame.faces === 'right' ? 'right' : 'left', frames: Object.fromEntries(Object.keys(sheets).map((name) => [name, art.frames?.[name] || 1])),
        };
        for (const skill of skillsOf(out)) if (art.anims?.[skill.id] && sheets[art.anims[skill.id]]) skill.anim = art.anims[skill.id];
    }
    return out;
}

/** What still stops a launch, in plain words. */
function launchProblems(entry) {
    const problems = [...(entry.problems || [])];
    const art = entry.art || {};
    if (entry.kind === 'new') {
        if (!art.portrait) problems.push('Add a face picture.');
        for (const skill of entry.fighter.skills) if (!art.icons?.[skill.id]) problems.push(`Add a picture for ${skill.name}.`);
    }
    if (Object.keys(art.sheets || {}).length && !(art.frame?.w && art.frame?.h)) problems.push('Give the animation frame size (width and height of one frame).');
    if (Object.keys(art.sheets || {}).length && !art.sheets.idle) problems.push('Add a standing (idle) animation, or take the other animations out.');
    return problems;
}

module.exports = { withArt, ANIMATIONS, launchProblems };
