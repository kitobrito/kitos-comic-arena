'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/akatsuki-sasuke';

function battle() {
    const game = engine.create([[id, '/chars/aburame-shino', '/chars/uzumaki-naruto'],
        ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/inuzuka-kiba']], () => 0);
    const [[sasuke, shino], [enemy, sakura, kiba]] = game.teams;
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    return { game, sasuke, shino, enemy, sakura, kiba };
}
const cast = (game, user, slot, target) => assert.ok(engine.cast(game, user, slot, target, { prepaid: true }), 'cast slot ' + slot);
const round = game => { engine.end(game); engine.end(game); };

test('Akatsuki Sasuke is a separate fighter with the supplied portrait, mission art and an Akatsuki unlock', () => {
    const { roster, art } = globalThis.shinobiRoster;
    const index = roster.findIndex(fighter => fighter.id === id);
    assert.equal(roster[index - 1].id, '/chars/mangekyou-sasuke-(s)');
    assert.equal(roster[index].name, 'Sasuke Uchiha (Akatsuki)');
    assert.equal(art[roster[index].images[0].asset], 'art/akatsuki-sasuke/portrait.png');
    assert.deepEqual(roster[index].skills.map(skill => skill.name), ['Wild Amaterasu', 'Mangekyou Genjutsu',
        'Amaterasu Mastery', 'Channeled Chidori', 'Amaterasu Burnout']);
    const mission = globalThis.ShinobiMissions.missions.find(entry => entry.unlocks.includes(id));
    assert.equal(globalThis.ShinobiMissions.rankOf(mission), 8);
    assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6, fighters: ['/chars/hebi-sasuke-(s)'] }]);
    assert.equal(art[mission.image.asset], 'art/akatsuki-sasuke/mission.png');
    const { game, sasuke } = battle();
    assert.equal(engine.slotCount(game, sasuke), 4);
    assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, sasuke, slot)),
        [['bloodline'], ['random'], ['random'], ['ninjutsu']]);
});

test('Wild Amaterasu picks a random eligible enemy and grows by 10 on each resolved use', () => {
    const { game, sasuke, enemy, kiba } = battle();
    cast(game, sasuke, 0, kiba);
    assert.equal(enemy.hp, 90);
    assert.equal(kiba.hp, 100);
    round(game);
    cast(game, sasuke, 0, kiba);
    assert.equal(enemy.hp, 70);
    round(game);
    cast(game, sasuke, 0, kiba);
    assert.equal(enemy.hp, 40);
});

test('Amaterasu Mastery grants Shield and lets Sasuke aim two uses, applying a 5-damage burn and reduced healing', () => {
    const { game, sasuke, enemy, sakura, kiba } = battle();
    cast(game, sasuke, 2, sasuke);
    assert.equal(sasuke.barriers[0].points, 25);
    assert.equal(sasuke.barriers[0].until, Infinity);
    round(game);
    cast(game, sasuke, 0, kiba);
    assert.equal(kiba.hp, 85);
    assert.equal(enemy.hp, 100);
    engine.end(game);
    cast(game, sakura, 1, kiba);
    assert.equal(kiba.hp, 90, 'a 20-point heal restores 5');
    engine.end(game);
    assert.equal(kiba.hp, 85, 'the second Burnout tick deals 5');
    cast(game, sasuke, 0, sakura);
    assert.equal(sakura.hp, 75, 'still aims on the second turn');
    round(game);
    cast(game, sasuke, 0, kiba);
    assert.equal(enemy.hp, 70, 'aiming expires after two turns');
    assert.equal(engine.effect(game, kiba, 'healingReduction'), undefined);
});

test('Mangekyou Genjutsu fully stuns, freezes cooldowns and increases incoming affliction by 5', () => {
    const { game, sasuke, shino, enemy } = battle();
    enemy.cooldown[0] = 8;
    cast(game, sasuke, 1, enemy);
    cast(game, shino, 0, enemy);
    assert.equal(enemy.hp, 75);
    engine.end(game);
    assert.equal(engine.options(game, enemy, 1).length, 0);
    engine.end(game);
    assert.equal(enemy.cooldown[0], 10);
    assert.equal(engine.effect(game, enemy, 'akatsukiAfflictionExposure'), 5);
    round(game);
    assert.equal(engine.effect(game, enemy, 'akatsukiAfflictionExposure'), undefined);
});

test('Channeled Chidori counters each attacker and removes one turn of cooldown per counter', () => {
    const { game, sasuke, enemy, kiba } = battle();
    sasuke.cooldown[1] = 12;
    cast(game, sasuke, 3, sasuke);
    assert.ok(engine.statuses(game, sasuke).every(status => status.name !== 'Channeled Chidori'));
    engine.end(game);
    cast(game, enemy, 0, sasuke);
    cast(game, kiba, 0, sasuke);
    assert.equal(sasuke.hp, 100);
    assert.equal(enemy.hp, 85);
    assert.equal(kiba.hp, 85);
    assert.equal(sasuke.cooldown[1], 8);
});
