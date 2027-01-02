'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { mkdtemp, readdir, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const tools = require('../prototypes/final-fantasy-arena/character-edits.js');
const createEditor = require('../prototypes/final-fantasy-arena/editor.cjs');
const access = require('../prototypes/final-fantasy-arena/access.cjs');

const byId = id => roster.find(fighter => fighter.id === id);

// An in-memory stand-in for the editor's database collections.
function database() {
  const stores = {};
  const collection = name => {
    const docs = stores[name] || (stores[name] = []);
    const match = (query, doc) => Object.entries(query).every(([key, value]) => {
      if (value && Object.hasOwn(value, '$in')) return value.$in.includes(doc[key]);
      if (value && Object.hasOwn(value, '$ne')) return doc[key] !== value.$ne;
      if (value && Object.hasOwn(value, '$size')) return doc[key]?.length === value.$size;
      return doc[key] === value;
    });
    return {
      docs,
      createIndex: async () => 'one_balance_draft',
      find: (query, { projection = {} } = {}) => {
        let list = docs.filter(doc => match(query, doc));
        return {
          sort(order) {
            list.sort((a, b) => (String(a.createdAt).localeCompare(String(b.createdAt)) || a.key.localeCompare(b.key)) * order.createdAt);
            return this;
          },
          toArray: async () => list.map(doc => Object.fromEntries(Object.entries(doc).filter(([key]) => projection[key] !== 0))),
        };
      },
      findOne: async query => docs.find(doc => match(query, doc)) || null,
      replaceOne: async (query, doc, { upsert } = {}) => {
        const i = docs.findIndex(d => match(query, d));
        if (i >= 0) docs[i] = { _id: docs[i]._id, ...doc };
        else if (upsert) docs.push(doc);
        return { matchedCount: Number(i >= 0) };
      },
      deleteOne: async query => {
        const i = docs.findIndex(d => match(query, d));
        if (i >= 0) docs.splice(i, 1);
        return { deletedCount: Number(i >= 0) };
      },
      updateOne: async (query, update, { upsert } = {}) => {
        let doc = docs.find(d => match(query, d));
        if (!doc && upsert) { doc = { ...query, ...update.$setOnInsert }; docs.push(doc); }
        if (doc && update.$push) (doc.changes ??= []).push(update.$push.changes);
      },
    };
  };
  return { collection, stores };
}

// Calls the editor like the site does: the path after /final-fantasy-arena/editor, a body, a signed-in user.
function call(editor, method, url, body, { type = 'application/json', user = { username: 'kito', role: 'admin' } } = {}) {
  return new Promise(resolve => {
    const req = new EventEmitter();
    Object.assign(req, { method, url, headers: { 'content-type': type }, user, destroy() {} });
    const res = {
      statusCode: 200, headers: {}, headersSent: false,
      setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
      end(data) {
        const text = data == null ? '' : Buffer.isBuffer(data) ? data : String(data);
        resolve({ status: this.statusCode, headers: this.headers, body: text, json: () => JSON.parse(text) });
      },
    };
    editor(req, res);
    setImmediate(() => {
      if (body !== undefined) req.emit('data', Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body)));
      req.emit('end');
    });
  });
}
const setup = () => {
  const db = database();
  const editor = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  return { db, editor };
};

test('every skill lists the numbers the engine reads, labelled in words', () => {
  tools.apply(roster, []);
  const warrior = byId('warrior');
  assert.deepEqual(tools.numbers(warrior, warrior.skills[0]).map(n => [n.path, n.label, n.value]), [
    ['effects.0.amount', 'Damage', 20],
    ['modes.dual-wield.hits', 'While Dual Wield Mode: strikes per use', 2],
    ['modes.dual-wield.scale', 'While Dual Wield Mode: share of damage per hit', 0.5],
  ]);
  assert.deepEqual(tools.passiveNumbers(byId('monk').passive).map(n => [n.path, n.value]), [['comboMax', 10]]);
  // Red Mage's spell versions and the Vampire Lord's Swarm of Bats are editable too.
  assert.deepEqual(tools.skillsOf(byId('red-mage')).map(s => s.name), ['Sword Slice', 'Cure', 'Temper', 'Haste', 'Fira', 'Thundera', 'Blizzard']);
  assert.ok(tools.skillsOf(byId('vampire-lord')).some(s => s.name === 'Swarm of Bats'));
});

test('an edit keeps only what differs from the code, and refuses anything out of bounds', () => {
  tools.apply(roster, []);
  const edit = tools.clean('warrior', {
    name: 'Warrior (FFI)', description: '  ', portrait: 'art/hack.png',
    skills: {
      'warrior-sword-slash': { name: 'Sword Slash', cost: ['strength', 'gold', 'random'], cooldown: '2', classes: 'Physical, Instant',
        numbers: { 'effects.0.amount': '25', 'modes.dual-wield.scale': '0.5', 'effects.0.type': 3, 'effects.9.amount': 50 } },
      'warrior-sword-stab': { cooldown: 99, numbers: { 'effects.0.amount': 5000 } },
      'not-a-skill': { name: 'X' },
    },
  });
  assert.deepEqual(edit, { id: 'warrior', skills: { 'warrior-sword-slash': { cost: ['strength', 'random'], cooldown: 2, numbers: { 'effects.0.amount': 25 } } } });
  assert.equal(tools.clean('nobody', {}), null);
  assert.ok(tools.isEmpty(tools.clean('warrior', { name: 'Warrior (FFI)' })));
});

test('saved numbers change the battle, and putting a character back restores the code', () => {
  tools.apply(roster, [{ id: 'warrior', name: 'Warlord', skills: { 'warrior-sword-slash': { numbers: { 'effects.0.amount': 33 }, cost: ['wisdom'] } } }]);
  assert.equal(byId('warrior').name, 'Warlord');
  const game = engine.create({ teams: [['warrior', 'monk', 'thief'], ['red-mage', 'white-mage', 'black-mage']], roster, random: () => 0 });
  game.aether = [{ strength: 9, intelligence: 9, vitality: 9, wisdom: 9 }, { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 }];
  const unit = game.teams[0][0];
  assert.deepEqual(engine.effectiveSkill(game, unit, 0).cost, ['wisdom']);
  engine.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }], engine.autoPayment(game.aether[0], ['wisdom']));
  assert.equal(game.teams[1][0].hp, 100 - 33);
  tools.apply(roster, []);
  assert.equal(byId('warrior').name, 'Warrior (FFI)');
  assert.equal(byId('warrior').skills[0].effects[0].amount, 20);
  assert.deepEqual(byId('warrior').skills[0].cost, ['strength']);
});

test('a number shared between Red Mage skills changes only the skill it was edited on', () => {
  tools.apply(roster, [{ id: 'red-mage', skills: { 'red-mage-sword-slice': { numbers: { 'effects.1.turns': 2 } } } }]);
  const red = byId('red-mage');
  assert.equal(red.skills[0].effects[1].turns, 2);
  assert.equal(red.skills[0].jack.strength.effects[1].turns, 1, 'Fira keeps its own copy');
  tools.apply(roster, []);
});

test('the editor saves to the database, lays the change on for battles, and serves it to pages', async () => {
  const { db, editor } = setup();
  const saved = await call(editor, 'PUT', '/characters/black-mage', {
    name: 'Black Mage (FFI)', skills: { 'black-mage-ice': { numbers: { 'effects.0.amount': 20 }, description: 'Freezes one enemy for 20 damage.' } },
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.json().edit, { id: 'black-mage', skills: { 'black-mage-ice': { description: 'Freezes one enemy for 20 damage.', numbers: { 'effects.0.amount': 20 } } } });
  assert.equal(db.stores.ff_character_edits.length, 1);
  assert.equal(db.stores.ff_character_edits[0].updatedBy, 'kito');
  assert.equal(byId('black-mage').skills[1].effects[0].amount, 20);
  const script = await call(editor, 'GET', '/edits.js');
  assert.match(script.headers['content-type'], /javascript/);
  assert.match(String(script.body), /FFArenaEdits\.apply\(globalThis\.FFArenaRoster\.roster, \[\{"id":"black-mage"/);
  // A fresh server (a deploy) loads what was saved.
  const again = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  tools.apply(roster, []);
  assert.equal(await again.load(), true);
  assert.equal(byId('black-mage').skills[1].effects[0].amount, 20);
  // Putting it back removes it everywhere.
  const reset = await call(editor, 'DELETE', '/characters/black-mage');
  assert.equal(reset.status, 200);
  assert.deepEqual(reset.json().edits, []);
  assert.equal(db.stores.ff_character_edits.length, 0);
  assert.equal(byId('black-mage').skills[1].effects[0].amount, 15);
});

test('pictures upload to the database and come back at their path', async () => {
  const { editor } = setup();
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const up = await call(editor, 'POST', '/art', png, { type: 'image/png' });
  assert.equal(up.status, 200);
  const { path } = up.json();
  assert.match(path, tools.ART);
  const back = await call(editor, 'GET', '/' + path.replace(/^editor\//, ''));
  assert.equal(back.status, 200);
  assert.equal(back.headers['content-type'], 'image/png');
  assert.deepEqual(Buffer.from(back.body), png);
  const bad = await call(editor, 'POST', '/art', Buffer.from('hello'), { type: 'text/plain' });
  assert.equal(bad.status, 415);
  // A saved face uses the uploaded picture.
  await call(editor, 'PUT', '/characters/thief', { portrait: path });
  assert.equal(byId('thief').portrait, path);
  await call(editor, 'DELETE', '/characters/thief');
});

test('pictures on persistent storage bypass the art database and survive a new editor instance', async t => {
  const pictureDirectory = await mkdtemp(path.join(tmpdir(), 'ff-edit-art-'));
  t.after(() => rm(pictureDirectory, { recursive: true, force: true }));
  const db = database();
  const resolveUser = async req => req.user;
  const legacyEditor = createEditor({ resolveUser, getCollection: db.collection, retryMs: 0 });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const legacy = await call(legacyEditor, 'POST', '/art', png, { type: 'image/png' });
  assert.equal(legacy.status, 200);
  const legacyPath = legacy.json().path.replace(/^editor/, '');
  const options = { resolveUser, pictureDirectory, retryMs: 0 };
  const offline = createEditor({
    ...options,
    getCollection() { assert.fail('Disk pictures should not use a database collection'); },
  });
  const picture = Buffer.concat([png, Buffer.from('new')]);
  const upload = () => call(offline, 'POST', '/art', picture, { type: 'image/png' });
  const [first, second] = await Promise.all([upload(), upload()]);
  assert.equal(first.status, 200);
  assert.deepEqual(first.json(), second.json());
  const uploadedPath = first.json().path.replace(/^editor/, '');
  assert.deepEqual(await readdir(pictureDirectory), [path.basename(uploadedPath)]);
  const reopened = createEditor({ ...options, getCollection: db.collection });
  const fetched = await call(reopened, 'GET', uploadedPath);
  assert.equal(fetched.status, 200);
  assert.deepEqual(fetched.body, picture);
  const old = await call(reopened, 'GET', legacyPath);
  assert.equal(old.status, 200);
  assert.deepEqual(old.body, png);
  const cached = await call(offline, 'GET', legacyPath);
  assert.equal(cached.status, 200);
  assert.deepEqual(cached.body, png);
});

test('a picture upload can recover when the database saves it but the reply times out', async () => {
  const db = database();
  const art = db.collection('ff_character_edit_art');
  const writes = [];
  let readTimeout;
  const editor = createEditor({
    resolveUser: async req => req.user,
    getCollection: name => name === 'ff_character_edit_art' ? {
      async updateOne(filter, update, options) {
        writes.push({ filter, options });
        await art.updateOne(filter, update, options);
        if (writes.length === 1) throw Object.assign(new Error('Database response timed out'), { name: 'MongoOperationTimeoutError' });
      },
      async findOne(filter, options) {
        readTimeout = options.timeoutMS;
        return art.findOne(filter);
      },
    } : db.collection(name),
    retryMs: 0,
  });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const up = await call(editor, 'POST', '/art', png, { type: 'image/png' });
  assert.equal(up.status, 200);
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0], writes[1]);
  assert.ok(writes[0].options.timeoutMS > 6000);
  assert.equal(db.stores.ff_character_edit_art.length, 1);
  const back = await call(editor, 'GET', '/' + up.json().path.replace(/^editor\//, ''));
  assert.deepEqual(back.body, png);
  assert.equal(readTimeout, writes[0].options.timeoutMS);
});

test('a picture upload reports a readable timeout and stops after one retry', async () => {
  const db = database();
  let attempts = 0;
  const editor = createEditor({
    resolveUser: async req => req.user,
    getCollection: name => name === 'ff_character_edit_art' ? {
      async updateOne() {
        attempts += 1;
        throw Object.assign(new Error('Database response timed out'), { name: 'MongoNetworkTimeoutError' });
      },
    } : db.collection(name),
    retryMs: 0,
  });
  const result = await call(editor, 'POST', '/art', Buffer.from('89504e47', 'hex'), { type: 'image/png' });
  assert.equal(result.status, 503);
  assert.match(result.json().error, /picture storage connection timed out/);
  assert.equal(attempts, 2);
});

test('testers can load the current roster and art, while editing requires an administrator', async () => {
  const { editor } = setup();
  const player = await call(editor, 'PUT', '/characters/warrior', { name: 'Hacked' }, { user: { username: 'pat', role: 'player' } });
  assert.equal(player.status, 403);
  const tester = { username: 'tester', role: 'player', finalFantasyArenaTester: true };
  const script = await call(editor, 'GET', '/edits.js', undefined, { user: tester });
  assert.equal(script.status, 200);
  assert.match(String(script.body), /FFArenaAdminUnlock = \{"admin":false,"ids":\["ninja","master","knight","black-wizard","white-wizard","red-wizard","soldier-of-light","vampire-lord","lich","marilith","kraken","tiamat","warmech"\],"tester":true,"testerIds":\["ninja","master","knight","black-wizard","white-wizard","red-wizard","soldier-of-light","vampire-lord","lich","marilith","kraken","tiamat","warmech"\]\}/);
  for (const [verb, route, body] of [
    ['GET', '/characters'], ['PUT', '/characters/warrior', { name: 'Changed' }],
    ['PUT', '/unlocks/vampire-lord', { on: false }], ['PUT', '/tester-unlocks/vampire-lord', { on: false }], ['POST', '/art', 'data'],
  ]) {
    assert.equal((await call(editor, verb, route, body, { user: tester })).status, 403);
  }
  const nobody = await call(editor, 'GET', '/edits.js', undefined, { user: null });
  assert.equal(nobody.status, 401);
  assert.equal(byId('warrior').name, 'Warrior (FFI)');
  assert.equal((await call(editor, 'PUT', '/characters/nobody', {})).status, 404);
});

test('only Kito receives pending, waiting and archived approval kits in the private roster', async () => {
  const { db, editor } = setup();
  const ranger = structuredClone(require('../prototypes/final-fantasy-arena/ranger.cjs'));
  ranger.hpMax = 103;
  ranger.mission = { name: 'On the Trail' };
  await db.collection('ff_made_characters').replaceOne({ _id: 'approval-ranger' }, {
    _id: 'approval-ranger', status: 'retired', fighter: ranger,
  }, { upsert: true });
  const custom = { ...structuredClone(ranger), id: 'test-approval-job', name: 'Approval Job' };
  await db.collection('ff_made_characters').replaceOne({ _id: 'approval-test-job' }, {
    _id: 'approval-test-job', kind: 'new', status: 'waiting', fighter: custom,
  }, { upsert: true });
  const owner = await call(editor, 'GET', '/edits.js', undefined, { user: { username: 'Kito', role: 'admin' } });
  assert.equal(owner.headers['cache-control'], 'no-store');
  const fighters = JSON.parse(owner.body.match(/globalThis\.FFArenaApprovalFighters = (.+);/)[1]);
  const fighter = fighters.find(f => f.id === 'ranger');
  assert.equal(fighter.hpMax, 103);
  assert.equal(fighter.passive.rotateArrows, true);
  assert.ok(fighters.some(f => f.id === 'viking'));
  assert.ok(fighters.some(f => f.id === 'test-approval-job'));
  assert.equal(byId('ranger'), undefined);
  assert.equal(byId('viking'), undefined);
  for (const user of [{ username: 'other', role: 'admin' }, { username: 'kito', role: 'player', finalFantasyArenaTester: true }]) {
    const script = await call(editor, 'GET', '/edits.js', undefined, { user });
    assert.equal(script.status, 200);
    assert.doesNotMatch(script.body, /FFArenaApprovalFighters|Ranger \(FF3\)|Viking \(FF3\)/);
  }
});

test('without the database, nothing is saved and the page is told why', async () => {
  const editor = createEditor({ resolveUser: async req => req.user, getCollection: () => null, retryMs: 0 });
  const response = await call(editor, 'PUT', '/characters/warrior', { name: 'Warlord' });
  assert.equal(response.status, 503);
  assert.match(response.json().error, /database/);
});

test('the Characters & Skills page is served through the private arena access check', async () => {
  const handler = access({ resolveUser: async req => req.user, repositoryRoot: require('node:path').join(__dirname, '..') });
  const page = access.homePage(handler, 'characters.html');
  const respond = user => new Promise(resolve => {
    const req = { method: 'GET', url: '/', originalUrl: '/final-fantasy/characters', user };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { resolve({ status: this.statusCode, body: String(body || '') }); } };
    page(req, res);
  });
  const admin = await respond({ username: 'kito', role: 'admin' });
  assert.equal(admin.status, 200);
  assert.match(admin.body, /Characters &amp; Skills/);
  assert.match(admin.body, /editor\/edits\.js/);
  assert.equal((await respond({ username: 'pat', role: 'player' })).status, 403);
});

test('the Unlocked for admins switch: the Vampire Lord starts on, a mission character can be switched, and it is remembered', async () => {
  const { db, editor } = setup();
  const viewer = { user: { username: 'another-admin', role: 'admin' } };
  const list = await call(editor, 'GET', '/characters');
  assert.deepEqual(list.json().adminUnlocks, ['ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'soldier-of-light', 'vampire-lord', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech']);
  const script = await call(editor, 'GET', '/edits.js', undefined, viewer);
  assert.match(String(script.body), /globalThis\.FFArenaAdminUnlock = \{"admin":true,"ids":\["ninja","master","knight","black-wizard","white-wizard","red-wizard","soldier-of-light","vampire-lord","lich","marilith","kraken","tiamat","warmech"\],"tester":false,"testerIds":\["ninja","master","knight","black-wizard","white-wizard","red-wizard","soldier-of-light","vampire-lord","lich","marilith","kraken","tiamat","warmech"\]\};/);
  // Off, then saved for the next server.
  const off = await call(editor, 'PUT', '/unlocks/vampire-lord', { on: false });
  assert.equal(off.status, 200);
  assert.deepEqual(off.json().adminUnlocks, ['ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'soldier-of-light', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech']);
  assert.equal(db.stores.ff_admin_unlocks[0].on, false);
  assert.equal(db.stores.ff_admin_unlocks[0].updatedBy, 'kito');
  const changed = await call(editor, 'GET', '/edits.js', undefined, viewer);
  assert.notEqual(changed.headers.etag, script.headers.etag);
  assert.match(String(changed.body), /"ids":\["ninja","master","knight","black-wizard","white-wizard","red-wizard","soldier-of-light","lich","marilith","kraken","tiamat","warmech"\]/);
  const again = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  assert.equal(await again.load(), true);
  assert.deepEqual(again.adminUnlocks(), ['ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'soldier-of-light', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech']);
  // On again.
  const on = await call(editor, 'PUT', '/unlocks/vampire-lord', { on: true });
  assert.deepEqual(on.json().adminUnlocks, ['ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'soldier-of-light', 'vampire-lord', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech']);
  // Starters have no mission, so no switch; unknown characters and unclear answers are refused.
  assert.equal((await call(editor, 'PUT', '/unlocks/warrior', { on: true })).status, 400);
  assert.equal((await call(editor, 'PUT', '/unlocks/nobody', { on: true })).status, 404);
  assert.equal((await call(editor, 'PUT', '/unlocks/vampire-lord', { on: 'yes' })).status, 400);
  // Only administrators can flip it.
  assert.equal((await call(editor, 'PUT', '/unlocks/vampire-lord', { on: false }, { user: { username: 'player', role: 'user' } })).status, 403);
  assert.deepEqual(editor.adminUnlocks(), ['ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'soldier-of-light', 'vampire-lord', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech']);
});

test('the Unlocked for testers switch: every mission character starts on, one can be switched off and on, and it is remembered', async () => {
  const { db, editor } = setup();
  const all = ['ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'soldier-of-light', 'vampire-lord', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech'];
  assert.deepEqual((await call(editor, 'GET', '/characters')).json().testerUnlocks, all);
  const tester = { username: 'icecube45', role: 'player', finalFantasyArenaTester: true };
  const before = await call(editor, 'GET', '/edits.js', undefined, { user: tester });
  // Off for testers only: the admin switch stays as it was.
  const off = await call(editor, 'PUT', '/tester-unlocks/ninja', { on: false });
  assert.equal(off.status, 200);
  assert.deepEqual(off.json().testerUnlocks, all.filter(id => id !== 'ninja'));
  assert.deepEqual(off.json().adminUnlocks, all);
  assert.equal(db.stores.ff_tester_unlocks[0].on, false);
  assert.equal(db.stores.ff_tester_unlocks[0].updatedBy, 'kito');
  assert.equal((db.stores.ff_admin_unlocks || []).length, 0);
  const after = await call(editor, 'GET', '/edits.js', undefined, { user: tester });
  assert.notEqual(after.headers.etag, before.headers.etag);
  assert.match(String(after.body), /"testerIds":\["master","knight","black-wizard","white-wizard","red-wizard","soldier-of-light","vampire-lord","lich","marilith","kraken","tiamat","warmech"\]/);
  // A new server remembers it.
  const again = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  assert.equal(await again.load(), true);
  assert.deepEqual(again.testerUnlocks(), all.filter(id => id !== 'ninja'));
  assert.deepEqual(again.adminUnlocks(), all);
  // On again; starters, unknown characters and unclear answers are refused; testers can't flip it.
  assert.deepEqual((await call(editor, 'PUT', '/tester-unlocks/ninja', { on: true })).json().testerUnlocks, all);
  assert.equal((await call(editor, 'PUT', '/tester-unlocks/warrior', { on: true })).status, 400);
  assert.equal((await call(editor, 'PUT', '/tester-unlocks/nobody', { on: true })).status, 404);
  assert.equal((await call(editor, 'PUT', '/tester-unlocks/ninja', { on: 'yes' })).status, 400);
  assert.equal((await call(editor, 'PUT', '/tester-unlocks/ninja', { on: false }, { user: tester })).status, 403);
  assert.deepEqual(editor.testerUnlocks(), all);
});

test('the mission box says who a locked character is open to: admins, testers, or both', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../prototypes/final-fantasy-arena/app.js'), 'utf8');
  const start = source.indexOf('  const ADMIN_UNLOCK =');
  const end = source.indexOf('  const byId = new Map');
  const note = (unlock, fighter) => new Function('window', 'M', 'missionState', 'unlockAccount', 'isPrivateFighter', `${source.slice(start, end)}; return { accessNote, isLocked };`)(
    { FFArenaAdminUnlock: unlock }, { unlocked: () => false }, {}, {}, () => false);
  const ninja = { id: 'ninja', mission: { name: 'Shadow' } };
  const both = { ids: ['ninja'], testerIds: ['ninja'] };
  assert.equal(note({ ...both, admin: true, tester: false }).accessNote(ninja), 'Unlocked for admins and testers: you can play this character now.');
  assert.equal(note({ ...both, admin: false, tester: true }).accessNote(ninja), 'Unlocked for admins and testers: you can play this character now.');
  assert.equal(note({ admin: true, tester: false, ids: ['ninja'], testerIds: [] }).accessNote(ninja), 'Unlocked for admins: you can play this character now.');
  assert.equal(note({ admin: false, tester: true, ids: [], testerIds: ['ninja'] }).accessNote(ninja), 'Unlocked for testers: you can play this character now.');
  // Switched off for testers: a tester sees no note and the character stays locked behind the mission.
  const offForTesters = note({ admin: false, tester: true, ids: ['ninja'], testerIds: [] });
  assert.equal(offForTesters.accessNote(ninja), null);
  assert.equal(offForTesters.isLocked(ninja), true);
  assert.equal(note({ ...both, admin: false, tester: true }).isLocked(ninja), false);
});

test('admins publish news once, testers can read it, and other accounts have no access', async () => {
  const { editor, db } = setup();
  const tester = { username: 'invited', role: 'player', finalFantasyArenaTester: true };
  const player = { username: 'player', role: 'player' };
  const draft = { title: 'Try the arena', content: 'First paragraph.\n\nSecond paragraph.', request: '00000000-0000-4000-8000-000000000001' };
  assert.equal((await call(editor, 'POST', '/news', draft, { user: tester })).status, 403);
  assert.equal((await call(editor, 'GET', '/news', undefined, { user: player })).status, 403);
  assert.equal((await call(editor, 'POST', '/news', { title: '', content: 'Empty title' })).status, 400);
  const response = await call(editor, 'POST', '/news', draft);
  assert.equal(response.status, 201);
  assert.deepEqual(response.json().post.paragraphs, ['First paragraph.', 'Second paragraph.']);
  assert.equal((await call(editor, 'POST', '/news', draft)).status, 201);
  assert.equal(db.stores.ff_news_posts.length, 1);
  const again = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  const read = await call(again, 'GET', '/news', undefined, { user: tester });
  assert.deepEqual(read.json().posts, [response.json().post]);
  assert.equal(Object.hasOwn(read.json().posts[0], 'createdBy'), false);
});

test('the tournament announcement follows the tournament preview flag', async () => {
  const { editor, db } = setup();
  const tester = { username: 'invited', role: 'player', finalFantasyArenaTester: true };
  const enabled = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0, tournamentPreview: true });
  const readNews = async handler => (await call(handler, 'GET', '/news', undefined, { user: tester })).json().posts;
  assert.deepEqual(await readNews(editor), []);
  assert.equal((await readNews(enabled))[0].link.href, '/fantasy/tournaments');
  assert.deepEqual(db.stores.ff_news_posts, []);
});

test('effect kind, aim and recipients persist, work in battle and can be reset', async () => {
  const { editor, db } = setup();
  const skillId = 'warrior-sword-slash';
  const edit = { skills: { [skillId]: { target: 'enemies', effectChanges: {
    'effects.0': { type: 'stun', turns: 2, on: 'enemies', unknown: true },
  }, numbers: { 'effects.0.amount': 400 } } } };
  const invalid = { skills: { [skillId]: { effectChanges: { 'effects.0': { type: 'constructor', on: 'target' } } } } };
  assert.equal((await call(editor, 'PUT', '/characters/warrior', invalid)).status, 400);
  const result = await call(editor, 'PUT', '/characters/warrior', edit);
  assert.equal(result.status, 200);
  const fromDb = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  await fromDb.load();
  assert.equal(byId('warrior').skills[0].target, 'enemies');
  assert.deepEqual(byId('warrior').skills[0].effects, [{ type: 'stun', turns: 2, on: 'enemies' }]);
  const game = engine.create({ teams: [['warrior','monk','thief'], ['red-mage','white-mage','black-mage']], roster, random: () => 0 });
  game.aether[0].strength = 2;
  engine.execute(game, [{ slot: 0, skill: 0 }], []);
  engine.endTurn(game);
  assert.ok(game.teams[1].every(unit => unit.hp === 100 && engine.stunned(game, unit)));
  assert.equal((await call(fromDb, 'DELETE', '/characters/warrior')).status, 200);
  assert.equal(byId('warrior').skills[0].target, 'enemy');
  assert.deepEqual(byId('warrior').skills[0].effects, [{ type: 'damage', amount: 20 }]);
});

test('old Lich Drain edits keep their damage and target while updating the duration and finisher', () => {
  const previousDescription = 'Steals 10 HP from one enemy each turn for 3 turns. On the last turn, also steals 1 random Aether from them.';
  tools.apply(roster, [{ id: 'lich', skills: { 'lich-drain': {
    description: previousDescription,
    numbers: { 'effects.0.turns': 3, 'effects.0.amount': 12 },
    effectChanges: { 'effects.0': { type: 'channel', turns: 3, amount: 10, drainHealth: true, on: 'randomEnemy',
      finish: [{ type: 'stealAether' }] } },
  } } }]);
  const drain = byId('lich').skills[0];
  assert.match(drain.description, /for 2 turns/);
  assert.match(drain.description, /permanently deals 5 less non-affliction damage/);
  assert.deepEqual(drain.effects[0], { type: 'channel', turns: 2, amount: 12, drainHealth: true, on: 'randomEnemy',
    finish: [{ type: 'damageDown', amount: 5, permanent: true }] });
  tools.apply(roster, []);
});

test('multiple new effects save in order, play in battle and appear in the shared draft', async () => {
  const { db, editor } = setup();
  const id = 'warrior-sword-slash';
  const stun = { type: 'stun', on: 'target', turns: 1 };
  const defense = { type: 'defense', on: 'self', amount: 12, turns: 2 };
  const save = (handler, effects) => call(handler, 'PUT', '/characters/warrior', {
    skills: { [id]: { addedEffects: { effects } } },
  });
  const first = await save(editor, [stun, defense]);
  assert.equal(first.status, 200);
  assert.equal(first.json().balanceDraft, true);
  assert.deepEqual(first.json().edit.skills[id].addedEffects.effects, [
    { type: 'stun', turns: 1 }, { type: 'defense', amount: 12, turns: 2, on: 'self' },
  ]);
  const restarted = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  await restarted.load();
  const game = engine.create({ teams: [['warrior', 'monk', 'thief'], ['red-mage', 'white-mage', 'black-mage']], roster, random: () => 0 });
  game.aether[0].strength = 2;
  engine.execute(game, [{ slot: 0, skill: 0, target: { side: 1, slot: 0 } }], []);
  assert.equal(game.teams[1][0].hp, 80, 'the original damage still lands');
  assert.equal(engine.stunned(game, game.teams[1][0]), true);
  assert.equal(engine.statusesOf(game, game.teams[0][0], 'defense')[0].left, 12);

  await save(restarted, [stun]);
  const { draft } = (await call(restarted, 'GET', '/news/draft')).json();
  assert.equal(draft.revision, 2);
  assert.match(draft.content, /Stun added for the target[\s\S]*Destructible defense added for the user[\s\S]*Destructible defense removed/);
  assert.equal(byId('warrior').skills[0].effects.length, 2);
  await call(restarted, 'DELETE', '/characters/warrior');
  assert.deepEqual(byId('warrior').skills[0].effects, [{ type: 'damage', amount: 20 }]);
});

test('new effects can be added to a mode without changing its normal skill', async () => {
  const { editor } = setup();
  const saved = await call(editor, 'PUT', '/characters/marilith', {
    skills: { 'marlith-sword-slash': { addedEffects: { 'modes.flame-sword.effects': [
      { type: 'stun', turns: 1, on: 'target' }, { type: 'heal', amount: 5, on: 'self' },
    ] } } },
  });
  assert.equal(saved.status, 200);
  const slash = byId('marilith').skills[0];
  assert.deepEqual(slash.effects.map(effect => effect.type), ['damage', 'bleed']);
  assert.deepEqual(slash.modes['flame-sword'].effects.map(effect => effect.type), ['afflict', 'stun', 'heal']);
  const { draft } = (await call(editor, 'GET', '/news/draft')).json();
  assert.match(draft.content, /While flame-sword · Effect 2 — Stun added/);
  const rejected = await call(editor, 'PUT', '/characters/marilith', {
    skills: { 'marlith-sword-slash': { addedEffects: { effects: [{ type: 'invalid', on: 'target' }] } } },
  });
  assert.equal(rejected.status, 400);
  assert.equal((await call(editor, 'GET', '/news/draft')).json().draft.revision, 1);
});

test('balance edits share one private draft in save order until an admin publishes or deletes it', async () => {
  const { editor, db } = setup();
  const tester = { username: 'invited', role: 'player', finalFantasyArenaTester: true };
  const put = (handler, amount) => call(handler, 'PUT', '/characters/warrior', {
    skills: { 'warrior-sword-slash': { numbers: { 'effects.0.amount': amount } } },
  });
  const getDraft = async handler => (await call(handler, 'GET', '/news/draft')).json().draft;
  const deleteDraft = (handler, draft) => call(handler, 'DELETE', `/news/draft?key=${draft.key}&revision=${draft.revision}`);

  assert.equal((await put(editor, 25)).json().balanceDraft, true);
  const first = await getDraft(editor);
  assert.equal(first.revision, 1);
  assert.equal((await put(editor, 25)).json().balanceDraft, false);
  assert.equal((await call(editor, 'PUT', '/characters/thief', { description: 'An updated biography.' })).json().balanceDraft, false);
  assert.equal((await call(editor, 'PUT', '/characters/monk', { passive: { numbers: { comboMax: 12 } } })).json().balanceDraft, true);

  const restarted = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  assert.equal((await put(restarted, 30)).json().balanceDraft, true);
  assert.equal((await call(restarted, 'DELETE', '/characters/warrior')).json().balanceDraft, true);
  const draft = await getDraft(restarted);
  assert.equal(draft.key, first.key);
  assert.equal(draft.revision, 4);
  assert.match(draft.content, /1\. Warrior[\s\S]*Damage: 20 → 25[\s\S]*2\. Black Belt[\s\S]*Most combo points: 10 → 12[\s\S]*3\. Warrior[\s\S]*Damage: 25 → 30[\s\S]*4\. Warrior[\s\S]*Damage: 30 → 20/);
  assert.deepEqual(draft.sections, [
    { character: 'warrior', skills: ['warrior-sword-slash'], passive: false },
    { character: 'monk', skills: [], passive: true },
  ]);
  assert.deepEqual((await call(restarted, 'GET', '/news', undefined, { user: tester })).json().posts, []);
  assert.equal((await call(restarted, 'GET', '/news/draft', undefined, { user: tester })).status, 403);
  assert.equal((await call(restarted, 'DELETE', `/news/draft?key=${draft.key}&revision=${draft.revision}`, undefined, { user: tester })).status, 403);
  assert.equal((await deleteDraft(restarted, first)).status, 409);
  const publish = { title: 'Warrior and Black Belt balance', balanceKey: draft.key, revision: draft.revision };
  assert.equal((await call(restarted, 'POST', '/news', { ...publish, revision: 1 })).status, 409);
  assert.equal((await call(restarted, 'POST', '/news', publish, { user: tester })).status, 403);
  const otherAdmin = { username: 'another-admin', role: 'Admin' };
  const posted = await call(restarted, 'POST', '/news', publish, { user: otherAdmin });
  assert.equal(posted.status, 201);
  assert.equal(db.stores.ff_news_posts.find(post => post.key === draft.key).createdBy, otherAdmin.username);
  assert.equal(posted.json().post.title, publish.title);
  assert.deepEqual(posted.json().post.sections, draft.sections);
  assert.equal((await call(restarted, 'POST', '/news', publish)).status, 201);
  assert.deepEqual((await call(restarted, 'GET', '/news', undefined, { user: tester })).json().posts, [posted.json().post]);
  assert.equal(await getDraft(restarted), null);

  await put(restarted, 35);
  const second = await getDraft(restarted);
  assert.notEqual(second.key, draft.key);
  assert.equal((await deleteDraft(restarted, second)).status, 200);
  assert.equal(await getDraft(restarted), null);
  assert.equal(byId('warrior').skills[0].effects[0].amount, 35, 'discarding the news leaves the balance changes live');
});

test('administrators can save and undo existing mission names, goals and ranks through the editor', async () => {
  const { db, editor } = setup();
  const path = '/characters/ninja';
  const original = structuredClone(byId('ninja').mission);
  const mission = { name: 'Night Trial', wins: 7, streak: 3, minLevel: 6 };
  const denied = await call(editor, 'PUT', path, { mission }, { user: { username: 'tester', role: 'player', finalFantasyArenaTester: true } });
  assert.equal(denied.status, 403);
  const invalid = await call(editor, 'PUT', path, { mission: { ...mission, wins: 2, minLevel: 5 } });
  assert.equal(invalid.status, 400);
  assert.match(invalid.json().error, /consecutive wins.*required rank/i);
  const saved = await call(editor, 'PUT', path, { mission });
  assert.equal(saved.status, 200);
  assert.equal(saved.json().balanceDraft, true);
  assert.equal(db.stores.ff_character_edits[0].mission.name, 'Night Trial');
  assert.deepEqual(byId('ninja').mission, {
    ...original, ...mission, text: 'Win 7 battles with Thief on your team in Ranked or Quick games. The wins must include 3 in a row.',
  });
  assert.equal(byId('ninja').unlock, 'Mission: Night Trial');

  const reloaded = createEditor({ resolveUser: async req => req.user, getCollection: db.collection, retryMs: 0 });
  const page = await call(reloaded, 'GET', '/edits.js');
  assert.match(page.body, /Night Trial/);
  const { draft } = (await call(editor, 'GET', '/news/draft')).json();
  assert.match(draft.content, /Stalker Of The Night → Night Trial/);
  assert.match(draft.content, /Adventurer \(Level 1\) → Thief \(Level 6\)/);
  assert.match(draft.content, /Consecutive wins: None → 3/);

  const reset = await call(editor, 'DELETE', path);
  assert.equal(reset.status, 200);
  assert.deepEqual(byId('ninja').mission, original);
});

test('Astos cannot be switched on for administrators or testers', async () => {
  const { editor } = setup();
  for (const path of ['/unlocks/astos', '/tester-unlocks/astos']) {
    assert.equal((await call(editor, 'PUT', path, { on: true })).status, 403);
  }
});

test('Punch’s combo thresholds have clear editor labels and earlier threshold edits carry over', () => {
  tools.apply(roster, []);
  const monk = byId('monk');
  const punch = monk.skills[0];
  const comboFields = tools.numbers(monk, punch).filter(field => field.path.startsWith('extraHitsAtCombo.'));
  assert.deepEqual(comboFields.map(({ label, value }) => [label, value]), [
    ['Combo points for bonus hit 1', 5], ['Combo points for bonus hit 2', 10],
  ]);
  const changed = tools.editedCharacter('monk', { id: 'monk', skills: {
    'monk-punch': { numbers: { 'modes.flurry.extraHitsAtCombo.0': 6, 'modes.flurry.extraHitsAtCombo.1': 9, 'extraHitsAtCombo.1': 8 } },
  } });
  assert.deepEqual(changed.skills[0].extraHitsAtCombo, [6, 8]);
  assert.deepEqual(changed.skills[0].modes.flurry, { hits: 2 });
});
