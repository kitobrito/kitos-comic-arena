'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const directory = '../prototypes/final-fantasy-arena/';
const E = require(directory + 'engine.js');
const T = require(directory + 'astos-trial.cjs');
const { roster } = require(directory + 'roster.js');
const trialRoster = T.encounterRoster(roster);

function setup({ full = false, firstSide = 1 } = {}) {
    const game = E.create({ teams: [['warrior', 'monk', 'thief'], T.TEAM], firstSide, roster: trialRoster, random: () => 0.25 });
    if (full) for (const side of game.aether) for (const type of E.AETHER) side[type] = 10;
    return { game, top: game.teams[1][0], boss: game.teams[1][1], bottom: game.teams[1][2] };
}
const pass = game => E.applyTurn(game, { plan: [], payment: [] });
const fullRound = game => { pass(game); pass(game); };
const execute = (game, plan) => E.execute(game, plan, E.autoPayment(game.aether[E.active(game)], E.planCosts(game, E.active(game), plan)));

test('the trial places both Piscodemons around Astos and uses normal starting Aether and per-turn gains', () => {
    const { game } = setup();
    assert.deepEqual(game.teams[1].map(unit => [unit.id, unit.hp]), [
        ['piscodemon-shield', 100], ['astos', 200], ['piscodemon-mending', 100],
    ]);
    assert.equal(roster.find(fighter => fighter.id === 'astos').hpMax, undefined);
    assert.ok(!roster.some(fighter => fighter.id.startsWith('piscodemon')));
    assert.equal(E.total(game.aether[1]), 1);
    for (const slot of [0, 2]) {
        assert.deepEqual(E.effectiveSkill(game, game.teams[1][slot], 0).cost, ['intelligence']);
        assert.equal(E.usable(game, game.teams[1][slot], 0, { intelligence: 1 }).ok, true);
    }
    assert.ok(T.plan(game).plan.length <= 1);
    assert.ok(E.checkPayment(game, 1, T.plan(game).plan, T.plan(game).payment));
    fullRound(game);
    assert.equal(E.total(game.aether[1]), 4);
    assert.equal(E.checkPlan(game, 1, T.plan(game).plan), null);
    assert.ok(E.checkPayment(game, 1, T.plan(game).plan, T.plan(game).payment));
});

test('the Piscodemons shield and mend damaged Astos, and the heal respects his 200 HP maximum', () => {
    const { game, boss } = setup({ full: true });
    boss.hp = 85;
    const action = T.plan(game);
    assert.deepEqual(action.plan.filter(order => order.skill === 3), [
        { slot: 0, skill: 3, target: { side: 1, slot: 1 } },
        { slot: 2, skill: 3, target: { side: 1, slot: 1 } },
    ]);
    E.applyTurn(game, action);
    assert.equal(boss.hp, 105);
    assert.equal(E.statusesOf(game, boss, 'defense')[0].left, 20);
    pass(game);
    boss.hp = 195;
    pass(game);
    assert.equal(boss.hp, 200);
    assert.ok(!T.plan({ ...game, turn: game.turn + 1 }).plan.some(order => order.slot !== 1 && order.skill === 3));
});

test('a Piscodemon finishes all three Dual Rune Beam hits even when Astos is damaged', () => {
    const { game, boss, bottom, top } = setup({ full: true });
    boss.readyAt = [99, 99, 99, 99];
    bottom.readyAt = [99, 99, 99, 99];
    const opening = T.plan(game);
    assert.equal(opening.plan[0].skill, 0);
    const enemy = game.teams[0][opening.plan[0].target.slot];
    E.applyTurn(game, opening);
    assert.equal(enemy.hp, 80);
    boss.hp = 80;
    for (const health of [60, 40]) {
        pass(game);
        const next = T.plan(game);
        assert.ok(!next.plan.some(order => order.slot === top.slot), 'the channel cannot be interrupted by its own support skill');
        E.applyTurn(game, next);
        assert.equal(enemy.hp, health);
    }
    pass(game);
    assert.equal(T.plan(game).plan[0].skill, 3, 'support becomes available after the final channel hit');
});

test('attack choice rotates through each Piscodemon attack when there is enough Aether', () => {
    const { game, boss, bottom, top } = setup({ full: true });
    boss.readyAt = [99, 99, 99, 99];
    bottom.readyAt = [99, 99, 99, 99];
    const attacks = [];
    for (let turn = 0; turn < 5; turn++) {
        const action = T.plan(game);
        const order = action.plan.find(entry => entry.slot === top.slot);
        if (order) attacks.push(order.skill);
        E.applyTurn(game, action);
        pass(game);
    }
    assert.deepEqual(attacks, [0, 1, 2]);
});

test('Astos focuses on Fog, Slow, Bolt, and Reaper where their prerequisites are met', () => {
    const { game, top, bottom, boss } = setup({ full: true });
    top.readyAt = [99, 99, 99, 99];
    bottom.readyAt = [99, 99, 99, 99];
    for (const expected of [2, 1, 0, 3]) {
        const order = T.plan(game).plan.find(entry => entry.slot === boss.slot);
        assert.equal(order.skill, expected);
        const events = execute(game, [order]);
        if (expected === 3) assert.ok(events.some(event => event.type === 'executed'));
        fullRound(game);
    }
});

test('Piscodemon sprites and icons come from the supplied frames and art', () => {
    const folder = path.resolve(__dirname, directory);
    for (const fighter of trialRoster.filter(fighter => fighter.id.startsWith('piscodemon'))) {
        assert.equal(fighter.sprite.faces, 'right');
        for (const [name, count] of Object.entries(fighter.sprite.frames)) {
            const sprite = fighter.sprite.overlays[name] ?? fighter.sprite;
            const png = fs.readFileSync(path.join(folder, fighter.sprite.base + name + '.png'));
            assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [sprite.w * count, sprite.h]);
        }
        for (const file of [fighter.portrait, fighter.render, ...fighter.skills.map(skill => skill.icon)]) {
            assert.ok(fs.existsSync(path.join(folder, file)));
        }
    }
});
