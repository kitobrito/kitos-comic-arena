'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function battle() {
    const game = engine.create([
        ['/chars/et-mokuton-madara-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
        ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
    ], () => 0.5);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    return { game, madara: game.teams[0][0], enemies: game.teams[1] };
}

test('Sleeping Forest Pollen: all enemies, 5 affliction a turn for 3 turns, costs 1 genjutsu and 1 random', () => {
    const { game, madara, enemies } = battle();
    assert.ok(engine.cast(game, madara, 0, 'all enemies')); // Deep Forest Emergence
    engine.end(game);
    engine.end(game);
    assert.equal(engine.skillFor(game, madara, 0).name, 'Sleeping Forest Pollen');
    assert.deepEqual(engine.skillCosts(game, madara, 0), ['genjutsu', 'random']);
    assert.deepEqual(engine.options(game, madara, 0), ['all enemies']);
    const before = enemies.map(enemy => enemy.hp);
    enemies[1].effects.hardGuard = { until: game.turn + 9, value: 20 };
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    // Deep Forest Emergence's 5 a turn lands on Madara's turns too; compare against the Pollen-free damage.
    const pollen = enemies.map((enemy, i) => before[i] - enemy.hp);
    assert.deepEqual(pollen, [5, 5, 5], 'affliction goes through reduction');
    // Using a physical skill stuns that class next turn.
    engine.end(game);
    assert.ok(engine.cast(game, enemies[0], 0, game.teams[0][1]));
    engine.end(game);
    engine.end(game);
    assert.ok(engine.effect(game, enemies[0], 'stun')?.includes('physical'));
});

test('Sleeping Forest Pollen skips enemies already affected, and can’t be used when every enemy is', () => {
    const { game, madara, enemies } = battle();
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    engine.end(game);
    engine.end(game);
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    engine.end(game);
    engine.end(game);
    assert.deepEqual(engine.options(game, madara, 0), [], 'everyone is already affected');
});

test('Sleeping Forest Pollen also stuns affliction skills used by affected enemies', () => {
    const game = engine.create([
        ['/chars/et-mokuton-madara-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
        ['/chars/aburame-shino', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
    ], () => 0.5);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [madara, naruto] = game.teams[0];
    const [shino] = game.teams[1];
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    engine.end(game);
    engine.end(game);
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    engine.end(game);
    // Chakra Leach: an affliction skill.
    assert.ok(engine.cast(game, shino, 0, naruto));
    engine.end(game);
    engine.end(game);
    assert.ok(engine.effect(game, shino, 'stun')?.includes('affliction'));
    assert.equal(engine.options(game, shino, 0).length, 0, 'Chakra Leach is stunned');
});

test('ET Mokuton Madara is now Edo Tensei Wood Style Madara (S); missions follow the new name', () => {
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/et-mokuton-madara-(s)');
    assert.equal(fighter.name, 'Edo Tensei Wood Style Madara (S)');
    const missions = globalThis.ShinobiMissions.missions;
    const rinnegan = missions.find(entry => entry.id === '/mission/the-rinnegan-awakened');
    assert.ok(rinnegan.rules[0].fighters.includes('/chars/et-mokuton-madara-(s)'), 'the Rinnegan mission still counts his wins');
    const forest = missions.find(entry => entry.unlocks.includes('/chars/et-mokuton-madara-(s)'));
    assert.equal(globalThis.ShinobiMissions.rankOf(forest), 7, 'unchanged: Jinchuuriki');
});
