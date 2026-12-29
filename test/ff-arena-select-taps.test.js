'use strict';

// Character select (kito, Dec 29): one tap picks a game mode on phones, and every card in Your characters fits.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const css = fs.readFileSync(path.join(dir, 'ff-arena.css'), 'utf8');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');

test('the pointing glove shows on hover only with a real mouse, so a tap is never taken as a hover', () => {
  const outside = css.replace(/@media \(hover: hover\) and \(pointer: fine\) \{[^}]*\}\s*\}/g, '');
  assert.doesNotMatch(outside, /\.ff-menu button:hover::before/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) \{\s*\.ff-button:hover::before, \.ff-menu button:hover::before/);
  assert.match(css, /\.ff-select button, \.ff-select input, \.ff-invite button \{ touch-action: manipulation; \}/);
});

test('picking a mode and the checks for invites redraw Match options only, not the whole character select', () => {
  assert.match(app, /pick\.mode = button\.dataset\.mode;\s*renderMatchBar\(\);/);
  const online = app.slice(app.indexOf('// ---- Ranked and Quick games ----'), app.indexOf('// ---- Wiring'));
  assert.doesNotMatch(online, /renderSelect\(\)/);
  assert.match(app, /function renderMatchBar\(\)/);
});

test('wide screens: the character cards start at the top of their box and all eleven fit in one row', () => {
  assert.match(css, /\.ff-roster-grid \{[^}]*align-content: start;/);
  assert.match(css, /\.ff-select \.ff-roster-grid \{ grid-template-columns: repeat\(11, minmax\(0, 1fr\)\);/);
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  assert.ok(roster.length <= 11 || /overflow-y: auto/.test(css), 'more characters scroll inside the box');
});
