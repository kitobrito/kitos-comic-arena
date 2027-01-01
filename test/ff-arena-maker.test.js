'use strict';

// Fantasy Arena character maker (kito, Dec 25): make, send for art, launch, rework, roll back, missions,
// and characters made here playing real battles in the engine.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const C = require('../prototypes/final-fantasy-arena/maker-catalog.js');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const M = require('../prototypes/final-fantasy-arena/missions.js');
const tools = require('../prototypes/final-fantasy-arena/character-edits.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const createEditor = require('../prototypes/final-fantasy-arena/editor.cjs');
const createMaker = require('../prototypes/final-fantasy-arena/maker.cjs');

// The database calls the maker and editor make, in memory.
function fakeDb() {
  const cols = new Map();
  const match = (doc, q = {}) => Object.entries(q).every(([k, v]) => {
    const val = k.split('.').reduce((o, p) => (o == null ? o : o[p]), doc);
    if (v && typeof v === 'object' && '$in' in v) return v.$in.includes(val);
    return JSON.stringify(val) === JSON.stringify(v);
  });
  const copy = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
  return name => {
    if (!cols.has(name)) {
      const docs = [];
      cols.set(name, {
        docs,
        createIndex: async () => 'one_balance_draft',
        find: q => ({ toArray: async () => copy(docs.filter(d => match(d, q))) }),
        findOne: async q => copy(docs.find(d => match(d, q)) || null),
        insertOne: async d => { docs.push(copy(d)); },
        replaceOne: async (q, d, o = {}) => { const i = docs.findIndex(x => match(x, q)); if (i >= 0) docs[i] = copy(d); else if (o.upsert) docs.push(copy(d)); },
        updateOne: async (q, u, o = {}) => {
          let doc = docs.find(x => match(x, q));
          if (!doc && o.upsert) { doc = { ...q, ...(u.$setOnInsert || {}) }; docs.push(doc); }
          if (doc && u.$push) (doc.changes ??= []).push(copy(u.$push.changes));
        },
        deleteOne: async q => { const i = docs.findIndex(x => match(x, q)); if (i >= 0) docs.splice(i, 1); },
      });
    }
    return cols.get(name);
  };
}
let who = { username: 'kito', role: 'admin' };
const db = fakeDb();
const editor = createEditor({ resolveUser: async () => who, getCollection: db, retryMs: 0 });
const maker = createMaker({ resolveUser: async () => who, getCollection: db, editor, owners: 'kito', retryMs: 0 });
async function call(handler, method, url, body) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: { 'content-type': 'application/json' } });
  return new Promise(resolve => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(data) { resolve({ status: this.statusCode, body: String(data || '') }); } };
    handler(req, res);
  });
}
const json = async (...args) => { const r = await call(maker, ...args); return { status: r.status, ...JSON.parse(r.body) }; };

// A character kito might send: every new kind of targeting and condition, a state, a combo passive and a mission.
const knight = {
  name: 'Dragoon Test', job: 'Job', group: 'job', mainAether: 'vitality', description: 'A test character.',
  passive: { kind: 'combo', name: 'Momentum', comboMax: 3 },
  skills: [
    { name: 'Jump', cost: ['vitality'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
      effects: [{ type: 'damage', amount: 20 }, { type: 'damage', amount: 10, on: 'otherEnemy' }, { type: 'combo', amount: 1 }] },
    { name: 'Twin Lance', cost: ['random'], cooldown: 1, classes: ['Physical', 'Control', 'Bypassing'], target: 'twoEnemies',
      effects: [{ type: 'channel', amount: 10, turns: 2 }, { type: 'stun', turns: 1, below: 50 }] },
    { name: 'Dragon Wind', cost: ['strength', 'random'], cooldown: 2, classes: ['Magical', 'Ongoing'], target: 'randomEnemies', count: 2,
      effects: [{ type: 'afflict', amount: 5, turns: 3 }, { type: 'comboStrike', perPoint: 10, chance: 100 }] },
    { name: 'Highwind', cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
      effects: [{ type: 'counter', turns: 1, amount: 10 }, { type: 'mode', label: 'Airborne', turns: 2 }, { type: 'reduce', amount: 10, turns: 2, on: 'otherAllies', against: ['Physical'] }],
      modes: {} },
  ],
  mission: { name: 'Sky Trial', wins: 2, inRow: true, groups: [], characters: ['warrior', 'thief'], need: 'all', modes: ['bot', 'ranked'] },
};

test('every effect, target, recipient and class in the catalog has a short explanation', () => {
  for (const [type, spec] of Object.entries(C.EFFECTS)) {
    assert.ok(spec.name && spec.text.length > 15 && spec.text.length < 240, type);
    for (const param of spec.params) assert.ok(param.label, `${type}.${param.key}`);
  }
  for (const list of [C.TARGETS, C.RECIPIENTS]) for (const entry of list) assert.ok(entry.text.length > 5, entry.id);
  // Every effect type the engine plays is in the catalog.
  const kinds = ['damage', 'afflict', 'heal', 'defense', 'reduce', 'invulnerable', 'stun', 'mode', 'combo', 'comboStrike', 'channel', 'chain', 'sleep', 'tax', 'bleed',
    'steal', 'boost', 'cleanse', 'regen', 'silence', 'leech', 'freeze', 'mark', 'expose', 'busy', 'burnAether', 'counter', 'reflect', 'ignore'];
  assert.deepEqual(kinds.filter(kind => !C.EFFECTS[kind]), []);
});

test('the checks turn a maker\'s form into a clean character, and say plainly what is wrong', () => {
  const { fighter, problems } = C.cleanCharacter(knight, { rosterIds: roster.map(f => f.id) });
  assert.deepEqual(problems, []);
  assert.equal(fighter.id, 'made-dragoon-test');
  assert.deepEqual(fighter.skills.map(s => s.id), ['made-dragoon-test-jump', 'made-dragoon-test-twin-lance', 'made-dragoon-test-dragon-wind', 'made-dragoon-test-highwind']);
  assert.match(fighter.skills[0].description, /Deals 20 damage to one enemy\. Deals 10 damage to a different random enemy\./);
  assert.equal(fighter.skills[3].effects[1].mode, 'airborne');
  assert.deepEqual(fighter.mission.characters, ['warrior', 'thief']);
  assert.match(fighter.mission.text, /Win 2 battles in a row with Warrior and Thief|in a row/);
  const bad = C.cleanCharacter({ name: '', skills: [{ name: 'Hit', classes: ['Tactical', 'Instant'], effects: [{ type: 'damage', amount: 9 }, { type: 'comboStrike' }] }] }, {}).problems;
  assert.ok(bad.includes('Give the character a name.'));
  assert.ok(bad.includes('A character has exactly four skills.'));
  assert.ok(bad.some(p => /Tactical skills deal no damage/.test(p)));
  assert.ok(bad.some(p => /needs a passive that stores combo points/.test(p)));
  // Numbers stay inside their limits, and unknown things are dropped.
  const odd = C.cleanSkill({ name: 'X', classes: ['Magical', 'Instant'], target: 'nowhere', cooldown: 99, cost: ['gold', 'random'],
    effects: [{ type: 'damage', amount: 9999, sneaky: true }, { type: 'eval' }] }, 'S', [], null);
  assert.equal(odd.target, 'enemy');
  assert.equal(odd.cooldown, 10);
  assert.deepEqual(odd.cost, ['random']);
  assert.deepEqual(odd.effects, [{ type: 'damage', amount: 200 }]);
});

test('a Rework of every character in the game comes back exactly as it plays now', () => {
  const ids = roster.map(f => f.id);
  for (const fighter of roster) {
    const { fighter: back, problems } = C.cleanCharacter(C.toBody(fighter), { base: fighter, rosterIds: ids });
    assert.deepEqual(problems, [], fighter.id);
    const strip = f => JSON.parse(JSON.stringify({ ...f, mission: undefined }));
    assert.deepEqual(strip(back), strip(fighter), fighter.id);
    if (fighter.mission) {
      // The same team counts for the mission either way.
      for (const team of [['warrior', 'thief', 'monk'], ['vampire-lord', 'red-mage', 'monk']]) {
        assert.equal(M.counts(back.mission, roster, team), M.counts(fighter.mission, roster, team));
      }
    }
  }
});

test('make, save, send for art, add art and launch: the character joins the game with a news post', async () => {
  const before = roster.length;
  const created = await json('POST', '/entries', { kind: 'new' });
  const id = created.entry.id;
  let saved = await json('PUT', `/entries/${id}`, knight);
  assert.deepEqual(saved.entry.problems, []);
  // Someone who isn't kito can send it, but not add art or launch.
  who = { username: 'helper', role: 'admin' };
  assert.equal((await json('POST', `/entries/${id}/send`)).entry.status, 'art');
  assert.equal((await json('POST', `/entries/${id}/launch`)).status, 403);
  who = { username: 'player', role: 'player' };
  assert.equal((await json('GET', '/entries')).status, 403);
  who = { username: 'kito', role: 'admin' };
  const notYet = await json('POST', `/entries/${id}/launch`);
  assert.equal(notYet.status, 422);
  assert.ok(notYet.problems.includes('Add a face picture.'));
  const pic = n => `editor/art/${String(n).padStart(24, 'a')}.png`;
  const icons = Object.fromEntries(saved.entry.fighter.skills.map((skill, i) => [skill.id, pic(i)]));
  await json('PUT', `/entries/${id}/art`, { portrait: pic(7), icons, sheets: { idle: pic(8) }, frames: { idle: 4 }, frame: { w: 200, h: 150 } });
  const launched = await json('POST', `/entries/${id}/launch`);
  assert.equal(launched.entry.status, 'live');
  assert.equal(roster.length, before + 1);
  const made = roster.find(f => f.id === 'made-dragoon-test');
  assert.equal(made.portrait, pic(7));
  assert.equal(made.sprite.sheets.idle, pic(8));
  assert.equal(made.made, true);
  // Pages get it through editor/edits.js, with its news post.
  const script = (await call(editor, 'GET', '/edits.js')).body;
  assert.match(script, /FFArenaMadeNews = \[\{"key":"ff-made-/);
  assert.match(script, /made-dragoon-test/);
  assert.match(script, /joins the arena/);
});

test('a launched character plays real battles: two targets, random targets, a different enemy, Control, counters', () => {
  const made = roster.find(f => f.id === 'made-dragoon-test');
  assert.ok(made, 'launched in the test before');
  const game = E.create({ teams: [['made-dragoon-test', 'warrior', 'thief'], ['monk', 'red-mage', 'white-mage']], roster, random: E.seeded(3) });
  game.turn = game.firstSide === 0 ? 0 : 1;
  game.aether = [{ strength: 9, intelligence: 9, vitality: 9, wisdom: 9 }, { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 }];
  if (E.active(game) !== 0) E.endTurn(game);
  // Jump: 20 on the target and 10 on a different random enemy, plus a combo point.
  E.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }], []);
  assert.equal(game.teams[1][0].hp, 80);
  assert.equal(game.teams[1].filter(u => u.hp === 90).length, 1, 'one other enemy took 10');
  assert.equal(game.teams[0][0].combo, 1);
  E.endTurn(game); E.endTurn(game);
  // Twin Lance needs two targets.
  assert.throws(() => E.execute(game, [{ slot: 0, skill: 1, target: { side: 1, slot: 0 } }], ['strength']), /second target/);
  E.execute(game, [{ slot: 0, skill: 1, target: { side: 1, slot: 0 }, target2: { side: 1, slot: 2 } }], ['strength']);
  assert.equal(game.teams[1][0].hp, 70);
  assert.ok(E.effectsOn(game, game.teams[1][2]).some(e => e.kind === 'channel' && e.action === 'Control'));
  // The White Mage blinks out: Twin Lance is Control, but Bypassing, so invulnerability doesn't end it.
  E.endTurn(game);
  E.execute(game, [{ slot: 2, skill: 3, target: { side: 1, slot: 2 } }], ['strength']);
  assert.ok(E.effectsOn(game, game.teams[1][2]).some(e => e.kind === 'channel'));
  // Bots play it too, many battles, with no errors.
  for (let seed = 1; seed <= 60; seed++) {
    const g = E.create({ teams: [['made-dragoon-test', 'monk', 'thief'], ['red-mage', 'white-mage', 'black-mage']], roster, random: E.seeded(seed), firstSide: seed % 2 });
    while (g.winner === null && g.turn < 200) { const { plan, payment } = E.botPlan(g); E.applyTurn(g, { exchanges: [], plan, payment }); }
    assert.notEqual(g.winner, null, `battle ${seed} finished`);
  }
});

test('its mission: 2 wins in a row in Ranked with both the Warrior and the Thief', () => {
  const made = roster.find(f => f.id === 'made-dragoon-test');
  const state = M.fresh();
  const record = (team, mode, won) => M.recordBattle(state, { roster, team, mode, won });
  record(['warrior', 'thief', 'monk'], 'bot', true);
  assert.equal(M.progress(state, made).count, 0, 'legacy Practice games no longer count');
  record(['warrior', 'thief', 'monk'], 'ranked', true);
  assert.equal(M.progress(state, made).count, 1);
  record(['warrior', 'monk', 'red-mage'], 'ranked', true);
  assert.equal(M.progress(state, made).count, 1, 'without the Thief it doesn\'t count');
  record(['warrior', 'thief', 'monk'], 'quick', true);
  assert.equal(M.progress(state, made).count, 1, 'Quick games don\'t count for this one');
  record(['warrior', 'thief', 'monk'], 'ranked', false);
  assert.equal(M.progress(state, made).count, 0, 'a loss starts the count again');
  record(['warrior', 'thief', 'monk'], 'ranked', true);
  record(['warrior', 'thief', 'monk'], 'ranked', true);
  assert.ok(M.unlocked(state, made));
});

test('Rework: the live Warrior stays until launch, then changes; roll back puts him back with his editor changes', async () => {
  // An editor change to the Warrior first.
  const warrior = () => roster.find(f => f.id === 'warrior');
  const edited = await call(editor, 'PUT', '/characters/warrior', { name: 'Warrior (FFI)', skills: { 'warrior-sword-slash': { numbers: { 'effects.0.amount': 25 } } } });
  assert.equal(edited.status, 200);
  assert.equal(warrior().skills[0].effects[0].amount, 25);
  const created = await json('POST', '/entries', { kind: 'rework', reworkOf: 'warrior' });
  assert.equal(created.entry.fighter.skills[0].effects[0].amount, 25, 'a Rework starts from the character as he plays now');
  const body = C.toBody(created.entry.fighter);
  body.skills[0].effects[0].amount = 30;
  body.skills[0].classes = ['Physical', 'Instant', 'Uncounterable'];
  body.skills[0].description = '';
  const id = created.entry.id;
  const saved = await json('PUT', `/entries/${id}`, body);
  assert.deepEqual(saved.entry.problems, []);
  assert.equal(warrior().skills[0].effects[0].amount, 25, 'the live version stays until launch');
  await json('POST', `/entries/${id}/send`);
  // His art carries over, so he can launch with no new pictures.
  const launched = await json('POST', `/entries/${id}/launch`);
  assert.equal(launched.entry.status, 'live', JSON.stringify(launched.problems || launched.error));
  assert.equal(warrior().skills[0].effects[0].amount, 30);
  assert.ok(warrior().skills[0].classes.includes('Uncounterable'));
  assert.equal(warrior().sprite.base, 'art/sprites/warrior-', 'his animations are kept');
  assert.equal(warrior().reworked, true);
  assert.match(warrior().skills[0].description, /Deals 30 damage/);
  // Its news post shows only the skill it changed.
  const news = (await json('GET', '/launched.json')).launched.find(e => e.kind === 'rework').news;
  assert.equal(news.title, 'Fantasy Arena: Warrior (FFI) reworked');
  assert.deepEqual(news.sections[0].skills, ['warrior-sword-slash']);
  // The editor won't change a reworked character.
  assert.equal((await call(editor, 'PUT', '/characters/warrior', { name: 'X' })).status, 409);
  const rolled = await json('POST', `/entries/${id}/rollback`);
  assert.equal(rolled.entry.status, 'rolled-back');
  assert.equal(warrior().skills[0].effects[0].amount, 25, 'back to how he was, editor change included');
  assert.ok(!warrior().skills[0].classes.includes('Uncounterable'));
  assert.equal(warrior().reworked, undefined);
});

test('kito can take a made character out of the game, and characters with the same name are refused', async () => {
  const created = await json('POST', '/entries', { kind: 'new' });
  const clash = await json('PUT', `/entries/${created.entry.id}`, knight);
  assert.ok(clash.entry.problems.some(p => /already has this name/.test(p)));
  const live = (await json('GET', '/entries')).entries.find(e => e.status === 'live' && e.kind === 'new');
  assert.equal((await json('POST', `/entries/${live.id}/retire`)).entry.status, 'retired');
  assert.ok(!roster.some(f => f.id === 'made-dragoon-test'));
});

test('with no owner list set, only kito can launch; other admins can still make and send', async () => {
  const plain = createMaker({ resolveUser: async () => who, getCollection: db, editor, retryMs: 0 });
  const before = who;
  try {
    who = { username: 'helper', role: 'admin' };
    const made = await call(plain, 'POST', '/entries', { kind: 'new' });
    assert.ok(made.status < 300, 'other admins can still make drafts');
    const id = JSON.parse(made.body).entry.id;
    assert.equal((await call(plain, 'POST', `/entries/${id}/launch`, {})).status, 403);
    assert.equal(JSON.parse((await call(plain, 'GET', '/entries')).body).owner, false);
    who = { username: 'kito', role: 'admin' };
    assert.equal(JSON.parse((await call(plain, 'GET', '/entries')).body).owner, true);
  } finally { who = before; }
});
