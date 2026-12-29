'use strict';

// Long skill text scrolls inside the Selected Move box (modern) and the info box (classic) instead of running out of
// them, with the Cost / Cooldown / Classes line kept in the box (kito, Dec 29).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena');
const read = name => fs.readFileSync(path.join(dir, name), 'utf8');

test('the move boxes take their size from the layout and scroll their text', () => {
  const css = read('ff-arena.css');
  const block = css.slice(css.indexOf('/* ---- Long text scrolls inside its box'));
  assert.ok(block.length > 100, 'the scrolling section is in ff-arena.css');
  assert.match(block, /\.pb-move, \.cl-info \{ contain: size; overflow: hidden; \}/);
  assert.match(block, /\.pb-move-text[^{]*\{[^}]*overflow-y: auto/);
  assert.match(block, /\.pb-move-body\.has-meta > \.pb-meta, \.pb-move-body\.has-meta > \.ff-hint \{ flex: none; \}/);
});

test('a skill\'s text goes in a scrolling part, its Cost line after it', () => {
  const app = read('app.js');
  assert.match(app, /node\.classList\?\.contains\('pb-meta'\)/);
  assert.match(app, /el\('div', \{ class: 'pb-move-text' \}, \.\.\.head, \.\.\.made\.filter\(node => node !== meta\)\), meta\]/);
});

test('the news post and its picture', () => {
  const news = require(path.join(dir, 'news.js'));
  const post = news.find(entry => entry.key === 'ff-arena-scroll-boxes');
  assert.ok(post, 'post is there');
  assert.equal(news.filter(entry => entry.id === post.id).length, 1, 'its id is its own');
  assert.ok(fs.existsSync(path.join(dir, post.sections[0].image.src)));
  // The stylesheet's version was raised for this change (59) and may only go up after it.
  assert.ok(Number(read('index.html').match(/ff-arena\.css\?v=(\d+)/)[1]) >= 59);
});
