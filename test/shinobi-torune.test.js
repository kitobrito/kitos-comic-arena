'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-torune-test-secret';
require('../server');

const engine = () => globalThis.ShinobiCombat;
const team = (...ids) => ids.map(id => '/chars/' + id);
const torune = '/chars/edo-tensei-torune-aburame-(s)'.replace('/chars/', '');
const battle = () => engine().create([
    team(torune, 'uzumaki-naruto', 'hyuuga-hinata'),
    team('uchiha-sasuke', 'haruno-sakura', 'tenten'),
], () => 0.5);
const infected = unit => (unit.nanoInfections?.size ?? 0) > 0;
const infect = (game, target) => {
    assert.equal(engine().cast(game, game.teams[0][0], 0, target, { prepaid: true }), true);
    engine().end(game);
    assert.ok(infected(target));
};

test('Edo Tensei Torune: an infected fighter spreads infection with a Melee skill', () => {
    const game = battle();
    const [, naruto] = game.teams[0];
    const [sasuke] = game.teams[1];
    infect(game, sasuke);
    assert.equal(engine().cast(game, sasuke, 0, naruto, { prepaid: true }), true);
    assert.ok(infected(naruto), 'Lion Combo (Melee) spreads to its target');
});

test('Edo Tensei Torune: Physical skills that are not Melee no longer spread infection', () => {
    const game = battle();
    const [, naruto, hinata] = game.teams[0];
    const tenten = game.teams[1][2];
    infect(game, tenten);
    const [target] = engine().options(game, tenten, 1, { ignoreCost: true });
    assert.equal(engine().cast(game, tenten, 1, target, { prepaid: true }), true);
    assert.ok(!infected(naruto) && !infected(hinata), 'a Physical, Ranged skill does not spread');
});

test('Edo Tensei Torune: using a helpful skill on an infected fighter spreads the infection to the user', () => {
    const game = battle();
    const [sasuke, sakura] = game.teams[1];
    infect(game, sasuke);
    assert.ok(!infected(sakura));
    assert.equal(engine().cast(game, sakura, 1, sasuke, { prepaid: true }), true);
    assert.ok(infected(sakura), 'Cure on an infected ally infects Sakura');
    assert.match(globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/' + torune).skills[0].description,
        /to the targets of their Melee skills and to anyone who uses a helpful skill on them/);
});

test('Edo Tensei Torune: Beetle Armor damage reduction stacks up to 2 times', () => {
    const game = battle();
    const [torune] = game.teams[0];
    for (let use = 0; use < 3; use++) {
        torune.cooldown[2] = 0;
        assert.equal(engine().cast(game, torune, 2, torune, { prepaid: true }), true);
        engine().end(game);
        engine().end(game);
    }
    assert.equal(torune.modifiers.filter(entry => entry.edoBeetleArmor).length, 2);
});

test('Edo Tensei Torune: Kunai Swipe taxes the chosen enemy and damages their allies', () => {
    const game = battle();
    const [torune] = game.teams[0];
    const [sasuke, sakura, tenten] = game.teams[1];
    assert.equal(engine().cast(game, torune, 1, sasuke, { prepaid: true }), true);
    assert.equal(sasuke.hp, 100);
    assert.equal(sakura.hp, 85);
    assert.equal(tenten.hp, 85);
    assert.ok(engine().effect(game, sasuke, 'skillTax'), 'chosen enemy pays 1 more random chakra');
    assert.ok(!engine().effect(game, sakura, 'skillTax') && !engine().effect(game, tenten, 'skillTax'));
});

test('Edo Tensei Torune: Beetle Armor has a 4-turn cooldown', () => {
    const game = battle();
    const [torune] = game.teams[0];
    assert.equal(engine().cast(game, torune, 2, torune, { prepaid: true }), true);
    for (let turn = 1; turn <= 4; turn++) {
        engine().end(game);
        engine().end(game);
        assert.ok(engine().cooldownRemaining(game, torune, 2) > 0, `still cooling down on turn ${turn}`);
    }
    engine().end(game);
    engine().end(game);
    assert.equal(engine().cooldownRemaining(game, torune, 2), 0, 'ready after 4 turns');
});
