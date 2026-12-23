'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'shinobi-match-test-secret';
const { app, setPersistenceCollectionsForTests } = require('../server');

test('Shinobi private match replays chakra assignments and transformations after reconnect', async (t) => {
    const players = ['first-player', 'second-player'];
    const sessionHeaders = username => ({
        cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
    });
    setPersistenceCollectionsForTests({
        users: {
            async findOne({ username }) {
                // Missions that were reset by a rework are stored under their new progress key.
                const completed = ['/mission/the-blue-beast-of-the-leaf', '/mission/blondes-have-all-the-fun']
                    .map(id => globalThis.ShinobiMissions.missions.find(mission => mission.id === id))
                    .map(mission => mission.progressKey ?? mission.id);
                return players.includes(username) ? { username, shinobiArena: { missions: { completed } } } : null;
            },
            async updateOne() {
                throw new Error('A private match must not write ranked results.');
            },
        },
    });
    t.after(() => setPersistenceCollectionsForTests());
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await once(server, 'listening');

    const engine = globalThis.ShinobiCombat;
    const protocol = globalThis.ShinobiMatchProtocol;
    const team = (...names) => names.map(name => '/chars/' + name);
    const teams = [
        team('uzumaki-naruto', 'haruno-sakura', 'shinobi-war-might-guy-(s)'),
        team('uchiha-sasuke', 'inuzuka-kiba', 'aburame-shino'),
    ];
    const origin = `http://127.0.0.1:${server.address().port}`;
    const ingame = `${origin}/ingame.html?arena=shinobi`;
    const guests = [
        ['/shinobi/index.html?view=play', '/selection-login.html?arena=shinobi&view=play'],
        ['/shinobi/index.html?view=missions', '/selection-login.html?arena=shinobi&view=missions'],
        ['/ingame.html?arena=shinobi', '/selection-login.html?arena=shinobi&view=battle'],
        ['/shinobi/index.html?view=https://example.org', '/selection-login.html?arena=shinobi&view=play'],
    ];
    for (const [url, location] of guests) {
        const response = await fetch(origin + url, { redirect: 'manual' });
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), location);
    }
    assert.equal((await fetch(origin + '/shinobi/api/resume')).status, 401);
    const classic = await fetch(`${origin}/ingame.html`);
    assert.equal(classic.status, 200);
    assert.doesNotMatch(await classic.text(), /data-shinobi-battle-page/);
    const request = async (side, endpoint, body, expected = 200) => {
        const response = await fetch(`${origin}/shinobi/api/${endpoint}`, {
            method: body ? 'POST' : 'GET',
            headers: { ...sessionHeaders(players[side]), 'content-type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
        });
        const payload = await response.json();
        assert.equal(response.status, expected, JSON.stringify(payload));
        return payload;
    };
    const room = await request(0, 'queue', { team: teams[0], mode: 'private' });
    assert.equal(room.waiting, true);
    let snapshot = await request(1, 'queue', { team: teams[1], mode: 'private', code: room.code });
    assert.equal(snapshot.side, 1);
    assert.equal((await request(0, 'resume')).id, snapshot.id);
    for (const player of players) {
        const page = await fetch(ingame, { headers: sessionHeaders(player) });
        assert.equal(page.status, 200);
        assert.equal(page.headers.get('cache-control'), 'private, no-store');
        const html = await page.text();
        assert.match(html, /<body data-shinobi-battle-page>/);
        assert.match(html, /<div class="game-hud" data-battle-hud>/);
        assert.equal([...html.matchAll(/data-battle-team>/g)].length, 2);
        assert.match(html, /<dialog class="ChakraChooseEndTurn" id="turn-confirmation"/);
        assert.match(html, /<dialog class="exchange_chakra" id="exchange-dialog"/);
        assert.match(html, /<div class="skillinformation" id="move-panel"/);
    }

    const actionFor = (game, moves) => {
        const exchanges = [];
        const plan = protocol.plan(game, moves, exchanges);
        if (!plan) return null;
        let remaining = plan.randomCost;
        const random = {};
        for (const type of engine.chakraTypes) {
            const assigned = Math.min(remaining, plan.pool[type]);
            if (assigned) random[type] = assigned;
            remaining -= assigned;
        }
        return { type: 'turn', moves, exchanges, random };
    };
    const submit = async (side, action, expected = 200) => {
        const payload = await request(side, 'action', {
            match: snapshot.id, revision: snapshot.revision, action,
        }, expected);
        if (expected === 200) snapshot = payload;
    };

    let sawRandom = false;
    const naruto = { side: 0, slot: 0 };
    for (let turn = 0; turn < 60; turn++) {
        const game = protocol.rebuild(snapshot);
        if (game.teams[0][0].awakened && sawRandom) break;
        const side = engine.active(game);
        let action = actionFor(game, []);
        if (side === 1 && !game.teams[0][0].awakened) {
            const hits = [[0, 1], [0, 0], [1, 0], [2, 0]];
            for (const [slot, skill] of hits) {
                const candidate = actionFor(game, [{ slot, skill, target: naruto }]);
                if (!candidate) continue;
                const trial = protocol.rebuild(snapshot);
                assert.equal(protocol.apply(trial, candidate), true);
                if (trial.teams[0][0].hp > 0 && trial.teams[0][0].hp < game.teams[0][0].hp) {
                    action = candidate;
                    break;
                }
            }
        } else if (side === 0 && !sawRandom) {
            for (const target of [{ side: 1, slot: 0 }, naruto]) {
                for (const skill of [1, 0, 2, 3]) {
                    const candidate = actionFor(game, [{ slot: 0, skill, target }]);
                    if (candidate && Object.keys(candidate.random).length) {
                        action = candidate;
                        break;
                    }
                }
                if (action.moves.length) break;
            }
        }

        let expectedPool;
        if (!sawRandom && Object.keys(action.random).length) {
            expectedPool = protocol.plan(game, action.moves, action.exchanges).pool;
            for (const [type, assigned] of Object.entries(action.random)) expectedPool[type] -= assigned;
            await submit(side, { ...action, random: {} }, 400);
            await submit(side, { ...action, random: { ...action.random, unknown: 1 } }, 400);
            assert.equal((await request(side, 'resume')).revision, turn);
            sawRandom = true;
        }

        await submit(1 - side, action, 409);
        await submit(side, action);
        if (expectedPool) {
            assert.deepEqual(protocol.rebuild(snapshot).chakra[side], expectedPool);
            await request(side, 'action', { match: snapshot.id, revision: turn, action }, 409);
        }
        const resumed = await request(1 - side, 'resume');
        assert.equal(resumed.revision, turn + 1);
        assert.deepEqual(resumed.actions, snapshot.actions);
        assert.deepEqual(protocol.rebuild(resumed).chakra, protocol.rebuild(snapshot).chakra);
    }
    assert.equal(sawRandom, true);
    for (const side of [0, 1]) {
        const resumed = await request(side, 'resume');
        const game = protocol.rebuild(resumed);
        assert.equal(game.teams[0][0].awakened, true);
        assert.equal(engine.skillName(game.teams[0][0], 3, game), 'Kyuubi’s Presence');
    }

    let gateActivated = false;
    for (let turn = 0; turn < 60; turn++) {
        const game = protocol.rebuild(snapshot);
        const side = engine.active(game);
        const gateMove = side === 0 && actionFor(game, [{ slot: 2, skill: 1, target: { side: 1, slot: 2 } }]);
        await submit(side, gateMove || actionFor(game, []));
        if (gateMove) {
            gateActivated = true;
            break;
        }
    }
    assert.equal(gateActivated, true);
    for (const side of [0, 1]) {
        const resumed = await request(side, 'resume');
        const game = protocol.rebuild(resumed);
        const guy = game.teams[0][2];
        assert.equal(engine.effect(game, guy, 'guySixthGate'), true);
        assert.match(engine.skillName(guy, 1, game), /Morning Peacock/i);
        assert.ok(game.teams[1][2].hp < 100);
    }
});

test('Shinobi counters consume their protection only when an eligible skill triggers them', () => {
    const engine = globalThis.ShinobiCombat;
    const protocol = globalThis.ShinobiMatchProtocol;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const createMatch = () => engine.create([
        team('shizune-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'shinobi-war-might-guy-(s)', 'aburame-shino'),
    ], () => 0.5);

    for (const [attacker, skill, expectedHealth, spent] of [[0, 0, 100, true], [1, 1, 60, false]]) {
        const game = createMatch();
        const [shizune, naruto] = game.teams[0];
        assert.equal(engine.cast(game, shizune, 1, naruto, { prepaid: true }), true);
        const [protection] = naruto.traps;
        engine.end(game);
        game.chakra[1] = Object.fromEntries(engine.chakraTypes.map(type => [type, 10]));
        const moves = [{ slot: attacker, skill, target: { side: 0, slot: 1 } }];
        const planned = protocol.plan(game, moves, []);
        assert.ok(planned);
        const random = planned.randomCost ? { taijutsu: planned.randomCost } : {};
        assert.equal(protocol.apply(game, { type: 'turn', moves, exchanges: [], random }), true);
        assert.equal(naruto.hp, expectedHealth);
        const actor = game.teams[1][attacker];
        assert.equal(actor.history.length, 1);
        assert.ok(actor.cooldown[skill] > 0);
        assert.deepEqual(game.chakra[1], { ...planned.pool, taijutsu: planned.pool.taijutsu - planned.randomCost });
        assert.equal(protection.spent, spent);
        assert.equal(game.log.some(entry => entry.includes('protected by a counter')), spent);
    }
});

test('Shinobi damage spends defense in order and respects affliction bypass and survival', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const newBattle = () => engine.create([
        team('uzumaki-naruto', 'aburame-shino', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);

    const game = newBattle();
    const [naruto] = game.teams[0];
    const [target] = game.teams[1];
    const jacket = { points: 4 };
    const broken = [];
    const barrier = { points: 6, until: 4, onBreak: source => broken.push(source) };
    target.effects.jacket = { value: jacket, until: 4 };
    target.barriers = [barrier];
    target.shields = 3;
    assert.equal(engine.cast(game, naruto, 0, target, { prepaid: true }), true);
    assert.deepEqual([jacket.points, barrier.points, target.shields, target.hp], [0, 0, 0, 93]);
    assert.deepEqual(broken, [naruto]);

    const afflictionGame = newBattle();
    const [, shino] = afflictionGame.teams[0];
    const [protectedTarget] = afflictionGame.teams[1];
    protectedTarget.hp = 10;
    protectedTarget.shields = 25;
    protectedTarget.effects.survival = { value: true, until: 4 };
    assert.equal(engine.cast(afflictionGame, shino, 0, protectedTarget, { prepaid: true }), true);
    assert.equal(protectedTarget.shields, 25);
    assert.equal(protectedTarget.hp, 1);
    assert.equal(protectedTarget.awakened, true);
});

test('Sixth Gate replacement uses Morning Peacock targets and keeps its cooldown after the form ends', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('shinobi-war-might-guy-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [guy] = game.teams[0];
    const [enemy] = game.teams[1];
    assert.equal(engine.cast(game, guy, 1, enemy, { prepaid: true }), true);
    engine.end(game);
    engine.end(game);

    assert.equal(engine.skillName(guy, 1, game), 'Morning Peacock');
    assert.deepEqual(engine.options(game, guy, 1, { ignoreCost: true }), ['all enemies']);
    assert.equal(engine.cast(game, guy, 1, enemy, { prepaid: true }), false);
    assert.equal(engine.cast(game, guy, 1, 'all enemies', { prepaid: true }), true);
    assert.deepEqual(game.teams[1].slice(1).map(unit => unit.hp), [70, 70]);
    engine.end(game);
    engine.end(game);

    assert.equal(engine.skillName(guy, 1, game), 'Superhuman Leaf Hurricane');
    assert.equal(engine.cooldownRemaining(game, guy, 1), 2);
    assert.deepEqual(engine.options(game, guy, 1, { ignoreCost: true }), []);
});

test('Shinobi checks evasion before counters and keeps Water Pillar redirection priority', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const createMatch = () => engine.create([
        team('uzumaki-naruto', 'haruno-sakura', 'aburame-shino'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const dodgeGame = createMatch();
    const [naruto] = dodgeGame.teams[0];
    const [sasuke] = dodgeGame.teams[1];
    sasuke.effects.allianceLightningDodge = { value: 1, until: 2 };
    sasuke.traps.push({
        owner: sasuke, until: 2, counter: true,
        run: () => assert.fail('An evaded skill must not trigger the counter.'),
    });
    assert.equal(engine.cast(dodgeGame, naruto, 0, sasuke, { prepaid: true }), true);
    assert.equal(sasuke.hp, 100);
    assert.equal(sasuke.effects.allianceLightningDodge, undefined);
    assert.equal(dodgeGame.battleCasts.length, 0);

    const redirectGame = createMatch();
    const [actor] = redirectGame.teams[0];
    const [originalTarget, pillar] = redirectGame.teams[1];
    originalTarget.effects.reflectAll = { value: true, until: 2 };
    originalTarget.effects.waterPillar = { value: pillar, until: 2 };
    assert.equal(engine.cast(redirectGame, actor, 0, originalTarget, { prepaid: true }), true);
    assert.deepEqual([actor.hp, originalTarget.hp, pillar.hp], [100, 100, 80]);
    assert.equal(originalTarget.shields, 15);
    assert.equal(originalTarget.effects.waterPillar, undefined);
    assert.deepEqual(redirectGame.battleCasts[0].targets, [{ side: 1, slot: 1 }]);
});

test('A delayed Shinobi cast commits once and applies its effects on the scheduled turn', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('uzumaki-naruto', 'haruno-sakura', 'aburame-shino'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [naruto] = game.teams[0];
    const [target] = game.teams[1];
    naruto.effects.delayCast = { value: 1, until: 2 };

    assert.equal(engine.cast(game, naruto, 0, target, { prepaid: true }), true);
    assert.equal(naruto.history.length, 1);
    assert.equal(target.hp, 100);
    assert.equal(game.battleCasts.length, 0);
    assert.equal(naruto.effects.delayCast, undefined);
    engine.end(game);
    assert.equal(target.hp, 100);
    engine.end(game);
    assert.equal(target.hp, 80);
    assert.equal(game.battleCasts.length, 1);
    assert.equal(naruto.history.length, 1);
    engine.end(game);
    assert.equal(target.hp, 80);
    assert.equal(game.battleCasts.length, 1);
});

test('A Shinobi skill whose target falls earlier in the queue refunds its reservation without starting a cooldown', () => {
    const engine = globalThis.ShinobiCombat;
    const protocol = globalThis.ShinobiMatchProtocol;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('uzumaki-naruto', 'uchiha-sasuke', 'haruno-sakura'),
        team('aburame-shino', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [naruto, sasuke] = game.teams[0];
    game.teams[1][0].hp = 20;
    const initial = Object.fromEntries(engine.chakraTypes.map(type => [type, 10]));
    game.chakra[0] = { ...initial };
    const target = { side: 1, slot: 0 };
    const first = { slot: 0, skill: 0, target };
    const moves = [first, { slot: 1, skill: 0, target }];
    const exchanges = [];
    const plan = protocol.plan(game, moves, exchanges);
    assert.ok(plan);
    const random = plan.randomCost ? { taijutsu: plan.randomCost } : {};
    const expected = protocol.plan(game, [first], exchanges);
    expected.pool.taijutsu -= expected.randomCost;
    assert.equal(protocol.apply(game, { type: 'turn', moves, exchanges, random }), true);
    assert.equal(game.teams[1][0].hp, 0);
    assert.equal(naruto.history.length, 1);
    assert.equal(sasuke.history.length, 0);
    assert.equal(sasuke.cooldown[0], 0);
    assert.deepEqual(game.chakra[0], expected.pool);
});

test('Shinobi exchanges two chakra of a single color for one of another color', () => {
    const engine = globalThis.ShinobiCombat;
    const protocol = globalThis.ShinobiMatchProtocol;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('uzumaki-naruto', 'uchiha-sasuke', 'haruno-sakura'),
        team('aburame-shino', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const initial = { taijutsu: 1, bloodline: 1, ninjutsu: 2, genjutsu: 0 };
    game.chakra[0] = { ...initial };
    const trade = { from: 'ninjutsu', to: 'genjutsu' };
    const cure = { slot: 2, skill: 1, target: { side: 0, slot: 0 } };
    assert.equal(protocol.plan(game, [], [{ from: 'taijutsu', to: 'genjutsu' }]), null);
    assert.equal(protocol.plan(game, [], [{ from: 'ninjutsu', to: 'ninjutsu' }]), null);
    assert.equal(protocol.plan(game, [cure], [trade]), null);
    assert.deepEqual(game.chakra[0], initial);
    const expected = { taijutsu: 1, bloodline: 1, ninjutsu: 0, genjutsu: 1 };
    assert.deepEqual(protocol.plan(game, [], [trade]).pool, expected);
    assert.ok(protocol.apply(game, { type: 'turn', moves: [], exchanges: [trade], random: {} }));
    assert.deepEqual(game.chakra[0], expected);
});

test('Shinobi distinguishes gained, stolen, and destroyed chakra for the battle animation', () => {
    const engine = globalThis.ShinobiCombat;
    const team = names => names.map(name => '/chars/' + name);
    const game = engine.create([
        team(['aburame-shino', 'hyuuga-hinata', 'haruno-sakura']),
        team(['uzumaki-naruto', 'uchiha-sasuke', 'inuzuka-kiba']),
    ], () => 0);
    assert.deepEqual(game.lastChakraGain, ['taijutsu', 'taijutsu', 'taijutsu']);
    for (const pool of game.chakra) for (const type of engine.chakraTypes) pool[type] = 10;
    const [shino, hinata] = game.teams[0];
    const [naruto] = game.teams[1];
    assert.ok(engine.cast(game, shino, 0, naruto));
    assert.deepEqual(game.chakraLosses[0], { side: 1, type: 'taijutsu', kind: 'stolen', sourceSlot: 0 });
    assert.ok(engine.cast(game, hinata, 2, hinata));
    engine.end(game);
    engine.end(game);
    assert.ok(engine.cast(game, hinata, 0, naruto));
    assert.deepEqual(game.chakraLosses[1], { side: 1, type: 'taijutsu', kind: 'destroyed', sourceSlot: 1 });
});

test('Shinobi War Ohnoki: Guardian halves his damage taken, its rebuild is cheaper, and Skyscraper kills rebuild the golem', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const battle = () => engine.create([
        team('shinobi-alliance-ohnoki-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    // Enemy damage to Ohnoki, with and without Guardian's 50% unpierceable reduction.
    const damageTaken = useGuardian => {
        const game = battle();
        const [ohnoki, naruto] = game.teams[0];
        const [sasuke] = game.teams[1];
        if (useGuardian) assert.equal(engine.cast(game, ohnoki, 1, naruto, { prepaid: true }), true);
        engine.end(game);
        assert.equal(engine.cast(game, sasuke, 0, ohnoki, { prepaid: true }), true);
        return { game, ohnoki, lost: 100 - ohnoki.hp };
    };
    const plain = damageTaken(false);
    const guarded = damageTaken(true);
    assert.ok(plain.lost > 0);
    assert.ok(guarded.lost <= Math.ceil(plain.lost / 2), `guarded ${guarded.lost} vs plain ${plain.lost}`);
    engine.end(guarded.game);
    engine.end(guarded.game);
    assert.ok(engine.effect(guarded.game, guarded.ohnoki, 'halfGuard'), 'reduction lasts through the second enemy turn');
    engine.end(guarded.game);
    engine.end(guarded.game);
    assert.ok(!engine.effect(guarded.game, guarded.ohnoki, 'halfGuard'), 'reduction ends after 2 turns');

    // Rebuilding the golem with Guardian: 35 defense and a cooldown 2 turns shorter than a normal Guardian.
    const normal = battle();
    const [normalOhnoki, normalAlly] = normal.teams[0];
    assert.equal(engine.cast(normal, normalOhnoki, 1, normalAlly, { prepaid: true }), true);
    const rebuild = battle();
    const [ohnoki] = rebuild.teams[0];
    ohnoki.stoneGolem = 0;
    assert.equal(engine.cast(rebuild, ohnoki, 1, ohnoki, { prepaid: true }), true);
    assert.equal(ohnoki.stoneGolem, 35);
    assert.equal(engine.cooldownRemaining(rebuild, ohnoki, 1), engine.cooldownRemaining(normal, normalOhnoki, 1) - 2);
    assert.ok(engine.cooldownRemaining(normal, normalOhnoki, 1) > 2);
    assert.ok(!engine.effect(rebuild, ohnoki, 'halfGuard'), 'the rebuild does not grant the reduction');

    // Skyscraper kill: rebuilds the golem at 15 and leaves Guardian's cooldown alone.
    const kill = battle();
    const [tsuchikage] = kill.teams[0];
    const [victim] = kill.teams[1];
    tsuchikage.stoneGolem = 0;
    victim.hp = 40;
    assert.equal(engine.cast(kill, tsuchikage, 3, victim, { prepaid: true }), true);
    engine.end(kill);
    engine.end(kill);
    assert.equal(victim.hp, 0);
    assert.equal(tsuchikage.stoneGolem, 15);
    assert.equal(engine.cooldownRemaining(kill, tsuchikage, 1), 0);
});

test('Shinobi War Might Guy: Elbow Combo (formerly Twin Dragons) hits twice for 10 and costs 1 random', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('shinobi-war-might-guy-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [guy] = game.teams[0];
    const [enemy] = game.teams[1];
    assert.equal(engine.skillName(guy, 0, game), 'Elbow Combo');
    assert.deepEqual(engine.skillCosts(game, guy, 0), ['random']);
    assert.equal(engine.cast(game, guy, 0, enemy, { prepaid: true }), true);
    assert.equal(enemy.hp, 80);
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/shinobi-war-might-guy-(s)');
    assert.ok(!JSON.stringify(fighter.skills).includes('Twin Dragons'));
    assert.equal(fighter.skills[3].name, 'Gate Opening');
    assert.ok(!JSON.stringify(fighter.skills).includes('Nunchuku Defense'));
});

test('Shinobi War Might Guy: Elbow Combo costs 1 random; the 7th Gate lasts his next 2 turns, then 20 affliction', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('shinobi-war-might-guy-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [guy] = game.teams[0];
    const [enemy] = game.teams[1];
    assert.deepEqual(engine.skillCosts(game, guy, 0), ['random']);
    assert.equal(engine.cast(game, guy, 2, enemy, { prepaid: true }), true);
    for (const guyTurn of [2, 4]) {
        while (game.turn < guyTurn) engine.end(game);
        assert.ok(engine.effect(game, guy, 'guySeventhGate'), `7th Gate active on Guy's turn ${guyTurn}`);
        assert.equal(guy.hp, 100);
    }
    while (game.turn < 6) engine.end(game);
    assert.ok(!engine.effect(game, guy, 'guySeventhGate'));
    assert.equal(guy.hp, 80);
});

test('Shinobi War Darui: Soul Cutter deals 20 damage', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('shinobi-alliance-darui-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [darui] = game.teams[0];
    const [enemy] = game.teams[1];
    assert.equal(engine.cast(game, darui, 1, enemy, { prepaid: true }), true);
    assert.equal(enemy.hp, 80);
    assert.match(globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/shinobi-alliance-darui-(s)')
        .skills[1].description, /^Deals 20 damage/);
});

test('Shinobi War A: Lightning Straight deals normal damage and Shocking Rush deals piercing damage', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const game = engine.create([
        team('shinobi-alliance-a-(s)', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const [a] = game.teams[0];
    const [enemy, other] = game.teams[1];
    assert.equal(engine.cast(game, a, 0, a, { prepaid: true }), true);
    engine.end(game);
    engine.end(game);
    assert.equal(engine.skillName(a, 0, game), 'Lightning Straight');
    enemy.modifiers.push({ until: game.turn + 9, reduction: 15 });
    other.modifiers.push({ until: game.turn + 9, reduction: 15 });
    assert.equal(engine.cast(game, a, 0, enemy, { prepaid: true }), true);
    assert.equal(enemy.hp, 90, 'Lightning Straight is reduced by the 15 damage reduction');
    engine.end(game);
    engine.end(game);
    assert.equal(engine.cast(game, a, 1, other, { prepaid: true }), true);
    assert.equal(other.hp, 75, 'Shocking Rush pierces the 15 damage reduction');
});

test('Brain Plunder becomes Soul Steal against its target for one Human Path turn', () => {
    const engine = globalThis.ShinobiCombat;
    const game = engine.create([
        ['/chars/human-path-pein-(s)', '/chars/haruno-sakura', '/chars/aburame-shino'],
        ['/chars/uzumaki-naruto', '/chars/uchiha-sasuke', '/chars/inuzuka-kiba'],
    ], () => 0);
    for (const type of engine.chakraTypes) game.chakra[0][type] = 10;
    const [human] = game.teams[0];
    const [target] = game.teams[1];
    assert.equal(engine.skillName(human, 1, game), 'Brain Plunder');
    assert.ok(engine.cast(game, human, 1, target));
    assert.equal(engine.skillName(human, 1, game), 'Brain Plunder');
    engine.end(game);
    engine.end(game);
    assert.equal(engine.skillName(human, 1, game), 'Soul Steal');
    assert.equal(engine.skillName(human, 0, game), 'Mind Invasion');
    assert.deepEqual(engine.options(game, human, 1), [target]);
    assert.ok(engine.cast(game, human, 1, target));
    engine.end(game);
    engine.end(game);
    assert.equal(engine.skillName(human, 1, game), 'Brain Plunder');
});

test('Soul Steal executes at 5 HP through survival from either skill slot', () => {
    const engine = globalThis.ShinobiCombat;
    for (const slot of [0, 1]) {
        for (const [hp, expected] of [[5, 0], [40, 0], [41, 6]]) {
            const game = engine.create([
                ['/chars/human-path-pein-(s)', '/chars/haruno-sakura', '/chars/aburame-shino'],
                ['/chars/uzumaki-naruto', '/chars/uchiha-sasuke', '/chars/inuzuka-kiba'],
            ], () => 0);
            const [human] = game.teams[0];
            const [target] = game.teams[1];
            assert.ok(engine.cast(game, human, slot, target, { prepaid: true }));
            engine.end(game);
            engine.end(game);
            target.hp = hp;
            target.effects.survival = { value: true, until: game.turn };
            assert.equal(engine.skillName(human, slot, game), 'Soul Steal');
            assert.ok(engine.cast(game, human, slot, target, { prepaid: true }));
            assert.equal(target.hp, expected, `slot ${slot}, starting HP ${hp}`);
        }
    }
});

test('Shinobi displays the opponent name without a bot suffix after reconnect', async (t) => {
    const username = 'opponent-name-test';
    const now = Date.now();
    const saved = {
        _id: 'restored-opponent-name-test',
        mode: 'quick',
        bot: true,
        players: [username, 'ArcRunner (Bot)'],
        playerRanks: ['Academy Student', 'Academy Student'],
        teams: [
            ['/chars/uzumaki-naruto', '/chars/haruno-sakura', '/chars/uchiha-sasuke'],
            ['/chars/inuzuka-kiba', '/chars/aburame-shino', '/chars/nara-shikamaru'],
        ],
        seed: 3, actions: [], forfeit: null, seen: now, turnExpiresAt: now + 60_000,
    };
    setPersistenceCollectionsForTests({
        users: { findOne: async ({ username: name }) => name === username ? { username } : null },
        shinobiMatches: { findOne: async ({ players }) => players === username ? saved : null },
    });
    t.after(() => setPersistenceCollectionsForTests());
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}/shinobi/api`;
    const headers = {
        cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
    };
    const resumed = await fetch(`${origin}/resume`, { headers });
    assert.equal(resumed.status, 200);
    const snapshot = await resumed.json();
    assert.deepEqual(snapshot.players, [username, 'ArcRunner']);
    assert.equal(snapshot.chatEnabled, false);
    const details = await fetch(`${origin}/match-players`, { headers });
    assert.equal(details.status, 200);
    const { players } = await details.json();
    assert.equal(players[1].username, 'ArcRunner');
    assert.equal(saved.players[1], 'ArcRunner (Bot)');
});

test('Kakashi requires a fresh mission completion even with legacy progress', async (t) => {
    const username = 'kakashi-fan';
    const fighter = '/chars/hatake-kakashi-(s)';
    const original = '/mission/from-teacher-to-partner';
    const mission = globalThis.ShinobiMissions.missions.find(entry => entry.id === original);
    const key = globalThis.ShinobiMissions.progressKey(mission);
    assert.notEqual(key, original);
    assert.ok(mission.rules[0].fighters.length);
    const user = {
        username, role: 'player',
        shinobiArena: { purchasedCharacters: [fighter], missions: {
            completed: [original], progress: { [original]: [mission.rules[0].goal] },
        } },
    };
    setPersistenceCollectionsForTests({
        users: {
            async findOne() { return user; },
            async updateOne(_filter, update) {
                user.shinobiArena.missions = update.$set['shinobiArena.missions'];
            },
        },
    });
    t.after(() => setPersistenceCollectionsForTests());
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/shinobi/api/`;
    const headers = {
        cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
        'content-type': 'application/json',
    };
    const request = (endpoint, method, body) => fetch(base + endpoint, {
        method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    const team = [fighter, '/chars/uzumaki-naruto', '/chars/haruno-sakura'];
    const join = () => request('queue', 'POST', { team, mode: 'private' });
    assert.equal((await join()).status, 403);
    const store = await (await request('store', 'GET')).json();
    assert.ok(!Object.hasOwn(store.characters, fighter));
    assert.equal((await request('characters/purchase', 'POST', { characterId: fighter })).status, 400);

    const progress = {
        completed: [original, key],
        progress: { ...user.shinobiArena.missions.progress, [key]: [mission.rules[0].goal - 1] },
    };
    const saveProgress = () => request('profile', 'PUT', { field: 'missions', value: progress });
    assert.equal((await saveProgress()).status, 400);
    progress.progress[key][0]++;
    assert.equal((await saveProgress()).status, 204);
    const room = await join();
    assert.equal(room.status, 200);
    assert.equal((await room.json()).waiting, true);
});

test('admins own every character and other players only need the December 14 locked list', async (t) => {
    const users = {
        'arena-admin': { username: 'arena-admin', role: 'admin', shinobiArena: {} },
        'new-player': { username: 'new-player', role: 'player', shinobiArena: {} },
    };
    setPersistenceCollectionsForTests({
        users: {
            async findOne(filter) { return users[filter?.username] ?? null; },
            async updateOne() { return { matchedCount: 1, modifiedCount: 1 }; },
        },
    });
    t.after(() => setPersistenceCollectionsForTests());
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/shinobi/api/`;
    const request = (username, endpoint, method, body) => fetch(base + endpoint, {
        method,
        headers: {
            cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
            'content-type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const leave = username => request(username, 'queue', 'DELETE');

    // Mission-only (Hatake Kakashi (S)), store (Chomei) and newly locked (Drunken Lee): an admin owns them all.
    const locked = ['/chars/hatake-kakashi-(s)', '/chars/chomei', '/chars/drunken-lee'];
    const adminJoin = await request('arena-admin', 'queue', 'POST', { team: locked, mode: 'private' });
    assert.equal(adminJoin.status, 200);
    await leave('arena-admin');
    const store = await (await request('arena-admin', 'store', 'GET')).json();
    assert.ok(Object.values(store.characters).every(offer => offer.owned));

    // A new player can't use a locked character...
    for (const id of locked) {
        const join = await request('new-player', 'queue', 'POST',
            { team: [id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], mode: 'private' });
        assert.equal(join.status, 403, id);
    }
    // ...but owns the ones that were taken off the list.
    const freed = await request('new-player', 'queue', 'POST',
        { team: ['/chars/young-kushina', '/chars/chiyo-(s)', '/chars/shinobi-alliance-tsunade-(s)'], mode: 'private' });
    assert.equal(freed.status, 200);
    await leave('new-player');
});
