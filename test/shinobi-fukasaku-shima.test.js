'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const fukasakuId = '/chars/fukasaku-(s)';
const shimaId = '/chars/shima-(s)';

function battle(third = '/chars/uzumaki-naruto') {
    const game = engine.create([
        [fukasakuId, shimaId, third],
        ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura'],
    ], () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[fukasaku, shima, ally], [sasuke, kiba, sakura]] = game.teams;
    return { game, fukasaku, shima, ally, sasuke, kiba, sakura };
}
const nextRound = game => { engine.end(game); engine.end(game); };
const chakraTotal = (game, side) => Object.values(game.chakra[side]).reduce((sum, count) => sum + count, 0);

test('The old combined character is replaced by Fukasaku (S) and Shima (S), unlocked together by their mission', () => {
    const { roster } = globalThis.shinobiRoster;
    assert.ok(!roster.some(fighter => fighter.id === '/chars/fukasaku-and-shima-(s)'));
    const index = roster.findIndex(fighter => fighter.id === fukasakuId);
    assert.equal(roster[index + 1].id, shimaId);
    assert.equal(roster[index].pair, shimaId);
    assert.equal(roster[index + 1].pair, fukasakuId);
    assert.ok(engine.ready.has(fukasakuId) && engine.ready.has(shimaId));
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/the-sages-of-mount-myoboku');
    assert.deepEqual(mission.unlocks, [fukasakuId, shimaId]);
    assert.ok(missions.missionOnlyCharacters.has(fukasakuId) && missions.missionOnlyCharacters.has(shimaId));
    assert.equal(missions.owned(fukasakuId), false);
    assert.equal(missions.owned(shimaId), false);
    for (const fighter of [roster[index], roster[index + 1]]) {
        for (const image of fighter.images.concat(fighter.skills.flatMap(skill => skill.images)).filter(image => image.kind !== 'page-energy')) {
            assert.ok(fs.existsSync(path.join(directory, globalThis.shinobiRoster.art[image.asset])), fighter.name);
        }
    }
});

test('The Sages must be in a squad together and take two of its three slots', () => {
    assert.equal(engine.validTeam([fukasakuId, shimaId, '/chars/uzumaki-naruto']), true);
    assert.equal(engine.validTeam([fukasakuId, '/chars/haruno-sakura', '/chars/uzumaki-naruto']), false);
    assert.equal(engine.validTeam([shimaId, '/chars/haruno-sakura', '/chars/uzumaki-naruto']), false);
    assert.throws(() => engine.create([
        [fukasakuId, '/chars/haruno-sakura', '/chars/uzumaki-naruto'],
        ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura'],
    ]), /paired/);
    // Random squads (bots) always keep the pair together.
    const pool = [fukasakuId, shimaId, '/chars/uzumaki-naruto', '/chars/haruno-sakura'];
    for (let seed = 0; seed < 40; seed++) {
        let state = seed + 1;
        const random = () => ((state = (state * 16807) % 2147483647) / 2147483647);
        const team = engine.randomTeam(random, pool);
        assert.equal(team.length, 3);
        assert.ok(engine.validTeam(team), team.join());
    }
    for (let round = 0; round < 200; round++) assert.ok(engine.validTeam(engine.randomTeam()));
});

test('Skill costs match the skill cards', () => {
    const { game, fukasaku, shima } = battle();
    assert.deepEqual([0, 1, 2, 3].map(index => engine.skillCosts(game, fukasaku, index)),
        [['ninjutsu'], ['bloodline'], ['bloodline', 'random'], []]);
    assert.deepEqual([0, 1, 2, 3].map(index => engine.skillCosts(game, shima, index)),
        [['taijutsu'], ['genjutsu'], ['genjutsu', 'random'], []]);
});

test('Fighting Tongue Bind pierces invulnerability and lets Fighting Tongue Slash strip helpful skills', () => {
    const { game, fukasaku, shima, sasuke, kiba } = battle();
    assert.ok(engine.cast(game, fukasaku, 0, kiba));
    assert.equal(kiba.hp, 80);
    sasuke.effects.invulnerable = { until: game.turn + 5, value: true };
    assert.ok(engine.cast(game, shima, 0, sasuke));
    assert.equal(sasuke.hp, 80);
    nextRound(game);
    delete sasuke.effects.invulnerable;
    // Shima binds first, then Fukasaku slashes the bound enemy the same turn.
    sasuke.shields = 30;
    sasuke.effects.counterGuard = { until: game.turn + 5, value: true, origin: { harmful: false } };
    assert.ok(engine.cast(game, shima, 0, sasuke));
    assert.deepEqual([sasuke.hp, sasuke.shields], [80, 10]);
    assert.ok(engine.cast(game, fukasaku, 0, sasuke));
    assert.equal(sasuke.hp, 65, 'bound: 25 damage (10 into the remaining defense)');
    assert.ok(!sasuke.effects.counterGuard, 'helpful statuses removed');
    assert.equal(sasuke.shields, 0, 'helpful skills removed');
});

test('Frog Song alone deals 10 affliction for 2 turns', () => {
    const { game, fukasaku, kiba } = battle();
    assert.ok(engine.cast(game, fukasaku, 1, kiba));
    assert.equal(kiba.hp, 90);
    nextRound(game);
    assert.equal(kiba.hp, 80);
    nextRound(game);
    assert.equal(kiba.hp, 80);
});

test('Frog Song and Frog Chant on the same enemy the same turn become one Song of the Frogs', () => {
    const { game, fukasaku, shima, kiba } = battle();
    const before = chakraTotal(game, 1);
    assert.ok(engine.cast(game, fukasaku, 1, kiba));
    assert.ok(engine.cast(game, shima, 1, kiba));
    assert.equal(kiba.hp, 75, '25 affliction on the first turn, not 10 + 10');
    assert.equal(chakraTotal(game, 1), before - 1);
    assert.ok(game.log.some(line => /Song of the Frogs/.test(line)));
    nextRound(game);
    assert.equal(kiba.hp, 50);
    nextRound(game);
    assert.equal(kiba.hp, 50, 'lasts only 2 turns');
});

test('Frog Song and Frog Chant on different enemies stay separate', () => {
    const { game, fukasaku, shima, kiba, sasuke } = battle();
    assert.ok(engine.cast(game, fukasaku, 1, kiba));
    assert.ok(engine.cast(game, shima, 1, sasuke));
    assert.deepEqual([kiba.hp, sasuke.hp], [90, 90]);
    nextRound(game);
    assert.deepEqual([kiba.hp, sasuke.hp], [80, 80]);
});

test('Toad Confrontation Chant takes hold after 2 turns if the Sage was not stunned', () => {
    const { game, shima, fukasaku, sasuke, kiba, sakura } = battle();
    assert.ok(engine.cast(game, shima, 2, 'all enemies'));
    assert.ok(engine.cast(game, fukasaku, 2, 'all enemies'));
    assert.ok(!engine.effect(game, sasuke, 'harmStun'));
    nextRound(game);
    assert.ok(!engine.effect(game, sasuke, 'harmStun'), 'still chanting');
    engine.end(game);
    engine.end(game);
    for (const enemy of [sasuke, kiba, sakura]) {
        assert.ok(engine.effect(game, enemy, 'harmStun'), enemy.fighter.name);
        assert.ok(engine.effect(game, enemy, 'supportStun'), enemy.fighter.name);
        assert.ok(engine.effect(game, enemy, 'exposed'), enemy.fighter.name);
    }
    // ...for 2 turns.
    nextRound(game);
    assert.ok(engine.effect(game, sasuke, 'harmStun'));
    nextRound(game);
    assert.ok(!engine.effect(game, sasuke, 'harmStun'));
});

test('Stunning a Sage during the chant cancels it', () => {
    const { game, shima, fukasaku, sasuke } = battle();
    assert.ok(engine.cast(game, shima, 2, 'all enemies'));
    engine.end(game);
    // The enemy stuns Shima for 1 turn on their turn.
    shima.effects.stun = { until: game.turn + 1, value: ['all'] };
    engine.end(game);
    nextRound(game);
    assert.ok(!engine.effect(game, sasuke, 'harmStun'));
    assert.ok(game.log.some(line => /Chant was cancelled/.test(line)));
    assert.ok(!engine.effect(game, shima, 'toadConfrontationChant'));
    void fukasaku;
});

test('Chakra Replenishment heals 10, or 20 / 10 more and 1 shared chakra when both use it the same turn', () => {
    const solo = battle();
    solo.fukasaku.hp = 50;
    assert.ok(engine.cast(solo.game, solo.fukasaku, 3, solo.fukasaku));
    assert.equal(solo.fukasaku.hp, 60);
    const { game, fukasaku, shima } = battle();
    fukasaku.hp = 50;
    shima.hp = 50;
    const before = chakraTotal(game, 0);
    assert.ok(engine.cast(game, fukasaku, 3, fukasaku));
    assert.ok(engine.cast(game, shima, 3, shima));
    assert.equal(fukasaku.hp, 70);
    assert.equal(shima.hp, 70);
    assert.equal(chakraTotal(game, 0), before + 1);
});

test('The server rejects a squad with only one Sage and bots pick valid squads', () => {
    const source = fs.readFileSync(path.join(__dirname, '../shinobi-router.cjs'), 'utf8');
    assert.match(source, /engine\.validTeam\(team\)/);
    assert.match(source, /engine\.randomTeam\(\)/);
    assert.match(source, /must be in the squad together/);
    assert.match(source, /'fukasaku-shima-content\.js'/);
});
