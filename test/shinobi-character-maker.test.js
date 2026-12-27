'use strict';

// Shinobi Arena's Character Maker: every effect it offers plays in real battles, a Rework keeps the skills it
// doesn't rebuild exactly as the code plays them, rolling back puts the code's version back, and the maker's
// server makes, launches, reworks, rolls back and takes out characters with news posts.
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const test = require('node:test');
const express = require('express');

const directory = path.resolve(__dirname, '../.shinobi-arena');

// A small in-memory stand-in for the Mongo collections the maker uses.
function fakeCollection() {
    const docs = [];
    const get = (doc, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), doc);
    const same = (value, rule) => (rule && typeof rule === 'object' && !Array.isArray(rule) && '$in' in rule
        ? rule.$in.some(v => JSON.stringify(v) === JSON.stringify(value)) : JSON.stringify(value) === JSON.stringify(rule));
    const matches = (doc, q = {}) => Object.entries(q).every(([k, v]) => same(get(doc, k), v));
    const set = (doc, u) => Object.entries(u.$set || {}).forEach(([k, v]) => { doc[k] = v; });
    const copy = d => (Buffer.isBuffer(d.data) ? { ...d } : JSON.parse(JSON.stringify(d)));
    return {
        docs,
        find: q => ({ order: null, sort(s) { this.order = s; return this; }, async toArray() {
            const list = docs.filter(d => matches(d, q)).map(copy);
            if (this.order) { const [[k, dir]] = Object.entries(this.order); list.sort((a, b) => (new Date(a[k]) - new Date(b[k])) * dir); }
            return list;
        } }),
        findOne: async q => { const d = docs.find(x => matches(x, q)); return d ? copy(d) : null; },
        insertOne: async d => { docs.push({ ...d }); return { insertedId: d._id || `id${docs.length}` }; },
        updateOne: async (q, u, o = {}) => {
            let d = docs.find(x => matches(x, q));
            if (!d && o.upsert) { d = { ...q, ...(u.$setOnInsert || {}) }; docs.push(d); }
            if (d) set(d, u);
            return { matchedCount: d ? 1 : 0 };
        },
        updateMany: async (q, u) => { docs.filter(x => matches(x, q)).forEach(d => set(d, u)); return {}; },
        deleteOne: async q => { const i = docs.findIndex(x => matches(x, q)); if (i >= 0) docs.splice(i, 1); return {}; },
    };
}

const collections = {};
const getCollection = name => (collections[name] ??= fakeCollection());
let signedIn = { username: 'kito', role: 'admin' };
const requireSession = (req, res, next) => {
    if (!signedIn) return res.status(401).json({ error: 'Unauthorized.' });
    req.authUser = signedIn;
    return next();
};
const router = require('../shinobi-router.cjs')(directory, requireSession, () => null, null, undefined, () => null, requireSession, getCollection);
const engine = globalThis.ShinobiCombat;
const Made = globalThis.ShinobiMade;
const { roster } = globalThis.shinobiRoster;
const id = slug => '/chars/' + slug;
const starters = ['uzumaki-naruto', 'haruno-sakura', 'uchiha-sasuke', 'inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata', 'nara-shikamaru'].map(id);
const full = game => { for (const side of [0, 1]) game.chakra[side] = { taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 }; };
const next = game => { engine.end(game); engine.end(game); full(game); };

function skill(name, target, effects, classes = ['Chakra', 'Ranged', 'Instant']) {
    return { name, description: name, target, effects, classes, cost: ['ninjutsu'], cooldown: 0, picture: '', keep: false };
}
// A made character whose first skill is `first` (the others are filler), in a fresh battle against three starters.
function battleWith(first, random = () => 0.5) {
    const filler = skill('Filler', 'enemy', [{ type: 'damage', amount: 5 }]);
    Made.register([{ id: id('made-tester'), name: 'Tester', face: '', skills: [first, filler, filler, filler] }]);
    engine.syncMade();
    const game = engine.create([[id('made-tester'), starters[1], starters[2]], starters.slice(3, 6)], random);
    full(game);
    return { game, me: game.teams[0][0], ally: game.teams[0][1], enemies: game.teams[1] };
}
function cleanUp() { for (const made of [...Made.specs.keys()]) Made.unregister(made); engine.syncMade(); }

test('the catalog explains every effect, target, class, place an effect lands and condition', () => {
    const { CATALOG } = Made;
    for (const [key, effect] of Object.entries(CATALOG.effects)) {
        assert.ok(effect.name && effect.text.length > 20, key);
        assert.equal(typeof effect.say, 'function', key);
    }
    for (const list of [CATALOG.targets, CATALOG.scopes, CATALOG.damage, CATALOG.range, CATALOG.actions, CATALOG.tags]) {
        for (const entry of list) assert.ok(entry.text && entry.text.length > 10, entry.name || entry.id);
    }
    for (const condition of CATALOG.conditions) assert.ok(condition.text, condition.key);
    assert.ok(Object.keys(CATALOG.effects).length >= 25);
});

test('every effect does what it says in a real battle', (t) => {
    t.after(cleanUp);
    const cast = (game, unit, index, target) => assert.equal(engine.cast(game, unit, index, target), true);

    let b = battleWith(skill('Hit', 'enemy', [{ type: 'damage', amount: 30 }]));
    cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 70, 'damage');

    b = battleWith(skill('Wave', 'all enemies', [{ type: 'damage', amount: 10, kind: 'affliction' }]));
    cast(b.game, b.me, 0, engine.options(b.game, b.me, 0)[0]);
    assert.deepEqual(b.enemies.map(e => e.hp), [90, 90, 90], 'all enemies');

    b = battleWith(skill('Burn', 'enemy', [{ type: 'overTime', amount: 10, turns: 3 }]));
    cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 90);
    next(b.game);
    assert.equal(b.enemies[0].hp, 80, 'damage every turn, second turn');
    next(b.game);
    assert.equal(b.enemies[0].hp, 70, 'damage every turn, third turn');
    next(b.game);
    assert.equal(b.enemies[0].hp, 70, 'it ends after three turns');

    b = battleWith(skill('Leech', 'enemy', [{ type: 'drainHealth', amount: 20 }]));
    b.me.hp = 50;
    cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 80);
    assert.equal(b.me.hp, 70, 'steal health');

    b = battleWith(skill('Finish', 'enemy', [{ type: 'execute', amount: 25 }]));
    b.enemies[0].hp = 25;
    cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 0, 'defeat if low');

    b = battleWith(skill('Mend', 'ally', [{ type: 'heal', amount: 25 }], ['Instant']));
    b.ally.hp = 50;
    cast(b.game, b.me, 0, b.ally);
    assert.equal(b.ally.hp, 75, 'heal');

    b = battleWith(skill('Regrow', 'all allies', [{ type: 'healOverTime', amount: 10, turns: 2 }], ['Instant']));
    for (const unit of b.game.teams[0]) unit.hp = 50;
    cast(b.game, b.me, 0, engine.options(b.game, b.me, 0)[0]);
    assert.deepEqual(b.game.teams[0].map(u => u.hp), [60, 60, 60]);
    next(b.game);
    assert.deepEqual(b.game.teams[0].map(u => u.hp), [70, 70, 70], 'heal every turn, whole team');

    b = battleWith(skill('Bind', 'enemy', [{ type: 'stun', turns: 1, classes: ['Physical'] }]));
    cast(b.game, b.me, 0, b.enemies[0]);
    assert.deepEqual(b.enemies[0].effects.stun.value, ['physical'], 'stuns only Physical skills');
    b = battleWith(skill('Bind all', 'enemy', [{ type: 'stun', turns: 1 }]));
    cast(b.game, b.me, 0, b.enemies[0]);
    engine.end(b.game); full(b.game);
    assert.equal([0, 1, 2, 3].some(index => engine.options(b.game, b.enemies[0], index).length), false, 'a full stun stops every skill');

    b = battleWith(skill('Steady', 'self', [{ type: 'stunImmune', turns: 1 }, { type: 'invulnerable', turns: 1 }, { type: 'reduction', amount: 10, turns: 1 },
        { type: 'defense', amount: 25 }, { type: 'power', amount: 10, turns: 2 }], ['Instant']));
    cast(b.game, b.me, 0, b.me);
    assert.ok(b.me.effects.stunImmune && b.me.effects.invulnerable, 'ignore stuns and invulnerable');
    assert.equal(b.me.effects.hardGuard.value, 10, 'damage reduction');
    assert.equal(b.me.shields, 25, 'destructible defense');
    engine.end(b.game); full(b.game);
    assert.equal([0, 1, 2, 3].flatMap(index => engine.options(b.game, b.enemies[0], index)).includes(b.me), false, 'enemies can\'t target an invulnerable user');
    engine.end(b.game); full(b.game);
    cast(b.game, b.me, 1, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 85, 'deal more damage: 5 + 10');

    b = battleWith(skill('Crack', 'enemy', [{ type: 'breakDefense' }, { type: 'weakness', amount: 10, turns: 2 }, { type: 'healBlock', turns: 1 },
        { type: 'exposed', turns: 1 }, { type: 'costMore', amount: 1, turns: 1 }, { type: 'taunt', turns: 1 }]));
    b.enemies[0].shields = 30;
    cast(b.game, b.me, 0, b.enemies[0]);
    const e = b.enemies[0];
    assert.equal(e.shields, 0, 'destroy destructible defense');
    assert.equal(e.effects.weakness.value, 10, 'deal less damage');
    assert.ok(e.effects.healBlock && e.effects.exposed, 'can\'t be healed, exposed');
    assert.equal(e.effects.harmTax.value, 1, 'harmful skills cost more');
    assert.equal(e.effects.forcedTarget.value, b.me, 'taunt');
    engine.end(b.game); full(b.game);
    assert.equal(engine.skillCosts(b.game, e, 0).filter(c => c === 'random').length >= 1, true);

    b = battleWith(skill('Ward', 'ally', [{ type: 'counter', turns: 1, amount: 15 }, { type: 'immunity', turns: 1 }], ['Instant']));
    cast(b.game, b.me, 0, b.ally);
    assert.ok(b.ally.effects.immunity, 'ignore harmful effects');
    engine.end(b.game); full(b.game);
    const attacker = b.enemies[0];
    const before = b.ally.hp;
    const index = [0, 1, 2, 3].find(i => engine.options(b.game, attacker, i).includes(b.ally));
    engine.cast(b.game, attacker, index, b.ally);
    assert.equal(b.ally.hp, before, 'counter: the skill did nothing');
    assert.equal(attacker.hp, 85, 'counter: 15 damage to whoever was countered');

    b = battleWith(skill('Siphon', 'enemy', [{ type: 'drain' }, { type: 'removeChakra' }, { type: 'gainChakra' }]));
    const sum = side => Object.values(b.game.chakra[side]).reduce((x, y) => x + y, 0);
    const [mine, theirs] = [sum(0), sum(1)];
    cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(sum(1), theirs - 2, 'steal chakra and remove chakra take 2 from the enemies');
    assert.equal(sum(0), mine - 1 + 2, 'paid 1, stole 1, gained 1');

    b = battleWith(skill('Purge', 'ally', [{ type: 'cleanse' }], ['Instant']));
    b.ally.effects.stun = { value: ['all'], until: 99 };
    b.ally.effects.weakness = { value: 10, until: 99 };
    cast(b.game, b.me, 0, b.ally);
    assert.equal(b.ally.effects.stun, undefined, 'remove harmful effects');
    assert.equal(b.ally.effects.weakness, undefined);
});

test('where effects land, marks and conditions', (t) => {
    t.after(cleanUp);
    let b = battleWith(skill('Spread', 'enemy', [{ type: 'damage', amount: 10 }, { type: 'damage', amount: 5, scope: 'otherEnemies' },
        { type: 'heal', amount: 10, scope: 'allies' }, { type: 'defense', amount: 5, scope: 'self' }]));
    for (const unit of b.game.teams[0]) unit.hp = 50;
    engine.cast(b.game, b.me, 0, b.enemies[1]);
    assert.deepEqual(b.enemies.map(e => e.hp), [95, 90, 95], 'the target and the other enemies');
    assert.deepEqual(b.game.teams[0].map(u => u.hp), [60, 60, 60], 'the user\'s whole team');
    assert.equal(b.me.shields, 5, 'the user');

    b = battleWith(skill('Scatter', 'enemy', [{ type: 'damage', amount: 7, scope: 'otherEnemy' }]), () => 0);
    engine.cast(b.game, b.me, 0, b.enemies[0]);
    assert.deepEqual(b.enemies.map(e => e.hp), [100, 93, 100], 'a random different enemy is never the target');

    b = battleWith(skill('Mark then strike', 'enemy', [{ type: 'damage', amount: 40, ifMarked: 'Fog' }, { type: 'mark', label: 'Fog', turns: 2 },
        { type: 'damage', amount: 10, ifNotMarked: 'Nothing' }, { type: 'damage', amount: 50, targetBelow: 20 }, { type: 'damage', amount: 50, userBelow: 10 },
        { type: 'damage', amount: 50, chance: 40 }]), () => 0.5);
    engine.cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 90, 'no Fog yet, only the unconditional 10 (the 40% chance fails at 0.5)');
    next(b.game);
    engine.cast(b.game, b.me, 0, b.enemies[0]);
    assert.equal(b.enemies[0].hp, 40, 'marked with Fog now: 40 more, plus 10');
});

test('a made character is listed as playable, and the website editor leaves it alone', (t) => {
    t.after(cleanUp);
    const { me } = battleWith(skill('Hit', 'enemy', [{ type: 'damage', amount: 30 }]));
    assert.equal(me.fighter.name, 'Tester');
    assert.equal(me.madeNew, true);
    assert.ok(engine.ready.has(id('made-tester')));
    globalThis.ShinobiCharacterEdits.apply([{ id: id('made-tester'), name: 'Edited', skills: {} }]);
    assert.equal(roster.find(f => f.id === id('made-tester')).name, 'Tester');
    globalThis.ShinobiCharacterEdits.apply([]);
    cleanUp();
    assert.equal(engine.ready.has(id('made-tester')), false, 'taken out again');
    assert.equal(roster.some(f => f.id === id('made-tester')), false);
});

test('a Rework keeps the skills it does not rebuild as the code plays them, and rolls back to the code', (t) => {
    t.after(cleanUp);
    const naruto = roster.find(f => f.id === starters[0]);
    const spec = {
        id: starters[0], name: 'Naruto (Rework)', bio: naruto.bio, face: '',
        skills: naruto.skills.slice(0, 4).map((s, i) => ({ name: i === 0 ? 'Big Combo' : s.name, description: s.description,
            classes: ['Physical', 'Melee', 'Instant'], cost: ['random'], cooldown: 0, target: 'enemy', picture: '', keep: i !== 0,
            effects: i === 0 ? [{ type: 'damage', amount: 50 }] : [] })),
    };
    Made.register([spec]);
    engine.syncMade();
    let game = engine.create([[starters[0], starters[1], starters[2]], starters.slice(3, 6)], () => 0.5);
    full(game);
    let me = game.teams[0][0];
    let enemy = game.teams[1][0];
    assert.equal(me.fighter.name, 'Naruto (Rework)');
    engine.cast(game, me, 0, enemy);
    assert.equal(enemy.hp, 50, 'the rebuilt skill');
    next(game);
    engine.cast(game, me, 2, engine.options(game, me, 2)[0]);
    assert.ok(me.effects.clones, 'Shadow Clones kept as the code plays it');
    next(game);
    engine.cast(game, me, 1, enemy);
    assert.equal(enemy.hp, 5, 'Rasengan kept, 45 damage');

    Made.unregister(starters[0]);
    engine.syncMade();
    assert.equal(roster.find(f => f.id === starters[0]), naruto, 'the code\'s Naruto is back');
    game = engine.create([[starters[0], starters[1], starters[2]], starters.slice(3, 6)], () => 0.5);
    full(game);
    me = game.teams[0][0]; enemy = game.teams[1][0];
    engine.cast(game, me, 0, enemy);
    assert.equal(enemy.hp, 80, 'Uzumaki Naruto Combo deals 20 again');
});

test('the maker checks drafts and writes descriptions', () => {
    const good = {
        name: 'Tester', face: `made-art/${'a'.repeat(24)}.png`,
        skills: [0, 1, 2, 3].map(i => ({ name: `S${i}`, classes: ['Chakra', 'Ranged', 'Instant'], cost: ['ninjutsu'], target: 'enemy',
            effects: [{ type: 'damage', amount: 25 }, { type: 'mark', label: 'Fog', turns: 2 }] })),
    };
    const { spec, problems } = Made.clean(good, { names: ['Uzumaki Naruto'] });
    assert.deepEqual(problems, []);
    assert.equal(spec.skills[0].description, 'This skill deals 25 damage to one enemy and marks them with "Fog" for 2 turns.');
    assert.equal(spec.skills[0].picture, good.face, 'the face picture stands in for a missing skill picture');
    const bad = Made.clean({ name: 'Uzumaki Naruto', skills: [{ name: '', classes: ['Physical', 'Chakra', 'Instant', 'Action'], effects: [] }] }, { names: ['Uzumaki Naruto'] });
    for (const words of ['already a character called', 'Upload a face picture', 'needs 4 skills', 'needs a name',
        'exactly one of Instant', 'only have one of Physical', 'at least one effect']) {
        assert.ok(bad.problems.some(p => p.includes(words)), words);
    }
});

// ---- The maker's server, through HTTP.
function serve() {
    const app = express();
    app.use(express.json());
    app.use('/shinobi', router);
    return new Promise(resolve => { const server = app.listen(0, () => resolve(server)); });
}
async function call(server, method, url, body, type) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
        method, headers: body ? { 'Content-Type': type || 'application/json' } : undefined,
        body: body ? (type ? body : JSON.stringify(body)) : undefined,
    });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: response.status, json, text };
}

test('make, launch, rework, roll back and take out through the maker\'s server', async (t) => {
    const server = await serve();
    t.after(() => { server.close(); cleanUp(); signedIn = { username: 'kito', role: 'admin' }; });
    await router.loadMadeCharacters();

    signedIn = { username: 'player', role: 'user' };
    assert.equal((await call(server, 'GET', '/shinobi/maker/entries')).status, 403, 'players can\'t use it');
    signedIn = { username: 'kito', role: 'admin' };

    const art = await call(server, 'POST', '/shinobi/maker/art', Buffer.from('fake png bytes'), 'image/png');
    assert.equal(art.status, 200);
    assert.match(art.json.path, /^made-art\/[a-f0-9]{24}\.png$/);
    const picture = await call(server, 'GET', '/shinobi/' + art.json.path);
    assert.equal(picture.status, 200, 'pictures are served to everyone');

    const created = await call(server, 'POST', '/shinobi/maker/entries', { kind: 'new' });
    assert.equal(created.status, 201);
    const entryId = created.json.entry.id;
    const draft = {
        name: 'Kirigakure Shade', bio: 'From the mist.', face: art.json.path,
        skills: ['Mist Fang', 'Fog Bind', 'Silent Kill', 'Hidden Mist'].map((name, i) => ({ name, classes: i === 3 ? ['Instant'] : ['Chakra', 'Ranged', 'Instant'],
            cost: ['ninjutsu'], cooldown: i === 3 ? 4 : 0, target: i === 3 ? 'self' : 'enemy',
            effects: i === 3 ? [{ type: 'invulnerable', turns: 1 }] : [{ type: 'damage', amount: 20 + i * 5 }] })),
    };
    const saved = await call(server, 'PUT', `/shinobi/maker/entries/${entryId}`, { draft, newsText: '' });
    assert.deepEqual(saved.json.entry.problems, []);
    const launched = await call(server, 'POST', `/shinobi/maker/entries/${entryId}/launch`);
    assert.equal(launched.status, 200, launched.text);
    const shadeId = launched.json.characterId;
    assert.equal(shadeId, '/chars/made-kirigakure-shade');
    assert.ok(engine.ready.has(shadeId), 'battles can use it straight away');

    const site = JSON.parse((await call(server, 'GET', '/shinobi/catalog/roster.json')).text);
    const listed = site.characters.find(c => c.id === shadeId);
    assert.ok(listed, 'the Characters & Skills page lists it');
    assert.equal(listed.skills[2].description, 'This skill deals 30 damage to one enemy.');
    const client = await call(server, 'GET', '/shinobi/made-characters.js');
    assert.match(client.text, /ShinobiMade\.register\(\[\{"name":"Kirigakure Shade"/, 'the game client gets it');
    const news = collections.news_posts.docs.at(-1);
    assert.equal(news.title, 'Shinobi Arena: Kirigakure Shade joins the battle');
    assert.equal(news.arena, 'shinobi');
    assert.deepEqual(news.blocks.at(-1), { type: 'character', id: shadeId, allSkills: true }, 'the news shows the skills as the Characters & Skills page does');

    // A Rework of a character in code, keeping three skills.
    const rework = await call(server, 'POST', '/shinobi/maker/entries', { kind: 'rework', of: starters[0] });
    assert.equal(rework.status, 201);
    const opened = await call(server, 'GET', `/shinobi/maker/entries/${rework.json.entry.id}`);
    assert.equal(opened.json.base.canKeep, true);
    const reworkDraft = opened.json.entry.draft;
    assert.ok(reworkDraft.skills.every(s => s.keep), 'every skill starts kept');
    reworkDraft.skills[0] = { ...reworkDraft.skills[0], keep: false, description: '', effects: [{ type: 'damage', amount: 35 }] };
    await call(server, 'PUT', `/shinobi/maker/entries/${rework.json.entry.id}`, { draft: reworkDraft });
    const reworked = await call(server, 'POST', `/shinobi/maker/entries/${rework.json.entry.id}/launch`);
    assert.equal(reworked.status, 200, reworked.text);
    let game = engine.create([[starters[0], starters[1], starters[2]], starters.slice(3, 6)], () => 0.5);
    full(game);
    engine.cast(game, game.teams[0][0], 0, game.teams[1][0]);
    assert.equal(game.teams[1][0].hp, 65, 'the reworked skill deals 35');
    const reworkNews = collections.news_posts.docs.at(-1);
    assert.equal(reworkNews.title, 'Shinobi Arena: Uzumaki Naruto reworked');
    assert.deepEqual(reworkNews.blocks.at(-1), { type: 'character', id: starters[0], skills: ['Uzumaki Naruto Combo'] }, 'only the changed skill');

    const back = await call(server, 'POST', `/shinobi/maker/entries/${rework.json.entry.id}/rollback`);
    assert.equal(back.status, 200);
    game = engine.create([[starters[0], starters[1], starters[2]], starters.slice(3, 6)], () => 0.5);
    full(game);
    engine.cast(game, game.teams[0][0], 0, game.teams[1][0]);
    assert.equal(game.teams[1][0].hp, 80, 'back to the code: 20 damage');

    // Only kito can launch, roll back or take out (unless ARENA_MAKER_OWNERS names others); other admins can still make drafts.
    signedIn = { username: 'helper', role: 'admin' };
    const other = await call(server, 'POST', '/shinobi/maker/entries', { kind: 'new' });
    assert.ok(other.json.entry, 'other admins can still make drafts');
    assert.equal((await call(server, 'POST', `/shinobi/maker/entries/${other.json.entry.id}/launch`)).status, 403, 'only kito can launch');
    assert.equal((await call(server, 'POST', `/shinobi/maker/entries/${entryId}/retire`)).status, 403, 'only kito can take characters out');
    signedIn = { username: 'kito', role: 'admin' };

    // After a restart the live characters come back from the database.
    cleanUp();
    await router.loadMadeCharacters();
    assert.ok(engine.ready.has(shadeId), 'loaded again at startup');
    assert.equal(roster.find(f => f.id === starters[0]).name, 'Uzumaki Naruto', 'the rolled-back Rework stays rolled back');

    const out = await call(server, 'POST', `/shinobi/maker/entries/${entryId}/retire`);
    assert.equal(out.status, 200);
    assert.equal(engine.ready.has(shadeId), false, 'taken out');
    assert.equal(collections.news_posts.docs.at(-1).title, 'Shinobi Arena: Kirigakure Shade taken out');
});

test('the Character Maker news posts go up once each', async () => {
    const { ObjectId } = require('mongodb');
    const news = fakeCollection();
    const appState = fakeCollection();
    for (const file of ['../shinobi-character-maker-news.cjs', '../shinobi-maker-missions-news.cjs']) {
        await require(file)(news, appState, ObjectId);
        await require(file)(news, appState, ObjectId);
    }
    assert.equal(news.docs.length, 2);
    assert.equal(news.docs[1].title, 'Shinobi Arena: Character Maker missions');
    assert.equal(news.docs[0].title, 'Shinobi Arena: The Character Maker');
    assert.equal(news.docs[0].arena, 'shinobi');
});

test('a made character can come with an unlock mission, which the mission list, the website and progress follow', async (t) => {
    const server = await serve();
    t.after(() => { server.close(); cleanUp(); globalThis.ShinobiMissions.rebuild(); });
    await router.loadMadeCharacters();
    const art = await call(server, 'POST', '/shinobi/maker/art', Buffer.from('another picture'), 'image/png');
    const created = await call(server, 'POST', '/shinobi/maker/entries', { kind: 'new' });
    const entryId = created.json.entry.id;
    const draft = {
        name: 'Mission Tester', face: art.json.path,
        skills: [0, 1, 2, 3].map(i => ({ name: `Move ${i}`, classes: ['Physical', 'Melee', 'Instant'], cost: ['taijutsu'], target: 'enemy', effects: [{ type: 'damage', amount: 20 }] })),
        mission: { on: true, name: 'The Tester Trial', category: 'Tales Missions', rank: 0, streak: false, goal: 2, fighters: [starters[0], starters[1]] },
    };
    const saved = await call(server, 'PUT', `/shinobi/maker/entries/${entryId}`, { draft });
    assert.deepEqual(saved.json.entry.problems, []);
    assert.equal(saved.json.entry.draft.mission.on, true, 'the mission stays ticked when the draft is opened again');
    const launched = await call(server, 'POST', `/shinobi/maker/entries/${entryId}/launch`);
    assert.equal(launched.status, 200, launched.text);
    const madeId = launched.json.characterId;

    const Missions = globalThis.ShinobiMissions;
    const mission = Missions.missions.find(m => m.unlocks.includes(madeId));
    assert.ok(mission, 'the mission list has it');
    assert.equal(mission.name, 'The Tester Trial');
    assert.deepEqual(mission.displayObjectives, ['Win 2 battles with Uzumaki Naruto or Haruno Sakura.']);
    assert.deepEqual(mission.rules, [{ type: 'wins', goal: 2, fighters: [starters[0], starters[1]] }]);
    assert.ok(Missions.newCharacters.has(madeId) && Missions.missionOnlyCharacters.has(madeId), 'only the mission unlocks them');
    assert.equal(Missions.unlocked(madeId), false);

    const site = JSON.parse((await call(server, 'GET', '/shinobi/catalog/missions.json')).text);
    const listed = site.missions.find(m => m.name === 'The Tester Trial');
    assert.ok(listed, 'the Missions page lists it');
    assert.equal(listed.rank, 'Academy Student');
    assert.deepEqual(listed.unlocks.map(u => u.id), [madeId]);
    const roster = JSON.parse((await call(server, 'GET', '/shinobi/catalog/roster.json')).text);
    assert.deepEqual(roster.characters.find(c => c.id === madeId).missions, ['The Tester Trial']);
    assert.match(collections.news_posts.docs.at(-1).paragraphs[0], /To unlock them, reach Academy Student and finish the mission The Tester Trial: Win 2 battles with Uzumaki Naruto or Haruno Sakura/);

    // Two wins with Naruto in the team finish it, and the character is unlocked.
    const win = () => ({ winner: 0, missionSide: 0, startingTeams: [[starters[0], starters[2], starters[3]], starters.slice(4, 7)], missionActions: [] });
    Missions.record(win());
    assert.equal(Missions.complete(mission), false);
    const done = Missions.record(win());
    assert.deepEqual(done.map(m => m.name), ['The Tester Trial']);
    assert.equal(Missions.unlocked(madeId), true, 'unlocked once the mission is done');

    await call(server, 'POST', `/shinobi/maker/entries/${entryId}/retire`);
    assert.equal(Missions.missions.some(m => m.unlocks.includes(madeId)), false, 'taking the character out takes the mission out too');
    assert.equal(globalThis.shinobiMissions.some(m => m.unlocks.includes(madeId)), false);
});
