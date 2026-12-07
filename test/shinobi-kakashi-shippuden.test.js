'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function match() {
    const game = engine.create([
        ['hatake-kakashi-(s)', 'haruno-sakura', 'uzumaki-naruto'],
        ['uchiha-sasuke', 'haruno-sakura', 'inuzuka-kiba'],
    ].map(team => team.map(id => '/chars/' + id)), () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    return { game, kakashi: game.teams[0][0], ally: game.teams[0][1], enemy: game.teams[1][0], enemySakura: game.teams[1][1] };
}

function nextRound(game) {
    engine.end(game);
    engine.end(game);
}

test('Kakashi keeps his unlock mission and uses the supplied portrait and skill art', () => {
    const { kakashi } = match();
    assert.equal(kakashi.fighter.unlock, 'Mission: From Teacher to Partner');
    const art = globalThis.shinobiRoster.art;
    const refs = [
        kakashi.fighter.images.find(ref => ref.kind === 'pageborda'),
        ...kakashi.fighter.skills.map(skill => skill.images[0]),
    ];
    assert.deepEqual(refs.map(ref => path.basename(art[ref.asset])), [
        'portrait.jpg', 'lightning-beast-fang.jpg', 'lightning-shadow-clone.jpg', 'mangekyou-sharingan.jpg',
        'earth-mud-wall.jpg', 'space-time-amputation.jpg', 'space-time-defense.jpg',
    ]);
    for (const ref of refs) assert.ok(fs.statSync(path.join(directory, art[ref.asset])).size > 0);
});

test('Lightning Beast Fang alternates damage, chakra and which skills it stuns', () => {
    const { game, kakashi, enemySakura } = match();
    assert.deepEqual(engine.skillCosts(game, kakashi, 0), ['ninjutsu', 'random']);
    assert.ok(engine.cast(game, kakashi, 0, enemySakura));
    assert.equal(enemySakura.hp, 70);
    engine.end(game);
    assert.deepEqual(engine.options(game, enemySakura, 0), []);
    assert.ok(engine.options(game, enemySakura, 1).includes(enemySakura));
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, kakashi, 0), ['ninjutsu']);
    assert.ok(engine.cast(game, kakashi, 0, enemySakura));
    assert.equal(enemySakura.hp, 50);
    engine.end(game);
    assert.ok(engine.options(game, enemySakura, 0).includes(kakashi));
    assert.deepEqual(engine.options(game, enemySakura, 1), []);
    engine.end(game);
    assert.deepEqual(engine.skillCosts(game, kakashi, 0), ['ninjutsu', 'random']);
});

test('Shadow Clone invisibly counters one harmful skill and Fang consumes its permanent mark', () => {
    const { game, kakashi, enemy, enemySakura } = match();
    assert.ok(engine.cast(game, kakashi, 1, kakashi));
    assert.deepEqual(engine.statuses(game, kakashi), []);
    engine.end(game);
    assert.ok(engine.cast(game, enemy, 0, kakashi));
    assert.equal(kakashi.hp, 100);
    assert.equal(enemy.hp, 75);
    assert.equal(enemy.marks.get(kakashi).lightningShadowClone, Infinity);
    assert.ok(engine.cast(game, enemySakura, 0, kakashi));
    assert.ok(kakashi.hp < 100);
    assert.equal(enemySakura.marks.has(kakashi), false);
    engine.end(game);
    nextRound(game);
    assert.ok(engine.cast(game, kakashi, 0, enemy));
    assert.equal(enemy.hp, 35);
    assert.equal(enemy.marks.get(kakashi).lightningShadowClone, undefined);
    engine.end(game);
    assert.deepEqual(engine.options(game, enemy, 0), []);
    assert.deepEqual(engine.options(game, enemy, 3), []);
});

test('Mangekyou swaps skills, reduces piercing damage and keeps Amputation strain after canceling', () => {
    const { game, kakashi, enemy, ally } = match();
    assert.deepEqual(engine.skillCosts(game, kakashi, 2), []);
    assert.ok(engine.cast(game, kakashi, 2, kakashi));
    assert.equal(engine.skillName(kakashi, 0, game), 'Space-Time Amputation');
    assert.equal(engine.skillName(kakashi, 1, game), 'Space-Time Defense');
    engine.end(game);
    enemy.effects.sharingan = { value: kakashi, until: game.turn };
    assert.ok(engine.cast(game, enemy, 1, kakashi));
    assert.equal(kakashi.hp, 50);
    engine.end(game);
    assert.equal(kakashi.hp, 47);
    enemy.effects.reflectAll = { value: true, until: game.turn };
    assert.deepEqual(engine.skillCosts(game, kakashi, 0), ['bloodline', 'random']);
    assert.ok(engine.cast(game, kakashi, 0, enemy));
    assert.ok(enemy.hp < 100);
    assert.equal(kakashi.hp, 47);
    engine.end(game);
    assert.ok(engine.cast(game, enemy, 0, ally));
    assert.equal(ally.hp, 100);
    engine.end(game);
    assert.equal(kakashi.hp, 42);
    assert.ok(engine.cast(game, kakashi, 2, kakashi));
    assert.equal(engine.skillName(kakashi, 0, game), 'Lightning Beast Fang');
    engine.end(game);
    assert.equal(ally.hp, 70);
    engine.end(game);
    assert.equal(kakashi.hp, 42);
    assert.ok(engine.cast(game, kakashi, 2, kakashi));
    nextRound(game);
    assert.equal(kakashi.hp, 37);
});

test('Space-Time Defense suppresses only the chosen enemy’s damage for a turn and Mud Wall grants invulnerability', () => {
    const { game, kakashi, ally, enemy, enemySakura } = match();
    assert.ok(engine.cast(game, kakashi, 2, kakashi));
    nextRound(game);
    assert.deepEqual(engine.skillCosts(game, kakashi, 1), ['bloodline']);
    assert.ok(engine.cast(game, kakashi, 1, enemy));
    assert.deepEqual(engine.statuses(game, enemy), []);
    engine.end(game);
    enemy.effects.sharingan = { value: ally, until: game.turn };
    assert.ok(engine.cast(game, enemy, 1, ally));
    assert.equal(ally.hp, 100);
    assert.ok(engine.cast(game, enemySakura, 0, ally));
    assert.ok(ally.hp < 100);
    engine.end(game);
    assert.equal(engine.effect(game, enemy, 'spaceTimeDefense'), undefined);
    assert.ok(engine.cast(game, kakashi, 3, kakashi));
    engine.end(game);
    assert.equal(engine.effect(game, kakashi, 'invulnerable'), true);
    engine.end(game);
    assert.equal(engine.effect(game, kakashi, 'invulnerable'), undefined);
});
