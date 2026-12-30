'use strict';

// Final Fantasy Arena music (kito, Dec 26): Moonwell Sanctuary on character select, kito's battle scene track in battle (Dec 29, was Those Who Fight),
// with a mute button and a volume bar on both screens.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const folder = path.join(root, 'prototypes/final-fantasy-arena');
const access = require('../prototypes/final-fantasy-arena/access.cjs');
const read = name => fs.readFileSync(path.join(folder, name), 'utf8');

async function visit(url, headers = {}, method = 'GET') {
  const handler = access({ resolveUser: async () => ({ role: 'admin' }), repositoryRoot: root });
  const res = { statusCode: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(body) { this.body = body; } };
  await handler({ url, originalUrl: `/final-fantasy-arena${url}`, method, headers }, res);
  return res;
}

test('both tracks are in the arena folder and small enough for phones', () => {
  for (const name of ['moonwell-sanctuary.mp3', 'battle-scene.mp3', 'victory-fanfare.mp3', 'defeat-fanfare.mp3']) {
    const size = fs.statSync(path.join(folder, 'audio', name)).size;
    assert.ok(size > 300_000 && size < 3_500_000, `${name} is ${size} bytes`);
  }
});

test('the private arena serves its music in parts, as iPhones need', async () => {
  const whole = await visit('/audio/moonwell-sanctuary.mp3');
  assert.equal(whole.statusCode, 200);
  assert.equal(whole.headers['content-type'], 'audio/mpeg');
  assert.equal(whole.headers['accept-ranges'], 'bytes');
  assert.equal(whole.headers['cache-control'], 'private, max-age=86400');
  const size = whole.body.length;
  const start = await visit('/audio/moonwell-sanctuary.mp3', { range: 'bytes=0-1' });
  assert.equal(start.statusCode, 206);
  assert.equal(start.headers['content-range'], `bytes 0-1/${size}`);
  assert.equal(start.body.length, 2);
  const tail = await visit('/audio/battle-scene.mp3', { range: 'bytes=-100' });
  assert.equal(tail.statusCode, 206);
  assert.equal(tail.body.length, 100);
  assert.equal((await visit('/audio/battle-scene.mp3', { range: 'bytes=99999999-' })).statusCode, 416);
  // Signed-out players still get nothing.
  const handler = access({ resolveUser: async () => null, repositoryRoot: root });
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() {} };
  await handler({ url: '/audio/battle-scene.mp3', originalUrl: '/final-fantasy-arena/audio/battle-scene.mp3', method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 401);
});

test('character select, battle, the phone sound window and the classic layout\'s menu each have a music row and a sounds row', () => {
  const html = read('index.html');
  const boxes = html.match(/<div class="ff-sound" role="group"/g) || [];
  assert.equal(boxes.length, 4);
  assert.match(html, /<div class="ff-note">[\s\S]*?<div class="ff-sound"[\s\S]*?data-ff-sound>[\s\S]*?data-ff-sfx>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>\s*(?:<!--[^]*?-->\s*<section class="ff-panel ff-pcard"[\s\S]*?<\/section>\s*)?<h1/);
  assert.match(html, /<div class="pb-move-head"><h2 class="pb-move-title">Selected Move<\/h2>\s*<div class="ff-sound" role="group"[^>]*>\s*<div class="ff-sound-row" data-ff-sound>/);
  assert.match(html, /<dialog id="sound-dialog"[\s\S]*?<div class="ff-sound" role="group"[\s\S]*?data-ff-sound>[\s\S]*?data-ff-sfx>[\s\S]*?<\/dialog>/);
  assert.match(html, /<div class="ff-panel cl-menu">[\s\S]*?<div class="ff-sound" role="group"[\s\S]*?data-ff-sound>[\s\S]*?data-ff-sfx>/);
  assert.equal((html.match(/class="ff-sound-row" data-ff-sound>/g) || []).length, 4);
  assert.equal((html.match(/class="ff-sound-row" data-ff-sfx>/g) || []).length, 4);
  assert.equal((html.match(/class="ff-sound-mute"/g) || []).length, 8);
  assert.equal((html.match(/type="range" class="ff-sound-volume" min="0" max="100"/g) || []).length, 8);
  assert.ok(html.indexOf('music.js?v=') < html.indexOf('app.js?v='), 'music.js loads before app.js');
});

test('on phones the battle sound box gives way to a small button that opens the sound window (kito: it covered the effects)', () => {
  const html = read('index.html');
  assert.match(html, /<button type="button" class="pb-sound-btn" id="pb-sound-open"/);
  assert.match(read('app.js'), /\$\('#pb-sound-open'\)\?\.addEventListener\('click', \(\) => \$\('#sound-dialog'\)\.showModal\(\)\)/);
  const css = read('ff-arena.css');
  assert.match(css, /\.pb-sound-btn \{ display: none; \}/);
  assert.match(css, /@media \(max-aspect-ratio: 3\/4\) \{[^}]*?\.pb-move-head \.ff-sound \{ display: none; \}/);
});

test('the battle theme plays in battle and the select music back on character select', () => {
  const music = read('music.js');
  assert.match(music, /select: 'audio\/moonwell-sanctuary\.mp3'/);
  assert.match(music, /battle: 'audio\/battle-scene\.mp3'/);
  assert.match(music, /audio\.loop = true/);
  // kito, Dec 29: a win plays the victory fanfare and a loss the defeat fanfare, on the end screen.
  assert.match(music, /victory: 'audio\/victory-fanfare\.mp3'/);
  assert.match(music, /defeat: 'audio\/defeat-fanfare\.mp3'/);
  assert.match(music, /createMediaElementSource/); // the volume works on iPhones
  assert.match(music, /localStorage\.setItem\(KEY/);
  const app = read('app.js');
  assert.match(app, /FFArenaMusic\?\.play\('battle'\)/);
  assert.match(app, /FFArenaMusic\?\.play\('select'\)/);
  assert.match(app, /FFArenaMusic\?\.play\(won \? 'victory' : 'defeat'\)/);
});

test('the held news post tells players about the music', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Music');
  assert.ok(section);
  assert.match(section.text, /Moonwell Sanctuary/);
  assert.match(section.text, /new battle theme/);
  assert.match(section.text, /victory or defeat fanfare/);
  assert.doesNotMatch(section.text, /Those Who Fight/);
  assert.ok(fs.existsSync(path.join(folder, section.image.src)));
});
