'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const folder = '../prototypes/final-fantasy-arena/';
const E = require(folder + 'engine.js');
const garland = require(folder + 'garland.cjs');
const { roster } = require(folder + 'roster.js');

const move = (name, target, effects, classes = ['Physical', 'Instant']) =>
    ({ id: name, name, cost: [], cooldown: 0, classes, target, effects });
const hit = (amount, extra) => ({ type: 'damage', amount, ...extra });
const dummy = (id, skills) => ({ id, name: id, skills, hpMax: 100 });
const side0 = ['garland', 'ally', 'spare'];
const side1 = ['enemy', 'enemy2', 'enemy3'];
const teams = [side0, side1];
const ally = dummy('ally', [
    move('Cleanse', 'ally', [{ type: 'cleanse', kind: 'harmful' }]),
    move('Allied Heal', 'allies', [{ type: 'heal', amount: 50 }]),
    move('Allied Attack', 'enemies', [hit(5)]),
]);
const spare = dummy('spare', [move('Guard', 'ally', [{ type: 'invulnerable', turns: 1 }])]);
const opponent = id => dummy(id, [
    move('Splash', 'enemy', [hit(32), hit(50, { on: 'otherEnemies' })]),
    move('Pierce', 'enemy', [hit(35, { piercing: true })]),
    move('Afflict', 'enemy', [{ type: 'afflict', amount: 35, once: true }], ['Affliction', 'Instant']),
    move('Ward', 'self', [{ type: 'invulnerable', turns: 1 }]),
]);
const catalog = [garland, ally, spare, ...side1.map(opponent)];
function setup() {
    const game = E.create({ teams, roster: catalog, random: E.seeded(14) });
    for (const pool of game.aether) for (const color of E.AETHER) pool[color] = 50;
    return { game, knight: game.teams[0][0], ally: game.teams[0][1], enemy: game.teams[1][0] };
}
function action(game, slot, skill, target) {
    const side = E.active(game);
    const plan = [{ slot, skill, target }];
    return { plan, payment: E.autoPayment(game.aether[side], E.planCosts(game, side, plan)) };
}
function cast(game, slot, skill, target) {
    const { plan, payment } = action(game, slot, skill, target);
    return E.execute(game, plan, payment);
}
const pass = game => E.applyTurn(game, { plan: [], payment: [] });
const foe = { side: 1, slot: 0 };
const self = { side: 0, slot: 0 };

test('Garland is absent from the public roster and has local art for every approval frame', () => {
    assert.equal(roster.some(({ id }) => id === garland.id), false);
    for (const file of [garland.render, garland.portrait, garland.passive.icon,
        ...garland.skills.flatMap(skill => [skill.icon, ...(skill.tools || []).map(form => form.icon)])]) {
        assert.ok(fs.statSync(path.resolve(__dirname, folder, file)).size > 0);
    }
    for (const [name, count] of Object.entries(garland.sprite.frames)) {
        const image = fs.readFileSync(path.resolve(__dirname, folder, garland.sprite.base + name + '.png'));
        assert.equal(image.readUInt32BE(16), garland.sprite.w * count, name);
        assert.equal(image.readUInt32BE(20), garland.sprite.h, name);
    }
});

test('Garland unlocks at Black Mage rank after a separate four-win streak with each Fiend', () => {
    const missions = require(folder + 'missions.js');
    const { forLevel } = require(folder + 'ranks.js');
    const state = missions.fresh();
    const fight = (team, won = true, mode = 'ranked', level = 16) => missions.recordBattle(state, {
        roster: [garland], team, mode, won, level,
    });
    assert.equal(garland.mission.name, 'The Former Knight of Cornelia');
    assert.equal(forLevel(garland.mission.minLevel).name, 'Black Mage');
    assert.deepEqual(garland.mission.characters, ['lich', 'marilith', 'kraken', 'tiamat']);
    assert.deepEqual(fight(['lich'], true, 'ranked', 15), []);
    assert.deepEqual(fight(['lich'], true, 'practice'), []);
    fight(['lich', 'marilith']);
    fight(['lich'], false);
    assert.deepEqual(missions.progress(state, garland).each.map(entry => entry.count), [0, 1, 0, 0]);
    for (let win = 0; win < 4; win++) fight(['lich', 'marilith', 'kraken'], true, 'quick');
    assert.equal(missions.unlocked(state, garland, 16), false);
    fight(['lich', 'tiamat'], false);
    for (let win = 0; win < 4; win++) fight(['tiamat']);
    assert.equal(missions.unlocked(state, garland, 16), true);
});

test('Chaos stacks grow only on Garland’s turns while healing continues on both sides’ turns', () => {
    const { game, knight } = setup();
    knight.hp = 10;
    const names = ['Earthquake', 'Earthquake', 'Cyclone', 'Cyclone', 'Blaze', 'Blaze', 'Soul of Chaos'];
    for (let ownTurn = 1; ownTurn <= 7; ownTurn++) {
        const previousHealth = knight.hp;
        const stacks = Math.min(ownTurn, 6);
        const ownEvents = pass(game);
        assert.equal(ownEvents.find(event => event.type === 'chaos')?.chaos, stacks);
        assert.equal(knight.chaos, stacks);
        assert.equal(E.skillAt(game, knight, 2).name, names[stacks]);
        assert.equal(E.skillAt(game, knight, 0).effects[0].amount, 15);
        assert.equal(knight.hp, Math.min(100, previousHealth + 2 * stacks));
        const enemyEvents = pass(game);
        assert.equal(enemyEvents.some(event => event.type === 'chaos'), false);
        assert.equal(knight.chaos, stacks);
        assert.equal(knight.hp, Math.min(100, previousHealth + 4 * stacks));
    }
    assert.equal(knight.chaos, 6);
});

test('six Chaos stacks heal Garland but do not reduce damage in a new battle', () => {
    const { game, knight } = setup();
    knight.chaos = 6;
    pass(game);
    cast(game, 0, 0, self);
    assert.equal(knight.hp, 68);
    pass(game);
    assert.equal(knight.hp, 80);
});

test('Garland’s first Chaos stack waits for his own turn if the opponent goes first', () => {
    const game = E.create({ teams: [side1, side0], roster: catalog, random: E.seeded(14) });
    const knight = game.teams[1][0];
    knight.hp = 40;
    assert.equal(pass(game).some(event => event.type === 'chaos'), false);
    assert.equal(knight.chaos || 0, 0);
    assert.equal(knight.hp, 40);
    assert.equal(pass(game).find(event => event.type === 'chaos')?.chaos, 1);
    assert.equal(knight.hp, 42);
});

test('Chain Impact is reciprocal, confines secondary damage, and adds pierceable reduction', () => {
    const { game, knight, enemy, ally: healer } = setup();
    cast(game, 0, 1, foe);
    assert.equal(enemy.hp, 90);
    assert.deepEqual(E.targets(game, knight, 0).candidates, [enemy]);
    pass(game);
    assert.deepEqual(E.targets(game, enemy, 0).candidates, [knight]);
    assert.match(E.checkPlan(game, 1, [{ slot: 0, skill: 0, target: { side: 0, slot: 1 } }]), /can't be chosen/);
    cast(game, 0, 0, self);
    assert.equal(knight.hp, 83);
    assert.equal(healer.hp, 100);
    assert.equal(game.teams[0][2].hp, 100);
    pass(game);
    pass(game);
    cast(game, 0, 1, self);
    assert.equal(knight.hp, 54);
    pass(game);
    assert.equal(E.targets(game, knight, 0).candidates.length, 3);
});

test('Twin Blades heals on each damaging hit, doubles recovery against a bound enemy and lands twice', () => {
    const { game, knight, enemy } = setup();
    knight.hp = 30;
    cast(game, 0, 1, foe);
    pass(game);
    pass(game);
    const first = cast(game, 0, 0, foe);
    assert.equal(first.find(event => event.type === 'heal').amount, 10);
    assert.equal(enemy.hp, 75);
    pass(game);
    pass(game);
    const last = pass(game);
    assert.equal(last.find(event => event.type === 'heal' && event.skill === 'Twin Blades').amount, 5);
    assert.equal(enemy.hp, 60);
    pass(game);
    pass(game);
    assert.equal(enemy.hp, 60);
});

test('Earthquake taxes skills, bars new invulnerability on a chained foe and Cyclone stuns a chained foe', () => {
    const { game, knight, enemy } = setup();
    cast(game, 0, 1, foe);
    pass(game);
    pass(game);
    knight.chaos = 1;
    cast(game, 0, 2, foe);
    assert.deepEqual(E.effectiveSkill(game, enemy, 3).cost, ['random']);
    pass(game);
    cast(game, 0, 3);
    assert.equal(E.invulnerable(game, enemy), false);
    const cyclone = setup();
    cast(cyclone.game, 0, 1, foe);
    pass(cyclone.game);
    pass(cyclone.game);
    cyclone.knight.chaos = 2;
    cast(cyclone.game, 0, 2, foe);
    assert.equal(E.has(cyclone.game, cyclone.enemy, 'paralyzed'), true);
    assert.equal(E.stunned(cyclone.game, cyclone.enemy), true);
});

test('Blaze burns twice and retaliates only once against each enemy who attacks Garland', () => {
    const { game, knight, enemy } = setup();
    knight.chaos = 4;
    cast(game, 0, 2, foe);
    assert.equal(enemy.hp, 75);
    pass(game);
    assert.equal(enemy.hp, 75);
    for (const attacker of game.teams[1]) assert.deepEqual(E.targets(game, attacker, 0).candidates, [knight]);
    const events = cast(game, 0, 1, self);
    assert.ok(events.some(event => event.type === 'heal' && event.skill === 'Blaze' && event.amount === 5));
    assert.equal(enemy.hp, 65);
    assert.equal(game.teams[1][1].hp, 100);
    assert.equal(E.statusesOf(game, enemy, 'garlandBlaze')[0].spent, true);
    pass(game);
    pass(game);
    assert.equal(enemy.hp, 60);
});

test('Soul of Chaos isolates both surviving fighters and deals exactly three pulses through counters and ignores', () => {
    const { game, knight, enemy } = setup();
    knight.chaos = 6;
    knight.hp = 10;
    enemy.statuses.push(...['counter', 'reflect', 'ignore'].map(kind => ({
        kind, what: 'harmful', until: 12, casterSide: 1, casterSlot: 0, action: 'Instant',
    })));
    const events = cast(game, 0, 2, foe);
    assert.equal(events.some(event => event.type === 'countered' || event.type === 'reflected'), false);
    assert.equal(knight.duel, true);
    assert.equal(enemy.duel, true);
    assert.equal(E.usable(game, knight, 0).ok, false);
    const heal = cast(game, 1, 1);
    assert.equal(heal.some(event => event.type === 'heal' && event.target.slot === 0), false);
    assert.equal(E.targets(game, game.teams[0][1], 2).candidates.includes(enemy), false);
    for (const team of game.teams) for (const unit of team.slice(1)) unit.alive = false;
    for (const hp of [90, 80, 70]) {
        pass(game);
        assert.equal(enemy.hp, hp);
        assert.equal(game.winner, null);
        if (hp > 70) pass(game);
    }
    assert.equal(knight.duel, undefined);
    assert.equal(enemy.duel, undefined);
    assert.equal(knight.hp, 100);
});

test('the duel breaks early on death and Thrill scales its heal and stun protection at cast time', () => {
    const { game, knight, enemy } = setup();
    knight.chaos = 5;
    knight.hp = 10;
    cast(game, 0, 3);
    assert.equal(knight.hp, 35);
    const [ignore] = E.statusesOf(game, knight, 'ignore');
    assert.equal(ignore.what, 'stun');
    assert.equal(ignore.until, game.turn + 6);
    pass(game);
    pass(game);
    enemy.hp = 7;
    cast(game, 0, 2, foe);
    const result = pass(game);
    assert.equal(enemy.alive, false);
    assert.equal(knight.duel, undefined);
    assert.ok(result.some(event => event.type === 'duelEnd'));
});

test('Garland’s skill forms retain their exact effects when opened for a rework', () => {
    const maker = require(folder + 'maker-catalog.js');
    for (const skill of maker.allSkills(garland)) {
        const problems = [];
        assert.deepEqual(maker.cleanSkill(maker.skillToBody(skill), skill.name, problems, garland.passive, skill), skill);
        assert.deepEqual(problems, []);
    }
});

test('admins can save Garland’s alternate forms in approvals without adding him to the playable roster', async () => {
    const entries = new Map();
    const maker = require(folder + 'maker.cjs')({
        resolveUser: async req => req.user,
        getCollection: name => name === 'ff_made_characters' ? {
            find(query) {
                return { toArray: async () => [...entries.values()].filter(entry => entry.status === query.status) };
            },
            async findOne(query) { return entries.get(query._id); },
            async insertOne(entry) { entries.set(entry._id, entry); },
        } : null,
        retryMs: 0,
    });
    const request = (url, role, body) => new Promise(resolve => {
        maker({ method: body ? 'PUT' : 'GET', url, body, user: { username: 'kito', role } }, {
            setHeader() {},
            end(payload) { resolve({ status: this.statusCode, body: JSON.parse(payload) }); },
        });
    });
    assert.equal((await request('/approval', 'player')).status, 403);
    const pending = (await request('/approval', 'admin')).body.entries.find(entry => entry.fighter.id === garland.id);
    assert.equal(pending.status, 'pending');
    const fighter = structuredClone(pending.fighter);
    fighter.mission = { name: 'Ignored simple approval fields', wins: 1, character: 'lich' };
    fighter.skills[2].tools[0].effects[0].amount = 21;
    const saved = await request('/approval/garland', 'admin', { revision: 0, action: 'pending', fighter });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.entry.fighter.skills[2].tools[0].effects[0].amount, 21);
    assert.deepEqual(saved.body.entry.fighter.mission, garland.mission);
    assert.deepEqual((await request('/launched.json', 'admin')).body.launched, []);
    assert.deepEqual(maker.news(), []);
});

test('releasing an older Garland approval carries the new mission into the roster and announcement', async () => {
    const fighter = structuredClone(garland);
    delete fighter.mission;
    delete fighter.unlock;
    fighter.missionOptional = true;
    let entry = { _id: 'approval-garland', status: 'waiting', kind: 'new', revision: 2, fighter };
    const store = {
        client: { withSession: run => run({ withTransaction: callback => callback() }) },
        find: query => ({ toArray: async () => entry.status === query.status ? [entry] : [] }),
        findOne: async query => query._id === entry._id && query.revision === entry.revision ? structuredClone(entry) : null,
        replaceOne: async (query, changed) => { assert.equal(query._id, entry._id); entry = changed; },
    };
    const maker = require(folder + 'maker.cjs')({
        resolveUser: async () => ({ username: 'kito', role: 'admin' }),
        getCollection: name => name === 'ff_made_characters' ? store : null,
        editor: { setLaunched() {} }, retryMs: 0,
    });
    const status = await new Promise(resolve => {
        maker({ method: 'POST', url: '/approval/batch', body: { action: 'release', items: [{ id: entry._id, revision: 2 }] } }, {
            setHeader() {}, end() { resolve(this.statusCode); },
        });
    });
    assert.equal(status, 200);
    assert.equal(entry.status, 'live');
    assert.deepEqual(entry.fighter.mission, garland.mission);
    assert.equal(entry.fighter.missionOptional, undefined);
    assert.match(entry.news.paragraphs[0], /The Former Knight of Cornelia.*Black Mage rank.*Tiamat/);
    assert.equal(entry.news.link.href, '/fantasy/characters?character=garland');
});
