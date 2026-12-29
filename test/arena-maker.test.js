'use strict';

// Character Maker for Comic Arena and Pokémon Arena (arena-maker.cjs, scripts/arena-maker-catalog.js).
// Made characters are played through the server's own turn pipeline, and launched through the live layer the
// game really uses (stored character overrides laid on characters.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const server = require('../server');
const battleLogic = require('../battleLogic');
const Catalog = require('../scripts/arena-maker-catalog');
const createArenaMaker = require('../arena-maker.cjs');
const codeCharacters = require('../characters');

// A tiny in-memory stand-in for the MongoDB calls used here.
function fakeCollection() {
    const docs = [];
    const get = (doc, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), doc);
    const matches = (doc, query = {}) => Object.entries(query).every(([k, v]) => JSON.stringify(get(doc, k)) === JSON.stringify(v));
    const set = (doc, update) => { Object.entries(update.$set || {}).forEach(([k, v]) => { doc[k] = v; }); };
    return {
        docs,
        find: (query) => ({ sort() { return this; }, limit() { return this; }, project() { return this; }, toArray: async () => docs.filter((d) => matches(d, query)).map((d) => JSON.parse(JSON.stringify(d))) }),
        findOne: async (query) => { const d = docs.find((x) => matches(x, query)); return d ? JSON.parse(JSON.stringify(d)) : null; },
        insertOne: async (doc) => { const copy = { _id: doc._id || String(docs.length + 1), ...doc }; docs.push(copy); return { insertedId: copy._id }; },
        updateOne: async (query, update, options = {}) => {
            let d = docs.find((x) => matches(x, query));
            if (!d && options.upsert) { d = { ...query, ...(update.$setOnInsert || {}) }; docs.push(d); }
            if (d) set(d, update);
            return { matchedCount: d ? 1 : 0 };
        },
        updateMany: async (query, update) => { docs.filter((x) => matches(x, query)).forEach((d) => set(d, update)); return {}; },
        deleteOne: async (query) => { const i = docs.findIndex((x) => matches(x, query)); if (i >= 0) docs.splice(i, 1); return {}; },
        findOneAndUpdate: async () => ({ value: null }),
        countDocuments: async () => 0,
        bulkWrite: async () => ({}),
    };
}

const appState = fakeCollection();
const news = fakeCollection();
// Saved matches are not read back in these tests: every save simply succeeds.
const noop = { ...fakeCollection(), updateOne: async () => ({ matchedCount: 1 }) };
server.setPersistenceCollectionsForTests({ matches: noop, shinobiMatches: noop, users: noop, appState, news });
const chars = () => server.getCharactersDataForTests();

const quietly = async (run) => {
    const saved = { info: console.info, log: console.log, warn: console.warn };
    console.info = () => {}; console.log = () => {}; console.warn = () => {};
    try { return await run(); } finally { Object.assign(console, saved); }
};
const full = { taijutsu: 20, ninjutsu: 20, bloodline: 20, genjutsu: 20 };

// A made Comic character whose first skill is the effect under test, aimed as given; the others are plain.
let made = 0;
function make(effect, target = 'single-enemy', classes = ['Physical', 'Melee', 'Instant']) {
    made += 1;
    const body = { name: `Tester ${made}`, facePicture: '/x.png', description: 'A test character.', skills: [
        { name: 'Test', skillimage: '/x.png', energy: [], target, cooldown: 0, classes, effects: [effect] },
        { name: 'Hit', skillimage: '/x.png', energy: [], target: 'single-enemy', cooldown: 0, classes: ['Physical', 'Melee', 'Instant'], effects: [{ type: 'damage', amount: 20 }] },
        { name: 'Wait', skillimage: '/x.png', energy: [], target: 'self', cooldown: 0, classes: ['Strategic', 'Instant'], effects: [{ type: 'mark', duration: 1, label: 'Waiting', scope: 'self' }] },
        { name: 'Guard', skillimage: '/x.png', energy: [], target: 'self', cooldown: 4, classes: ['Strategic', 'Instant'], effects: [{ type: 'invulnerable', duration: 1, scope: 'self' }] },
    ] };
    const { character, problems } = Catalog.cleanCharacter(body, { arena: 'comic', ids: [] });
    assert.deepEqual(problems, []);
    chars().push(character);
    return chars().length - 1;
}
const filler = () => chars().findIndex((c) => c.name === 'Iron Man');
function battle(alpha, beta) {
    const match = server.buildPairedMatchDocument({ username: 'Alpha', team: [alpha, filler(), filler()], opponent: { username: 'Beta', team: [beta, filler(), filler()] }, mode: 'quick', arena: 'comic' });
    match.matchStartsAt = new Date(0);
    match.currentTurn = 'Alpha';
    for (const u of ['Alpha', 'Beta']) match.board[u].forEach((unit) => { unit.state.statuses = []; unit.hp = 100; });
    return match;
}
const A = { username: 'Alpha', slot: 0 };
const B = { username: 'Beta', slot: 0 };
function queue(match, username, skillIndex, target, slot = 0) {
    match.chakraPools[username] = { ...full };
    server.queueSkillForActorSlot({ match, username, actorSlot: slot, skillIndex, targetSelection: target ? [target] : [] });
}
const endTurn = (match) => quietly(() => server.finalizeTurn(match, match.currentTurn));
const resolve = (match, who) => quietly(() => battleLogic.resolvePendingTurnSkills({ match, actingUsername: who, characters: chars() }));
const ids = (match, user) => match.board[user][0].state.statuses.map((s) => s.id);
// Alpha uses the effect (on Beta, or on itself), then Beta hits Alpha for a plain 20.
async function castThenGetHit(effect, onSelf) {
    const plain = make({ type: 'damage', amount: 20 });
    const match = battle(make(effect, onSelf ? 'self' : 'single-enemy'), plain);
    queue(match, 'Alpha', 0, onSelf ? A : B);
    await endTurn(match);
    let error = '';
    try { queue(match, 'Beta', 1, A); } catch (e) { error = e.message; }
    await endTurn(match);
    return { match, error, alphaHp: match.board.Alpha[0].hp, betaHp: match.board.Beta[0].hp };
}

test('every Comic and Pokémon character comes back exactly as it is when opened as a Rework and saved unchanged', () => {
    const strip = (c) => {
        const x = JSON.parse(JSON.stringify(c));
        delete x.made; delete x.descriptionHtml;
        (x.skills || []).forEach((s) => { delete s.maker; delete s.madeType; });
        return x;
    };
    const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, q) => ((o[q] = x[q]), o), {}) : x));
    for (const base of codeCharacters) {
        const arena = String(base.arena || base.universe).toLowerCase() === 'pokemon' ? 'pokemon' : 'comic';
        const { character } = Catalog.cleanCharacter(Catalog.toBody(base, arena), { arena, base });
        const before = strip(base);
        const after = strip(character);
        after.characterdeescription = before.characterdeescription;
        after.description = before.description;
        assert.equal(stable(after), stable(before), base.id);
    }
});

test('every effect, target, class and condition has a plain explanation in each arena\'s words', () => {
    for (const [key, spec] of Object.entries(Catalog.EFFECTS)) {
        assert.ok(spec.name && spec.text.length > 20, key);
        spec.params.forEach((p) => assert.ok(p.label, `${key}.${p.key}`));
    }
    Catalog.TARGETS.concat(Catalog.SCOPES).forEach((t) => assert.ok(t.text.length > 10, t.id));
    Catalog.ACTIONS.forEach((a) => assert.ok(Catalog.ACTION_TEXT[a]));
    Catalog.TAGS.forEach((t) => assert.ok(Catalog.TAG_TEXT[t]));
    assert.deepEqual(Catalog.ARENAS.comic.energy.map((e) => e.name).slice(0, 4), ['Green', 'Red', 'Blue', 'White']);
    assert.deepEqual(Catalog.ARENAS.pokemon.energy.map((e) => e.name).slice(0, 4), ['Green', 'Red', 'Blue', 'Yellow']);
    assert.ok(Catalog.ARENAS.pokemon.damage.some((d) => d.name === 'Special'));
    assert.ok(Catalog.ARENAS.comic.damage.some((d) => d.name === 'Energy'));
});

test('made damage, affliction, health steal and health loss play in a real Comic battle', async () => {
    for (const [effect, hp] of [[{ type: 'damage', amount: 30 }, 70], [{ type: 'affliction', amount: 25 }, 75], [{ type: 'steal', amount: 20 }, 80], [{ type: 'healthLoss', amount: 10 }, 90]]) {
        const match = battle(make(effect), make({ type: 'damage', amount: 20 }));
        queue(match, 'Alpha', 0, B);
        await endTurn(match);
        assert.equal(match.board.Beta[0].hp, hp, effect.type);
    }
});

test('made protection: invulnerable, damage reduction, destructible defense, counter, reflect and dodge', async () => {
    assert.equal((await castThenGetHit({ type: 'mark', duration: 1, label: 'x' }, true)).alphaHp, 80, 'a plain hit does 20');
    assert.equal((await castThenGetHit({ type: 'invulnerable', duration: 1 }, true)).alphaHp, 100);
    assert.equal((await castThenGetHit({ type: 'reduction', duration: 2, amount: 10 }, true)).alphaHp, 90);
    assert.equal((await castThenGetHit({ type: 'reduction', duration: 2, amount: 50, percent: true }, true)).alphaHp, 90);
    assert.equal((await castThenGetHit({ type: 'defense', duration: 99, amount: 15 }, true)).alphaHp, 95);
    assert.equal((await castThenGetHit({ type: 'counter', duration: 2 }, true)).alphaHp, 100);
    const reflected = await castThenGetHit({ type: 'reflect', duration: 2 }, true);
    assert.equal(reflected.alphaHp, 100);
    assert.equal(reflected.betaHp, 80, 'the hit went back at whoever used it');
    assert.equal((await castThenGetHit({ type: 'evade', duration: 2, amount: 100 }, true)).alphaHp, 100);
});

test('made stuns, silence and weakening stop or soften the enemy\'s next skill', async () => {
    const stunned = await castThenGetHit({ type: 'stun', duration: 1 }, false);
    assert.match(stunned.error, /stunned/i);
    assert.equal(stunned.alphaHp, 100);
    assert.equal((await castThenGetHit({ type: 'stun', duration: 1, classes: ['Physical'] }, false)).alphaHp, 100, 'Physical skills are stopped');
    assert.equal((await castThenGetHit({ type: 'stun', duration: 1, classes: ['Energy'] }, false)).alphaHp, 80, 'a Physical skill still works under an Energy stun');
    assert.equal((await castThenGetHit({ type: 'stopHarmful', duration: 1 }, false)).alphaHp, 100);
    assert.equal((await castThenGetHit({ type: 'weaker', duration: 2, amount: 10 }, false)).alphaHp, 90);
    // Silence: the enemy's stun does nothing while their skills only deal damage.
    const match = battle(make({ type: 'silence', duration: 1 }), make({ type: 'stun', duration: 1 }));
    queue(match, 'Alpha', 0, B);
    await endTurn(match);
    queue(match, 'Beta', 0, A);
    await endTurn(match);
    assert.deepEqual(ids(match, 'Alpha'), []);
});

test('made boosts, exposure and effects over time', async () => {
    const plain = () => make({ type: 'damage', amount: 20 });
    let match = battle(make({ type: 'stronger', duration: 2, amount: 10 }, 'self'), plain());
    queue(match, 'Alpha', 0, A); await endTurn(match); await endTurn(match);
    queue(match, 'Alpha', 1, B); await endTurn(match);
    assert.equal(match.board.Beta[0].hp, 70, 'Hit does 20 + 10');
    match = battle(make({ type: 'exposed', duration: 3, amount: 10 }), plain());
    queue(match, 'Alpha', 0, B); await endTurn(match); await endTurn(match);
    queue(match, 'Alpha', 1, B); await endTurn(match);
    assert.equal(match.board.Beta[0].hp, 70);
    match = battle(make({ type: 'overTime', duration: 3, amount: 10 }), plain());
    queue(match, 'Alpha', 0, B);
    const hp = [];
    for (let i = 0; i < 6; i++) { await endTurn(match); hp.push(match.board.Beta[0].hp); }
    assert.deepEqual(hp, [90, 90, 80, 80, 70, 70], 'one hit at the end of each of the user\'s 3 turns');
    match = battle(make({ type: 'healOverTime', duration: 3, amount: 10 }, 'self'), plain());
    match.board.Alpha[0].hp = 50;
    queue(match, 'Alpha', 0, A);
    const healed = [];
    for (let i = 0; i < 6; i++) { await endTurn(match); healed.push(match.board.Alpha[0].hp); }
    assert.ok(healed[5] > 50, `heals over the turns: ${healed}`);
});

test('made healing, healing block and bringing back a defeated ally', async () => {
    let match = battle(make({ type: 'heal', amount: 25 }, 'self'), make({ type: 'damage', amount: 20 }));
    match.board.Alpha[0].hp = 50; queue(match, 'Alpha', 0, A); await endTurn(match);
    assert.equal(match.board.Alpha[0].hp, 75);
    match = battle(make({ type: 'healBlock', duration: 2 }), make({ type: 'heal', amount: 25 }, 'self'));
    match.board.Beta[0].hp = 50; queue(match, 'Alpha', 0, B); await endTurn(match); queue(match, 'Beta', 0, B); await endTurn(match);
    assert.equal(match.board.Beta[0].hp, 50);
    match = battle(make({ type: 'revive', amount: 30 }, 'single-ally-or-dead-ally'), make({ type: 'damage', amount: 20 }));
    Object.assign(match.board.Alpha[1], { hp: 0, alive: false });
    queue(match, 'Alpha', 0, { username: 'Alpha', slot: 1 }); await endTurn(match);
    assert.equal(match.board.Alpha[1].hp, 30);
});

test('made cleansing, breaking defense, energy and cooldown effects', async () => {
    let match = battle(make({ type: 'cleanse', kind: 'harmful' }, 'self'), make({ type: 'stun', duration: 2, classes: ['Energy'] }));
    match.currentTurn = 'Beta'; queue(match, 'Beta', 0, A); await endTurn(match);
    assert.equal(ids(match, 'Alpha').length, 1);
    queue(match, 'Alpha', 0, A); await resolve(match, 'Alpha');
    assert.deepEqual(ids(match, 'Alpha'), []);
    // An Unremovable skill's stun can't be cleansed.
    match = battle(make({ type: 'cleanse', kind: 'harmful' }, 'self'), make({ type: 'stun', duration: 2, classes: ['Energy'] }, 'single-enemy', ['Energy', 'Ranged', 'Instant', 'Unremovable']));
    match.currentTurn = 'Beta'; queue(match, 'Beta', 0, A); await endTurn(match);
    queue(match, 'Alpha', 0, A); await resolve(match, 'Alpha');
    assert.equal(ids(match, 'Alpha').length, 1, 'still there');
    match = battle(make({ type: 'breakDefense' }), make({ type: 'defense', duration: 99, amount: 30 }, 'self'));
    match.currentTurn = 'Beta'; queue(match, 'Beta', 0, B); await endTurn(match);
    queue(match, 'Alpha', 0, B); await resolve(match, 'Alpha');
    assert.deepEqual(ids(match, 'Beta'), []);
    match = battle(make({ type: 'drain', amount: 1, chakraType: 'Bloodline' }), make({ type: 'damage', amount: 20 }));
    match.chakraPools.Beta = { taijutsu: 2, ninjutsu: 2, bloodline: 2, genjutsu: 2 };
    queue(match, 'Alpha', 0, B); await resolve(match, 'Alpha');
    assert.equal(match.chakraPools.Beta.bloodline, 1);
    assert.equal(match.chakraPools.Alpha.bloodline, 21);
    const cooling = make({ type: 'damage', amount: 5 });
    chars()[cooling].skills[0].cooldown = 2;
    match = battle(make({ type: 'cooldowns', amount: 2, operation: 'increase' }), cooling);
    match.currentTurn = 'Beta'; queue(match, 'Beta', 0, A); await endTurn(match);
    const skillId = chars()[cooling].skills[0].id;
    const before = match.board.Beta[0].state.cooldowns[skillId];
    queue(match, 'Alpha', 0, B); await resolve(match, 'Alpha');
    assert.equal(match.board.Beta[0].state.cooldowns[skillId], before + 2);
});

test('made conditions: a state put on by another skill, and a chance', async () => {
    const index = make({ type: 'mark', duration: 3, label: 'Hunted' });
    const character = chars()[index];
    const markId = character.skills[0].effects[0].statusId;
    // Its Hit deals 20 more only on a Hunted enemy.
    character.skills[1].effects.push(Catalog.cleanEffect({ type: 'damage', amount: 20, ifHas: markId }, { arena: 'comic', characterId: character.id, skillIndex: 1, effectIndex: 1, action: 'Instant' }).engine);
    let match = battle(index, make({ type: 'damage', amount: 20 }));
    queue(match, 'Alpha', 1, B); await resolve(match, 'Alpha');
    assert.equal(match.board.Beta[0].hp, 80, 'not Hunted yet: 20');
    match = battle(index, make({ type: 'damage', amount: 20 }));
    queue(match, 'Alpha', 0, B); await endTurn(match); await endTurn(match);
    queue(match, 'Alpha', 1, B); await resolve(match, 'Alpha');
    assert.equal(match.board.Beta[0].hp, 60, 'Hunted: 20 + 20');
    match = battle(make({ type: 'damage', amount: 30, chance: 1 }), make({ type: 'damage', amount: 20 }));
    let hits = 0;
    for (let i = 0; i < 20; i++) {
        match.board.Beta[0].hp = 100; queue(match, 'Alpha', 0, B); await resolve(match, 'Alpha');
        if (match.board.Beta[0].hp < 100) hits += 1;
    }
    assert.ok(hits < 5, `a 1% chance landed ${hits} times in 20`);
});

// The maker's server, with the game's real live layer and in-memory database.
async function startMaker({ owners = '*', defaultOwners = false } = {}) {
    const collections = {};
    const user = { username: 'kito', role: 'admin' };
    const app = express();
    app.use(express.json());
    app.use('/api/arena-maker', createArenaMaker({ ...server.arenaMakerDepsForTests, ...(defaultOwners ? {} : { owners }), resolveUser: async () => user,
        getCollection: (name) => (collections[name] = collections[name] || fakeCollection()) }));
    const listener = await new Promise((done) => { const s = app.listen(0, () => done(s)); });
    const base = `http://127.0.0.1:${listener.address().port}/api/arena-maker`;
    const call = async (path, method = 'GET', body) => {
        const response = await fetch(base + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
        return { status: response.status, body: await response.json().catch(() => ({})) };
    };
    return { call, user, collections, close: () => new Promise((done) => listener.close(done)) };
}

test('Comic: make a character, launch it straight into the game with a news post, play it, then take it out', async () => {
    const maker = await startMaker();
    try {
        const created = await maker.call('/comic/entries', 'POST', { kind: 'new' });
        assert.equal(created.status, 201);
        const id = created.body.entry.id;
        let saved = await maker.call(`/comic/entries/${id}`, 'PUT', { draft: { name: '' } });
        assert.ok(saved.body.entry.problems.length, 'an empty draft lists what is missing');
        const draft = {
            name: 'Nightglass', description: 'A thief of light.', universe: 'dc', role: 'Ranged damage', roleCategory: 'damage', facePicture: '/api/arena-maker/art/abc.png',
            skills: [
                { name: 'Shard Volley', skillimage: '/s1.png', energy: ['Ninjutsu'], target: 'all-enemy', cooldown: 1, classes: ['Energy', 'Ranged', 'Instant'], effects: [{ type: 'damage', amount: 15 }] },
                { name: 'Blind', skillimage: '/s2.png', energy: ['Random'], target: 'single-enemy', cooldown: 2, classes: ['Mental', 'Ranged', 'Control'], effects: [{ type: 'stun', duration: 1 }, { type: 'damage', amount: 10, scope: 'random-other-enemy' }] },
                { name: 'Mirror', skillimage: '/s3.png', energy: ['Genjutsu'], target: 'self', cooldown: 3, classes: ['Strategic', 'Instant', 'Invisible'], effects: [{ type: 'reflect', duration: 1, scope: 'self' }] },
                { name: 'Fade', skillimage: '/s4.png', energy: ['Random'], target: 'self', cooldown: 4, classes: ['Strategic', 'Instant'], effects: [{ type: 'invulnerable', duration: 1, scope: 'self' }] },
            ],
        };
        saved = await maker.call(`/comic/entries/${id}`, 'PUT', { draft, newsText: 'Nightglass arrives!' });
        assert.deepEqual(saved.body.entry.problems, []);
        const launched = await maker.call(`/comic/entries/${id}/launch`, 'POST', {});
        assert.equal(launched.status, 200, JSON.stringify(launched.body));
        const index = chars().findIndex((c) => c.name === 'Nightglass');
        assert.ok(index >= 0, 'in the live roster');
        assert.equal(chars()[index].universe, 'dc');
        assert.ok(chars()[index].skills[0].skilldescription.length > 5, 'a description was written from the effects');
        const post = news.docs.find((p) => p.title === 'New character: Nightglass');
        assert.ok(post, 'a news post went up');
        assert.equal(post.arena, 'comic');
        assert.equal(post.paragraphs[0], 'Nightglass arrives!');
        assert.deepEqual(post.changes.map((c) => c.skillName), ['Shard Volley', 'Blind', 'Mirror', 'Fade']);
        // It plays: Shard Volley hits every enemy.
        const match = battle(index, make({ type: 'damage', amount: 20 }));
        queue(match, 'Alpha', 0, B); await endTurn(match);
        assert.deepEqual(match.board.Beta.map((u) => u.hp), [85, 85, 85]);
        assert.ok(server.getCharactersDataForTests().some((c) => c.name === 'Nightglass'));
        const list = await maker.call('/comic/entries');
        assert.equal(list.body.entries[0].status, 'live');
        // A second character can't take the same name.
        const second = await maker.call('/comic/entries', 'POST', { kind: 'new' });
        const clash = await maker.call(`/comic/entries/${second.body.entry.id}`, 'PUT', { draft: { ...draft } });
        assert.ok(clash.body.entry.problems.some((p) => /already in the game/.test(p)));
        const out = await maker.call(`/comic/entries/${id}/retire`, 'POST', {});
        assert.equal(out.status, 200);
        assert.ok(!chars().some((c) => c.name === 'Nightglass'), 'taken out of the roster');
    } finally { await maker.close(); }
});

test('Comic: a Rework of Storm replaces the live Storm until it is rolled back', async () => {
    const maker = await startMaker();
    try {
        const created = await maker.call('/comic/entries', 'POST', { kind: 'rework', of: 'storm' });
        assert.equal(created.status, 201);
        const id = created.body.entry.id;
        const opened = await maker.call(`/comic/entries/${id}`);
        const draft = opened.body.entry.draft;
        const strike = draft.skills.find((s) => s.name === 'Lightning Strike');
        assert.ok(strike.effects.every((e) => e.type === 'keep'), 'hand-written effects come in as kept');
        strike.effects = [{ type: 'damage', amount: 40, piercing: true }].concat(strike.effects.slice(1));
        const saved = await maker.call(`/comic/entries/${id}`, 'PUT', { draft });
        assert.deepEqual(saved.body.entry.problems, []);
        const launched = await maker.call(`/comic/entries/${id}/launch`, 'POST', {});
        assert.equal(launched.status, 200, JSON.stringify(launched.body));
        const storm = () => chars().findIndex((c) => c.id === 'storm');
        const play = async () => {
            const match = battle(storm(), make({ type: 'damage', amount: 20 }));
            const skillIndex = chars()[storm()].skills.findIndex((s) => s.name === 'Lightning Strike');
            queue(match, 'Alpha', skillIndex, B); await endTurn(match);
            return { hp: match.board.Beta[0].hp, stunned: ids(match, 'Beta').includes('stunned') };
        };
        assert.deepEqual(await play(), { hp: 60, stunned: true }, 'the Rework: 40 damage, and the stun it kept');
        const post = news.docs.find((p) => p.title === 'Storm reworked');
        assert.deepEqual(post.changes.map((c) => c.skillName), ['Lightning Strike'], 'the news shows only the changed skill');
        const back = await maker.call(`/comic/entries/${id}/rollback`, 'POST', {});
        assert.equal(back.status, 200);
        assert.deepEqual(await play(), { hp: 75, stunned: true }, 'Storm plays as before again');
    } finally { await maker.close(); }
});

test('Pokémon: a made Pokémon with its own types launches past the strict type check and plays', async () => {
    const maker = await startMaker();
    try {
        const created = await maker.call('/pokemon/entries', 'POST', { kind: 'new' });
        const id = created.body.entry.id;
        const draft = {
            name: 'Voltmoth', types: ['Bug', 'Electric'], roleCategory: 'controller', facePicture: '/f.png', description: 'A buzzing moth.',
            skills: [
                { name: 'Spark Dust', skillimage: '/1.png', energy: ['Ninjutsu'], target: 'single-enemy', cooldown: 0, classes: ['Electric', 'Special', 'Instant'], effects: [{ type: 'damage', amount: 20 }] },
                { name: 'Static Wing', skillimage: '/2.png', energy: ['Random'], target: 'single-enemy', cooldown: 2, classes: ['Bug', 'Physical', 'Action'], effects: [{ type: 'overTime', duration: 2, amount: 10 }] },
                { name: 'Cocoon', skillimage: '/3.png', energy: ['Genjutsu'], target: 'self', cooldown: 3, classes: ['Normal', 'Strategic', 'Instant'], effects: [{ type: 'defense', duration: 99, amount: 25, scope: 'self' }] },
                { name: 'Flutter', skillimage: '/4.png', energy: ['Random'], target: 'self', cooldown: 4, classes: ['Flying', 'Strategic', 'Instant'], effects: [{ type: 'invulnerable', duration: 1, scope: 'self' }] },
            ],
        };
        const saved = await maker.call(`/pokemon/entries/${id}`, 'PUT', { draft });
        assert.deepEqual(saved.body.entry.problems, []);
        const launched = await maker.call(`/pokemon/entries/${id}/launch`, 'POST', {});
        assert.equal(launched.status, 200, JSON.stringify(launched.body));
        const live = chars().find((c) => c.name === 'Voltmoth');
        assert.deepEqual(live.pokemonTypes, ['Bug', 'Electric']);
        assert.equal(live.skills[0].classes[0], 'Electric', 'the move type leads its classes');
        assert.ok(news.docs.some((p) => p.title === 'New Pokémon: Voltmoth' && p.arena === 'pokemon'));
        await maker.call(`/pokemon/entries/${id}/retire`, 'POST', {});
    } finally { await maker.close(); }
});

test('with no owner list set only kito can launch, roll back or take out; other admins can still build drafts', async () => {
    const maker = await startMaker({ defaultOwners: true });
    try {
        maker.user.username = 'helper';
        const created = await maker.call('/comic/entries', 'POST', { kind: 'new' });
        assert.equal(created.status, 201, 'other admins can still make drafts');
        assert.equal((await maker.call(`/comic/entries/${created.body.entry.id}/launch`, 'POST', {})).status, 403);
        assert.equal((await maker.call(`/comic/entries/${created.body.entry.id}/rollback`, 'POST', {})).status, 403);
        assert.equal((await maker.call(`/comic/entries/${created.body.entry.id}/retire`, 'POST', {})).status, 403);
        assert.equal((await maker.call('/pokemon/entries')).body.owner, false);
        maker.user.username = 'kito';
        assert.equal((await maker.call('/pokemon/entries')).body.owner, true);
    } finally { await maker.close(); }
});

test('only the owners can launch when the owner list is set; others can still build drafts', async () => {
    const maker = await startMaker({ owners: 'kito' });
    try {
        maker.user.username = 'helper';
        const created = await maker.call('/comic/entries', 'POST', { kind: 'new' });
        assert.equal(created.status, 201);
        const launch = await maker.call(`/comic/entries/${created.body.entry.id}/launch`, 'POST', {});
        assert.equal(launch.status, 403);
        assert.equal((await maker.call('/comic/entries')).body.owner, false);
    } finally { await maker.close(); }
});

test('Comic Arena and Pokemon Arena each get a news post about the Character Maker', async () => {
    const { comicNewsPost, pokemonNewsPost, syncCharacterMakerNews } = require('../sync_character_maker_news');
    assert.equal(comicNewsPost.arena, 'comic');
    assert.equal(pokemonNewsPost.arena, 'pokemon');
    const posts = fakeCollection();
    await syncCharacterMakerNews({ collection: () => posts });
    assert.equal(posts.docs.length, 2);
    assert.ok(posts.docs.every((post) => post.paragraphs.length >= 5 && post.paragraphs.every((line) => line.length < 400)));
});
