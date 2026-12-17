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

test('Rod bypasses guards, permanently caps health and grows with each use', () => {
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
    assert.ok(engine.cast(game, obito, 0, sasuke));
    assert.equal(sasuke.hp, 60);
    assert.equal(sasuke.hpCap, 60);
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['random', 'random', 'random']);
});

test('Sword costs two Bloodline chakra, stacks discounts up to the current Rod cost and grants defense', () => {
    const { game, obito, sasuke } = match();
    const enemies = game.teams[1];
    assert.deepEqual(engine.skillCosts(game, obito, 2), ['bloodline', 'bloodline']);
    game.chakra[0].bloodline = 1;
    assert.equal(Boolean(engine.cast(game, obito, 2, obito)), false);
    game.chakra[0].bloodline = 20;
    assert.ok(engine.cast(game, obito, 2, obito));
    assert.equal(game.chakra[0].bloodline, 18);
    assert.equal(engine.cooldownRemaining(game, obito, 2), 5);
    assert.equal(obito.barriers[0].points, 15);
    for (const [use, cost] of [0, 1, 2, 3].entries()) {
        engine.end(game);
        engine.end(game);
        assert.equal(engine.skillCosts(game, obito, 0).length, cost);
        assert.ok(engine.cast(game, obito, 0, enemies[use % enemies.length]));
    }
    assert.equal(obito.tenTailsRodUses, 4);
    assert.deepEqual(engine.skillCosts(game, obito, 0), Array(4).fill('random'));
    assert.equal(engine.cooldownRemaining(game, obito, 2), 1);
    engine.end(game);
    engine.end(game);
    assert.equal(engine.cooldownRemaining(game, obito, 2), 0);
    assert.equal(obito.barriers[0].points, 15);
    assert.ok(engine.cast(game, obito, 2, obito));
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['random']);
    assert.deepEqual(obito.barriers.map(layer => layer.points), [15, 15]);
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, obito));
    assert.equal(obito.hp, 100);
    assert.ok(obito.barriers.every(layer => layer.points === 0));
    engine.end(game);
    assert.ok(engine.cast(game, obito, 0, enemies[1]));
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['random', 'random']);
    engine.end(game);
    engine.end(game);
    assert.ok(engine.cast(game, obito, 0, enemies[2]));
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['random', 'random', 'random']);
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
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['bloodline']);
    assert.ok(engine.cast(game, obito, 3, obito));
    assert.equal(game.chakra[0].bloodline, 19);
    engine.end(game);
    assert.equal(engine.cast(game, enemySakura, 0, obito), false, "the shield keeps enemy skills off him");
    assert.equal(obito.hp, 100);
    assert.equal(engine.effect(game, obito, 'stun'), undefined);
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['bloodline', 'random']);
    assert.ok(engine.cast(game, obito, 3, obito));
    engine.end(game);
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['bloodline', 'random', 'random']);
    while (game.turn < 13) engine.end(game);
    obito.hp = 30;
    obito.hpCap = 60;
    const before = game.chakra[0].taijutsu;
    engine.end(game);
    assert.equal(obito.hp, 60);
    assert.equal(game.chakra[0].taijutsu - before, 8);
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['bloodline']);
    assert.ok(sasuke.hp);
});

test('Obito’s unlock requires Jinchuuriki and a six-win streak with his earlier forms', () => {
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/birth-of-the-ten-tails-jinchuuriki');
    const obito = '/chars/ten-tailed-obito-(s)';
    const fighters = ['/chars/tobi-(s)', '/chars/shinobi-war-tobi-(s)', '/chars/uchiha-obito-(s)'];
    assert.equal(missions.rankOf(mission), 7);
    assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters }]);
    assert.ok(fighters.every(id => engine.ready.has(id)));
    const profile = globalThis.ShinobiProfile;
    globalThis.ShinobiProfile = { account: { level: 35 }, save() {} };
    const result = (winner, id) => missions.record({ winner, startingTeams: [[id], []], missionActions: [] });
    try {
        result(0, fighters[0]);
        assert.equal(missions.count(mission, 0), 0);
        assert.equal(missions.owned(obito), false);
        globalThis.ShinobiProfile.account.level = 36;
        result(0, fighters[0]);
        result(1, fighters[0]);
        assert.equal(missions.count(mission, 0), 0);
        for (let i = 0; i < 6; i++) result(0, fighters[i % fighters.length]);
        assert.ok(missions.owned(obito));
    } finally {
        globalThis.ShinobiProfile = profile;
    }
});

test('the later Obito forms are grouped after Serious Tobi in the roster', () => {
    const ids = globalThis.shinobiRoster.roster.map(fighter => fighter.id);
    const seriousTobi = ids.indexOf('/chars/tobi-(s)');
    assert.ok(ids.indexOf('/chars/uchiha-obito') < seriousTobi);
    assert.deepEqual(ids.slice(seriousTobi - 1, seriousTobi + 5), [
        '/chars/goofy-tobi-(s)', '/chars/tobi-(s)', '/chars/shinobi-war-tobi-(s)',
        '/chars/uchiha-obito-(s)', '/chars/ten-tailed-obito-(s)', '/chars/rehabilitated-obito-(s)',
    ]);
});
