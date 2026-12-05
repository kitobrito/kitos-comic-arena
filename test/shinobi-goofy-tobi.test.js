'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const express = require('express');
const { once } = require('node:events');

const directory = path.resolve(__dirname, '../.shinobi-arena');
const app = express();
const allow = (_req, _res, next) => next();
app.use('/shinobi', require('../shinobi-router.cjs')(directory, allow, () => null));

const engine = globalThis.ShinobiCombat;
const protocol = globalThis.ShinobiMatchProtocol;
const id = slug => '/chars/' + slug;
const full = () => Object.fromEntries(engine.chakraTypes.map(type => [type, 9]));

function match() {
    const game = engine.create([['goofy-tobi-(s)', 'haruno-sakura', 'uzumaki-naruto'].map(id),
        ['uzumaki-naruto', 'uchiha-sasuke', 'inuzuka-kiba'].map(id)], () => 0);
    game.chakra = [full(), full()];
    const [naruto, sasuke, kiba] = game.teams[1];
    return { game, tobi: game.teams[0][0], naruto, sasuke, kiba };
}

test('Goofy Tobi is battle-ready before Tobi, with an ANBU mission and working artwork', async t => {
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const [roster, missions, script] = await Promise.all([
        fetch(origin + '/shinobi/catalog/roster.json').then(response => response.json()),
        fetch(origin + '/shinobi/catalog/missions.json').then(response => response.json()),
        fetch(origin + '/shinobi/goofy-tobi-content.js'),
    ]);
    assert.equal(script.status, 200);
    const index = roster.characters.findIndex(fighter => fighter.id === id('goofy-tobi-(s)'));
    const fighter = roster.characters[index];
    const seriousTobi = roster.characters[index + 1];
    assert.equal(seriousTobi.name, 'Serious Tobi (S)');
    assert.equal(seriousTobi.id, id('tobi-(s)'));
    const seriousPortrait = await fetch(origin + seriousTobi.portrait);
    assert.equal(seriousPortrait.status, 200);
    assert.deepEqual(Buffer.from(await seriousPortrait.arrayBuffer()),
        require('node:fs').readFileSync(path.join(directory, 'art/serious-tobi/portrait.jpg')));
    assert.equal(fighter.rank, 'ANBU');
    assert.equal(fighter.battleReady, true);
    assert.equal(fighter.skills.length, 6);
    assert.ok(fighter.skills.every(skill => !/unique/i.test(skill.classes)));
    const mission = missions.missions.find(entry => entry.slug === 'tobi-is-a-good-boy');
    assert.equal(mission.rank, 'ANBU');
    assert.deepEqual(mission.objectives, ['Win 8 battles with Serious Tobi (S) or Deidara (S).']);
    const artwork = await Promise.all([mission.image, fighter.portrait, ...fighter.skills.map(skill => skill.image)]
        .map(url => fetch(origin + url)));
    assert.equal(artwork[0].headers.get('content-type'), 'image/jpeg');
    for (const response of artwork) {
        assert.equal(response.status, 200);
        await response.arrayBuffer();
    }
});

test('Underground Hiding blocks enemy Physical damage and mines punish new casts through invulnerability', () => {
    const { game, tobi, naruto, sasuke, kiba } = match();
    assert.ok(engine.cast(game, tobi, 3, tobi));
    engine.end(game);
    naruto.effects.invulnerable = { value: true, until: game.turn };
    assert.ok(engine.cast(game, naruto, 0, tobi));
    assert.equal(tobi.hp, 100);
    assert.equal(naruto.hp, 95);
    engine.end(game);
    assert.equal(engine.skillName(tobi, 3, game), 'Wack-a-Mole');
    assert.ok(engine.cast(game, tobi, 3, naruto));
    assert.deepEqual(engine.effect(game, naruto, 'stun'), ['all']);
    assert.ok(engine.cast(game, game.teams[0][2], 0, naruto));
    assert.equal(naruto.hp, 70);
    engine.end(game);
    assert.ok(engine.cast(game, sasuke, 0, tobi));
    assert.ok(engine.cast(game, kiba, 0, tobi));
    assert.equal(sasuke.hp, 95);
    assert.equal(kiba.hp, 95);
    engine.end(game);
    assert.ok(!engine.options(game, tobi, 3).includes(naruto));
    assert.ok(engine.options(game, tobi, 3).includes(sasuke));
    engine.end(game);
    engine.end(game);
    assert.equal(engine.skillName(tobi, 3, game), 'Underground Hiding');
});

test('Body Slip reflects the first hostile cast onto the selected enemy and stays hidden', () => {
    const { game, tobi, naruto, sasuke, kiba } = match();
    assert.ok(engine.cast(game, tobi, 1, kiba));
    assert.deepEqual(engine.statuses(game, tobi), []);
    engine.end(game);
    assert.ok(engine.cast(game, naruto, 0, tobi));
    assert.equal(kiba.hp, 80);
    assert.equal(tobi.hp, 100);
    assert.ok(engine.cast(game, sasuke, 0, tobi));
    assert.equal(tobi.hp, 70);
});

test('Frilled-Neck Lizard uses the confirmed color, steals from a mined enemy, and taxes harmful skills only', () => {
    const { game, tobi, naruto } = match();
    assert.ok(engine.cast(game, tobi, 3, tobi));
    engine.end(game);
    engine.end(game);
    const target = { side: 1, slot: 0 };
    assert.ok(protocol.apply(game, { type: 'turn', exchanges: [], random: { genjutsu: 1 },
        moves: [{ slot: 0, skill: 2, target }] }));
    assert.equal(game.chakraLosses.at(-1).type, 'genjutsu');
    assert.equal(game.chakraLosses.at(-1).kind, 'stolen');
    assert.equal(engine.skillCosts(game, naruto, 0).at(-1), 'genjutsu');
    assert.ok(!engine.skillCosts(game, naruto, 2).includes('genjutsu'));
});

test('Severed Arm Toss transfers a single harmful status to a mined enemy', () => {
    const { game, tobi, naruto } = match();
    assert.ok(engine.cast(game, tobi, 3, tobi));
    engine.end(game);
    engine.end(game);
    tobi.effects.weakness = { value: 5, until: game.turn + 3, origin: { harmful: true } };
    tobi.effects.harmTax = { value: 1, until: game.turn + 1, origin: { harmful: true } };
    assert.ok(engine.cast(game, tobi, 0, naruto));
    assert.equal(naruto.hp, 75);
    assert.equal(engine.effect(game, tobi, 'weakness'), undefined);
    assert.equal(engine.effect(game, tobi, 'harmTax'), 1);
    assert.equal(engine.effect(game, naruto, 'weakness'), 5);
    assert.equal(naruto.effects.weakness.until, game.turn + 3);
});

test('an explicit Lizard payment is reserved separately and preserved when the turn is replayed', () => {
    const { game, naruto } = match();
    const target = { side: 1, slot: 0 };
    const lizard = { slot: 0, skill: 2, target, chakraColor: 'genjutsu' };
    const punch = { slot: 1, skill: 0, target };
    const moves = [punch, lizard];
    const plan = protocol.plan(game, moves, []);
    assert.deepEqual(plan.paymentSlots, [0]);
    assert.equal(plan.pool.genjutsu, 8);
    assert.equal(protocol.plan(game, [punch, { ...lizard, chakraColor: 'random' }], []), null);
    assert.equal(protocol.plan(game, [lizard, { ...punch, chakraColor: 'bloodline' }], []), null);
    const random = { taijutsu: plan.randomCost };
    const turn = { type: 'turn', moves, exchanges: [], random };
    assert.ok(protocol.apply(game, JSON.parse(JSON.stringify(turn))));
    assert.equal(game.chakraLosses.at(-1).type, 'genjutsu');
    assert.equal(engine.skillCosts(game, naruto, 0).at(-1), 'genjutsu');

    const { game: second } = match();
    assert.ok(protocol.apply(second, { ...turn, moves: [...moves].reverse() }));
    assert.equal(second.chakraLosses.at(-1).type, 'genjutsu');
});
