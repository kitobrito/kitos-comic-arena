'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const root = __dirname + '/../prototypes/final-fantasy-arena/';
const ranger = require(root + 'ranger.cjs');
const { roster } = require(root + 'roster');
const engine = require(root + 'engine');
const catalog = require(root + 'maker-catalog');
const maker = require(root + 'maker.cjs');
const batches = require(root + 'release-batch.cjs');

function battle(random = () => 0.99) {
  const game = engine.create({
    teams: [
      ['ranger', 'monk', 'white-mage'],
      ['warrior', 'monk', 'thief'],
    ],
    roster: [...roster, ranger],
    random,
  });
  for (const pool of game.aether) for (const c of engine.AETHER) pool[c] = 30;
  const hero = game.teams[0][0],
    foes = game.teams[1];
  function cast(skill, slot = 0) {
    return engine.execute(
      game,
      [{ slot: 0, skill, target: { side: skill === 3 ? 0 : 1, slot } }],
      engine.autoPayment(game.aether[0], engine.effectiveSkill(game, hero, skill).cost),
    );
  }
  function round() {
    engine.endTurn(game);
    engine.endTurn(game);
  }
  return { hero, foes, game, cast, round };
}
test('Ranger loads through Maker rather than the static roster. Every skill round trips and the strips match the right-facing spec', () => {
  assert.ok(!roster.includes(ranger) && !roster.some((f) => f.id === 'ranger'));
  for (const skill of ranger.skills) {
    const problems = [];
    assert.deepEqual(
      catalog.cleanSkill(catalog.skillToBody(skill), 'skill', problems, ranger.passive, skill),
      skill,
    );
    assert.deepEqual(problems, []);
  }
  const s = ranger.sprite;
  assert.equal(s.faces, 'right');
  for (const [key, count] of Object.entries(s.frames)) {
    const png = fs.readFileSync(root + s.base + key + '.png');
    const { w, h } = s.overlays[key] || s;
    assert.equal(png.readUInt32BE(16), w * count);
    assert.equal(png.readUInt32BE(20), h);
  }
});
test('Ranger rotates arrows every own turn without repeating and can roll Iron again without firing', () => {
  const { hero, round } = battle(() => 0);
  assert.equal(hero.arrow, 'iron');
  round();
  assert.equal(hero.arrow, 'fire');
  round();
  assert.equal(hero.arrow, 'iron');
});
test('Aimed Arrow waits and fires the arrow selected before the next rotation', () => {
  const { game, hero, foes, cast, round } = battle(() => 0);
  assert.equal(hero.arrow, 'iron');
  cast(0);
  round();
  assert.equal(foes[0].hp, 100);
  assert.equal(engine.skillAt(game, hero, 0).anim, 'fire');
  round();
  assert.equal(foes[0].hp, 75);
  assert.equal(hero.arrow, 'iron');
});
for (const [arrow, hp, kind] of [
  ['fire', 70, 'afflict'],
  ['ice', 85, 'iceDelay'],
  ['earth', 80, 'stun'],
  ['holy', 85, 'silence'],
  ['lightning', 85, 'paralyzed'],
  ['demon', 60, 'healBlock'],
]) {
  test('Aimed Arrow · ' + arrow, () => {
    const { game, hero, foes, cast, round } = battle();
    hero.arrow = arrow;
    hero.hp = 70;
    cast(0);
    round();
    engine.endTurn(game);
    assert.equal(foes[0].hp, hp);
    assert.ok(foes[0].statuses.some((s) => s.kind === kind));
    if (arrow === 'lightning')
      assert.deepEqual(
        foes.map((u) => u.hp),
        [85, 90, 90],
      );
    if (arrow === 'holy') assert.equal(hero.hp, 85);
    if (arrow === 'demon') assert.equal(hero.hp, 55);
    if (arrow === 'fire') {
      engine.endTurn(game);
      round();
      round();
      assert.equal(foes[0].hp, 60);
    }
  });
}
test('Arrow Barrage cannot overlap and caps consecutive hits at 10, 20, 20 and 20', () => {
  const { game, hero, foes, cast, round } = battle();
  cast(1);
  round();
  assert.equal(engine.usable(game, hero, 1).ok, false);
  assert.equal(engine.cooldownLeft(game, hero, 1), 3);
  for (const hp of [90, 70, 50, 30]) {
    assert.equal(foes[2].hp, hp);
    round();
  }
});
test('Arrow Barrage resets its bonus after a turn on a different target', () => {
  const { game, foes, cast, round } = battle();
  cast(1);
  round();
  round();
  assert.equal(foes[2].hp, 70);
  game.random = () => 0;
  round();
  assert.equal(foes[0].hp, 90);
  game.random = () => 0.99;
  round();
  assert.equal(foes[2].hp, 60);
});
test('Ranger’s Mark costs no Aether, deals no damage and is visible for three turns', () => {
  const { game, hero, foes, cast, round } = battle();
  const aether = { ...game.aether[0] };
  assert.deepEqual(engine.effectiveSkill(game, hero, 2).cost, []);
  cast(2, 1);
  assert.deepEqual(game.aether[0], aether);
  assert.equal(foes[1].hp, 100);
  for (let i = 0; i < 3; i++) {
    for (const viewer of [0, 1]) {
      const marks = engine.effectsOn(game, foes[1], viewer).filter(s => s.kind === 'rangerMark');
      assert.equal(marks.length, 1);
    }
    round();
  }
  assert.equal(engine.statusesOf(game, foes[1], 'rangerMark').length, 0);
  cast(0, 1);
  assert.equal(foes[1].hp, 100, 'an expired mark cannot release the arrow immediately');
});
test('marks trigger immediate shots and reset cooldown', () => {
  const { game, hero, foes, cast, round } = battle();
  cast(2);
  round();
  hero.arrow = 'iron';
  cast(0);
  assert.equal(foes[0].hp, 75);
  assert.equal(hero.arrow, 'iron', 'firing does not rotate the arrow');
  assert.equal(engine.cooldownLeft(game, hero, 0), 0);
});
test('Duck and Roll protects for one turn', () => {
  const { hero, cast, round } = battle();
  cast(3);
  assert.ok(hero.statuses.some((s) => s.kind === 'invulnerable'));
  round();
  assert.equal(hero.statuses.length, 0);
});

function database() {
  const docs = new Map();
  const match = (doc, query) =>
    Object.entries(query).every(([key, val]) => {
      const actual = key.split('.').reduce((obj, k) => obj?.[k], doc);
      return val?.$in ? val.$in.includes(actual) : val?.$lte ? actual <= val.$lte : actual === val;
    });
  const all = (q) => structuredClone([...docs.values()].filter((d) => match(d, q)));
  return {
    docs,
    client: {
      withSession: (fn) =>
        fn({
          withTransaction: async (work) => {
            const before = structuredClone(docs);
            try {
              await work();
            } catch (e) {
              docs.clear();
              for (const [k, v] of before) docs.set(k, v);
              throw e;
            }
          },
        }),
    },
    find: (q) => ({ toArray: async () => all(q) }),
    findOne: async (q) => all(q)[0],
    countDocuments: async (q) => all(q).length,
    insertOne: async (d) => docs.set(d._id, structuredClone(d)),
    replaceOne: async (q, d) => {
      const ok = all(q).length === 1;
      if (ok) docs.set(d._id, structuredClone(d));
      return { matchedCount: Number(ok) };
    },
  };
}
test('only admins may review, comments persist, a mission is mandatory and stale decisions fail', async () => {
  const store = database();
  let role = 'tester';
  const handler = maker({
    getCollection: () => store,
    resolveUser: async () => ({ role, username: 'admin' }),
    retryMs: 0,
  });
  const request = (body) =>
    new Promise((resolve) =>
      handler(
        { method: body ? 'PUT' : 'GET', url: body ? (body.revision == null ? '/approval/ranger' : '/approval/sample') : '/approval', body },
        {
          setHeader() {},
          end(value) {
            resolve({ status: this.statusCode, ...JSON.parse(value) });
          },
        },
      ),
    );
  assert.equal((await request()).status, 403);
  role = 'admin';
  assert.ok((await request()).entries.some(entry => entry.fighter.id === 'ranger'));
  const fixture = structuredClone(ranger);
  fixture.id = 'review-fixture';
  await store.insertOne({_id:'sample',kind:'new',status:'pending',revision:0,fighter:fixture});
  const fighter = (await request()).entries.find(entry => entry._id === 'sample').fighter;
  fighter.allowIron = false;
  fighter.skills[0].effects[0].iron = 20;
  const data = { fighter, revision: 0, action: 'changes' };
  assert.equal((await request(data)).status, 422);
  data.comment = 'Please check damage';
  fighter.skills[1].effects[0].bonus = 11;
  assert.equal((await request(data)).status, 422);
  fighter.skills[1].effects[0].bonus = 10;
  fighter.skills[1].effects[0].amount = 11;
  assert.equal((await request(data)).status, 422);
  fighter.skills[1].effects[0].amount = 10;
  assert.equal((await request(data)).status, 200);
  assert.equal((await request(data)).status, 409);
  data.revision++;
  data.action = 'live';
  assert.equal((await request(data)).status, 422);
  data.action = 'waiting';
  delete data.comment;
  const result = await request(data);
  assert.equal(result.entry.history.length, 1);
  assert.equal(result.entry.fighter.skills[0].effects[0].iron, 20);
  assert.equal(handler.news().length, 0);
  fighter.mission = { name: 'Practice', wins: 2, character: 'warrior' };
  data.revision++;
  data.action = 'live';
  assert.equal((await request(data)).status, 200);
  assert.equal(handler.news().length, 1);
  assert.equal(roster.find((f) => f.id === 'review-fixture').mission.wins, 2);
});
test('admins share Ranger’s approval review and cannot release him', async () => {
  const store = database();
  const archived = structuredClone(ranger);
  archived.skills[0].effects[0].iron = 21;
  archived.skills[0].description = archived.skills[0].description.replace('Ranger’s Mark', 'Boomerang');
  archived.skills[1].classes = ['Physical', 'Ongoing'];
  archived.skills[1].description = 'Deals damage to a random enemy. If any enemies are marked by Boomerang, it targets one of them.';
  archived.skills[2] = { id: 'ranger-boomerang', name: 'Boomerang', effects: [{ type: 'boomerang' }] };
  archived.immediateBounce = false;
  delete archived.passive.rotateArrows;
  archived.skills[1].cooldown = 0;
  await store.insertOne({ _id: 'approval-ranger', status: 'retired', revision: 4, fighter: archived });
  let username = 'kito';
  const handler = maker({ getCollection: () => store, resolveUser: async () => ({ username, role: 'admin' }), retryMs: 0 });
  function request(body) {
    return new Promise(resolve => handler({
      method: body ? 'PUT' : 'GET', url: body ? '/approval/ranger' : '/approval', body,
    }, {
      setHeader() {},
      end(value) { resolve({ status: this.statusCode, ...JSON.parse(value) }); },
    }));
  }
  const entry = (await request()).entries.find(item => item.fighter.id === 'ranger');
  assert.equal(entry.privateReview, true);
  assert.equal(entry.status, 'pending');
  assert.equal(entry.fighter.skills[0].effects[0].iron, 21);
  assert.match(entry.fighter.skills[0].description, /Ranger’s Mark/);
  assert.deepEqual(entry.fighter.skills[1].classes, ['Physical', 'Channeled']);
  assert.equal(entry.fighter.skills[1].cooldown, 3);
  assert.match(entry.fighter.skills[1].description, /Ranger’s Mark/);
  assert.deepEqual(entry.fighter.skills[2], ranger.skills[2]);
  assert.equal(entry.fighter.immediateBounce, undefined);
  const form = { fighter: entry.fighter, revision: entry.revision };
  assert.equal((await request({ ...form, action: 'live' })).status, 422);
  assert.equal((await request({ ...form, action: 'waiting' })).status, 200);
  assert.equal((await request()).entries.find(item => item.fighter.id === 'ranger').status, 'waiting');
  assert.deepEqual(handler.news(), []);
  assert.ok(!roster.some(fighter => fighter.id === 'ranger'));
  username = 'another-admin';
  const shared = (await request()).entries.find(item => item.fighter.id === 'ranger');
  assert.equal(shared.status, 'waiting');
  assert.equal(shared.fighter.skills[0].effects[0].iron, 21);
  assert.equal((await request({ ...form, revision: shared.revision, action: 'live' })).status, 422);
  assert.equal((await request({ ...form, revision: shared.revision, action: 'pending' })).status, 200);
});

test('a scheduled batch can be canceled, resumes after restart and publishes exactly once', async () => {
  const store = database();
  let date = new Date('2027-01-01T00:00Z');
  let updates = 0;
  const ctx = { store, now: () => date, newsPost: (e) => ({ key: e._id }), refresh: () => updates++ };
  const items = ['a', 'b'].map((id) => ({ id, revision: 1 }));
  for (const { id } of items)
    await store.insertOne({ _id: id, status: 'waiting', revision: 1, fighter: { id, mission: { wins: 1 } } });
  const when = '2027-01-01T10:00Z';
  store.docs.get('b').fighter.mission = null;
  await assert.rejects(batches.transition(ctx, items, 'schedule', 'admin', when));
  assert.equal(store.docs.get('a').status, 'waiting');
  store.docs.get('b').fighter.mission = { wins: 1 };
  await batches.transition(ctx, items, 'schedule', 'admin', when);
  items.forEach((e) => e.revision++);
  await batches.transition(ctx, items, 'cancel', 'admin', null, store.docs.get('a').batch);
  items.forEach((e) => e.revision++);
  await batches.transition(ctx, items, 'schedule', 'admin', when);
  await batches.due(ctx);
  assert.equal(updates, 0);
  date = new Date(when);
  await batches.due({ ...ctx });
  await batches.due(ctx);
  assert.equal(updates, 1);
  for (const d of store.docs.values()) {
    assert.equal(d.status, 'live');
    assert.equal(d.news.key, d._id);
  }
});
test('Ranger’s Mark releases a pending arrow before it would normally fire', () => {
  const { game, hero, foes, cast, round } = battle(() => 0);
  cast(0);
  round();
  cast(2);
  assert.equal(foes[0].hp, 75);
  assert.ok(hero.readyAt[0] <= game.turn);
  round();
  assert.equal(foes[0].hp, 75);
});
test('Channeled Arrow Barrage prioritizes the marked enemy and ends after Ranger uses a new skill', () => {
  const { game, hero, foes, cast, round } = battle();
  cast(2, 0);
  round();
  cast(1);
  assert.deepEqual(foes.map(foe => foe.hp), [90, 100, 100]);
  assert.equal(engine.statusesOf(game, hero, 'barraging')[0].action, 'Channeled');
  round();
  const events = cast(3);
  assert.deepEqual(foes.map(foe => foe.hp), [70, 100, 100]);
  assert.ok(events.some(event => event.kind === 'barraging' && event.type === 'cancel'));
  round();
  round();
  assert.deepEqual(foes.map(foe => foe.hp), [70, 100, 100]);
});

test('testers cannot load approval UI, its video or the review endpoint', async () => {
  let user = { finalFantasyArenaTester: true };
  const resolveUser = async () => user;
  const access = require(root + 'access.cjs')({ resolveUser });
  const request = (handler, url) =>
    new Promise((resolve) =>
      handler(
        { method: 'GET', url },
        {
          setHeader() {},
          end() {
            resolve(this.statusCode ?? 200);
          },
        },
      ),
    );
  for (const path of ['approval.html', 'approval.css', 'approval.js', 'art/ranger-review.mp4']) {
    assert.equal(await request(access, '/' + path), 403);
  }
  assert.equal(await request(access, '/art/sprites/ranger-idle.png'), 403);
  assert.equal(await request(maker({ resolveUser, retryMs: 0 }), '/approval'), 403);
  user = { username: 'another-admin', role: 'admin' };
  assert.equal(await request(access, '/art/sprites/ranger-idle.png'), 200);
  assert.equal(await request(access, '/art/ranger-review.mp4'), 200);
});

test('a manual batch releases both approved characters and rejects a stale replay', async () => {
  const store = database();
  const items = ['first', 'second'].map((id) => ({ id, revision: 1 }));
  const ctx = { store, now: () => new Date(), newsPost: (e) => ({ key: e._id }) };
  for (const { id } of items)
    await store.insertOne({ _id: id, revision: 1, status: 'waiting', fighter: { id, mission: { wins: 1 } } });
  await batches.transition(ctx, items, 'release', 'admin');
  for (const entry of store.docs.values()) {
    assert.equal(entry.status, 'live');
    assert.ok(entry.news);
  }
  await assert.rejects(batches.transition(ctx, items, 'release', 'admin'));
});

test('only the selected enemy carries the mark in either view through all six half-turns', () => {
  for (const slot of [0, 1, 2]) {
    const { game, cast, foes } = battle();
    cast(2, slot);
    for (let step = 0; step <= 6; step++) {
      for (const viewer of [0, 1]) {
        const marked = game.teams.flat().filter(unit =>
          engine.effectsOn(game, unit, viewer).some(status => status.kind === 'rangerMark'));
        assert.deepEqual(marked, step < 6 ? [foes[slot]] : []);
      }
      if (step < 6) engine.endTurn(game);
    }
  }
});

test('saved Ranger reviews receive Mark frames and artwork while keeping edited balance', () => {
  const saved = structuredClone(ranger);
  saved.skills[2].cooldown = 4;
  saved.skills[2].anim = 'iron';
  saved.skills[2].icon = 'art/ranger-boomerang-px36.png';
  delete saved.sprite.frames.mark;
  const updated = require(root + 'ranger-review.cjs')(saved);
  assert.equal(updated.skills[2].cooldown, 4);
  assert.equal(updated.skills[2].anim, 'mark');
  assert.equal(updated.skills[2].icon, 'art/ranger-mark-px36.png');
  assert.equal(updated.sprite.frames.mark, 8);
  assert.equal(updated.sprite.frames['mark-target'], 8);
});
