'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { matches, collection } = require('./helpers/fake-mongo');
const rules = require('../competitive/rules.cjs');
const T = require('../competitive/tournament.cjs');
const createService = require('../competitive/service.cjs');
const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');
const engine = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const { categories, tournamentFighters } = require('../prototypes/final-fantasy-arena/tournament-catalog.cjs');
const catalog = tournamentFighters(roster);
const pool = catalog.map(fighter => fighter.id);
const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Gamma', 'Hotel'];
const players = names.map(name => ({ name, unlocked: pool, level: 1, avatar: null }));
const start = 1_770_000_000_000;
const baseTeam = ['warrior', 'black-mage', 'monk'];
const mongo = process.env.ARENA_TOURNAMENT_TEST_MONGO;
const client = mongo ? new (require('mongodb').MongoClient)(mongo) : null;
const databases = [];
after(async () => {
    if (!client) return;
    await Promise.all(databases.map(db => db.dropDatabase()));
    await client.close();
});

function event(preset, ready = true) {
    const config = rules.configuration({ preset }, catalog);
    const entry = T.create({ name: 'Cup', host: 'Alpha', rules: config, official: true, season: '2026-02',
        startsAt: start, registrationEnds: start + 100000, access: 'public', invites: [], now: start });
    players.slice(0, config.size).forEach(player => T.register(entry, player, config.rosterSize ? pool.slice(0, config.rosterSize) : [], start));
    if (ready) players.slice(0, config.size).forEach(player => T.ready(entry, player.name, start + 1));
    return entry;
}

test('ready checks remove absent entrants and promote reserves', () => {
    const cup = event('quick', false);
    T.register(cup, players[4], [], start);
    for (const name of names.slice(0, 3)) T.ready(cup, name, start + 1);
    assert.equal(T.tick(cup, start + 60000), true);
    assert.deepEqual(cup.players.map(entry => entry.name), ['Alpha', 'Bravo', 'Charlie', 'Echo']);
    for (const name of ['Alpha', 'Bravo', 'Charlie', 'Echo']) T.ready(cup, name, start + 60001);
    assert.equal(cup.state, 'active');
    assert.equal(cup.rounds[0].length, 2);
    assert.throws(() => T.withdraw(cup, 'Alpha', start + 60002), /roster is locked/);
});

test('blind bans and teams remain private until both players commit', () => {
    const cup = event('chunin');
    const match = cup.rounds[0][0];
    const [left, right] = match.players;
    T.choose(cup, left, match.id, 'ban', [pool[0]], start + 2);
    const opponent = T.publicView(cup, right).rounds[0][0];
    assert.equal(Object.hasOwn(opponent, 'banInput'), false);
    assert.equal(opponent.submitted, false);
    assert.deepEqual(opponent.banned, [[], []]);
    T.choose(cup, right, match.id, 'ban', [pool[1]], start + 3);
    assert.deepEqual(match.banned, [[pool[1]], [pool[0]]]);
    assert.throws(() => T.choose(cup, left, match.id, 'team', pool.slice(0, 3), start + 4), /available/);
    T.choose(cup, left, match.id, 'team', pool.slice(2, 5), start + 4);
    assert.equal(T.publicView(cup, right).rounds[0][0].teams, null);
    T.choose(cup, right, match.id, 'team', pool.slice(5, 8), start + 4);
    assert.deepEqual(T.publicView(cup, right).rounds[0][0].teams, [pool.slice(2, 5), pool.slice(5, 8)]);
});

test('Survival locks nine characters and advances to three entirely different victorious teams', () => {
    const cup = event('survival');
    const target = cup.rounds[0][0].players[0];
    const results = [];
    for (const [round, matches] of cup.rounds.entries()) {
        for (const matchup of matches) {
            for (const name of matchup.players) {
                const side = matchup.players.indexOf(name);
                const view = T.publicView(cup, name).rounds[round][matchup.index];
                assert.equal(view.available.length, 9 - round * 3);
                const team = view.available.slice(0, 3);
                if (name === target) results.push(...team);
                if (round) {
                    const used = cup.rounds[round - 1].find(match => match.winner === name);
                    assert.throws(() => T.choose(cup, name, matchup.id, 'team', used.games[0].teams[used.players.indexOf(name)], start + round + 2), /available/);
                }
                T.choose(cup, name, matchup.id, 'team', team, start + round + 2);
                assert.ok(side === 0 || side === 1);
            }
            const finished = { id: matchup.matchId, winner: matchup.players[0], legitimate: true, reason: 'combat' };
            assert.equal(T.acceptResult(cup, finished, start + 20), true);
            assert.equal(T.acceptResult(cup, finished, start + 20), false);
        }
    }
    assert.equal(new Set(results).size, 9);
    assert.equal(cup.champion, target);
    assert.deepEqual(cup.awards.map(player => player.points).sort((a, b) => b - a), [500, 250, 100, 100, 25, 25, 25, 25]);
});

test('legal team feasibility accounts for combined caps and future games', () => {
    const sample = Array.from({ length: 15 }, (_, index) => ({ id: String(index), categories: index < 11 ? ['stun', 'area'] : [] }));
    const settings = { catalog: sample, categoryCaps: [{ categories: ['stun', 'area'], max: 2 }], prohibited: [], mandatory: [], requiredFactions: [] };
    assert.equal(rules.findTeams(settings, sample.map(fighter => fighter.id), 5), null);
    assert.equal(rules.checker(settings, ['0', '1', '11'])(['0', '1', '11']), null);
    assert.match(rules.checker(settings, ['0', '1', '2'])(['0', '1', '2']), /category limit/);
    assert.throws(() => rules.configuration({ preset: 'survival', bans: 1 }, catalog), /Round exhaustion/);
});

function repo() {
    const store = collection([], { unique: ['_id'] });
    store.replaceOne = async (filter, next) => {
        const index = store.rows.findIndex(row => matches(row, filter));
        if (index < 0) return { modifiedCount: 0 };
        if (next.lockedPlayers?.some(name => store.rows.some((row, i) => i !== index && row.lockedPlayers?.includes(name)))) {
            throw Object.assign(new Error('duplicate'), { code: 11000 });
        }
        store.rows[index] = structuredClone(next);
        return { modifiedCount: 1 };
    };
    return store;
}

async function call(handler, user, method, url, body) {
    const req = { user, method, url, body, headers: { 'content-type': 'application/json' } };
    const res = { statusCode: 200, setHeader() {}, end(raw) { this.body = JSON.parse(raw); } };
    await handler(req, res);
    return res;
}

function setup() {
    const database = client?.db('arena_test_' + randomUUID().replaceAll('-', ''));
    if (database) databases.push(database);
    const events = database?.collection('tournaments') ?? repo();
    const battleStore = database?.collection('battles') ?? repo();
    const wallets = database?.collection('wallets') ?? repo();
    const users = collection(names.map((username, index) => ({ username, role: index === 0 ? 'admin' : 'player', finalFantasyArenaTester: true })));
    const auth = req => users.findOne({ username: req.user });
    let time = start;
    let matchmaker;
    let service;
    function restart() {
        service?.close();
        matchmaker = createMatchmaking({ resolveUser: auth, getUsers: () => users, now: () => time,
            competitiveStore: () => battleStore, competitiveBusy: name => service.blocked(name) });
        service = createService({ getStore: () => events, getWallets: () => wallets, resolveUser: auth, roster: () => catalog, categories,
            authorize: () => true, admin: user => user.role === 'admin', profile: user => players.find(player => player.name === user.username),
            battles: matchmaker.competition, enabled: true, interval: 0, now: () => time, onError: error => { throw error; } });
    }
    restart();
    const tournament = (user, method, url, body) => call(service.handle, user, method, url, body);
    const battle = (user, method, url, body) => call(matchmaker, user, method, url, body);
    return { events, battleStore, restart, tournament, battle, wake: () => service.wake(), step: ms => { time += ms; } };
}

for (const preset of ['quick', 'chunin', 'survival']) test(preset + ' completes through Fantasy combat with restart recovery and one award per player', async () => {
    const entrantCount = preset === 'quick' ? 4 : 8;
    const registeredRoster = preset === 'quick' ? undefined
        : [...baseTeam, 'vampire-lord', 'lich', 'tiamat', 'marilith', 'kraken', 'warmech'];
    const { tournament, battle, wake, restart, step, events, battleStore } = setup();
    assert.equal((await tournament('Bravo', 'POST', '/', { preset: 'quick', official: true })).statusCode, 403);
    const created = await tournament('Alpha', 'POST', '/', { preset, official: true, name: 'Recovery Cup' });
    assert.equal(created.statusCode, 201);
    const id = created.body.tournament._id;
    for (const name of names.slice(0, entrantCount)) {
        const response = await tournament(name, 'POST', '/' + id + '/register', { roster: registeredRoster });
        assert.equal(response.statusCode, 200, JSON.stringify(response.body));
    }
    const other = (await tournament('Bravo', 'POST', '/', { preset: 'quick' })).body.tournament;
    assert.equal((await tournament('Bravo', 'POST', '/' + other._id + '/register', { roster: registeredRoster })).statusCode, 409);
    for (const name of names.slice(0, entrantCount)) assert.equal((await tournament(name, 'POST', '/' + id + '/ready', {})).statusCode, 200);
    assert.equal((await battle('Bravo', 'POST', '/queue', { mode: 'quick', team: baseTeam })).statusCode, 409);

    let restarted = false;
    for (let round = 0; round < Math.log2(entrantCount); round++) {
        const detail = (await tournament('Alpha', 'GET', '/' + id)).body.tournament;
        for (const match of detail.rounds[round]) {
            if (preset === 'chunin') {
                for (const name of match.players) {
                    const who = await tournament(name, 'GET', '/' + id);
                    const slot = who.body.tournament.rounds[round].find(entry => entry.id === match.id);
                    assert.equal((await tournament(name, 'POST', '/' + id + '/ban', { matchup: match.id, selection: [slot.banChoices.at(-1)] })).statusCode, 200);
                }
            }
            for (const name of match.players) {
                const who = await tournament(name, 'GET', '/' + id);
                const slot = who.body.tournament.rounds[round].find(entry => entry.id === match.id);
                const selection = registeredRoster ? slot.available.slice(0, 3) : baseTeam;
                const answer = await tournament(name, 'POST', '/' + id + '/team', { matchup: match.id, selection });
                assert.equal(answer.statusCode, 200, JSON.stringify(answer.body));
            }
        }
        await wake();
        await wake();
        for (const match of detail.rounds[round]) {
            let view;
            for (let turn = 0; turn < 160; turn++) {
                view = (await battle(match.players[0], 'GET', '/state?roster=1')).body.match;
                assert.equal(view.mode, 'tournament');
                assert.equal(view.competition.tournament, id);
                if (view.winner !== null) break;
                if (view.turnEndsIn > 60000) step(view.turnEndsIn - 60000 + 1);
                const game = engine.replay(view);
                const side = engine.active(game);
                const action = engine.botPlan(game, side);
                const answer = await battle(match.players[side], 'POST', '/turn', { match: view.id, revision: view.actions.length,
                    action: { plan: action.plan, payment: action.payment } });
                assert.equal(answer.statusCode, 200, JSON.stringify(answer.body).slice(0, 200));
                if (!restarted && turn === 2) {
                    restart();
                    restarted = true;
                    const restored = (await battle(match.players[0], 'GET', '/state?roster=1')).body.match;
                    assert.equal(restored.id, view.id);
                    assert.equal(restored.actions.length, turn + 1);
                }
                step(100);
            }
            assert.ok(view.winner === 0 || view.winner === 1, 'combat ends naturally');
        }
        await wake();
        await wake();
    }
    const final = await events.findOne({ _id: id });
    assert.equal(final.state, 'completed');
    assert.equal(final.awards.length, entrantCount);
    assert.equal(await battleStore.countDocuments({}), entrantCount - 1);
    const before = final.awards;
    restart();
    await wake();
    const stats = (await tournament(final.champion, 'GET', '/stats')).body;
    assert.equal(stats.lifetime.official.points, 500);
    assert.equal(stats.lifetime.official.championships, 1);
    assert.equal(stats.lifetime.official.trophies.length, 1);
    assert.deepEqual((await events.findOne({ _id: id })).awards, before);
    const redeem = () => tournament(final.champion, 'POST', '/cosmetics/redeem', { id: 'tournament-elite' });
    assert.deepEqual((await Promise.all([redeem(), redeem()])).map(entry => entry.statusCode), [200, 200]);
    assert.equal((await tournament(final.champion, 'GET', '/cosmetics')).body.balance, 0);
    assert.equal((await tournament(final.champion, 'POST', '/cosmetics/equip', { id: 'tournament-elite' })).statusCode, 200);
    const guest = names.find(name => name !== final.champion);
    const equipped = (await tournament(guest, 'GET', '/cosmetics?player=' + final.champion)).body;
    assert.equal(equipped.equipped[0].label, 'Tournament Elite');
    assert.equal(Object.hasOwn(equipped, 'balance'), false);
});

test('inactivity forfeits a missing opponent without handing out points for the forfeit', async () => {
    const { tournament, battle, wake, step, events } = setup();
    const id = (await tournament('Alpha', 'POST', '/', { preset: 'quick', official: true, graceSeconds: 30 })).body.tournament._id;
    for (const name of names.slice(0, 4)) await tournament(name, 'POST', '/' + id + '/register', {});
    for (const name of names.slice(0, 4)) await tournament(name, 'POST', '/' + id + '/ready', {});
    const cup = await events.findOne({ _id: id });
    for (const matchup of cup.rounds[0]) for (const name of matchup.players) {
        await tournament(name, 'POST', '/' + id + '/team', { matchup: matchup.id, selection: baseTeam });
    }
    await wake();
    await wake();
    const [matchup] = cup.rounds[0];
    step(25000);
    await battle(matchup.players[0], 'GET', '/state');
    step(6000);
    await wake();
    const recorded = (await events.findOne({ _id: id })).rounds[0][0];
    assert.equal(recorded.winner, matchup.players[0]);
    assert.equal(recorded.games[0].legitimate, false);
});

test('expanded double elimination sends the upper bracket champion to a reset after their first loss', () => {
    const config = rules.configuration({ preset: 'quick', structure: 'double', finals: 3 }, catalog, { expanded: true });
    const cup = T.create({ name: 'Double Cup', host: 'Alpha', rules: config, official: true, season: '2026-02',
        startsAt: start, registrationEnds: start + 100000, access: 'public', invites: [], now: start });
    for (const player of players.slice(0, 4)) T.register(cup, player, [], start);
    for (const name of names.slice(0, 4)) T.ready(cup, name, start + 1);
    let time = start + 2;
    const win = (id, side) => {
        const match = cup.rounds.flat().find(match => match.id === id);
        assert.equal(match.state, 'team');
        for (const name of match.players) T.choose(cup, name, id, 'team', baseTeam, ++time);
        T.acceptResult(cup, { id: match.matchId, winner: match.players[side], legitimate: true }, ++time);
    };
    win('1-1', 0);
    win('1-2', 0);
    assert.equal(cup.lockedPlayers.length, 4, 'the first loss does not eliminate anyone');
    win('2-1', 0);
    win('2-1', 0);
    win('L1-1', 0);
    win('L2-1', 0);
    const final = cup.rounds.flat().find(entry => entry.id === 'GF-1');
    const upperChampion = final.players[0];
    win('GF-1', 1);
    win('GF-1', 1);
    assert.equal(cup.state, 'active');
    assert.ok(cup.lockedPlayers.includes(upperChampion));
    win('GF-2', 0);
    win('GF-2', 0);
    assert.equal(cup.champion, upperChampion);
    assert.ok(cup.awards.some(award => award.place === 1 && award.points === 250));
});

test('expanded round robin schedules every pair once and locks a player through the final round', () => {
    const config = rules.configuration({ preset: 'quick', structure: 'round-robin' }, catalog, { expanded: true });
    const cup = T.create({ name: 'Round Robin', host: 'Alpha', rules: config, official: false, season: '2026-02',
        startsAt: start, registrationEnds: start + 100000, access: 'public', invites: [], now: start });
    for (const player of players.slice(0, 4)) T.register(cup, player, [], start);
    for (const name of names.slice(0, 4)) T.ready(cup, name, start + 1);
    const scheduled = new Set();
    let time = start + 3;
    for (const round of cup.rounds) {
        assert.equal(new Set(round.flatMap(match => match.players)).size, 4);
        for (const match of round) {
            assert.equal(match.state, 'team');
            scheduled.add([...match.players].sort().join(','));
            for (const name of match.players) T.choose(cup, name, match.id, 'team', baseTeam, ++time);
            const winner = match.players.includes('Alpha') ? 'Alpha' : match.players[0];
            T.acceptResult(cup, { id: match.matchId, winner, legitimate: true }, ++time);
        }
    }
    assert.equal(scheduled.size, 6);
    assert.equal(cup.champion, 'Alpha');
    assert.equal(cup.lockedPlayers.length, 0);
    assert.equal(T.publicView(cup, 'Bravo').standings[0].wins, 3);
    assert.equal(cup.awards.length, 0);
});

test('an official disqualification advances the other player and ignores a late battle result', () => {
    const cup = event('quick');
    const match = cup.rounds[0][0];
    const [winner, removed] = match.players;
    for (const name of match.players) T.choose(cup, name, match.id, 'team', baseTeam, start + 2);
    T.disqualify(cup, match.id, removed, 'Admin', 'Verified rule violation.', start + 3);
    assert.equal(match.winner, winner);
    assert.ok(cup.rounds[1][0].players.includes(winner));
    assert.deepEqual(cup.stoppedBattles, [match.matchId]);
    assert.equal(cup.audit.at(-1).actor, 'Admin');
    assert.equal(T.acceptResult(cup, { id: match.matchId, winner: removed, legitimate: true }, start + 4), false);
    assert.equal(match.games.length, 0);
    assert.equal(Object.hasOwn(T.publicView(cup, removed), 'stoppedBattles'), false);
});

test('Fantasy ability categories use actual effects, including conditional and alternate skills', () => {
    const tags = Object.fromEntries(catalog.map(fighter => [fighter.id, fighter.categories]));
    assert.deepEqual(tags.thief, ['aether-steal', 'aether-control'], 'Pickpocket can roll a Mana Potion');
    assert.ok(!tags.lich.includes('aether-steal'), 'Lich Drain no longer steals Aether');
    assert.deepEqual(tags.tiamat, ['area-damage'], 'Tempest Breath splashes and Tiamat no longer stuns');
    assert.ok(tags['vampire-lord'].includes('aether-remove'));
    assert.ok(!tags['vampire-lord'].includes('aether-steal'), 'removal is not stealing');
    assert.ok(tags['red-mage'].includes('area-damage'), 'mage variants can hit multiple enemies');
    assert.ok(tags.marilith.includes('area-damage'), 'the flame sword mode hits all enemies');
    assert.ok(tags['black-mage'].includes('stun'));
    assert.ok(!tags['black-mage'].includes('area-damage'), 'a chain hits one enemy at a time');
    assert.ok(!tags['white-mage'].includes('area-damage'), 'healing and teamwide support are not area damage');
});

test('host rules are saved and enforced for manual teams and teams assigned after the timer', async () => {
    const { tournament, events, step, wake } = setup();
    const available = await tournament('Bravo', 'GET', '/eligible');
    assert.deepEqual(available.body.categories, categories);
    assert.ok(available.body.catalog.find(fighter => fighter.id === 'thief').categories.includes('aether-steal'));
    const created = await tournament('Alpha', 'POST', '/', {
        preset: 'quick',
        banned: ['barrett-wallace'],
        prohibited: [['warrior', 'black-mage'], ['thief', 'white-mage', 'master']],
        categoryCaps: [{ categories: ['area-damage'], max: 2 }, { categories: ['stun'], max: 2 },
            { categories: ['aether-remove'], max: 1 }],
    });
    assert.equal(created.statusCode, 201);
    const id = created.body.tournament._id;
    assert.deepEqual(created.body.tournament.rules.banned, ['barrett-wallace']);
    for (const name of names.slice(0, 4)) assert.equal((await tournament(name, 'POST', '/' + id + '/register', {})).statusCode, 200);
    for (const name of names.slice(0, 4)) assert.equal((await tournament(name, 'POST', '/' + id + '/ready', {})).statusCode, 200);
    const cup = await events.findOne({ _id: id });
    const match = cup.rounds[0][0];
    const lock = selection => tournament(match.players[0], 'POST', '/' + id + '/team', { matchup: match.id, selection });
    for (const [team, message] of [
        [['black-mage', 'warrior', 'monk'], /playing together/],
        [['master', 'thief', 'white-mage'], /playing together/],
        [['vampire-lord', 'ninja', 'warrior'], /aether remove/],
        [['monk', 'black-mage', 'knight'], /stun/],
        [['red-mage', 'tiamat', 'kraken'], /area damage/],
        [['barrett-wallace', 'thief', 'warrior'], /available/],
    ]) {
        const rejected = await lock(team);
        assert.equal(rejected.statusCode, 400);
        assert.match(rejected.body.error, message);
    }
    assert.equal((await lock(['thief', 'white-mage', 'warrior'])).statusCode, 200, 'a partial match for the banned trio is allowed');
    step(91_000);
    await wake();
    const assigned = (await events.findOne({ _id: id })).rounds[0][0];
    const legal = rules.checker(cup.rules, cup.rules.catalog.map(entry => entry.id));
    assert.equal(assigned.teams.length, 2);
    for (const team of assigned.teams) assert.equal(legal(team), null);
});

test('a randomly assigned pool can still field a team under the host’s restrictions', () => {
    const settings = rules.configuration({
        preset: 'quick', poolSize: 3, mandatory: ['thief'],
        categoryCaps: [{ categories: ['stun'], max: 0 }],
    }, catalog);
    const cup = T.create({ name: 'Random Cup', host: 'Alpha', rules: settings, official: false,
        startsAt: start, registrationEnds: start + 100000, access: 'public', invites: [], now: start });
    for (const player of players.slice(0, 4)) T.register(cup, player, [], start);
    for (const player of cup.players) {
        assert.equal(player.pool.length, 3);
        assert.ok(player.pool.includes('thief'));
        assert.equal(rules.checker(settings, player.pool)(player.pool), null);
    }
});
