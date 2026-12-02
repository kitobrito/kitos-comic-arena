'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-twin-dragons-guy-test-secret';
require('../server');
const publishNews = require('../shinobi-twin-dragons-news.cjs');

const engine = () => globalThis.ShinobiCombat;
const team = (...ids) => ids.map(id => '/chars/' + id);
// With () => 0.5 both nunchaku strikes pick the middle enemy (Hinata), so every skill triggers the combo.
const battle = (random = () => 0.5) => engine().create([
    team('twin-dragons-might-guy', 'uzumaki-naruto', 'haruno-sakura'),
    team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
], random);
// Alternates low and high rolls, so the two nunchaku strikes always land on different enemies.
const alternating = () => { let low = false; return () => (low = !low) ? 0.1 : 0.9; };

test('Twin Dragons Might Guy is in the catalog right after Shinobi War Might Guy, with a Sannin unlock mission', () => {
    const roster = globalThis.shinobiRoster.roster;
    const index = roster.findIndex(fighter => fighter.id === '/chars/twin-dragons-might-guy');
    const guy = roster[index];
    assert.equal(guy.name, 'Twin Dragons Might Guy');
    assert.equal(roster[index - 1].id, '/chars/shinobi-war-might-guy-(s)');
    assert.equal(guy.unlock, 'Mission: The Twin Dragons');
    const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-twin-dragons');
    assert.deepEqual(mission.unlocks, ['/chars/twin-dragons-might-guy']);
    assert.deepEqual(mission.requirements, ['Rank: At least Sannin']);
    // Mission progress matches these names against the roster exactly.
    const [, names] = /^Win \d+ battles with (.+)\.$/.exec(mission.objectives[0]);
    assert.deepEqual(names.split(' or ').map(name => roster.find(fighter => fighter.name === name)?.id),
        ['/chars/maito-gai', '/chars/shinobi-war-might-guy-(s)']);
    assert.deepEqual(guy.skills.map(skill => skill.name), ['Dragon’s Bite', 'Dragon’s Wings', 'Dragon’s Claws',
        'Dragon’s Tail', 'Passive: Twin Dragons Nunchaku']);
    assert.ok(engine().ready.has(guy.id));
    assert.equal(globalThis.ShinobiRoles.role(guy), 'Bruiser');
    const game = battle();
    const [fighter] = game.teams[0];
    assert.deepEqual([0, 1, 2, 3].map(index => engine().skillCosts(game, fighter, index)),
        [['bloodline'], ['bloodline'], ['taijutsu', 'bloodline'], ['random']]);
});

test('Dragon’s Bite: 20 damage, 10 unpierceable damage reduction, and +5 nunchaku damage', () => {
    const game = battle();
    const [guy] = game.teams[0];
    const [sasuke, hinata] = game.teams[1];
    assert.equal(engine().cast(game, guy, 0, sasuke, { prepaid: true }), true);
    assert.equal(sasuke.hp, 80);
    assert.equal(hinata.hp, 80, 'two nunchaku strikes of 5 + 5');
    assert.equal(engine().effect(game, guy, 'hardGuard'), 10);
    engine().end(game);
    assert.equal(engine().effect(game, guy, 'hardGuard'), 10, 'lasts through the enemy turn');
    engine().end(game);
    assert.equal(engine().effect(game, guy, 'hardGuard'), undefined);
});

test('Dragon’s Wings reflects physical and chakra skills but not mental ones, and powers the nunchaku for 2 turns', () => {
    const game = battle();
    const [guy] = game.teams[0];
    const [sasuke, hinata] = game.teams[1];
    assert.equal(engine().cast(game, guy, 1, guy, { prepaid: true }), true);
    assert.equal(hinata.hp, 80, 'nunchaku strikes for 5 + 5 twice');
    engine().end(game);
    const before = { guy: guy.hp, sasuke: sasuke.hp };
    assert.equal(engine().cast(game, sasuke, 0, guy, { prepaid: true }), true);
    assert.equal(guy.hp, before.guy, 'Lion Combo is reflected');
    assert.ok(sasuke.hp < before.sasuke, 'Sasuke takes his own Lion Combo');
    engine().end(game);
    assert.equal(engine().effect(game, guy, 'wingsNunchaku'), 5, 'the bonus is still up on Guy’s next turn');
    engine().end(game);
    engine().end(game);
    assert.equal(engine().effect(game, guy, 'wingsNunchaku'), undefined);
});

test('Dragon’s Claws strips defense and damage reduction, deals 20 twice, fully stuns, and adds +10 nunchaku damage', () => {
    const game = battle();
    const [guy] = game.teams[0];
    const [sasuke, hinata] = game.teams[1];
    sasuke.shields = 30;
    sasuke.modifiers.push({ until: Infinity, reduction: 10 });
    assert.equal(engine().cast(game, guy, 2, sasuke, { prepaid: true }), true);
    assert.equal(sasuke.shields, 0);
    assert.equal(sasuke.hp, 60, '20 damage twice');
    assert.deepEqual(engine().effect(game, sasuke, 'stun'), ['all']);
    assert.equal(hinata.hp, 70, 'two nunchaku strikes of 5 + 10');
    const split = battle(alternating());
    const [plain] = split.teams[0];
    assert.equal(engine().cast(split, plain, 2, split.teams[1][0], { prepaid: true }), true);
    assert.equal(engine().cooldownRemaining(game, guy, 2), engine().cooldownRemaining(split, plain, 2) - 1,
        'the combo lowers the fresh cooldown by 1 turn');
});

test('Dragon’s Tail makes Guy invulnerable for 1 turn', () => {
    const game = battle();
    const [guy] = game.teams[0];
    assert.equal(engine().cast(game, guy, 3, guy, { prepaid: true }), true);
    assert.ok(engine().effect(game, guy, 'invulnerable'));
});

test('Twin Dragons Nunchaku: the combo only triggers when both strikes hit the same enemy', () => {
    const split = battle(alternating());
    const [guy] = split.teams[0];
    const [sasuke, hinata, kiba] = split.teams[1];
    assert.equal(engine().cast(split, guy, 3, guy, { prepaid: true }), true);
    assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp].sort((a, b) => a - b), [95, 95, 100]);
    assert.equal(guy.shields, 0);

    const combo = battle();
    const [twin] = combo.teams[0];
    assert.equal(engine().cast(combo, twin, 3, twin, { prepaid: true }), true);
    assert.equal(combo.teams[1][1].hp, 90);
    assert.equal(engine().cooldownRemaining(combo, twin, 3), engine().cooldownRemaining(split, guy, 3) - 1,
        'active cooldowns drop by 1 turn');
    assert.equal(twin.shields, 5, 'permanent destructible defense');
    combo.teams[1].forEach((enemy, slot) => { if (slot !== 1) enemy.hp = 0; });
    for (let turn = 0; turn < 8; turn++) engine().end(combo);
    assert.equal(twin.shields, 5, 'the defense does not expire');
});

test('The Twin Dragons Might Guy news post is a Shinobi post naming real skills', async () => {
    const saved = [];
    const news = { updateOne: async (_query, update) => saved.push(update) };
    const appState = { findOne: async () => null, updateOne: async () => {} };
    await publishNews(news, appState, function ObjectId(id) { this.id = id; });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].$setOnInsert.arena, 'shinobi');
    assert.match(saved[0].$set.title, /Twin Dragons Might Guy/);
    const roster = globalThis.shinobiRoster.roster;
    const changes = saved[0].$set.blocks.filter(block => block.type === 'character');
    assert.deepEqual(changes.map(change => change.id), ['/chars/twin-dragons-might-guy', '/chars/shinobi-war-might-guy-(s)']);
    for (const change of changes) {
        const fighter = roster.find(entry => entry.id === change.id);
        for (const name of change.skills) assert.ok(fighter.skills.some(skill => skill.name === name), `${fighter.name}: ${name}`);
    }

    const published = [];
    await publishNews({ updateOne: async () => published.push(true) },
        { findOne: async () => ({ key: 'done' }), updateOne: async () => {} }, function ObjectId() {});
    assert.equal(published.length, 0, 'publishes only once per key');
});
