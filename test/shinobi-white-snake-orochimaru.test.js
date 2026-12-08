'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/white-snake-orochimaru-(s)';

function battle(random = () => 0) {
    const enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura'];
    const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/hyuuga-hinata'], enemies], random);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[orochimaru], [sasuke, kiba, sakura]] = game.teams;
    return { game, orochimaru, sasuke, kiba, sakura };
}
const nextRound = game => { engine.end(game); engine.end(game); };
const stunned = (game, unit) => engine.effect(game, unit, 'stun') ?? [];

test('White Snake Orochimaru (S) is in the roster, battle-ready, and unlocked by his new mission', () => {
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === id);
    assert.equal(fighter.name, 'White Snake Orochimaru (S)');
    assert.deepEqual(fighter.skills.map(skill => skill.name),
        ['White Snake Bite', 'White Serpent Assault', 'Living Corpse Reanimation', 'Snake Shield', 'Toxic Blood']);
    assert.ok(engine.ready.has(id));
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/the-true-form-of-the-white-snake');
    assert.deepEqual(mission.unlocks, [id]);
    assert.ok(missions.newCharacters.has(id));
    assert.equal(missions.owned(id), false);
    const art = globalThis.shinobiRoster.art;
    for (const image of fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image])
        .filter(image => image.kind !== 'page-energy')) {
        assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
    }
    const { game, orochimaru } = battle();
    assert.deepEqual([0, 1, 2, 3].map(index => engine.skillCosts(game, orochimaru, index)),
        [['taijutsu', 'random'], ['genjutsu'], ['bloodline', 'genjutsu', 'random'], ['random']]);
});

test('White Snake Bite deals 25, heals 25 and gives 2 Neurotoxin stacks', () => {
    const { game, orochimaru, kiba } = battle();
    orochimaru.hp = 50;
    assert.ok(engine.cast(game, orochimaru, 0, kiba));
    assert.equal(kiba.hp, 75);
    assert.equal(orochimaru.hp, 75);
    assert.equal(kiba.neurotoxin, 2);
    assert.ok(engine.effect(game, kiba, 'neurotoxin'));
    assert.equal(stunned(game, kiba).length, 0);
});

test('Every third Neurotoxin stack stuns non-mental skills through the enemy’s next turn', () => {
    const { game, orochimaru, kiba } = battle();
    assert.ok(engine.cast(game, orochimaru, 0, kiba));
    nextRound(game);
    assert.ok(engine.cast(game, orochimaru, 0, kiba));
    assert.equal(kiba.neurotoxin, 4);
    assert.deepEqual(stunned(game, kiba), ['non-mental'], 'stack 3 stunned');
    engine.end(game);
    assert.deepEqual(stunned(game, kiba), ['non-mental'], 'still stunned on Kiba’s turn');
    engine.end(game);
    engine.end(game);
    assert.equal(stunned(game, kiba).length, 0, 'gone after 1 turn');
});

test('White Serpent Assault hits all enemies for 2 turns, plus 5 affliction per stack', () => {
    const { game, orochimaru, sasuke, kiba, sakura } = battle();
    kiba.neurotoxin = 2;
    assert.ok(engine.cast(game, orochimaru, 1, 'all enemies'));
    assert.deepEqual([sasuke.hp, kiba.hp, sakura.hp], [95, 85, 95]);
    nextRound(game);
    assert.deepEqual([sasuke.hp, kiba.hp, sakura.hp], [90, 70, 90]);
    nextRound(game);
    assert.deepEqual([sasuke.hp, kiba.hp, sakura.hp], [90, 70, 90], 'only 2 turns');
});

test('Living Corpse Reanimation steals 15 health and adds a stack each turn for 3 turns, stunning helpful skills', () => {
    const { game, orochimaru, kiba } = battle();
    orochimaru.hp = 40;
    assert.ok(engine.cast(game, orochimaru, 2, kiba));
    assert.equal(kiba.hp, 85);
    assert.equal(orochimaru.hp, 55);
    assert.equal(kiba.neurotoxin, 1);
    assert.ok(engine.effect(game, kiba, 'supportStun'));
    assert.ok(engine.effect(game, orochimaru, 'livingCorpseReanimation'), 'his reanimation portrait shows');
    nextRound(game);
    assert.deepEqual([kiba.hp, orochimaru.hp, kiba.neurotoxin], [70, 70, 2]);
    nextRound(game);
    assert.deepEqual([kiba.hp, orochimaru.hp, kiba.neurotoxin], [55, 85, 3]);
    assert.deepEqual(stunned(game, kiba), ['non-mental']);
    nextRound(game);
    assert.equal(kiba.hp, 55, 'only 3 turns');
    assert.ok(!engine.effect(game, kiba, 'supportStun'));
    assert.ok(!engine.effect(game, orochimaru, 'livingCorpseReanimation'));
    assert.equal(engine.skillFor(game, orochimaru, 2).name, 'Living Corpse Reanimation', 'no body taken');
});

test('Stunning Orochimaru during Living Corpse Reanimation ends it', () => {
    const { game, orochimaru, kiba } = battle();
    assert.ok(engine.cast(game, orochimaru, 2, kiba));
    engine.end(game);
    orochimaru.effects.stun = { until: game.turn + 1, value: ['all'] };
    engine.end(game);
    nextRound(game);
    assert.equal(kiba.hp, 85, 'no more health stolen');
    assert.ok(!engine.effect(game, kiba, 'supportStun'), 'the helpful-skill stun ends with it');
    assert.ok(!engine.effect(game, orochimaru, 'livingCorpseReanimation'));
});

test('If Living Corpse Reanimation kills the target, its slot becomes their skills, picked at random each turn', () => {
    let seed = 7;
    const { game, orochimaru, kiba } = battle(() => ((seed = (seed * 16807) % 2147483647) / 2147483647));
    kiba.hp = 25;
    assert.ok(engine.cast(game, orochimaru, 2, kiba));
    nextRound(game);
    assert.equal(kiba.hp, 0);
    assert.ok(game.log.some(line => /took over Inuzuka Kiba's body/.test(line)));
    const kibaSkills = kiba.fighter.skills.slice(0, 4).map(skill => skill.name);
    const seen = new Set();
    for (let round = 0; round < 12; round++) {
        const skill = engine.skillFor(game, orochimaru, 2);
        assert.ok(kibaSkills.includes(skill.name), skill.name);
        seen.add(skill.name);
        nextRound(game);
    }
    assert.ok(seen.size > 1, 'the skill changes between turns');
    // The stolen skill keeps its own chakra cost and can be used (usable straight away: the slot's cooldown is reset).
    const { game: fresh, orochimaru: oro, kiba: victim, sasuke } = battle();
    victim.hp = 15;
    assert.ok(engine.cast(fresh, oro, 2, victim));
    assert.equal(victim.hp, 0);
    nextRound(fresh);
    assert.equal(engine.cooldownRemaining(fresh, oro, 2), 0);
    const stolen = engine.skillFor(fresh, oro, 2);
    const own = victim.fighter.skills.find(skill => skill.name === stolen.name);
    assert.deepEqual(engine.skillCosts(fresh, oro, 2).length, own.images.filter(ref => ref.kind === 'page-energy').length);
    const targets = engine.options(fresh, oro, 2);
    assert.ok(targets.length, 'usable');
    const target = targets.includes(sasuke) ? sasuke : targets[0];
    assert.ok(engine.cast(fresh, oro, 2, target));
});

test('Snake Shield gives 20 hidden defense; breaking it gives every enemy a stack', () => {
    const { game, orochimaru, sasuke, kiba, sakura } = battle();
    assert.ok(engine.cast(game, orochimaru, 3, orochimaru));
    assert.equal(engine.statuses(game, orochimaru).length, 0, 'invisible');
    engine.end(game);
    // Sasuke hits him with a skill dealing more than 20: the shield takes the first 20 and breaks.
    const index = [0, 1, 2, 3].find(skill => engine.options(game, sasuke, skill).includes(orochimaru) &&
        engine.cast(game, sasuke, skill, orochimaru));
    assert.notEqual(index, undefined);
    const dealt = 100 - orochimaru.hp;
    assert.ok(dealt > 0, 'went past the shield');
    for (const enemy of [kiba, sakura]) assert.equal(enemy.neurotoxin, 1, enemy.fighter.name);
    assert.equal(sasuke.neurotoxin, 2, 'shield stack + Toxic Blood stack');
});

test('Toxic Blood: an enemy skill that takes his health gives its user 1 stack (once per skill, not for old effects)', () => {
    const { game, orochimaru, sasuke } = battle();
    engine.end(game);
    const hp = orochimaru.hp;
    const index = [0, 1, 2, 3].find(skill => engine.options(game, sasuke, skill).includes(orochimaru) &&
        engine.cast(game, sasuke, skill, orochimaru) && orochimaru.hp < hp);
    assert.notEqual(index, undefined);
    assert.equal(sasuke.neurotoxin, 1);
});

test('A third stack given on the enemy’s own turn (Toxic Blood) still stuns them on their next turn', () => {
    const { game, orochimaru, sasuke } = battle();
    sasuke.neurotoxin = 2;
    engine.end(game);
    const hp = orochimaru.hp;
    [0, 1, 2, 3].find(skill => engine.options(game, sasuke, skill).includes(orochimaru) &&
        engine.cast(game, sasuke, skill, orochimaru) && orochimaru.hp < hp);
    assert.equal(sasuke.neurotoxin, 3);
    nextRound(game);
    assert.deepEqual(stunned(game, sasuke), ['non-mental'], 'stunned on Sasuke’s next turn');
    nextRound(game);
    assert.equal(stunned(game, sasuke).length, 0);
});
