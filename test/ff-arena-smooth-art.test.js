'use strict';

// kito, Dec 26: a setting that shows character faces, skill pictures, full bodies and rank hats without the pixel look,
// kept in this browser, on character select, in battle (both layouts) and on the Characters & Skills page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const source = fs.readFileSync(path.join(dir, 'smooth-art.js'), 'utf8');

// smooth-art.js with just enough of a page to load it.
function load(stored) {
  const store = new Map(stored ? [['ff-arena-art-v1', stored]] : []);
  const html = { classList: { toggle() {} }, appendChild() {} };
  const document = {
    readyState: 'complete', documentElement: html,
    createElement: () => ({}), querySelectorAll: () => [], addEventListener() {},
  };
  const window = { dispatchEvent() {} };
  const sandbox = {
    window, document, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    MutationObserver: class { observe() {} takeRecords() { return []; } }, CustomEvent: class {},
  };
  vm.runInNewContext(source, sandbox);
  return { art: window.FFArt, store };
}

test('every smooth picture exists and stands for a pixel picture that exists', () => {
  const table = source.match(/var SMOOTH = \{([\s\S]*?)\};/)[1];
  const pairs = [...table.matchAll(/'([^']+)': '([^']+)'/g)];
  assert.ok(pairs.length >= 40, `${pairs.length} pictures`);
  for (const [, pixel, smooth] of pairs) {
    assert.ok(fs.existsSync(path.join(dir, 'art', pixel)), pixel);
    assert.ok(fs.existsSync(path.join(dir, 'art', smooth)), smooth);
    assert.ok(!/sprites\//.test(pixel), 'battle animations are not swapped');
  }
});

test('the setting starts on Pixel, is kept in this browser and swaps arena art paths', () => {
  const { art, store } = load();
  assert.equal(art.smooth(), false);
  art.set(true);
  assert.equal(store.get('ff-arena-art-v1'), 'smooth');
  assert.equal(load('smooth').art.smooth(), true);
  assert.equal(art.map('art/warrior-face-v2-pixel.png'), 'art/smooth/warrior-face.jpg');
  assert.equal(art.map('/final-fantasy-arena/art/vampire-lord-gaze-v2-px36.png'), '/final-fantasy-arena/art/smooth/vampire-lord-gaze.jpg');
  assert.equal(art.map('art/rank-hats/thief.png'), 'art/smooth/rank-hats/thief.png');
  assert.equal(art.map('art/sprites/warrior-idle.png'), null);
  assert.equal(art.map('/final-fantasy-arena/editor/art/abc.png'), null);
});

test('the switch is on character select, in both battle menus and on the Characters & Skills page', () => {
  const index = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const characters = fs.readFileSync(path.join(dir, 'characters.html'), 'utf8');
  assert.match(index, /<script src="smooth-art\.js\?v=\d+"><\/script>/);
  assert.match(index, /data-ff-art="pixel"[\s\S]*data-ff-art="smooth"/);
  assert.match(index, /id="pb-art" data-ff-art-toggle/);
  assert.match(index, /id="cl-art" data-ff-art-toggle/);
  assert.match(characters, /smooth-art\.js[\s\S]*data-ff-art="smooth"/);
  for (const page of ['home.html', 'maker.html']) assert.match(fs.readFileSync(path.join(dir, page), 'utf8'), /smooth-art\.js/);
});

test('the held news post has the smooth art section', () => {
  const news = require(path.join(dir, 'news.js'));
  const section = news.flatMap(post => post.sections || []).find(s => s.title === 'Smooth character art');
  assert.ok(section && /Pixel or Smooth/.test(section.text));
  assert.ok(fs.existsSync(path.join(dir, section.image.src)));
});
