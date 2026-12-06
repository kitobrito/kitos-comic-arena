'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/monster-form-kakuzu-(s)';

function battle() {
    const game = engine.create([
        [id, '/chars/haruno-sakura', '/chars/uzumaki-naruto'],
        ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura'],
    ], () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[kakuzu, ally, naruto], [sasuke, kiba, sakura]] = game.teams;
    return { game, kakuzu, ally, naruto, sasuke, kiba, sakura };
}

const nextRound = game => { engine.end(game); engine.end(game); };

test('Monster Form follows Kakuzu and has a Jounin mission and the specified chakra costs', () => {
    const { roster } = globalThis.shinobiRoster;
    const base = roster.findIndex(fighter => fighter.id === '/chars/kakuzu-(s)');
    assert.ok(base >= 0);
    assert.equal(roster[base + 1].id, id);
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/the-monster-behind-the-threads');
    assert.equal(missions.rankOf(mission), 5);
    assert.equal(mission.rankGated, true);
    assert.equal(missions.owned(id), false);
    assert.deepEqual(mission.rules, [{ type: 'wins', goal: 8, fighters: ['/chars/kakuzu-(s)', '/chars/edo-tensei-kakuzu-(s)'] }]);
    const { game, kakuzu } = battle();
    assert.deepEqual([0, 1, 2, 3].map(index => engine.skillCosts(game, kakuzu, index)),
        [['bloodline'], ['taijutsu'], ['ninjutsu', 'genjutsu', 'random'], ['random']]);
});

test('Monster Unleashed redirects single and area attacks but allows enemy healing', () => {
    const { game, kakuzu, ally, naruto, sasuke, kiba, sakura } = battle();
    kiba.hp = 80;
    assert.ok(engine.cast(game, kakuzu, 0, 'all enemies'));
    assert.equal(kakuzu.barriers[0].points, 20);
    engine.end(game);
    assert.deepEqual(engine.options(game, sasuke, 0), [kakuzu]);
    assert.ok(engine.cast(game, kiba, 1, 'all enemies'));
    assert.equal(kakuzu.barriers[0].points, 5);
    assert.ok(engine.cast(game, sakura, 1, kiba));
    assert.equal(kiba.hp, 100);
    assert.ok(engine.cast(game, sasuke, 0, kakuzu));
    assert.deepEqual([kakuzu.hp, ally.hp, naruto.hp], [75, 100, 100]);
    nextRound(game);
    assert.ok(engine.options(game, sasuke, 0).includes(ally));
});

test('Earth Grudge Threads grows per cast and only heals Kakuzu on a kill', () => {
    const { game, kakuzu, sasuke, kiba, sakura } = battle();
    kakuzu.hp = 50;
    assert.ok(engine.cast(game, kakuzu, 1, sasuke));
    assert.equal(sasuke.hp, 85);
    assert.equal(kakuzu.hp, 50);
    nextRound(game);
    kiba.hp = 20;
    assert.ok(engine.cast(game, kakuzu, 1, kiba));
    assert.equal(kiba.hp, 0);
    assert.equal(kakuzu.hp, 70);
    nextRound(game);
    assert.ok(engine.cast(game, kakuzu, 1, sakura));
    assert.equal(sakura.hp, 75);
});

test('Masks alternate retaliation and own-cast attacks and expire after three turns', () => {
    const { game, kakuzu, sasuke, kiba, sakura } = battle();
    assert.ok(engine.cast(game, kakuzu, 2, sasuke));
    assert.equal(sasuke.hp, 80);
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, kakuzu));
    assert.equal(sasuke.hp, 65);
    assert.ok(engine.cast(game, kiba, 0, kakuzu));
    assert.equal(kiba.hp, 80);
    assert.ok(engine.cast(game, sakura, 1, kiba));
    assert.equal(sakura.hp, 100);
    engine.end(game);
    assert.ok(engine.cast(game, kakuzu, 3, kakuzu));
    assert.ok(engine.effect(game, kakuzu, 'invulnerable'));
    assert.equal(sasuke.hp, 50);
    nextRound(game);
    assert.ok(engine.cast(game, kakuzu, 1, sakura));
    assert.equal(sasuke.hp, 40); // Sasuke awakened at 50 HP and reduces the piercing hit by 10.
    assert.equal(sakura.hp, 85);
    nextRound(game);
    assert.equal(engine.effect(game, kakuzu, 'monsterMasks'), undefined);
    assert.ok(engine.cast(game, kakuzu, 1, sakura));
    assert.equal(sasuke.hp, 40);
    assert.equal(sakura.hp, 65);
});
