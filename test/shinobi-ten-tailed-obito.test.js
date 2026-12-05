'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const directory = require('node:path').resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function match() {
    const game = engine.create([
        ['ten-tailed-obito-(s)', 'haruno-sakura', 'uzumaki-naruto'],
        ['uchiha-sasuke', 'inuzuka-kiba', 'haruno-sakura'],
    ].map(team => team.map(id => '/chars/' + id)), () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    return { game, obito: game.teams[0][0], sasuke: game.teams[1][0], enemySakura: game.teams[1][2] };
}

test('Rod bypasses guards, permanently caps health and grows; Sword pays for three casts', () => {
    const { game, obito, sasuke, enemySakura } = match();
    sasuke.effects.absoluteGuard = { value: true, until: 0 };
    assert.ok(engine.cast(game, obito, 0, sasuke));
    assert.equal(sasuke.hp, 85);
    assert.equal(sasuke.hpCap, 85);
    engine.end(game);
    sasuke.hp = 80;
    assert.ok(engine.cast(game, enemySakura, 1, sasuke));
    assert.equal(sasuke.hp, 85);
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['random', 'random']);
    assert.ok(engine.cast(game, obito, 2, obito));
    for (const remaining of [2, 1, 0]) {
        engine.end(game);
        engine.end(game);
        assert.deepEqual(engine.skillCosts(game, obito, 0), []);
        assert.ok(engine.cast(game, obito, 0, game.teams[1][1]));
        assert.equal(obito.tenTailsFreeRods, remaining);
    }
    assert.equal(obito.tenTailsRodUses, 4);
});

test('Formation grants incoming defense and separate outgoing Barrier; Bombs affect both teams', () => {
    const { game, obito, sasuke } = match();
    assert.deepEqual(engine.skillCosts(game, obito, 1), ['bloodline', 'genjutsu', 'random']);
    assert.ok(engine.cast(game, obito, 1, obito));
    assert.equal(sasuke.effects.outgoingBarrier.value.points, 25);
    assert.equal(obito.barriers[0].points, 25);
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, obito));
    assert.equal(obito.hp, 100);
    assert.equal(obito.barriers[0].points, 20);
    assert.equal(engine.effect(game, sasuke, 'outgoingBarrier'), undefined);
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, obito, 1), ['bloodline', 'bloodline', 'ninjutsu']);
    assert.ok(engine.cast(game, obito, 1, 'all enemies'));
    assert.equal(obito.hp, 70);
    assert.deepEqual(game.teams[1].map(target => target.hp), [50, 50, 50]);
    assert.equal(engine.skillName(obito, 1, game), 'Flower Tailed Beast Bombs');
    assert.equal(engine.cooldownRemaining(game, obito, 1), 5);
    while (game.turn < 6) engine.end(game);
    assert.equal(engine.skillName(obito, 1, game), 'Six Red Yang Formation');
    assert.equal(engine.cooldownRemaining(game, obito, 1), 4);
});

test('Shield blocks enemy effects, scales only on consecutive turns, and Flower triggers on turn eight', () => {
    const { game, obito, sasuke, enemySakura } = match();
    assert.ok(engine.cast(game, obito, 3, obito));
    engine.end(game);
    assert.ok(engine.cast(game, enemySakura, 0, obito));
    assert.equal(obito.hp, 100);
    assert.equal(engine.effect(game, obito, 'stun'), undefined);
    engine.end(game);
    assert.equal(engine.skillCosts(game, obito, 3).length, 2);
    assert.ok(engine.cast(game, obito, 3, obito));
    engine.end(game);
    engine.end(game);
    assert.equal(engine.skillCosts(game, obito, 3).length, 3);
    while (game.turn < 13) engine.end(game);
    obito.hp = 30;
    obito.hpCap = 60;
    const before = game.chakra[0].taijutsu;
    engine.end(game);
    assert.equal(obito.hp, 60);
    assert.equal(game.chakra[0].taijutsu - before, 8);
    assert.equal(engine.skillCosts(game, obito, 3).length, 1);
    assert.ok(sasuke.hp);
});
