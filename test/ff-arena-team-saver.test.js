'use strict';

// Team Saver and the Modern layout's Exchange button (kito's launch list, Dec 30).
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'ff-arena.css'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const createTeams = require('../prototypes/final-fantasy-arena/teams.cjs');

// A fake ff_saved_teams collection and a request/response pair for the plain handler.
function setup(user = { username: 'kito', role: 'admin' }) {
  const docs = new Map();
  const collection = {
    findOne: async query => docs.get(query.username) || null,
    updateOne: async (query, update) => { docs.set(query.username, { ...(docs.get(query.username) || {}), ...update.$set }); },
  };
  const handler = createTeams({ resolveUser: async () => user, getCollection: name => (name === 'ff_saved_teams' ? collection : null) });
  const call = (method, url, body) => new Promise(resolve => {
    const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }); } };
    handler({ method, url, body }, res);
  });
  return { call, docs };
}

test('a player saves, replaces, lists and deletes teams on their account', async () => {
  const { call, docs } = setup();
  assert.deepEqual((await call('GET', '/list')).body.teams, []);
  let result = await call('POST', '/save', { name: 'Light Warriors', team: ['warrior', 'black-mage', 'white-mage'] });
  assert.equal(result.status, 200);
  assert.equal(result.body.replaced, false);
  result = await call('POST', '/save', { name: 'light warriors', team: ['thief', 'red-mage', 'monk'] });
  assert.equal(result.body.replaced, true, 'the same name in any case replaces the team');
  assert.deepEqual(result.body.teams, [{ name: 'light warriors', team: ['thief', 'red-mage', 'monk'] }]);
  assert.equal(docs.get('kito').teams.length, 1);
  await call('POST', '/save', { name: 'Bosses', team: ['lich', 'tiamat', 'kraken'] });
  assert.deepEqual((await call('GET', '/list')).body.teams.map(entry => entry.name), ['light warriors', 'Bosses']);
  result = await call('POST', '/delete', { name: 'LIGHT WARRIORS' });
  assert.deepEqual(result.body.teams.map(entry => entry.name), ['Bosses']);
});

test('saved teams need a name and three different characters, and stop at ten', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/save', { name: '  ', team: ['warrior', 'thief', 'monk'] })).status, 400);
  assert.equal((await call('POST', '/save', { name: 'Two', team: ['warrior', 'thief'] })).status, 400);
  assert.equal((await call('POST', '/save', { name: 'Twice', team: ['warrior', 'warrior', 'monk'] })).status, 400);
  assert.equal((await call('POST', '/save', { name: 'Odd', team: ['warrior', 'thief', '<b>'] })).status, 400);
  for (let i = 1; i <= 10; i += 1) assert.equal((await call('POST', '/save', { name: `Team ${i}`, team: ['warrior', 'thief', 'monk'] })).status, 200);
  const full = await call('POST', '/save', { name: 'Eleven', team: ['warrior', 'thief', 'monk'] });
  assert.equal(full.status, 400);
  assert.match(full.body.error, /10 teams/);
  assert.equal((await call('POST', '/save', { name: 'team 3', team: ['lich', 'thief', 'monk'] })).status, 200, 'replacing still works when full');
  const long = await call('POST', '/delete', { name: 'Team 1' });
  assert.equal(long.body.teams.length, 9);
});

test('only administrators and invited testers can use saved teams', async () => {
  assert.equal((await setup({ username: 'someone', role: 'user' }).call('GET', '/list')).status, 403);
  assert.equal((await setup(null).call('GET', '/list')).status, 401);
  assert.equal((await setup({ username: 'tester', finalFantasyArenaTester: true }).call('GET', '/list')).status, 200);
});

test('the server mounts saved teams before the arena file handler', () => {
  const teams = server.indexOf("app.use('/final-fantasy-arena/teams'");
  const files = server.indexOf("app.use('/final-fantasy-arena', require('./prototypes/final-fantasy-arena/access.cjs')");
  assert.ok(teams > 0 && teams < files);
});

test('character select has the Team Saver under Your team', () => {
  assert.match(html, /<section class="ff-panel ff-team"[\s\S]*id="team-save"[\s\S]*id="saved-list"[\s\S]*id="private-box"/);
  assert.match(html, /<dialog id="save-team-dialog"[\s\S]*id="save-team-name"[\s\S]*id="save-team-ok"/);
  assert.match(app, /fetch\(`teams\/\$\{path\}`/);
  assert.match(app, /function loadSavedTeam\(entry\) \{\s*const usable = entry\.team\.filter\(id => byId\.has\(id\) && !isLocked\(byId\.get\(id\)\)\);/);
  // Wide screens: Your team takes its height from Match options, so Your characters keeps its room.
  assert.match(css, /\.ff-select \.ff-team \{ contain: size; overflow: hidden;/);
});

test('the Modern layout has an Exchange Aether button by your aether, working like the Classic one', () => {
  assert.match(html, /id="pb-aether"[^>]*><\/div>[\s\S]{0,300}<button type="button" class="pb-exchange" id="pb-exchange-btn">EXCHANGE AETHER<\/button>/);
  assert.match(app, /\$\('#pb-exchange-btn'\)\.addEventListener\('click', openExchange\);/);
  assert.match(app, /\$\('#pb-exchange-btn'\)\.disabled = !mine \|\| battle\.busy;/);
  assert.match(css, /grid-template-areas: "time aether exchange" "gauge gauge gauge";/);
});

test('both changes have their news post with pictures', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-team-saver-exchange');
  assert.ok(post);
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
  assert.match(post.paragraphs.join(' '), /Save Team/);
  assert.match(post.paragraphs.join(' '), /Exchange Aether/);
  for (const section of post.sections) assert.ok(fs.existsSync(path.join(dir, section.image.src)), section.image.src);
});
