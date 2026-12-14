'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
const read = file => fs.readFileSync(path.join(arena, file), 'utf8');

test('fallen characters shatter, then keep a painted red X over their greyed portrait', () => {
  const match = read('match.js');
  assert.match(match, /function shatterFallen\(\)/);
  assert.match(match, /shatterFallen\(\);\n    sealKyuubi\(\);\n  \}/, 'checked after every render');
  assert.match(match, /'death-x'/);
  assert.match(match, /prefers-reduced-motion/);
  const css = read('style.css');
  assert.match(css, /\.death-x \{[^}]*art\/ui\/death-x\.svg/);
  assert.match(css, /\.character-face\.shattering \.portrait/);
  assert.ok(fs.existsSync(path.join(arena, 'art/ui/death-x.svg')));
});

test('server publishes the shatter news post at startup', async () => {
  const server = fs.readFileSync(path.resolve(__dirname, '../server.js'), 'utf8');
  assert.ok(server.includes("require('./shinobi-death-shatter-news.cjs')"));
  const saved = [];
  await require('../shinobi-death-shatter-news.cjs')({ updateOne: async (_q, update) => saved.push(update.$set) },
    { findOne: async () => null, updateOne: async () => {} }, function ObjectId(value) { this.id = value; });
  assert.match(saved[0].title, /shatter/i);
});
