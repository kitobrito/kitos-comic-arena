'use strict';

// kito, Dec 26: a second battle layout like the classic arena battle screen, in Final Fantasy blue boxes, picked on
// character select or in battle, with rank hats on the faces (a new hat every 5 levels, the Crystal Sovereign for #1).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'ff-arena.css'), 'utf8');

test('the battle screen has the classic layout and both ways to pick it', () => {
  for (const id of ['cl', 'cl-me', 'cl-them', 'cl-ready', 'cl-timer-fill', 'cl-aether', 'cl-exchange', 'cl-allies', 'cl-enemies',
    'cl-scene-slot', 'cl-peek', 'cl-surrender', 'cl-log', 'cl-layout', 'cl-sound-open', 'cl-move-icon', 'cl-move-body', 'cl-recent', 'pb-layout']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /data-layout="modern"/);
  assert.match(html, /data-layout="classic"/);
  assert.match(html, /data-ff-sound[\s\S]*Music volume \(classic battle\)/, 'the classic menu box has its own music bar');
  assert.match(css, /body\.ff-layout-classic \.ff-battle > \.pb \{ display: none; \}/);
  assert.match(css, /body\.ff-layout-classic \.ff-battle > \.cl \{ display: grid; \}/);
  assert.match(css, /@media \(max-aspect-ratio: 3\/4\) \{\n  \.cl \{/, 'phones held upright get their own arrangement');
});

test('the layout choice is kept in this browser and moves the battlefield', () => {
  assert.match(app, /const LAYOUT_KEY = 'ff-arena-layout-v1';/);
  assert.match(app, /localStorage\.setItem\(LAYOUT_KEY, layout\)/);
  assert.match(app, /slot\.append\(scene\)/);
  assert.match(app, /allies\.after\(scene\)/);
  assert.match(app, /renderClassic\(\{ me, them, turn, mine, candidates, pool, randomReserved \}\);/);
  assert.match(app, /\$\('#cl-ready'\)\.addEventListener\('click', pressReady\)/);
  assert.match(app, /pickAnywhere\(el\('div', \{ class: `cl-row/, 'a press anywhere on a row picks the target, as in the other layout');
});

function hats(battle, online = { me: null }) {
  const code = app.slice(app.indexOf('  const RANK_HATS = '), app.indexOf('  function classicCardClick('));
  const el = (tag, props) => props;
  const context = { battle, online, isOnline: mode => mode === 'ranked' || mode === 'quick', el, Infinity, Math, Number, Boolean };
  return vm.runInNewContext(`${code}\n({ rankHat });`, context).rankHat;
}

test('each level range gets kito\'s hat, and the number one player gets the Crystal Sovereign', () => {
  const expect = [[1, 'adventurer'], [5, 'adventurer'], [6, 'thief'], [10, 'thief'], [11, 'white-mage'], [16, 'black-mage'], [21, 'red-mage'],
    [26, 'dragoon'], [31, 'samurai'], [36, 'summoner'], [40, 'summoner'], [41, 'dark-knight'], [44, 'dark-knight'], [45, 'holy-paladin'], [50, 'holy-paladin']];
  for (const [level, file] of expect) {
    const battle = { mode: 'ranked', players: [{ level }, { level: 1, top: true }] };
    const rankHat = hats(battle);
    assert.equal(rankHat(0).src, `art/rank-hats/${file}.png`, `level ${level}`);
    assert.equal(rankHat(1).src, 'art/rank-hats/crystal-sovereign.png');
    assert.ok(fs.existsSync(path.join(dir, 'art/rank-hats', `${file}.png`)), file);
  }
  assert.ok(fs.existsSync(path.join(dir, 'art/rank-hats/crystal-sovereign.png')));
});

test('in practice you and the computer both wear your Ranked level\'s hat; local games have none', () => {
  // kito, Dec 27: the enemy team's faces show hats too, so the practice computer wears the hat of your level.
  assert.equal(hats({ mode: 'bot' }, { me: { level: 23 } })(0).src, 'art/rank-hats/red-mage.png');
  assert.equal(hats({ mode: 'bot' }, { me: { level: 23 } })(1).src, 'art/rank-hats/red-mage.png');
  assert.equal(hats({ mode: 'bot' })(0).src, 'art/rank-hats/adventurer.png');
  assert.equal(hats({ mode: 'bot' })(1).src, 'art/rank-hats/adventurer.png');
  assert.equal(hats({ mode: 'bot' }, { me: { level: 50, top: true } })(1).src, 'art/rank-hats/holy-paladin.png');
  assert.equal(hats({ mode: 'local' })(0), null);
});

test('the server marks the arena\'s number one ranked player', async () => {
  const { EventEmitter } = require('node:events');
  const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');
  const users = new Map([
    ['top', { username: 'top', role: 'admin', finalFantasyArena: { ranked: { experience: 9000 } } }],
    ['mid', { username: 'mid', role: 'admin', finalFantasyArena: { ranked: { experience: 500 } } }],
  ]);
  const collection = {
    findOne: async ({ username }) => users.get(username) || null,
    find: query => {
      const min = query['finalFantasyArena.ranked.experience'].$gt;
      const rows = [...users.values()].filter(user => (user.finalFantasyArena?.ranked?.experience || 0) > min);
      return { limit: () => ({ toArray: async () => rows.slice(0, 1) }), toArray: async () => rows };
    },
  };
  const handler = createMatchmaking({ resolveUser: async req => users.get(req.user) || null, getUsers: () => collection });
  async function call(user, body) {
    const req = Object.assign(new EventEmitter(), { user, method: 'POST', url: '/queue', body });
    const res = { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  await call('mid', { mode: 'quick', team: ['warrior', 'thief', 'monk'] });
  const joined = await call('top', { mode: 'quick', team: ['black-mage', 'red-mage', 'white-mage'] });
  const players = joined.body.match.players;
  assert.equal(players.find(player => player.name === 'top').top, true);
  assert.equal(players.find(player => player.name === 'mid').top, undefined);
});
