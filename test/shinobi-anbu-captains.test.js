'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const captainIds = ['bird-mask-anbu-captain', 'boar-masked-anbu-captain', 'zo'];

function battle() {
    const game = engine.create([captainIds, ['uchiha-sasuke', 'haruno-sakura', 'uzumaki-naruto']]
        .map(team => team.map(slug => '/chars/' + slug)), () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[bird, boar, zo], [sasuke, sakura, naruto]] = game.teams;
    return { game, bird, boar, zo, sasuke, sakura, naruto };
}

function nextRound(game) {
    engine.end(game);
    engine.end(game);
}

test('The three ANBU captains follow Ibiki and unlock through separate ANBU-rank missions', () => {
    const { roster } = globalThis.shinobiRoster;
    const ibiki = roster.findIndex(fighter => fighter.id === '/chars/morino-ibiki-(s)');
    assert.ok(ibiki >= 0);
    assert.deepEqual(roster.slice(ibiki + 1, ibiki + 4).map(fighter => fighter.id), captainIds.map(id => '/chars/' + id));
    const missions = globalThis.ShinobiMissions;
    for (const slug of captainIds) {
        const id = '/chars/' + slug;
        const mission = missions.missions.find(entry => entry.id === '/mission/recruit-' + slug);
        assert.equal(missions.rankOf(mission), 4);
        assert.equal(mission.rankGated, true);
        assert.deepEqual(mission.unlocks, [id]);
        assert.equal(mission.rules[0].goal, 8);
        assert.ok(mission.rules[0].fighters.every(fighter => engine.ready.has(fighter) && !captainIds.includes(fighter.slice(7))));
        assert.equal(missions.owned(id), false);
    }
});

test('Different captains’ seals advance all allied marks and Dropping Lid clears delayed skills', () => {
    const { game, bird, boar, zo, sasuke, sakura, naruto } = battle();
    assert.ok(engine.cast(game, bird, 1, sasuke));
    assert.ok(engine.cast(game, boar, 1, sakura));
    assert.ok(engine.cast(game, zo, 2, naruto));
    nextRound(game);
    assert.deepEqual(engine.options(game, boar, 1), []);
    game.ticks.push({ source: sakura, delayedCast: true, turn: game.turn + 4 });
    assert.ok(engine.cast(game, bird, 2, bird));
    assert.deepEqual([sasuke.hp, sakura.hp, naruto.hp], [100, 100, 100]);
    assert.ok(engine.cast(game, zo, 3, zo));
    assert.deepEqual([sasuke.hp, sakura.hp, naruto.hp], [50, 60, 80]);
    assert.equal(engine.effect(game, sasuke, 'windGuillotineWeakness'), 10);
    assert.ok(engine.effect(game, sakura, 'stun').includes('all'));
    assert.ok(game.ticks.every(entry => !entry.delayedCast));
    assert.ok(engine.options(game, boar, 1).includes(sasuke));
    zo.hp = 1;
    engine.end(game);
    assert.ok(engine.effect(game, sakura, 'stun').includes('all'));
    assert.ok(engine.cast(game, sasuke, 0, zo));
    assert.equal(zo.hp, 0);
    engine.end(game);
    assert.equal(naruto.hp, 65);
    assert.equal(engine.effect(game, sakura, 'stun'), undefined);
});

test('A defeated captain’s unactivated mark disappears, while the other captains can still activate theirs', () => {
    for (const defeatedIndex of [0, 1, 2]) {
        const { game, bird, boar, zo, sasuke, sakura, naruto } = battle();
        const captains = [bird, boar, zo];
        const enemies = [sasuke, sakura, naruto];
        const defeated = captains[defeatedIndex];
        const marked = enemies[defeatedIndex];
        assert.ok(engine.cast(game, bird, 1, sasuke));
        assert.ok(engine.cast(game, boar, 1, sakura));
        assert.ok(engine.cast(game, zo, 2, naruto));
        assert.equal(engine.statuses(game, marked).length, 1);
        defeated.hp = 1;
        engine.end(game);
        assert.ok(engine.cast(game, sasuke, 0, defeated));
        assert.equal(defeated.hp, 0);
        assert.equal(defeated.anbuTechnique, undefined);
        assert.deepEqual(engine.statuses(game, marked), []);
        engine.end(game);
        for (const [index, captain] of captains.entries()) {
            if (captain !== defeated) assert.ok(engine.cast(game, captain, index === 2 ? 3 : 2, captain));
        }
        assert.equal(marked.hp, 100);
        assert.ok(enemies.filter(enemy => enemy !== marked).every(enemy => enemy.hp < 100));
    }
});

test('Wind Shear reduces direct damage and suppresses the harmful skill’s stun', () => {
    const { game, bird, boar, sakura } = battle();
    assert.ok(engine.cast(game, bird, 0, sakura));
    assert.equal(sakura.hp, 80);
    engine.end(game);
    assert.ok(engine.cast(game, sakura, 0, boar));
    assert.equal(boar.hp, 85);
    assert.equal(engine.effect(game, boar, 'stun'), undefined);
    engine.end(game);
    assert.equal(engine.effect(game, sakura, 'windShear'), undefined);
});

test('Portal discounts Sticky Earth Drop and lets it hit invulnerable enemies and delay their attacks', () => {
    const { game, bird, boar, sasuke } = battle();
    assert.ok(engine.cast(game, boar, 3, boar));
    engine.end(game);
    assert.equal(engine.cast(game, sasuke, 0, boar), false, "the invulnerable Boar can't be targeted");
    assert.equal(boar.hp, 100);
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, boar, 0), ['bloodline']);
    sasuke.effects.invulnerable = { value: true, until: game.turn };
    assert.ok(engine.cast(game, boar, 0, sasuke));
    assert.equal(sasuke.hp, 85);
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, bird));
    assert.equal(bird.hp, 100);
    assert.ok(game.ticks.some(entry => entry.source === sasuke && entry.turn === game.turn + 4 && entry.delayedCast));
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, boar, 0), ['bloodline', 'random']);
    assert.equal(sasuke.hp, 70);
});

test('Brick Oven absorbs outgoing damage, shortens Fried Pottery, and Sixteen Pillar Bind ends on Zo’s death', () => {
    const { game, bird, boar, zo, sasuke, sakura } = battle();
    assert.ok(engine.cast(game, zo, 1, sasuke));
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, boar));
    assert.equal(boar.hp, 100);
    assert.equal(engine.effect(game, sasuke, 'brickOven'), 5);
    engine.end(game);
    assert.ok(engine.cast(game, zo, 2, sasuke));
    assert.ok(engine.cast(game, bird, 2, bird));
    assert.equal(sasuke.hp, 80);
    nextRound(game);
    assert.equal(sasuke.hp, 65);
    assert.ok(engine.cast(game, zo, 0, sakura));
    assert.equal(sakura.hp, 95);
    nextRound(game);
    assert.equal(sakura.hp, 90);
    zo.hp = 0;
    nextRound(game);
    assert.equal(sakura.hp, 90);
});
