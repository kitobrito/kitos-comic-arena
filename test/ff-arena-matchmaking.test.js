'use strict';

const assert = require('node:assert/strict');
const pickMe = me => ({ name: me.name, wins: me.wins, losses: me.losses, experience: me.experience, level: me.level });
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');
const E = require('../prototypes/final-fantasy-arena/engine.js');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const M = require('../prototypes/final-fantasy-arena/missions.js');
const AstosTrial = require('../prototypes/final-fantasy-arena/astos-trial.cjs');

// A tiny users collection and a clock the test moves by hand.
function setup({ bots = null } = {}) {
  const users = new Map([['kito', { username: 'kito', role: 'admin' }], ['ash', { username: 'ash', role: 'admin' }], ['pat', { username: 'pat', role: 'player' }]]);
  const collection = {
    findOne: async ({ username }) => users.get(username) || null,
    // Only the query the ladder makes: players with a Ranked win or loss.
    find: () => ({ toArray: async () => [...users.values()].filter(user => (user.finalFantasyArena?.ranked?.wins || 0) + (user.finalFantasyArena?.ranked?.losses || 0) > 0) }),
    updateOne: async ({ username }, { $set = {}, $unset = {} }) => {
      const user = users.get(username);
      for (const [key, value] of Object.entries($set)) {
        const parts = key.split('.');
        let node = user;
        while (parts.length > 1) { const part = parts.shift(); node = node[part] ??= {}; }
        node[parts[0]] = value;
      }
      if (Object.hasOwn($unset, 'finalFantasyArena.avatar')) delete user.finalFantasyArena?.avatar;
    },
  };
  const clock = { now: 1_000_000 };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection, bots, now: () => clock.now });
  async function call(user, method, path, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url: path, body });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(text) { this.body = this.headers['content-type'] === 'image/jpeg' ? text : JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { users, clock, call };
}

test('avatar changes persist for the signed-in Arena account and serve only a versioned image link', async () => {
  const { call, users } = setup();
  const user = users.get('kito');
  user.profile = { avatarUrl: '/assets/avatar.png' };
  user.finalFantasyArena = { ranked: { wins: 4 } };
  const original = readFileSync(path.resolve(__dirname, '../prototypes/final-fantasy-arena/art/smooth/warmech-nuclear-strike.jpg'));
  const image = `data:image/jpeg;base64,${original.toString('base64')}`;
  assert.equal((await call('pat', 'POST', '/avatar', { image })).statusCode, 403);
  assert.equal((await call('kito', 'POST', '/avatar', { image: 'data:image/svg+xml;base64,PHN2Zy8+' })).statusCode, 400);
  const saved = await call('kito', 'POST', '/avatar', { image, username: 'ash' });
  assert.match(saved.body.avatarUrl, /^\/fantasy-arena\/api\/avatars\/kito\?v=/);
  assert.equal(users.get('ash').finalFantasyArena, undefined);
  assert.equal((await call('kito', 'GET', '/state')).body.me.avatarUrl, saved.body.avatarUrl);
  const imagePath = saved.body.avatarUrl.replace('/fantasy-arena/api', '');
  const response = await call('ash', 'GET', imagePath);
  assert.equal(response.headers['content-type'], 'image/jpeg');
  assert.deepEqual(response.body, original);
  assert.equal((await call('pat', 'GET', imagePath)).statusCode, 403);
  assert.equal((await call('kito', 'POST', '/avatar', { image: null })).body.avatarUrl, '/assets/avatar.png');
  assert.equal((await call('ash', 'GET', imagePath)).statusCode, 404);
  assert.equal(user.finalFantasyArena.ranked.wins, 4);
});

test('administrators and invited testers can use Ranked and Quick games', async () => {
  const { call, users } = setup();
  assert.equal((await call(null, 'GET', '/state')).statusCode, 401);
  assert.equal((await call('pat', 'GET', '/state')).statusCode, 403);
  const state = await call('kito', 'GET', '/state');
  assert.equal(state.statusCode, 200);
  assert.deepEqual(pickMe(state.body.me), { name: 'kito', wins: 0, losses: 0, experience: 0, level: 1 });
  assert.equal(state.headers['cache-control'], 'private, no-store');
  users.get('pat').finalFantasyArenaTester = true;
  assert.equal((await call('pat', 'GET', '/state')).statusCode, 200);
  const team = ['lich', 'vampire-lord', 'tiamat'];
  for (const mode of ['ranked', 'quick']) {
    assert.equal((await call('pat', 'POST', '/queue', { mode, team })).body.queue.mode, mode);
  }
  users.get('pat').finalFantasyArenaTester = false;
  assert.equal((await call('pat', 'GET', '/state')).statusCode, 403);
});

test('two players queued for the same mode are matched and play the same battle', async () => {
  const { call } = setup();
  assert.equal((await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'warrior', 'thief'] })).statusCode, 400);
  assert.equal((await call('kito', 'POST', '/queue', { mode: 'private', team: ['warrior', 'monk', 'thief'] })).statusCode, 400);
  const waiting = await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'monk', 'thief'] });
  assert.equal(waiting.body.queue.mode, 'ranked');
  assert.equal(waiting.body.match, null);
  // Someone looking for a Quick game isn't matched with a Ranked one.
  const quick = await call('ash', 'POST', '/queue', { mode: 'quick', team: ['red-mage', 'white-mage', 'black-mage'] });
  assert.equal(quick.body.match, null);
  const joined = await call('ash', 'POST', '/queue', { mode: 'ranked', team: ['red-mage', 'white-mage', 'black-mage'] });
  const view = joined.body.match;
  assert.equal(view.mode, 'ranked');
  assert.equal(view.side, 1);
  assert.deepEqual(view.players.map(player => player.name), ['kito', 'ash']);
  assert.ok(!('bot' in view.players[0]), 'who is a stand-in stays hidden');
  const first = (await call('kito', 'GET', '/state')).body.match;
  assert.equal(first.id, view.id);
  assert.equal(first.side, 0);

  // Both pages build the same battle from the seed; the side whose turn it is sends a turn.
  const game = E.replay({ ...view, roster });
  const mover = E.active(game) === 0 ? 'kito' : 'ash';
  const waiter = mover === 'kito' ? 'ash' : 'kito';
  assert.equal((await call(waiter, 'POST', '/turn', { match: view.id, revision: 0, action: { exchanges: [], plan: [], payment: [] } })).statusCode, 409);
  const bad = await call(mover, 'POST', '/turn', { match: view.id, revision: 0, action: { exchanges: [], plan: [{ slot: 0, skill: 0, target: { side: E.active(game), slot: 0 } }], payment: [] } });
  assert.equal(bad.statusCode, 400, 'a turn the rules refuse changes nothing');
  const { plan, payment } = E.botPlan(game);
  const sent = await call(mover, 'POST', '/turn', { match: view.id, revision: 0, action: { exchanges: [], plan, payment } });
  assert.equal(sent.statusCode, 200);
  assert.equal(sent.body.match.actions.length, 1);
  const seen = (await call(waiter, 'GET', '/state')).body.match;
  assert.equal(seen.actions.length, 1);
  E.applyTurn(game, seen.actions[0]);
  const again = E.replay({ ...seen, roster });
  assert.deepEqual(again.teams.map(team => team.map(unit => unit.hp)), game.teams.map(team => team.map(unit => unit.hp)));
  assert.deepEqual(again.aether, game.aether);
});

test('a turn that runs out of time passes, and surrendering ends a Ranked battle with experience', async () => {
  const { call, clock, users } = setup();
  await call('kito', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'monk', 'thief'] });
  const view = (await call('ash', 'POST', '/queue', { mode: 'ranked', team: ['red-mage', 'white-mage', 'black-mage'] })).body.match;
  clock.now += 67_000;
  const passed = (await call('kito', 'GET', '/state')).body.match;
  assert.deepEqual(passed.actions, [{ exchanges: [], plan: [], payment: [] }]);
  const done = await call('ash', 'POST', '/surrender', { match: view.id });
  assert.equal(done.body.match.winner, 0);
  assert.deepEqual(done.body.match.result.change, { experience: 0, before: 1, after: 1, wins: 0, losses: 1, streak: -1 }, 'experience never drops below 0');
  // An even match at level 1: the winner gets 222 (level 2 needs 200), the loser would lose 106 but has none.
  assert.deepEqual(users.get('kito').finalFantasyArena.ranked, { wins: 1, losses: 0, experience: 222, experienceVersion: 2, streak: 1, bestStreak: 1 });
  assert.deepEqual(users.get('ash').finalFantasyArena.ranked, { wins: 0, losses: 1, experience: 0, experienceVersion: 2, streak: -1, bestStreak: 0 });
  // Leaving the finished battle frees you to queue again; your record shows on the select screen.
  const left = await call('kito', 'POST', '/leave', {});
  assert.equal(left.body.match, null);
  assert.deepEqual(pickMe(left.body.me), { name: 'kito', wins: 1, losses: 0, experience: 222, level: 2 });
  assert.equal(left.body.me.rank, 'Adventurer');
  assert.equal(left.body.me.position, 1);
  assert.equal(left.body.me.streak, 1);
  assert.deepEqual([left.body.me.levelStart, left.body.me.nextLevelAt], [200, 530]);
});

test('nobody else queued: a stand-in from the shared bot list takes the seat and plays its turns', async () => {
  const bots = { accounts: [{ username: 'Plastic', avatarUrl: 'assets/images/plastic.png', level: 50, wins: 18, losses: 12 }],
    queueDelay: 20_000, minTurnDelay: 15_000, maxTurnDelay: 15_000 };
  const { call, clock } = setup({ bots });
  await call('kito', 'POST', '/queue', { mode: 'quick', team: ['warrior', 'monk', 'thief'] });
  clock.now += 10_000;
  assert.equal((await call('kito', 'GET', '/state')).body.match, null, 'still waiting for a real player');
  clock.now += 10_000;
  const view = (await call('kito', 'GET', '/state')).body.match;
  assert.equal(view.mode, 'quick');
  assert.deepEqual(view.players[1], { name: 'Plastic', avatarUrl: '/assets/images/plastic.png', level: 6, wins: 18, losses: 12 });
  // Play it out: kito passes every turn, the stand-in plays its own when its delay is up.
  let state = view;
  for (let step = 0; step < 400 && state.winner === null; step++) {
    const game = E.replay({ ...state, roster });
    if (E.active(game) === 0) {
      const sent = await call('kito', 'POST', '/turn', { match: state.id, revision: state.actions.length, action: { exchanges: [], plan: [], payment: [] } });
      assert.equal(sent.statusCode, 200);
      state = sent.body.match;
    } else {
      clock.now += 15_000;
      state = (await call('kito', 'GET', '/state')).body.match;
    }
  }
  assert.equal(state.winner, 1, 'the stand-in wins against a player who never acts');
  assert.ok(state.actions.some(action => action.plan.length), 'the stand-in used skills');
  assert.equal(state.result.change, null, 'Quick games keep no record');
});

test('all six job upgrades count Ranked and Quick wins while Astos qualification is tracked separately', () => {
  const jobTeams = [
    { team: ['warrior', 'monk', 'thief'], missions: ['knight', 'master', 'ninja'] },
    { team: ['black-mage', 'white-mage', 'red-mage'], missions: ['black-wizard', 'white-wizard', 'red-wizard'] },
  ];
  for (const { team, missions } of jobTeams) {
    const record = (state, mode) => M.recordBattle(state, { roster, team, mode, won: true, level: 1 }).map(entry => entry.fighter.id);
    const state = M.fresh();
    for (const mode of ['local', 'private', 'tournament']) assert.deepEqual(record(state, mode), []);
    assert.deepEqual(record(state, 'bot'), []);
    assert.deepEqual(record(state, 'quick').sort(), missions.slice().sort());
    assert.deepEqual(record(state, 'ranked').sort(), missions.slice().sort());
    for (const id of missions) assert.equal(state.wins[id], 2);
  }
});

test('Practice keeps the player’s turn open past the competitive timer', async () => {
  const { call, clock } = setup();
  const opened = await call('kito', 'POST', '/solo', { mode: 'practice', team: ['warrior', 'monk', 'thief'] });
  assert.equal(opened.statusCode, 200);
  assert.equal(opened.body.match.turnEndsIn, null);
  clock.now += 1000;
  const waiting = (await call('kito', 'GET', '/state')).body.match;
  assert.equal(waiting.actions.length, waiting.firstSide, 'the bot still plays promptly when it goes first');
  clock.now += 90_000;
  const later = (await call('kito', 'GET', '/state')).body.match;
  assert.equal(later.turnEndsIn, null);
  assert.deepEqual(later.actions, waiting.actions);
  const submitted = await call('kito', 'POST', '/turn', { match: later.id, revision: later.actions.length,
    action: { plan: [], exchanges: [], payment: [] } });
  assert.equal(submitted.statusCode, 200);
  assert.equal(submitted.body.match.actions.length, later.actions.length + 1);
});

test('the same seed always gives the same battle', () => {
  const setupGame = () => E.replay({ teams: [['warrior', 'monk', 'thief'], ['red-mage', 'white-mage', 'black-mage']], roster, seed: 12345, firstSide: 1 });
  const a = setupGame();
  const b = setupGame();
  for (let turn = 0; turn < 30 && a.winner === null; turn++) {
    const { plan, payment } = E.botPlan(a);
    E.applyTurn(a, { exchanges: [], plan, payment });
    E.applyTurn(b, { exchanges: [], plan, payment });
  }
  assert.deepEqual(a.teams.map(team => team.map(unit => [unit.hp, unit.statuses.length])), b.teams.map(team => team.map(unit => [unit.hp, unit.statuses.length])));
  assert.deepEqual(a.aether, b.aether);
});

test('a page opened before a character launched can still replay a battle with that character', async () => {
  const made = { ...JSON.parse(JSON.stringify(roster.find(fighter => fighter.id === 'warrior'))), id: 'made-knight', name: 'Knight' };
  roster.push(made);
  try {
    const { call } = setup();
    await call('kito', 'POST', '/queue', { mode: 'quick', team: ['made-knight', 'monk', 'thief'] });
    await call('ash', 'POST', '/queue', { mode: 'quick', team: ['warrior', 'monk', 'thief'] });
    const plain = (await call('kito', 'GET', '/state')).body.match;
    assert.ok(plain, 'the two were matched');
    assert.equal(plain.roster, undefined, 'the characters are not sent with every check');
    const full = (await call('kito', 'GET', '/state?roster=1')).body.match;
    assert.ok(full.roster.some(fighter => fighter.id === 'made-knight'));
    // The old page's copy has no Knight; the server's copy is enough to rebuild the battle.
    const oldPage = roster.filter(fighter => fighter.id !== 'made-knight');
    assert.throws(() => E.replay({ ...plain, roster: oldPage }));
    const game = E.replay({ ...full, roster: full.roster });
    assert.ok(game.teams.flat().some(unit => unit.fighter.id === 'made-knight'));
  } finally {
    roster.splice(roster.indexOf(made), 1);
  }
});

// ---- Private battles (kito, Dec 29): find a player by name, invite them, they accept or say no. ----
function privateSetup() {
  const users = new Map([
    ['kito', { username: 'kito', role: 'admin' }], ['Lily', { username: 'Lily', role: 'Admin' }],
    ['AceHunterIce', { username: 'AceHunterIce', role: 'player', finalFantasyArenaTester: true }],
    ['zed', { username: 'zed', role: 'player' }],
  ]);
  const matchName = (condition, name) => {
    if (typeof condition === 'string') return condition === name;
    if (condition?.$regex !== undefined) return new RegExp(condition.$regex, condition.$options).test(name);
    if (condition?.$in) return condition.$in.includes(name);
    return true;
  };
  const matches = (user, filter) => Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return condition.some(part => matches(user, part));
    if (key === 'username') return matchName(condition, user.username);
    if (key === 'role') return matchName(condition, user.role || '');
    return user[key] === condition;
  });
  const collection = {
    findOne: async filter => [...users.values()].find(user => matches(user, filter)) || null,
    find: filter => { const list = [...users.values()].filter(user => matches(user, filter)); return { limit: () => ({ toArray: async () => list }), toArray: async () => list }; },
    updateOne: async () => { throw new Error('a private battle changes no record'); },
  };
  const clock = { now: 2_000_000 };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection, now: () => clock.now });
  async function call(user, method, path, body) {
    const req = Object.assign(new EventEmitter(), { user, method, url: path, body });
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { users, clock, call };
}

test('private battles: search finds administrators and invited testers by name, not other players', async () => {
  const { call } = privateSetup();
  const found = await call('kito', 'GET', '/players?q=ace');
  assert.equal(found.statusCode, 200);
  assert.deepEqual(found.body.players.map(player => player.name), ['AceHunterIce']);
  assert.equal(found.body.players[0].online, false);
  assert.deepEqual((await call('kito', 'GET', '/players?q=i')).body.players.map(player => player.name).sort(), ['AceHunterIce', 'Lily']);
  assert.deepEqual((await call('kito', 'GET', '/players?q=zed')).body.players, [], 'a player who can\'t open the arena isn\'t found');
  assert.deepEqual((await call('kito', 'GET', '/players?q=kito')).body.players, [], 'you don\'t find yourself');
  // Nothing typed: the players on the arena right now.
  assert.deepEqual((await call('kito', 'GET', '/players?q=')).body.players, []);
  await call('Lily', 'GET', '/state');
  const online = (await call('kito', 'GET', '/players')).body.players;
  assert.deepEqual(online.map(player => [player.name, player.online]), [['Lily', true]]);
  // Special characters in a name are searched as they are.
  assert.equal((await call('kito', 'GET', '/players?q=.*')).statusCode, 200);
  assert.deepEqual((await call('kito', 'GET', '/players?q=.*')).body.players, []);
});

test('private battles: an invite shows on the other page, and accepting starts the battle with no ranked change', async () => {
  const { call } = privateSetup();
  const kitoTeam = ['warrior', 'monk', 'thief'];
  const aceTeam = ['red-mage', 'white-mage', 'black-mage'];
  assert.equal((await call('kito', 'POST', '/invite', { to: 'zed', team: kitoTeam })).statusCode, 404);
  assert.equal((await call('kito', 'POST', '/invite', { to: 'kito', team: kitoTeam })).statusCode, 400);
  assert.equal((await call('kito', 'POST', '/invite', { to: 'AceHunterIce', team: ['warrior'] })).statusCode, 400);
  const sent = await call('kito', 'POST', '/invite', { to: 'acehunterice', team: kitoTeam });
  assert.equal(sent.statusCode, 200);
  assert.equal(sent.body.invite.to, 'AceHunterIce', 'found whatever the capitals');
  const theirs = (await call('AceHunterIce', 'GET', '/state')).body;
  assert.deepEqual(theirs.invites.map(invite => [invite.from, invite.level]), [['kito', 1]]);
  assert.equal(theirs.match, null);
  assert.equal((await call('AceHunterIce', 'POST', '/accept', { from: 'kito', team: ['warrior'] })).statusCode, 400);
  const accepted = await call('AceHunterIce', 'POST', '/accept', { from: 'kito', team: aceTeam });
  assert.equal(accepted.statusCode, 200);
  const view = accepted.body.match;
  assert.equal(view.mode, 'private');
  assert.deepEqual(view.players.map(player => player.name), ['kito', 'AceHunterIce']);
  assert.deepEqual(view.teams, [kitoTeam, aceTeam]);
  assert.equal(view.side, 1);
  const kitoView = (await call('kito', 'GET', '/state')).body;
  assert.equal(kitoView.match.id, view.id);
  assert.equal(kitoView.invite, null);
  // A second invite can't reach a player who's already in a battle.
  assert.equal((await call('Lily', 'POST', '/invite', { to: 'kito', team: aceTeam })).statusCode, 409);
  // The battle ends: no record or experience changes (updateOne would throw).
  const ended = await call('kito', 'POST', '/surrender', { match: view.id });
  assert.equal(ended.body.match.winner, 1);
  assert.equal(ended.body.match.result.change, null);
  assert.deepEqual(pickMe(ended.body.me), { name: 'kito', wins: 0, losses: 0, experience: 0, level: 1 });
  // Private wins don't count toward missions (a friend could hand them out).
  assert.deepEqual(M.recordBattle(M.fresh(), { roster, team: kitoTeam, mode: 'private', won: true }), []);
});

test('private battles: declining, cancelling, an unanswered invite and two players inviting each other', async () => {
  const { call, clock } = privateSetup();
  const team = ['warrior', 'monk', 'thief'];
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  await call('Lily', 'POST', '/decline', { from: 'kito' });
  const told = (await call('kito', 'GET', '/state')).body;
  assert.equal(told.invite, null);
  assert.equal(told.notice, 'Lily said no to a private battle.');
  assert.equal((await call('kito', 'GET', '/state')).body.notice, null, 'the notice shows once');

  // Cancelling takes the invite back.
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  await call('kito', 'POST', '/leave', {});
  assert.deepEqual((await call('Lily', 'GET', '/state')).body.invites, []);
  assert.equal((await call('Lily', 'POST', '/accept', { from: 'kito', team })).statusCode, 404);

  // Nobody answers for three minutes (the inviter's page keeps checking in).
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  const notices = [];
  for (let step = 0; step < 6; step += 1) { clock.now += 30_000; notices.push((await call('kito', 'GET', '/state')).body.notice); }
  assert.deepEqual(notices.filter(Boolean), [], 'still waiting at three minutes');
  assert.equal((await call('Lily', 'GET', '/state')).body.invites.length, 1);
  clock.now += 30_000;
  const timedOut = (await call('kito', 'GET', '/state')).body;
  assert.equal(timedOut.invite, null);
  assert.equal(timedOut.notice, 'Lily didn\'t answer your invite.');

  // The inviter closes their page: the invite ends.
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  clock.now += 60_000;
  assert.deepEqual((await call('Lily', 'GET', '/state')).body.invites, []);

  // Both invite each other: the battle starts right away. Private battles never get a stand-in player.
  await call('kito', 'POST', '/invite', { to: 'Lily', team });
  const both = await call('Lily', 'POST', '/invite', { to: 'kito', team: ['lich', 'tiamat', 'marilith'] });
  assert.equal(both.body.match.mode, 'private');
  assert.deepEqual(both.body.match.players.map(player => player.name), ['kito', 'Lily']);
});

test('private battles: the page offers Private Battle, the search sits under Your team, and the news post is held with the others', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(html, /data-mode="private"[^>]*>Private Battle</);
  const team = html.slice(html.indexOf('class="ff-panel ff-team"'), html.indexOf('class="ff-panel ff-options"'));
  assert.match(team, /id="private-search"/);
  assert.match(html, /id="invite-list"/);
  const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
  assert.match(app, /mode === 'private'/);
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-private-battles');
  assert.ok(post && post.sections[0].image.src === 'art/news-private-battles.jpg');
  assert.ok(fs.existsSync(path.join(dir, post.sections[0].image.src)));
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'every post has its own id');
});

const unlockTeam = ['warrior', 'monk', 'thief'];
const fiveHours = 5 * 60 * 60 * 1000;
async function surrenderGame(call, mode, loser, winner) {
  await call(winner, 'POST', '/queue', { mode, team: unlockTeam });
  const joined = await call(loser, 'POST', '/queue', { mode, team: unlockTeam });
  assert.equal(joined.statusCode, 200);
  const path = { match: joined.body.match.id };
  const result = await call(loser, 'POST', '/surrender', path);
  assert.equal(result.statusCode, 200);
  return { path, loser: result.body, winner: (await call(winner, 'GET', '/state')).body };
}

test('Ranked and Quick award different unlock points, and repeated results do not pay twice', async () => {
  const { call } = setup();
  const ranked = await surrenderGame(call, 'ranked', 'ash', 'kito');
  assert.equal(ranked.winner.match.result.unlockPoints.earned, 10);
  assert.equal(ranked.loser.match.result.unlockPoints.earned, 3);
  const repeat = await call('ash', 'POST', '/surrender', ranked.path);
  assert.equal(repeat.body.unlocks.points, 3);
  const quick = await surrenderGame(call, 'quick', 'ash', 'kito');
  assert.equal(quick.winner.match.result.unlockPoints.earned, 5);
  assert.equal(quick.loser.match.result.unlockPoints.earned, 1);
  assert.equal(quick.winner.unlocks.points, 15);
  assert.equal(quick.loser.unlocks.points, 4);
  const locked = await surrenderGame(call, 'quick', 'ash', 'kito');
  assert.equal(locked.loser.match.result.unlockPoints.earned, 0);
  assert.equal(locked.winner.match.result.unlockPoints.earned, 5);
  assert.equal(locked.winner.unlocks.lockedUntil, 0);
});

test('recent reciprocal surrenders lock both players for five hours and earnings then resume', async () => {
  const { call, clock } = setup();
  await surrenderGame(call, 'quick', 'ash', 'kito');
  await surrenderGame(call, 'quick', 'kito', 'ash');
  await surrenderGame(call, 'quick', 'kito', 'ash');
  const locked = await surrenderGame(call, 'quick', 'kito', 'ash');
  for (const side of [locked.loser, locked.winner]) {
    assert.equal(side.match.result.unlockPoints.earned, 0);
    assert.equal(side.unlocks.lockedUntil, clock.now + fiveHours);
  }
  const stillLocked = await surrenderGame(call, 'quick', 'kito', 'ash');
  assert.equal(stillLocked.winner.unlocks.lockedUntil, clock.now + fiveHours);
  clock.now += fiveHours;
  const resumed = await surrenderGame(call, 'quick', 'kito', 'ash');
  assert.equal(resumed.loser.match.result.unlockPoints.earned, 1);
  assert.equal(resumed.winner.match.result.unlockPoints.earned, 5);
  assert.equal(resumed.loser.unlocks.lockedUntil, 0);
});

test('character purchases require the mission rank and charge its tier once', async () => {
  const { users, call } = setup();
  const { experienceForLevel } = require('../ladder-levels.cjs');
  const user = users.get('kito');
  user.finalFantasyArena = { characterUnlocks: { points: 450 } };
  const buy = id => call('kito', 'POST', '/unlock-character', { id });
  assert.equal((await buy('vampire-lord')).statusCode, 403);
  assert.equal((await buy('warrior')).statusCode, 404);
  assert.equal((await buy('knight')).body.unlocks.points, 350);
  user.finalFantasyArena.ranked = { experience: experienceForLevel(6), experienceVersion: 2 };
  const buys = await Promise.all([buy('vampire-lord'), buy('vampire-lord')]);
  for (const purchase of buys) {
    assert.equal(purchase.statusCode, 200);
    assert.equal(purchase.body.unlocks.points, 200);
    assert.deepEqual(purchase.body.unlocks.purchased, ['knight', 'vampire-lord']);
  }
  assert.equal((await buy('lich')).statusCode, 403);
  user.finalFantasyArena.ranked.experience = experienceForLevel(11);
  assert.equal((await buy('lich')).body.unlocks.points, 0);
  assert.equal((await buy('white-wizard')).statusCode, 400);
  assert.equal((await call('ash', 'GET', '/state')).body.unlocks.points, 0);
});

test('mission progress starts at the required rank and earned unlocks survive a later rank drop', () => {
  const vampire = roster.find(fighter => fighter.id === 'vampire-lord');
  const state = M.fresh();
  state.astosTrial = { cleared: true };
  const battle = { roster, team: ['thief'], mode: 'ranked', won: true };
  M.recordBattle(state, { ...battle, level: 5 });
  assert.equal(M.progress(state, vampire).count, 0);
  assert.equal(M.unlocked(state, vampire, 5), false);
  for (let wins = 0; wins < 8; wins++) M.recordBattle(state, { ...battle, level: 6 });
  assert.equal(M.unlocked(state, vampire, 5), true);
});

test('the visual redesign recognizes earlier unlocks and saved teams for Warrior of Light', async () => {
  const { call, users } = setup();
  const id = 'soldier-of-light';
  users.get('kito').finalFantasyArena = { characterUnlocks: { points: 300, purchased: [id] } };
  const savedTeam = ['warrior', 'monk', id];
  const purchase = await call('kito', 'POST', '/unlock-character', { id });
  assert.equal(purchase.statusCode, 200);
  assert.deepEqual(purchase.body.unlocks.purchased, [id]);
  assert.equal(purchase.body.unlocks.points, 300);
  const queued = await call('kito', 'POST', '/queue', { mode: 'ranked', team: savedTeam });
  assert.equal(queued.statusCode, 200);
  assert.equal(queued.body.queue.mode, 'ranked');
});

test('only a server-confirmed trial victory unlocks Astos, even for an admin with an old purchase', async () => {
  const { call, clock, users } = setup();
  const oldTeam = ['astos', 'monk', 'thief'];
  users.get('kito').finalFantasyArena = {
    characterUnlocks: { points: 500, purchased: ['astos'] }, fatChocobo: { streak: 3 }, titanSummon: { wins: 7 },
  };
  const start = (mode, team = unlockTeam) => call('kito', 'POST', '/solo', { mode, team });
  assert.equal((await call('kito', 'GET', '/state')).body.unlocks.purchased.includes('astos'), false);
  assert.equal((await call('kito', 'POST', '/unlock-character', { id: 'astos' })).statusCode, 403);
  assert.equal((await call('kito', 'POST', '/queue', { mode: 'ranked', team: oldTeam })).statusCode, 403);
  assert.equal((await start('astos-trial')).statusCode, 403);
  await surrenderGame(call, 'quick', 'ash', 'kito');
  assert.equal((await call('kito', 'GET', '/state')).body.astosTrial.streak, 1);
  await surrenderGame(call, 'quick', 'kito', 'ash');
  assert.equal((await call('kito', 'GET', '/state')).body.astosTrial.streak, 0);

  // In the settlement fixture, use a free practice skill to make battle outcomes deterministic.
  const warrior = roster.find(fighter => fighter.id === 'warrior');
  const saved = warrior.skills[0];
  warrior.skills[0] = { ...saved, cost: [], target: 'enemies', classes: ['Mental', 'Instant'],
    effects: [{ type: 'damage', amount: 500 }] };
  try {
    async function startPlayerFirst(mode, team) {
      for (let attempt = 0; attempt < 40; attempt++) {
        const battle = await start(mode, team);
        assert.equal(battle.statusCode, 200, JSON.stringify(battle.body));
        const { match } = battle.body;
        if (match.firstSide === 0) return match;
        const ended = await call('kito', 'POST', '/surrender', { match: match.id });
        assert.equal(ended.statusCode, 200);
      }
      assert.fail('No player-first seed was generated.');
    }
    const win = match => call('kito', 'POST', '/turn', { match: match.id, revision: match.actions.length,
      action: { plan: [{ slot: 0, skill: 0 }], exchanges: [], payment: [] } });
    await surrenderGame(call, 'quick', 'ash', 'kito');
    const practiceTeam = ['warrior', 'monk', 'barrett-wallace'];
    const practice = await win(await startPlayerFirst('practice', practiceTeam));
    assert.equal(practice.statusCode, 200, JSON.stringify(practice.body));
    assert.equal(practice.body.astosTrial.streak, 1, 'the Practice win does not add to the trial streak');
    assert.equal(practice.body.fatChocobo.count, 3);
    assert.equal(practice.body.titan.count, 7);
    const training = await start('practice', practiceTeam);
    const lostPractice = await call('kito', 'POST', '/surrender', { match: training.body.match.id });
    assert.equal(lostPractice.body.astosTrial.streak, 1, 'a Practice loss does not reset the trial streak');
    assert.equal(lostPractice.body.fatChocobo.count, 3);
    assert.equal(lostPractice.body.titan.count, 7);
    assert.equal((await start('astos-trial')).statusCode, 403);
    await surrenderGame(call, 'ranked', 'ash', 'kito');
    const ready = (await call('kito', 'GET', '/state')).body.astosTrial;
    assert.deepEqual(ready, { goal: 2, streak: 2, ready: true, cleared: false });

    const trial = await start('astos-trial');
    assert.equal(trial.statusCode, 200);
    assert.deepEqual(trial.body.match.teams[1], ['piscodemon-shield', 'astos', 'piscodemon-mending']);
    // Check the live bot's chosen turn against the encounter planner before any unlock.
    let opening = (await call('kito', 'GET', '/state?roster=1')).body.match;
    if (opening.firstSide === 0) {
      const passed = await call('kito', 'POST', '/turn', { match: opening.id, revision: 0,
        action: { plan: [], exchanges: [], payment: [] } });
      assert.equal(passed.statusCode, 200);
      opening = (await call('kito', 'GET', '/state?roster=1')).body.match;
    }
    const expected = AstosTrial.plan(E.replay(opening));
    clock.now += 1000;
    const acted = (await call('kito', 'GET', '/state')).body.match.actions.at(-1);
    assert.deepEqual({ plan: acted.plan, payment: acted.payment }, expected);
    assert.equal((await call('kito', 'POST', '/surrender', { match: trial.body.match.id })).body.astosTrial.cleared, false);

    const won = await win(await startPlayerFirst('astos-trial'));
    assert.equal(won.statusCode, 200);
    assert.equal(won.body.match.winner, 0);
    assert.equal(won.body.astosTrial.cleared, true);
    assert.equal((await call('kito', 'GET', '/state')).body.astosTrial.cleared, true);
    assert.equal((await call('kito', 'POST', '/queue', { mode: 'quick', team: oldTeam })).statusCode, 200);
  } finally { warrior.skills[0] = saved; }
});

test('The Fat Chocobo requires eight verified wins with Barrett and equips only the account that earned it', async () => {
  const { call } = setup();
  const team = ['barrett-wallace', 'monk', 'thief'];
  const join = async (name, picked) => call(name, 'POST', '/queue', { mode: 'quick', team: picked });
  const result = async (winner, picked) => {
    assert.equal((await join('kito', picked)).statusCode, 200);
    const { body: { match } } = await join('ash', team);
    assert.ok(match);
    const ended = await call(winner === 'kito' ? 'ash' : 'kito', 'POST', '/surrender', { match: match.id });
    assert.equal(ended.statusCode, 200);
    return match;
  };
  const equip = (user, summon) => call(user, 'POST', '/barrett-summon', { summon });
  assert.equal((await equip('kito', 'fat-chocobo')).statusCode, 403);
  assert.equal((await equip('kito', 'unknown')).statusCode, 400);
  await result('kito', team);
  assert.equal((await call('kito', 'GET', '/state')).body.fatChocobo.count, 1);
  await result('ash', team);
  assert.equal((await call('kito', 'GET', '/state')).body.fatChocobo.count, 0);
  await result('kito', unlockTeam);
  assert.equal((await call('kito', 'GET', '/state')).body.fatChocobo.count, 0);
  for (let n = 1; n <= 8; n++) {
    const battle = await result('kito', team);
    assert.deepEqual(battle.fatChocobo, [false, false]);
    const state = (await call('kito', 'GET', '/state')).body;
    assert.deepEqual(state.fatChocobo, { count: n, goal: 8, unlocked: n === 8, summon: n === 8 ? 'fat-chocobo' : 'tetra-disaster' });
    assert.deepEqual((await call('kito', 'GET', '/state')).body.fatChocobo, state.fatChocobo);
  }
  await join('kito', team);
  const { body: { match } } = await join('ash', team);
  assert.deepEqual(match.fatChocobo, [true, false]);
  const full = (await call('ash', 'GET', '/state?roster=1')).body.match;
  const game = E.replay(full);
  assert.equal(E.skillAt(game, game.teams[0][0], 2).name, 'The Fat Chocobo');
  assert.equal(E.skillAt(game, game.teams[1][0], 2).name, 'Tetra Disaster (Summon)');
  assert.equal((await equip('ash', 'fat-chocobo')).statusCode, 403);
  const equipped = await equip('kito', 'tetra-disaster');
  assert.deepEqual(equipped.body.fatChocobo, { count: 8, goal: 8, unlocked: true, summon: 'tetra-disaster' });
  const stillPlaying = (await call('kito', 'GET', '/state')).body;
  assert.deepEqual(stillPlaying.match.fatChocobo, [true, false], 'changes wait until the next battle');
  assert.equal(stillPlaying.fatChocobo.summon, 'tetra-disaster');
  await call('ash', 'POST', '/surrender', { match: match.id });
  const next = await result('kito', team);
  assert.deepEqual(next.fatChocobo, [false, false]);

  await join('kito', team);
  assert.equal((await equip('kito', 'fat-chocobo')).statusCode, 200);
  const queuedMatch = (await join('ash', team)).body.match;
  assert.deepEqual(queuedMatch.fatChocobo, [true, false], 'a queued player can equip before matching');
});

test('Anger of the Land unlocks after 30 total wins with Barrett and remains a separate summon choice', async () => {
  const { call, users } = setup();
  const team = ['barrett-wallace', 'monk', 'thief'];
  users.get('kito').finalFantasyArena = { fatChocobo: { streak: 8 }, titanSummon: { wins: 28 } };
  const equip = summon => call('kito', 'POST', '/barrett-summon', { summon });
  const join = (who, picked) => call(who, 'POST', '/queue', { mode: 'quick', team: picked });
  async function finish(winner, picked) {
    assert.equal((await join('kito', picked)).statusCode, 200);
    const { body: { match } } = await join('ash', team);
    assert.equal((await call(winner === 'kito' ? 'ash' : 'kito', 'POST', '/surrender', { match: match.id })).statusCode, 200);
    return (await call('kito', 'GET', '/state')).body;
  }
  assert.equal((await equip('anger-of-the-land')).statusCode, 403);
  assert.equal((await finish('kito', team)).titan.count, 29);
  assert.equal((await finish('ash', team)).titan.count, 29, 'a loss does not reset total wins');
  assert.equal((await finish('kito', unlockTeam)).titan.count, 29);
  const unlocked = await finish('kito', team);
  assert.deepEqual(unlocked.titan, { count: 30, goal: 30, unlocked: true });
  assert.equal(unlocked.fatChocobo.summon, 'fat-chocobo', 'unlocking Titan does not change the equipped summon');
  assert.equal((await equip('anger-of-the-land')).body.fatChocobo.summon, 'anger-of-the-land');
  await join('kito', team);
  await join('ash', team);
  const match = (await call('ash', 'GET', '/state?roster=1')).body.match;
  const game = E.replay(match);
  const titanSkill = E.skillAt(game, game.teams[0][0], 2);
  const tetra = E.skillAt(game, game.teams[1][0], 2);
  assert.equal(titanSkill.name, 'Anger of the Land');
  assert.equal(titanSkill.cinematic, 'anger-of-the-land');
  assert.deepEqual(titanSkill.effects, tetra.effects);
  assert.deepEqual(titanSkill.cost, tetra.cost);
  assert.equal(tetra.name, 'Tetra Disaster (Summon)');
});
