'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../competitive/guild-war.cjs');

const roster = Array.from({ length: 42 }, (_, index) => ({ id: 'fighter-' + index, categories: [] }));
const pool = roster.map(fighter => fighter.id);
const time = 1_000_000;
const rules = {
    version: '1', catalog: roster, minMembershipMs: 1000, durationMs: 5_000_000, challengeMs: 60_000, banMs: 60_000, teamMs: 60_000,
    banThresholds: [{ minimum: 20, count: 2 }], grantAccess: true,
    categoryCaps: [{ categories: ['stun'], max: 2 }, { categories: ['chakra-removal', 'chakra-stealing'], max: 1 }],
    prohibited: [], mandatory: [], requiredFactions: [],
};

function war() {
    return G.create('war-1', ['A', 'B'].map(id => ({
        id, name: id, captain: id + '1',
        roster: Array.from({ length: 6 }, (_, index) => ({ name: id + (index + 1), guild: id, joinedAt: 0, pool })),
    })), rules, time);
}

function ready() {
    const event = war();
    for (const member of event.guilds.flatMap(guild => guild.roster)) G.confirm(event, member.name, time);
    return event;
}

test('a single player eliminates all six opponents in five-game series and regains their original pool each time', () => {
    const event = ready();
    for (let i = 1; i <= 6; i++) {
        const opponent = 'B' + i;
        const challenge = G.challenge(event, 'A1', opponent, time + 2);
        assert.equal(G.answer(event, challenge, opponent, true, time + 3), challenge);
        const series = event.series.at(-1);
        assert.equal(series.state, 'ban');
        assert.deepEqual(G.publicView(event, 'A1').series.at(-1).available, pool);
        G.select(event, challenge, 'A1', 'ban', pool.slice(38, 40), time + 4);
        const rivalView = G.publicView(event, opponent).series.at(-1);
        assert.deepEqual(rivalView.banned, []);
        assert.equal(Object.hasOwn(rivalView, 'submissions'), false);
        G.select(event, challenge, opponent, 'ban', pool.slice(40), time + 4);
        const firstBans = series.banned.slice();
        const score = [opponent, opponent, 'A1', 'A1', 'A1'];
        for (let game = 0; game < 5; game++) {
            const team = pool.slice(game * 3, game * 3 + 3);
            const rival = pool.slice(16 + game * 3, 19 + game * 3);
            if (game) assert.throws(() => G.select(event, challenge, 'A1', 'team', pool.slice(0, 3), time + 5), /available/);
            G.select(event, challenge, 'A1', 'team', team, time + 5);
            assert.equal(G.publicView(event, opponent).series.at(-1).teams, null);
            G.select(event, challenge, opponent, 'team', rival, time + 5);
            assert.equal(series.number, game + 1);
            assert.deepEqual(series.banned, firstBans);
            const gameResult = { id: series.gameId, winner: score[game], legitimate: true };
            assert.equal(G.result(event, gameResult, time + 6), true);
            assert.equal(G.result(event, gameResult, time + 6), false);
            if (game < 4) assert.equal(event.guilds[1].roster[i - 1].eliminated, false);
        }
        assert.deepEqual(series.score, [3, 2]);
        assert.equal(event.guilds[1].roster[i - 1].eliminated, true);
    }
    assert.equal(event.winner, 'A');
    assert.deepEqual(event.accolades.map(award => award.key), ['guild-slayer', 'reverse-sweep', 'war-hero']);
    assert.deepEqual(event.accolades.find(award => award.key === 'guild-slayer').series, ['1','2','3','4','5','6']);
});

test('matching hidden compositions require a fresh selection without revealing either team', () => {
    const event = ready();
    const id = G.challenge(event, 'A1', 'B1', time + 2);
    G.answer(event, id, 'B1', true, time + 2);
    G.select(event, id, 'A1', 'ban', pool.slice(40), time + 3);
    G.select(event, id, 'B1', 'ban', pool.slice(40), time + 3);
    assert.deepEqual(event.series[0].banned, pool.slice(40));
    const team = pool.slice(0, 3);
    G.select(event, id, 'A1', 'team', team, time + 4);
    G.select(event, id, 'B1', 'team', [...team].reverse(), time + 4);
    assert.equal(event.series[0].state, 'team');
    assert.equal(G.publicView(event, 'A1').series[0].teams, null);
    assert.equal(G.publicView(event, 'A1').series[0].submitted, false);
    assert.equal(event.timeline.at(-1).kind, 'team-conflict');
    assert.equal(Object.hasOwn(event.timeline.at(-1), 'teams'), false);
});

test('agreed times record verified attendance and send an unresolved war deadline to review', () => {
    const event = ready();
    const challenge = G.challenge(event, 'A1', 'B1', time + 5);
    const commitment = G.schedule(event, challenge, 'A1', time + 40000, time + 10);
    assert.throws(() => G.agree(event, commitment, 'A2', time + 11), /cannot be accepted/);
    G.agree(event, commitment, 'B1', time + 11);
    assert.throws(() => G.attend(event, commitment, 'B2', time + 40000), /outside/);
    G.attend(event, commitment, 'A1', time + 40000);
    G.attend(event, commitment, 'A1', time + 40001);
    G.advanceTime(event, time + 950001);
    assert.equal(event.commitments[0].state, 'missed');
    assert.deepEqual(event.commitments[0].attendance.map(entry => entry.name), ['A1']);
    assert.equal(event.state, 'active');
    G.advanceTime(event, event.endsAt);
    assert.equal(event.state, 'review');
    assert.equal(event.winner, undefined);
    assert.equal(event.timeline.at(-1).kind, 'deadline-review');
});

test('a final survivor still receives a full series and earns the verified last stand accolades', () => {
    const event = ready();
    let tick = time + 10;
    const sweep = (from, to, winner, inverse = false) => {
        const id = G.challenge(event, from, to, ++tick);
        G.answer(event, id, to, true, ++tick);
        G.select(event, id, from, 'ban', pool.slice(38, 40), ++tick);
        G.select(event, id, to, 'ban', pool.slice(40), ++tick);
        const series = event.series.at(-1);
        for (let game = 0; game < 3; game++) {
            const lower = pool.slice(game * 3, game * 3 + 3);
            const upper = pool.slice(16 + game * 3, 19 + game * 3);
            G.select(event, id, from, 'team', inverse ? upper : lower, ++tick);
            G.select(event, id, to, 'team', inverse ? lower : upper, ++tick);
            G.result(event, { id: series.gameId, winner, legitimate: true }, ++tick);
            if (game < 2) assert.equal(series.state, 'team');
        }
        assert.equal(series.state, 'completed');
    };
    for (let i = 2; i <= 6; i++) sweep('B1', 'A' + i, 'B1', true);
    assert.deepEqual(event.guilds[0].roster.filter(player => !player.eliminated).map(player => player.name), ['A1']);
    for (let i = 1; i <= 6; i++) sweep('A1', 'B' + i, 'A1');
    const accolades = event.accolades.filter(entry => entry.name === 'A1').map(entry => entry.key);
    assert.ok(['guild-slayer', 'last-stand', 'against-all-odds', 'one-man-army', 'the-impossible', 'perfect-war'].every(key => accolades.includes(key)));
});
