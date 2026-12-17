'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-gate-lee-test-secret';
require('../server');

const engine = () => globalThis.ShinobiCombat;
const team = (...ids) => ids.map(id => '/chars/' + id);
const battle = () => engine().create([
    team('5th-gate-rock-lee', 'uzumaki-naruto', 'haruno-sakura'),
    team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
], () => 0.5);
const pass = (game, turns = 2) => { for (let i = 0; i < turns; i++) engine().end(game); };

test('5th Gate Rock Lee is in the catalog with his unlock mission', () => {
    const lee = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/5th-gate-rock-lee');
    assert.equal(lee.name, 'Rock Lee (Fifth Gate)');
    assert.deepEqual(lee.skills.map(skill => skill.name), ['Skyward Kick', 'Airborne Taijutsu', 'Bandage Wrap Catch',
        '5th Gate Agility', 'Final Lotus', 'Passive: Muscle Destruction']);
    const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-hidden-lotus');
    assert.deepEqual(mission.unlocks, ['/chars/5th-gate-rock-lee']);
});

test('Skyward Kick: 30 damage, no damage reduction or invulnerability for 2 turns, cheaper after 5th Gate Agility', () => {
    const game = battle();
    const [lee] = game.teams[0];
    const [sasuke] = game.teams[1];
    assert.deepEqual(engine().skillCosts(game, lee, 0), ['random', 'random']);
    assert.equal(engine().cast(game, lee, 0, sasuke, { prepaid: true }), true);
    assert.equal(sasuke.hp, 70);
    assert.ok(engine().effect(game, sasuke, 'exposed'));
    assert.equal(lee.hp, 95, 'Muscle Destruction: 5% of 100');
    pass(game, 3);
    assert.ok(engine().effect(game, sasuke, 'exposed'), 'still active on the second enemy turn');
    pass(game, 1);
    assert.ok(!engine().effect(game, sasuke, 'exposed'), 'lasts 2 turns');

    const agile = battle();
    const [quick] = agile.teams[0];
    assert.equal(engine().cast(agile, quick, 3, quick, { prepaid: true }), true);
    pass(agile);
    assert.deepEqual(engine().skillCosts(agile, quick, 0), ['random']);
    pass(agile);
    assert.deepEqual(engine().skillCosts(agile, quick, 0), ['random', 'random'], 'discount lasts one turn');
});

test('Airborne Taijutsu: guards Lee from non-affliction skills; after Skyward Kick it hits harder, extends the effect and resets', () => {
    const game = battle();
    const [lee] = game.teams[0];
    const [sasuke] = game.teams[1];
    assert.equal(engine().cast(game, lee, 1, sasuke, { prepaid: true }), true);
    assert.equal(sasuke.hp, 80);
    assert.ok(engine().cooldownRemaining(game, lee, 1) > 0);
    engine().end(game);
    const hpBefore = lee.hp;
    assert.equal(engine().cast(game, sasuke, 0, lee, { prepaid: true }), false, "a non-affliction skill can't be used on him");
    assert.equal(lee.hp, hpBefore, 'non-affliction skill is blocked');

    const combo = battle();
    const [rock] = combo.teams[0];
    const [target] = combo.teams[1];
    assert.equal(engine().cast(combo, rock, 0, target, { prepaid: true }), true);
    pass(combo);
    assert.equal(engine().cast(combo, rock, 1, target, { prepaid: true }), true);
    assert.equal(target.hp, 70 - 25);
    assert.ok(engine().effect(combo, target, 'exposed'), 'Skyward Kick effect extended');
    pass(combo, 3);
    assert.ok(engine().effect(combo, target, 'exposed'), 'extended by one more turn');
    pass(combo, 1);
    assert.ok(!engine().effect(combo, target, 'exposed'));
    assert.equal(engine().cooldownRemaining(combo, rock, 1), 0, 'cooldown reset');
});

test('Bandage Wrap Catch needs Airborne Taijutsu last turn, stuns, and swaps to Final Lotus for one turn', () => {
    const game = battle();
    const [lee] = game.teams[0];
    const [sasuke, hinata] = game.teams[1];
    assert.deepEqual(engine().options(game, lee, 2, { ignoreCost: true }), []);
    assert.equal(engine().cast(game, lee, 1, sasuke, { prepaid: true }), true);
    pass(game);
    assert.ok(engine().options(game, lee, 2, { ignoreCost: true }).length > 0);
    assert.equal(engine().cast(game, lee, 2, sasuke, { prepaid: true }), true);
    assert.ok(engine().effect(game, sasuke, 'stun'));
    assert.ok(engine().effect(game, lee, 'nonAfflictionGuard'));
    pass(game);
    assert.equal(engine().skillName(lee, 2, game), 'Final Lotus');
    assert.deepEqual(engine().options(game, lee, 2, { ignoreCost: true }), [sasuke], 'only the caught enemy');
    const before = sasuke.hp;
    assert.equal(engine().cast(game, lee, 2, sasuke, { prepaid: true }), true);
    assert.equal(before - sasuke.hp, 80);
    pass(game);
    assert.equal(engine().skillName(lee, 2, game), 'Bandage Wrap Catch');
    assert.ok(engine().cooldownRemaining(game, lee, 2) > 0, 'slot keeps a cooldown after Final Lotus');
    assert.ok(hinata.hp === 100);
});

test('Final Lotus can always be used next turn on the enemy caught by Bandage Wrap Catch', () => {
    for (const disrupt of ['marks removed', 'immunity']) {
        const game = battle();
        const [lee] = game.teams[0];
        const [sasuke] = game.teams[1];
        assert.equal(engine().cast(game, lee, 1, sasuke, { prepaid: true }), true);
        pass(game);
        assert.equal(engine().cast(game, lee, 2, sasuke, { prepaid: true }), true);
        assert.ok(sasuke.marks.get(lee)?.bandageCatch, 'the caught enemy is marked');
        engine().end(game);
        // On the enemy turn, the mark is cleansed or the enemy ignores harmful effects.
        if (disrupt === 'marks removed') sasuke.marks.delete(lee);
        else sasuke.effects.immunity = { until: game.turn + 3, value: true };
        engine().end(game);
        assert.deepEqual(engine().options(game, lee, 2, { ignoreCost: true }), [sasuke], disrupt);
        const before = sasuke.hp;
        assert.equal(engine().cast(game, lee, 2, sasuke, { prepaid: true }), true);
        assert.equal(before - sasuke.hp, 80, disrupt);
    }
});

test('5th Gate Agility dodges only the first enemy skill', () => {
    const game = battle();
    const [lee] = game.teams[0];
    const [sasuke, hinata] = game.teams[1];
    assert.equal(engine().cast(game, lee, 3, lee, { prepaid: true }), true);
    engine().end(game);
    const hp = lee.hp;
    assert.equal(engine().cast(game, sasuke, 0, lee, { prepaid: true }), true);
    assert.equal(lee.hp, hp, 'first skill dodged');
    assert.equal(engine().cast(game, hinata, 0, lee, { prepaid: true }), true);
    assert.ok(lee.hp < hp, 'second skill lands');
});

test('Muscle Destruction grows with consecutive skills, resets after a rest, and never kills Lee', () => {
    const game = battle();
    const [lee] = game.teams[0];
    const enemies = game.teams[1];
    assert.equal(engine().cast(game, lee, 0, enemies[0], { prepaid: true }), true);
    assert.equal(lee.hp, 95);
    pass(game);
    assert.equal(engine().cast(game, lee, 1, enemies[1], { prepaid: true }), true);
    assert.equal(lee.hp, 95 - Math.round(95 * 0.10));
    pass(game);
    pass(game);
    const rested = lee.hp;
    assert.equal(engine().cast(game, lee, 0, enemies[2], { prepaid: true }), true);
    assert.equal(lee.hp, rested - Math.round(rested * 0.05), 'back to 5% after a turn without skills');

    const low = battle();
    const [tired] = low.teams[0];
    tired.hp = 1;
    assert.equal(engine().cast(low, tired, 0, low.teams[1][0], { prepaid: true }), true);
    assert.equal(tired.hp, 1);
});
