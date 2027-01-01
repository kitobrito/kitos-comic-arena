'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const folder = path.join(root, 'prototypes/final-fantasy-arena');
const access = require('../prototypes/final-fantasy-arena/access.cjs');
// Every word a news post shows: its paragraphs and its sections' lines and points.
const postText = post => [...post.paragraphs, ...(post.sections || []).flatMap(section => [section.title, section.text, ...(section.items || [])])]
  .filter(Boolean).join(' ');

// A tiny stand-in for Express's request and response.
async function visit(user, url, originalUrl = `/fantasy-arena${url}`, method = 'GET') {
  const handler = access({ resolveUser: async () => user, repositoryRoot: root });
  const res = { statusCode: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(body) { this.body = body; } };
  await handler({ url, originalUrl, method }, res);
  return res;
}

test('administrators and invited testers can open the private Fantasy Arena', async () => {
  const signedOut = await visit(null, '/');
  assert.equal(signedOut.statusCode, 401);
  assert.match(String(signedOut.body), /Create an account/);
  assert.match(String(signedOut.body), /Fantasy Arena is in a private playtest/);
  const player = await visit({ username: 'someone', role: 'player' }, '/');
  assert.equal(player.statusCode, 403);
  assert.match(String(player.body), /Sign in with another account/);
  const tester = { username: 'tester', role: 'player', finalFantasyArenaTester: true };
  assert.equal((await visit(tester, '/')).statusCode, 200);
  assert.equal((await visit(tester, '/art/character-select-background.jpg')).statusCode, 200);
  assert.equal((await visit(tester, '/maker.html')).statusCode, 403);
  assert.equal((await visit(tester, '/maker.js')).statusCode, 403);
  assert.equal((await visit({ ...tester, finalFantasyArenaTester: false }, '/')).statusCode, 403);
  const admin = await visit({ username: 'kito', role: 'admin' }, '/');
  assert.equal(admin.statusCode, 200);
  assert.match(String(admin.body), /Fantasy Arena/);
  assert.equal(admin.headers['x-robots-tag'], 'noindex, nofollow, noarchive');
  assert.equal(admin.headers['cache-control'], 'private, no-store');
  assert.equal((await visit({ role: 'admin' }, '/app.js')).headers['content-type'], 'text/javascript; charset=utf-8');
  const picture = await visit({ role: 'admin' }, '/art/character-select-background.jpg');
  assert.equal(picture.statusCode, 200);
  assert.equal(picture.headers['cache-control'], 'private, max-age=86400');
  assert.equal((await visit({ role: 'admin' }, '/app.js?v=1')).headers['cache-control'], 'private, max-age=86400');
  assert.equal((await visit({ role: 'admin' }, '/app.js')).headers['cache-control'], 'private, no-store');
  assert.equal((await visit(null, '/art/character-select-background.jpg')).headers['cache-control'], 'private, no-store');
});

test('account scripts are available signed out and public launch opens the game only after signing in', async () => {
  assert.equal((await visit(null, '/account.css?v=1')).statusCode, 200);
  assert.match((await visit(null, '/account.js?v=1')).headers['content-type'], /javascript/);
  assert.equal((await visit(null, '/account.html')).statusCode, 404);
  assert.equal((await visit(null, '/', '/fantasy-arena/', 'HEAD')).body, undefined);
  assert.equal((await visit(null, '/', '/fantasy-arena/', 'POST')).statusCode, 405);
  assert.equal((await visit(null, '/roster.js')).statusCode, 401);

  const previous = process.env.FANTASY_ARENA_PUBLIC;
  process.env.FANTASY_ARENA_PUBLIC = '1';
  try {
    const signedOut = await visit(null, '/');
    assert.equal(signedOut.statusCode, 401);
    assert.match(String(signedOut.body), /id="preview-note" hidden/);
    const player = { username: 'new-player', role: 'player' };
    assert.equal((await visit(player, '/')).statusCode, 200);
    assert.match(String((await visit(player, '/')).body), /Your characters/i);
    assert.doesNotMatch(String((await visit(player, '/home.html')).body), /PRIVATE PLAYTEST|href="\/fantasy\/win-rates"/);
    assert.equal((await visit(player, '/maker.html')).statusCode, 403);
    assert.equal((await visit(player, '/winrates.html')).statusCode, 403);
    assert.equal((await visit(player, '/art/smooth/ranger-full-body.jpg')).statusCode, 403);
    assert.equal((await visit(null, '/roster.js')).statusCode, 401);
  } finally {
    if (previous === undefined) delete process.env.FANTASY_ARENA_PUBLIC;
    else process.env.FANTASY_ARENA_PUBLIC = previous;
  }
});

test('the private page adds its trailing slash and serves nothing outside its folder', async () => {
  const bare = await visit({ role: 'admin' }, '/', '/fantasy-arena');
  assert.equal(bare.statusCode, 302);
  assert.equal(bare.headers.location, '/fantasy-arena/');
  for (const url of ['/../../server.js', '/%2e%2e/%2e%2e/.env', '/publish-news.cjs', '/access.cjs', '/nope.html']) {
    assert.equal((await visit({ role: 'admin' }, url)).statusCode, 404, url);
  }
  assert.equal((await visit({ role: 'admin' }, '/', '/fantasy-arena/', 'POST')).statusCode, 405);
});

test('the prototype files are never served straight from /prototypes', () => {
  assert.equal(access.isFinalFantasySourcePath('/prototypes/final-fantasy-arena/app.js'), true);
  assert.equal(access.isFinalFantasySourcePath('/Prototypes/Final-Fantasy-Arena/news.js'), true);
  assert.equal(access.isFinalFantasySourcePath('/prototypes/%66inal-fantasy-arena/index.html'), true);
  assert.equal(access.isFinalFantasySourcePath('/shinobi'), false);
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.ok(server.includes('isFinalFantasySourcePath(requestPath)'));
  assert.ok(server.includes("app.use('/fantasy-arena', require('./prototypes/final-fantasy-arena/access.cjs')"));
  assert.ok(!fs.existsSync(path.join(root, 'final-fantasy-arena')), 'no public copy');
});

test('the announcement is ready but held back while the arena is private', async () => {
  assert.ok(!fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes('publish-news.cjs'));
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push({ query, update }) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../prototypes/final-fantasy-arena/publish-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  const { query, update: { $set: { title, paragraphs, blocks }, $setOnInsert: { arena } } } = saved[0];
  assert.equal(query._id.id, '6a211c1100000000000000f1');
  assert.equal(arena, 'shinobi');
  assert.match(title, /Fantasy Arena/);
  const text = paragraphs.join(' ');
  for (const word of ['aether', 'Strength is red', 'Intelligence is blue', 'Agility is green', 'Wisdom is white',
    'Warrior', 'Black Belt', 'Thief', 'Red Mage', 'White Mage', 'Black Mage']) assert.match(text, new RegExp(word));
  assert.ok(blocks.some(block => block.type === 'link' && block.href === '/fantasy-arena/'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  // The starter kits post comes second and lists every new skill in full.
  const kits = saved[1].update.$set;
  assert.equal(saved[1].query._id.id, '6a211c1100000000000000f2');
  assert.match(kits.title, /Warrior, Black Belt, Thief, Red Mage, White Mage, Black Mage and the Vampire Lord/);
  const kitText = kits.paragraphs.join(' ');
  for (const line of ['Sword Slash. The Warrior slashes one enemy with his sword, dealing 20 damage. Cost: 1 Strength. Cooldown: 0. Classes: Physical, Instant.',
    'Passive: Combo.', 'Strong Uppercut', 'Flurry of Punches', 'Evasive Dodge', 'Dual Wield Mode', 'Sword Parry',
    'Passive: Mage\'s Spellbook.', 'Fire.', 'Ice.', 'Thunder.', 'Sleep.', 'now called the Black Belt everywhere',
    'Passive: Luck.', 'Dagger Stab.', 'Pickpocket.', 'Thief Gloves.', 'Backflip.',
    'Passive: Jack of All Trades.', 'Sword Slice.', 'Cure.', 'Temper.', 'Haste.', 'Fira.', 'Thundera.', 'Blizzard.',
    'Silence.', 'Regen. For 2 turns, heals your entire team 20HP and cleanses their harmful affliction skills each turn. The turn it is used, your entire team also gains 15 points of destructible defense for 1 turn. Cost: 1 Random, 1 Random. Cooldown: 3. Classes: Tactical, Control.',
    'Life.', 'Blink.', 'cleanses all affliction skills from them', 'maximum of 10 combo points',
    'Vampire Lord (FFI), Unlock: Win 8 battles with a job character on your team: Quick and Ranked wins count.', 'Vampire Claw.', 'Gaze (Dazzle).', 'Vampire Bite.', 'Flee.',
    'Swarm of Bats. Vampire Lord becomes invulnerable for 2 turns']) assert.ok(kitText.includes(line), line);
  assert.ok(!/ [-–—] /.test(kitText), 'no dashes');
  assert.ok(!/\bMonk\b/.test(kitText.replace('under the name Monk', '')), 'the post calls him the Black Belt');
  const ids = ['6a211c1100000000000000f1', '6a211c1100000000000000f2'];
  const others = fs.readdirSync(root).filter(file => /\.(c?js)$/.test(file))
    .filter(file => ids.some(id => fs.readFileSync(path.join(root, file), 'utf8').includes(id)));
  assert.deepEqual(others, []);
});

test('the arena page loads its own files and the shared battle effects', () => {
  const html = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"?#]+)[^"]*"/g)) {
    if (/^https?:|^\.\/$|^\//.test(ref)) continue;
    if (ref === 'editor/edits.js') continue; // made by editor.cjs: the character editor's saved changes
    const target = ref.startsWith('../') ? path.join(root, ref.slice(3)) : path.join(folder, ref);
    assert.ok(fs.existsSync(target), `missing ${ref}`);
  }
  assert.match(html, /\.\.\/scripts\/battle-fx\.js/);
  assert.match(html, /\.\.\/scripts\/energy-fx\.js/);
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  for (const [, ref] of css.matchAll(/url\('([^']+)'\)/g)) assert.ok(fs.existsSync(path.join(folder, ref)), `missing ${ref}`);
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  for (const fighter of roster) {
    assert.ok(fs.existsSync(path.join(folder, fighter.portrait)));
    for (const skill of fighter.skills) assert.ok(fs.existsSync(path.join(folder, skill.icon)));
  }
});

test('phones list the last four moves under the skill text', () => {
  const html = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  assert.match(html, /<section class="ff-panel pb-move"[^]*id="pb-recent"[^]*<\/section>/);
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /battle\.recent \|\| \[\]\)\.slice\(-4\)\.reverse\(\)/);
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  assert.match(css, /\.pb-recent \{ display: none; \}/);
});

test('an aimed skill greys out its character and waits in its target\'s effect boxes', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  assert.match(app, /pb-slot is-pending/);
  assert.match(app, /const locked = !enemyView && battle\.queue\.some/);
  assert.match(app, /is already using .* this turn/);
  assert.match(css, /\.pb-slot\.is-pending \{/);
  // On tall screens the six boxes share the space beside the face instead of a fixed width that runs over it.
  assert.match(css, /\.pb \.pb-card \.pb-slots \{[^}]*repeat\(3, minmax\(0, 1fr\)\)/);
  assert.ok(postText(require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1')).includes('waits on the target with a gold edge until you press Confirm'));
});

test('the Fantasy Arena homepage shares private arena access', async () => {
  const home = handlerUser => {
    const handler = access.homePage(access({ resolveUser: async () => handlerUser, repositoryRoot: root }));
    const res = { statusCode: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(body) { this.body = body; } };
    return Promise.resolve(handler({ url: '/', originalUrl: '/fantasy', method: 'GET' }, res)).then(() => res);
  };
  const signedOut = await home(null);
  assert.equal(signedOut.statusCode, 401);
  assert.match(String(signedOut.body), /Create an account/);
  assert.doesNotMatch(String(signedOut.body), /news-feed/);
  assert.equal((await home({ username: 'someone', role: 'player' })).statusCode, 403);
  assert.equal((await home({ username: 'tester', role: 'player', finalFantasyArenaTester: true })).statusCode, 200);
  const admin = await home({ username: 'kito', role: 'admin' });
  assert.equal(admin.statusCode, 200);
  assert.match(String(admin.body), /FANTASY<\/span> ARENA/);
  assert.equal(admin.headers['x-robots-tag'], 'noindex, nofollow, noarchive');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /app\.get\(\['\/fantasy', '\/fantasy\.html'\], require\('\.\/prototypes\/final-fantasy-arena\/access\.cjs'\)\.homePage\(/);
  // Its files are all there, and it switches to every other arena's homepage.
  const html = fs.readFileSync(path.join(folder, 'home.html'), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="\/fantasy-arena\/([^"?#]+)[^"]*"/g)) {
    if (ref === 'editor/edits.js') continue; // made by editor.cjs: the character editor's saved changes
    assert.ok(fs.existsSync(path.join(folder, ref)), `missing ${ref}`);
  }
  for (const href of ['/comic', '/pokemon', '/shinobi', '/fantasy-arena/']) assert.ok(html.includes(`href="${href}"`), href);
  const css = fs.readFileSync(path.join(folder, 'ff-home.css'), 'utf8');
  for (const [, ref] of css.matchAll(/url\('([^']+)'\)/g)) assert.ok(fs.existsSync(path.join(folder, ref)), `missing ${ref}`);
  // The arena's Home button leads to it.
  assert.match(fs.readFileSync(path.join(folder, 'index.html'), 'utf8'), /<a href="\/fantasy">HOME<\/a>/);
});

test('the Fantasy button appears for invited accounts during playtest and for everyone after launch', () => {
  const script = fs.readFileSync(path.join(root, 'scripts/ff-arena-switch.js'), 'utf8');
  assert.match(script, /fetch\('\/api\/me'/);
  assert.match(script, /r\.headers\.get\('X-Fantasy-Arena-Public'\) === '1'/);
  assert.match(script, /allowed = Boolean\(d && \(d\.publicArena \|\| canPlay\(d\.user\)\)\);/);
  assert.match(script, /\.home-arena-switch, \.reference-game-switch/);
  const portal = fs.readFileSync(path.join(root, 'scripts/tri-portal.js'), 'utf8');
  assert.match(portal, /\/scripts\/ff-arena-switch\.js/);
  assert.match(portal, /if \(\/\^\\\/fantasy.*test\(rawPath\)\) return "fantasy";/);
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.ok(server.includes("'/scripts/ff-arena-switch.js',"), 'the switch script is public');
});

test('the held news post mentions the new homepage', () => {
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  assert.equal(post.key, 'ff-arena-starter-kits-v1');
  assert.ok(postText(post).includes('its own homepage at /fantasy'));
});

test('the Red Mage and the enemy team\'s faces look toward the other team', () => {
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  // The Red Mage's battle drawings look left, so she is flipped on your side and left as drawn on theirs.
  assert.equal(roster.find(f => f.id === 'red-mage').sprite.faces, 'left');
  // The Thief's standing frames look left while his move sheets look right, so each sheet turns on its own.
  const thief = roster.find(f => f.id === 'thief').sprite;
  assert.equal(thief.faces, 'right');
  assert.equal(thief.facing.idle, 'left');
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /actor\.spec\.facing\?\.\[name\] \|\| actor\.spec\.faces/);
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  // Face pictures look right, so the enemy panel mirrors them toward your team, on phones and wide screens.
  assert.match(css, /\.pb \.pb-enemy \.pb-card \.character-face \{ scale: -1 1; \}/);
  assert.match(css, /\.ff-side\.enemy-characters \.character-face \{ scale: -1 1; \}/);
  assert.doesNotMatch(css, /\.pb-ally[^{]*\.character-face \{[^}]*scale/);
});

test('tapping a character lists their effects under the skills, and the news post says so', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /function effectsList\(fighterUnit\)/);
  assert.match(app, /battle\.effectsOf = again \? null : \{ side: fighterUnit\.side, slot: fighterUnit\.slot \};/);
  assert.match(app, /if \(tapped\) return box\.replaceChildren\(\.\.\.effectsList\(tapped\)\);/);
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  assert.ok(postText(post).includes('Press any character to see every effect on them'));
});

test('the held news post is short sections with pictures, not long paragraphs', () => {
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  for (const text of post.paragraphs) assert.ok(text.length <= 300, 'short intro');
  for (const section of post.sections) {
    for (const text of [section.text, ...(section.items || [])].filter(Boolean)) assert.ok(text.length <= 260, text);
    assert.ok(section.character || section.image, 'every section has a picture or a kit');
    if (section.image) assert.ok(fs.existsSync(path.join(folder, section.image.src)), section.image.src);
  }
  for (const id of ['warrior', 'monk', 'thief', 'red-mage', 'black-mage']) assert.ok(post.sections.some(section => section.character === id), id);
  assert.ok(postText(post).includes('without the fine diagonal lines'));
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8') + fs.readFileSync(path.join(folder, 'ff-home.css'), 'utf8');
  assert.doesNotMatch(css, /repeating-linear-gradient/, 'no line pattern on the blue menus');
});

test('an effect a character put on themselves reads "From self" in their effects list', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /const own = status\.casterSide === fighterUnit\.side && status\.casterSlot === fighterUnit\.slot;/);
  assert.match(app, /own \? el\('b', \{ class: 'pb-effect-self' \}, 'self'\) : status\.source/);
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const lines = [...post.paragraphs, ...(post.sections || []).flatMap(section => [section.text || '', ...(section.items || [])])];
  assert.ok(lines.some(text => text.includes('Effects they put on themselves say From self.')));
});

test('Pickpocket shows its five items as pictures with a few words each', () => {
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  const pickpocket = roster.find(fighter => fighter.id === 'thief').skills.find(skill => skill.name === 'Pickpocket');
  assert.deepEqual(pickpocket.items.map(item => item.id), ['health', 'mana', 'knife', 'ring', 'coin']);
  for (const item of pickpocket.items) {
    assert.ok(fs.existsSync(path.join(folder, item.icon)), `missing ${item.icon}`);
    assert.ok(item.name && item.short && item.text);
  }
  assert.ok(pickpocket.description.length < 200, 'the description is short now that the items are pictures');
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /itemsLine\(skill\)/);
  assert.match(fs.readFileSync(path.join(folder, 'home.js'), 'utf8'), /itemsLine\(skill\.items\)/);
  const site = require('../prototypes/final-fantasy-arena/publish-news.cjs');
  assert.equal(typeof site, 'function');
});

test('the Vampire Lord is locked behind his mission: 8 wins with a job character, kept in this browser', () => {
  const M = require('../prototypes/final-fantasy-arena/missions.js');
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  const lord = roster.find(fighter => fighter.id === 'vampire-lord');
  const state = { ...M.fresh(), astosTrial: { cleared: true } };
  assert.equal(M.unlocked(state, lord), false);
  // The six starters are open from the start (the Ninja and the Master, jobs too, have their own missions).
  assert.ok(roster.filter(fighter => fighter.group === 'job' && !fighter.mission).length === 7);
  assert.ok(roster.filter(fighter => fighter.group === 'job' && !fighter.mission).every(fighter => M.unlocked(state, fighter)));
  // Local games, losses and a team with no job character don't count.
  assert.deepEqual(M.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode: 'local', won: true }), []);
  assert.deepEqual(M.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode: 'bot', won: true }), []);
  assert.deepEqual(M.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode: 'quick', won: false }), []);
  for (let win = 1; win <= 7; win++) {
    const moved = M.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode: 'quick', won: true }).find(entry => entry.fighter.id === 'vampire-lord');
    assert.equal(moved.count, win);
    assert.equal(moved.justDone, false);
  }
  // A loss in between doesn't reset it: the wins don't have to be in a row.
  M.recordBattle(state, { roster, team: ['red-mage', 'white-mage', 'black-mage'], mode: 'quick', won: false });
  const last = M.recordBattle(state, { roster, team: ['red-mage', 'white-mage', 'black-mage'], mode: 'quick', won: true }).find(entry => entry.fighter.id === 'vampire-lord');
  assert.ok(last.justDone);
  assert.ok(M.unlocked(state, lord));
  assert.ok(M.recordBattle(state, { roster, team: ['warrior', 'monk', 'vampire-lord'], mode: 'quick', won: true })
    .every(entry => entry.fighter !== lord), 'the completed Vampire Lord mission stays done');
  // Saved and read back through the browser's storage.
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  M.save(state, storage);
  assert.ok(M.unlocked(M.load(storage), lord));
  assert.equal(M.unlocked(M.load({ getItem: () => 'not json' }), lord), false);
  // The arena loads missions.js and has a Missions window; locked fighters can't join a team.
  const html = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  assert.match(html, /<script defer src="missions\.js\?v=\d+"><\/script>/);
  assert.match(html, /id="open-missions"/);
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /else if \(pick\.team\.length < 3 && !isLocked\(byId\.get\(id\)\)\) \{ pick\.team\.push\(id\);/);
  assert.match(app, /M\.recordBattle\(missionState/);
  // His art and every animation sheet are in place.
  for (const file of [lord.portrait, lord.render, ...lord.skills.map(skill => skill.icon), lord.skills[3].swap.icon,
    ...Object.keys(lord.sprite.frames).map(name => `${lord.sprite.base}${name}.png`)]) assert.ok(fs.existsSync(path.join(folder, file)), file);
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  assert.ok(post.sections.some(section => section.character === 'vampire-lord'));
});

test('a skill on cooldown shows its turns left in the middle of its picture, on phones and computers', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  // Computer: the number over the picture. Phone: the same number, laid over the picture in its grid cell.
  assert.match(app, /el\('span', \{ class: 'ff-cd'/);
  assert.match(app, /cooling \? el\('span', \{ class: 'pb-cd'/);
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  assert.match(css, /\.pb-cd \{\s*grid-column: 1; grid-row: 1 \/ 3; place-self: center;/);
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  assert.match(postText(post), /turns left as a big number in the middle of its picture/);
});

// Confirm turn (kito, Dec 26): you pick the aether for random costs yourself, every turn goes through the window,
// and the turn's skills are used in the order they're dragged into (furthest left first).
test('the Confirm turn window always opens, picks no aether for you and sets the skill order', () => {
  const source = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  const press = source.slice(source.indexOf('function pressReady()'), source.indexOf('function closeConfirm()'));
  assert.match(press, /openConfirm\(\);/);
  assert.doesNotMatch(press, /finishTurn/, 'no way round the window');
  const confirm = source.slice(source.indexOf('function openConfirm()'), source.indexOf('async function finishTurn('));
  assert.doesNotMatch(confirm, /autoPayment/, 'nothing is picked for the player');
  assert.match(confirm, /state\.picks = Array\(random\)\.fill\(null\);/);
  assert.match(confirm, /state\.picks\[index\] = null;/, 'a picked aether can be put back');
  assert.match(confirm, /\$\('#pay-ok'\)\.disabled = count\(\) !== random;/);
  assert.match(confirm, /finishTurn\(plan, payment\);/);
  assert.match(confirm, /addEventListener\('pointerdown', event => startDrag\(event, node\)\)/, 'touch and mouse drag');
  assert.match(confirm, /event\.key === 'ArrowLeft'/, 'keyboard too');
  for (const id of ['pay-slots', 'pay-pool', 'order-row', 'order-note', 'pay-ok', 'pay-cancel']) assert.match(html, new RegExp(`id="${id}"`));
});

test('a turn\'s skills are used in the order the player set', () => {
  const engine = require('../prototypes/final-fantasy-arena/engine.js');
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  const run = order => {
    const game = engine.create({ teams: [['monk', 'thief', 'white-mage'], ['warrior', 'black-mage', 'red-mage']], roster, random: engine.seeded(7), firstSide: 0 });
    game.aether[0] = { strength: 1, intelligence: 1, vitality: 1, wisdom: 0 };
    const plan = { punch: { slot: 0, skill: 0, target: { side: 1, slot: 0 } }, blink: { slot: 2, skill: 3, target: { side: 0, slot: 2 } } };
    engine.execute(game, order.map(name => plan[name]), ['intelligence', 'vitality']);
    assert.deepEqual(game.aether[0], { strength: 1, intelligence: 0, vitality: 0, wisdom: 0 }, 'paid with the aether picked');
    return game.log.map(line => line.split('\'s ')[1].split(' ')[0]);
  };
  assert.deepEqual(run(['punch', 'blink']), ['Punch', 'Blink']);
  assert.deepEqual(run(['blink', 'punch']), ['Blink', 'Punch']);
});

test('the held news post has a Confirm turn section', () => {
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Confirm turn');
  assert.ok(section && /drag your skills left or right/.test(section.text) && /pick which aether pays/.test(section.text));
  assert.ok(fs.existsSync(path.join(folder, section.image.src)));
});
