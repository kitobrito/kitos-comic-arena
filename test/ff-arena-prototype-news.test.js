'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('the news post announces the Final Fantasy Arena prototype on the Shinobi feed', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../ff-arena-prototype-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c1100000000000000f1');
  const { $set: { title, paragraphs, blocks }, $setOnInsert: { arena } } = saved[0];
  assert.equal(arena, 'shinobi');
  assert.match(title, /Final Fantasy Arena/);
  const text = paragraphs.join(' ');
  for (const word of ['aether', 'Strength is red', 'Intelligence is blue', 'Vitality is green', 'Wisdom is white',
    'Warrior', 'Black Belt', 'Thief', 'Red Mage', 'White Mage', 'Black Mage']) assert.match(text, new RegExp(word));
  const image = blocks.find(block => block.type === 'image');
  assert.match(image.src, /^\/assets\/images\/final-fantasy-arena\/[\w-]+\.jpg$/);
  assert.ok(fs.existsSync(path.join(root, image.src)));
  assert.ok(blocks.some(block => block.type === 'link' && block.href === '/final-fantasy-arena/'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
});

test('the post is only published once', async () => {
  let writes = 0;
  const news = { updateOne: async () => { writes += 1; } };
  const appState = { findOne: async () => ({ key: 'ff-arena-prototype-v1' }), updateOne: async () => {} };
  await require('../ff-arena-prototype-news.cjs')(news, appState, function ObjectId() {});
  assert.equal(writes, 0);
});

test('server publishes the post at startup and no other post uses its id', () => {
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./ff-arena-prototype-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => /\.(c?js)$/.test(file) && file !== 'ff-arena-prototype-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c1100000000000000f1'));
  assert.deepEqual(others, []);
});

test('the arena page loads its own files and the shared battle effects', () => {
  const html = fs.readFileSync(path.join(root, 'final-fantasy-arena/index.html'), 'utf8');
  for (const src of html.matchAll(/(?:src|href)="([^"?#]+)[^"]*"/g)) {
    const ref = src[1];
    if (/^https?:|^\/|^\.\/$/.test(ref)) continue;
    assert.ok(fs.existsSync(path.join(root, 'final-fantasy-arena', ref)), `missing ${ref}`);
  }
  assert.match(html, /\.\.\/scripts\/battle-fx\.js/);
  assert.match(html, /\.\.\/scripts\/energy-fx\.js/);
  const css = fs.readFileSync(path.join(root, 'final-fantasy-arena/ff-arena.css'), 'utf8');
  for (const [, ref] of css.matchAll(/url\('([^']+)'\)/g)) {
    assert.ok(fs.existsSync(path.join(root, 'final-fantasy-arena', ref)), `missing ${ref}`);
  }
  const { roster } = require('../final-fantasy-arena/roster.js');
  for (const fighter of roster) {
    assert.ok(fs.existsSync(path.join(root, 'final-fantasy-arena', fighter.portrait)));
    for (const skill of fighter.skills) assert.ok(fs.existsSync(path.join(root, 'final-fantasy-arena', skill.icon)));
  }
});
