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
test('Iron waits until next turn, then equips a different visible arrow', () => {
  const { game, hero, foes, cast, round } = battle();
  cast(0);
  round();
  assert.equal(foes[0].hp, 100);
  round();
  assert.equal(foes[0].hp, 75);
  assert.equal(engine.skillAt(game, hero, 0).anim, 'demon');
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
test('returns stack up to two random Aether and 32 damage', () => {
  const { game, hero, foes, cast, round } = battle(() => 0);
  for (const [cost, hp] of [
    [0, 92],
    [1, 76],
    [2, 44],
    [2, 12],
  ]) {
    assert.equal(engine.effectiveSkill(game, hero, 2).cost.length, cost);
    cast(2);
    round();
    assert.equal(foes[0].hp, hp);
  }
  round();
  assert.equal(engine.effectiveSkill(game, hero, 2).cost.length, 0);
});
test('marks trigger immediate shots and reset cooldown', () => {
  const { game, hero, foes, cast, round } = battle();
  cast(2);
  round();
  cast(0);
  assert.equal(foes[0].hp, 67);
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
        { method: body ? 'PUT' : 'GET', url: body ? '/approval/ranger' : '/approval', body },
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
  const fighter = (await request()).entries[0].fighter;
  fighter.allowIron = false;
  fighter.immediateBounce = false;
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
  const saved = store.docs.get('approval-ranger').fighter;
  saved.skills[1].description = 'Custom note. Each consecutive turn an enemy receives damage from this skill, its damage against them increases by 10.';
  const reviewed = (await request()).entries[0].fighter;
  assert.match(reviewed.skills[1].description, /^Custom note.*capped at 20 total/);
  assert.equal(reviewed.skills[0].effects[0].iron, 20);
  assert.equal(handler.news().length, 0);
  fighter.mission = { name: 'Practice', wins: 2, character: 'warrior' };
  data.revision++;
  data.action = 'live';
  assert.equal((await request(data)).status, 200);
  assert.equal(handler.news().length, 1);
  assert.equal(roster.find((f) => f.id === 'ranger').mission.wins, 2);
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
test('Boomerang marks a pending target before the shot resolves', () => {
  const { game, hero, foes, cast, round } = battle();
  cast(0);
  round();
  cast(2);
  assert.equal(foes[0].hp, 67);
  assert.ok(hero.readyAt[0] <= game.turn);
  round();
  assert.equal(foes[0].hp, 67);
});
test('ricochet strikes a different target next turn', () => {
  const { game, foes, cast, round } = battle();
  const rolls = [0.8, 0.1, 0];
  game.random = () => rolls.shift() ?? 0.8;
  cast(2);
  round();
  assert.equal(foes[1].hp, 100);
  round();
  assert.equal(foes[1].hp, 92);
});

test('testers cannot load approval UI, its video or the review endpoint', async () => {
  const resolveUser = async () => ({ finalFantasyArenaTester: true });
  const access = require(root + 'access.cjs')({ resolveUser });
  const request = (handler, url) =>
    new Promise((resolve) =>
      handler(
        { method: 'GET', url },
        {
          setHeader() {},
          end() {
            resolve(this.statusCode);
          },
        },
      ),
    );
  for (const path of ['approval.html', 'approval.css', 'approval.js', 'art/ranger-review.mp4']) {
    assert.equal(await request(access, '/' + path), 403);
  }
  assert.equal(await request(maker({ resolveUser, retryMs: 0 }), '/approval'), 403);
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

test('startup releases Ranger once with news, returning Iron and two separate five-win streaks', async () => {
  const store = database();
  const missions = require(root + 'missions');
  const snapshots = [];
  const start = () => maker({
    getCollection: () => store,
    editor: { setLaunched: (fighters, news) => snapshots.push({fighters, news}) },
    retryMs: 60000,
  });
  start();
  await new Promise(resolve => setImmediate(resolve));
  start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(store.docs.size, 1);
  assert.equal(snapshots.length, 2);
  const {fighters,news} = snapshots[1];
  const [f] = fighters;
  assert.equal(news.length, 1);
  assert.equal(news[0].sections[0].character, 'ranger');
  assert.match(news[0].paragraphs.join(' '), /Ninja.*Thief/);
  assert.equal(f.allowIron, true);
  assert.equal(f.immediateBounce, false);
  assert.equal(f.skills[0].ammunition.length, 7);
  const {game,hero,cast,round} = battle(() => 0);
  hero.fighter = f;
  hero.arrow = 'fire';
  cast(0);
  round();
  round();
  assert.equal(hero.arrow, 'iron');
  const state = missions.fresh();
  const play = (team, won = true, mode = 'quick') =>
    missions.recordBattle(state, {roster:fighters, team, won, mode, level:1});
  const counts = () => missions.progress(state,f).each.map(e=>e.count);
  play(['ninja','thief'],true,'bot');
  assert.deepEqual(counts(),[0,0]);
  play(['ninja','thief']);
  assert.deepEqual(counts(),[1,1]);
  play(['thief'],false);
  assert.deepEqual(counts(),[1,0]);
  for(let i=0;i<4;i++) play(['ninja'],true,'ranked');
  play(['ninja'],false);
  assert.deepEqual(counts(),[5,0]);
  for(let i=0;i<4;i++) play(['thief']);
  assert.equal(missions.progress(state,f).done,false);
  play(['thief']);
  assert.equal(missions.progress(state,f).done,true);
});

test('Ranger release keeps the saved mission, history, balance and combat selections', async () => {
  const store = database();
  const fighter = structuredClone(ranger);
  fighter.allowIron = false;
  fighter.immediateBounce = true;
  fighter.skills[0].effects[0].iron = 22;
  fighter.mission = { id:'ranger', name:'Saved mission', wins:4, characters:['warrior'] };
  await store.insertOne({_id:'approval-ranger', status:'waiting', fighter, revision:2, history:[{comment:'Ready'}]});
  const release = require(root + 'release-ranger.cjs');
  await release(store,()=>new Date(),()=>({paragraphs:[]}));
  const entry = store.docs.get('approval-ranger');
  assert.equal(entry.status,'live');
  assert.equal(entry.history[0].comment,'Ready');
  assert.deepEqual(entry.fighter.mission,fighter.mission);
  assert.equal(entry.fighter.allowIron,false);
  assert.equal(entry.fighter.immediateBounce,true);
  assert.equal(entry.fighter.skills[0].effects[0].iron,22);
  entry.status='retired';
  await release(store,()=>new Date(),()=>assert.fail('cannot reopen a retired release'));
  assert.equal(store.docs.get('approval-ranger').status,'retired');
});
