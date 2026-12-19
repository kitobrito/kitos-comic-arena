'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
require(path.join(directory, 'effect-tips.js'));
const tips = globalThis.shinobiEffectTips;
const roster = globalThis.shinobiRoster.roster;

test('every Shinobi character has short effect tips for the battle info tabs', () => {
    for (const fighter of roster) assert.ok(tips[fighter.id], `${fighter.name} has no effect tips`);
});

test('effect tips point at real characters and skills, with short dash-ready lines', () => {
    const byId = new Map(roster.map(fighter => [fighter.id, fighter]));
    for (const [id, skills] of Object.entries(tips)) {
        const fighter = byId.get(id);
        assert.ok(fighter, `unknown character ${id}`);
        // Alternate skills that only appear when another skill swaps (e.g. 'Kyuubi's Presence') are named in quotes.
        const text = fighter.skills.map(skill => skill.description).join(' ');
        for (const [name, entry] of Object.entries(skills)) {
            assert.ok(fighter.skills.some(skill => skill.name === name) || text.includes(`'${name}'`), `${id}: no skill "${name}"`);
            const groups = Object.keys(entry);
            assert.ok(groups.length, `${id} ${name} has no lines`);
            for (const group of groups) {
                assert.ok(['enemy', 'self', 'ally'].includes(group), `${id} ${name}: bad group ${group}`);
                for (const line of entry[group]) {
                    assert.equal(typeof line, 'string');
                    assert.ok(line.length > 0 && line.length <= 160, `${id} ${name}: line too long: ${line}`);
                    assert.ok(!line.startsWith('-'), `${id} ${name}: the dash is added by the game`);
                }
            }
        }
    }
});

test('dynamic marking only says what it does to the marked enemy', () => {
    assert.deepEqual(tips['/chars/inuzuka-kiba']['Dynamic Air Marking'].enemy, [
        "Can't reduce damage or become invulnerable.",
        "Takes 10 more damage from 'Double Headed Wolf' and 'Garouga'.",
    ]);
});

test('Sasuke skill descriptions and tips call the condition Exposed', () => {
    const squish = roster.find(fighter => fighter.id === '/chars/mangekyou-sasuke-(s)')
        .skills.find(skill => skill.name === 'Susanoo Squish');
    const cursedSeal = roster.find(fighter => fighter.id === '/chars/uchiha-sasuke')
        .skills.find(skill => skill.name === 'Passive: Cursed Seal Awakening');
    assert.match(squish.description, /Exposes them for 1 turn/);
    assert.match(cursedSeal.description, /Sharingan also Exposes its target/);
    assert.equal(tips['/chars/mangekyou-sasuke-(s)']['Susanoo Squish'].enemy[0], 'Exposed.');
    assert.ok(tips['/chars/uchiha-sasuke'].Sharingan.enemy.includes('Exposed after Cursed Seal Awakening.'));
});

test('the battle page loads the effect tips before the match script', () => {
    const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
    assert.ok(html.indexOf('effect-tips.js') > 0 && html.indexOf('effect-tips.js') < html.indexOf('match.js'));
});
