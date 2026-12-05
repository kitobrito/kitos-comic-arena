'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = name => '/chars/' + name;

function battle() {
    const game = engine.create([
        ['chiriku-(s)', 'haruno-sakura', 'uzumaki-naruto'].map(id),
        ['uchiha-sasuke', 'inuzuka-kiba', 'haruno-sakura'].map(id),
    ], () => 0);
    const [chiriku, sakura] = game.teams[0];
    const [sasuke, kiba, enemySakura] = game.teams[1];
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    return { game, chiriku, sakura, sasuke, kiba, enemySakura };
}

test('Chiriku enters Rage with one reflection and cannot be stunned in Rage', () => {
    const { game, chiriku, sasuke, kiba, enemySakura } = battle();
    assert.ok(engine.cast(game, chiriku, 0, sasuke));
    assert.equal(sasuke.hp, 70);
    assert.equal(engine.effect(game, chiriku, 'chirikuRage'), true);
    engine.end(game);
    assert.ok(engine.cast(game, kiba, 0, chiriku));
    assert.equal(chiriku.hp, 100);
    assert.ok(sasuke.hp < 70);
    assert.equal(engine.effect(game, chiriku, 'chirikuReflection'), undefined);
    assert.ok(engine.cast(game, enemySakura, 0, chiriku));
    assert.equal(engine.effect(game, chiriku, 'stun'), undefined);
    engine.end(game);
    assert.ok(engine.cast(game, chiriku, 0, sasuke));
    assert.equal(engine.effect(game, chiriku, 'chirikuReflection'), undefined);
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, chiriku));
    assert.ok(chiriku.hp < 100);
});

test('Peaceful Palm protects an ally, retaliates, and enables the enemy cast and own-turn healing', () => {
    const { game, chiriku, sakura, sasuke, kiba } = battle();
    assert.deepEqual(engine.skillCosts(game, chiriku, 1), ['genjutsu']);
    assert.ok(engine.options(game, chiriku, 1).includes(chiriku));
    assert.ok(!engine.options(game, chiriku, 1).includes(sasuke));
    assert.ok(engine.cast(game, chiriku, 1, sakura));
    chiriku.hp = 80;
    assert.equal(sakura.barriers[0].points, 15);
    engine.end(game);
    assert.equal(chiriku.hp, 80);
    assert.ok(engine.cast(game, kiba, 0, sakura));
    assert.equal(kiba.hp, 85);
    engine.end(game);
    assert.equal(chiriku.hp, 85);
    assert.ok(engine.options(game, chiriku, 1).includes(chiriku));
    assert.ok(engine.cast(game, chiriku, 1, sasuke));
    assert.equal(sasuke.hp, 85);
    assert.equal(chiriku.barriers.at(-1).points, 15);
});

test('Thousand-Armed Murder widens both skills for three following turns', () => {
    const { game, chiriku, sasuke, kiba, enemySakura } = battle();
    assert.ok(engine.cast(game, chiriku, 2, chiriku));
    assert.ok(engine.effect(game, chiriku, 'chirikuTranquility'));
    const next = () => { engine.end(game); engine.end(game); };
    next();
    assert.ok(engine.cast(game, chiriku, 0, 'all enemies'));
    assert.deepEqual([sasuke.hp, kiba.hp, enemySakura.hp], [70, 70, 70]);
    assert.ok(engine.effect(game, chiriku, 'chirikuRage'));
    assert.equal(engine.effect(game, chiriku, 'chirikuTranquility'), undefined);
    assert.ok(engine.effect(game, chiriku, 'chirikuReflection'));
    next();
    assert.ok(engine.cast(game, chiriku, 1, 'all enemies'));
    assert.ok(engine.effect(game, chiriku, 'chirikuTranquility'));
    assert.equal(engine.effect(game, chiriku, 'chirikuRage'), undefined);
    assert.deepEqual([sasuke.hp, kiba.hp, enemySakura.hp], [55, 55, 55]);
    assert.deepEqual(game.teams[0].map(ally => ally.barriers.reduce((total, layer) => total + layer.points, 0)), [15, 15, 15]);
    next();
    assert.ok(engine.options(game, chiriku, 0).includes('all enemies'));
    next();
    assert.ok(!engine.options(game, chiriku, 0).includes('all enemies'));
});

test('Thousand-Armed Murder activates Tranquility independently of the area effect duration', () => {
    const { game, chiriku } = battle();
    assert.ok(engine.cast(game, chiriku, 2, chiriku));
    for (let i = 0; i < 8; i++) engine.end(game);
    assert.equal(engine.effect(game, chiriku, 'chirikuMurder'), undefined);
    assert.ok(engine.effect(game, chiriku, 'chirikuTranquility'));
});

test('Chiriku has six catalog skills, an ANBU unlock mission, and a New Drop announcement', async () => {
    const fighter = engine.ready.get(id('chiriku-(s)'));
    assert.equal(fighter.skills.length, 6);
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/guardian-of-the-fire-temple');
    assert.equal(missions.rankOf(mission), 4);
    assert.ok(!missions.owned(fighter.id));
    assert.deepEqual(mission.unlocks, [fighter.id]);
    assert.deepEqual(mission.displayObjectives, ['Win 8 battles with Sarutobi Asuma or Sarutobi Asuma (S).']);
    const saved = [];
    await require('../shinobi-chiriku-news.cjs')({
        updateOne: async (_query, update) => saved.push(update.$set),
    }, { findOne: async () => null, updateOne: async () => {} }, function ObjectId(value) { this.id = value; });
    assert.deepEqual(saved[0].blocks.find(block => block.type === 'character'),
        { type: 'character', id: fighter.id, allSkills: true, newDrop: true });
    assert.equal(saved[0].blocks.find(block => block.type === 'image').href,
        '/shinobi-missions?mission=guardian-of-the-fire-temple');
});

test('Chiriku mission progress starts at ANBU and unlocks after eight Asuma wins', () => {
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/guardian-of-the-fire-temple');
    const profile = globalThis.ShinobiProfile;
    globalThis.ShinobiProfile = { account: { level: 20 }, save() {} };
    const win = () => missions.record({ winner: 0, startingTeams: [[id('sarutobi-asuma')], []], missionActions: [] });
    try {
        win();
        assert.equal(missions.count(mission, 0), 0);
        globalThis.ShinobiProfile.account.level = 21;
        for (let i = 0; i < 7; i++) win();
        assert.equal(missions.count(mission, 0), 7);
        assert.ok(!missions.owned(id('chiriku-(s)')));
        assert.ok(win().includes(mission));
        assert.ok(missions.owned(id('chiriku-(s)')));
        globalThis.ShinobiProfile.account.level = 1;
        assert.ok(missions.owned(id('chiriku-(s)')));
    } finally {
        globalThis.ShinobiProfile = profile;
    }
});
