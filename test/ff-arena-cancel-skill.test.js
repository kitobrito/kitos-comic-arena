'use strict';

// Easier ways to take back a skill picked this turn (kito, Dec 30): its icon on the target, the skill's own button again,
// the Cancel button in an effects list, a double tap on an empty spot (newest pick) and Esc, in both layouts.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'ff-arena.css'), 'utf8');
const sfx = fs.readFileSync(path.join(dir, 'sfx.js'), 'utf8');
const news = require('../prototypes/final-fantasy-arena/news.js');

test('every way of cancelling goes through one guarded helper', () => {
  assert.match(app, /function canTakeBack\(\) \{\s*return Boolean\(battle\.game && humanTurn\(\) && !battle\.busy && !battle\.confirming && !document\.querySelector\('dialog\[open\]'\)\);/);
  assert.match(app, /function cancelQueued\(entry, at = null, keepInfo = false\) \{\s*if \(!entry \|\| !canTakeBack\(\)/);
  // No press removes a pick from the queue by itself any more.
  assert.doesNotMatch(app, /battle\.queue = battle\.queue\.filter\(entry => entry !== queued\)/);
  assert.equal((app.match(/cancelQueued\(entry, \{ x: event\.clientX, y: event\.clientY \}\)/g) || []).length, 3, 'icon on the target in both layouts, and the effects list Cancel');
  assert.match(app, /if \(ready && ready\.skill === index && cancelQueued\(ready, null, true\)\) return;/, 'pressing the picked skill again cancels it');
  assert.match(app, /return hit\.includes\(target\) \? \[\{ actor, index: entry\.skill, entry \}\] : \[\];/);
});

test('a double tap on an empty spot takes back the newest pick; single taps and boxes do nothing', () => {
  assert.match(app, /const DOUBLE_TAP_MS = 350;/);
  assert.match(app, /const NOT_EMPTY = 'button, a, input, select, textarea, label, dialog, \[role="button"\], \[tabindex\], \.ff-panel, \.ff-card/);
  assert.match(app, /takeBackLatest\(tap\);/);
  assert.match(app, /\(entry\.at \|\| 0\) >= \(best\.at \|\| 0\)/, 'the newest pick by when it was made, not its place in the turn order');
  assert.equal((app.match(/at: \+\+pickStamp/g) || []).length, 2);
  assert.match(app, /watchDoubleTap\(\);/);
  assert.match(css, /#battle \{ touch-action: manipulation; \}/, 'a double tap does not zoom the battle screen');
  assert.match(css, /\.ff-cancel-pop \{/);
  assert.match(sfx, /\.pb-slot\.is-pending, \.cl-icon\.is-pending, \.cl-queued\.is-filled, \.pb-effect-cancel'/);
});

test('the news post lists every way to cancel', () => {
  const post = news.find(entry => entry.key === 'ff-arena-easier-cancel');
  assert.ok(post);
  assert.equal(news.filter(entry => entry.id === post.id).length, 1, 'its id is not used by another post');
  const items = post.sections[0].items.join(' ');
  for (const words of ['icon on the character', 'Double tap', 'own button again', 'Cancel beside the skill', 'Esc']) assert.ok(items.includes(words), words);
});
