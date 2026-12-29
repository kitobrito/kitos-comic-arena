'use strict';

// kito, Dec 28: the Thief drinks a stolen Health or Mana Potion (both at once when he steals both), then
// +15 health and +1 of the Aether colour he took show.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');

function pngSize(file) {
  const buffer = fs.readFileSync(file);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('the Thief has drink-health, drink-mana and drink-both, 8 frames each, cut to his sprite size', () => {
  const sprite = roster.find(fighter => fighter.id === 'thief').sprite;
  for (const name of ['drink-health', 'drink-mana', 'drink-both']) {
    assert.equal(sprite.frames[name], 8, name);
    const size = pngSize(path.join(folder, `${sprite.base}${name}.png`));
    assert.deepEqual(size, { width: sprite.w * 8, height: sprite.h }, name);
  }
});

test('a stolen potion is drunk before what it gives shows, and both are drunk together', () => {
  assert.match(app, /if \(potion\) await drinkPotion\(event\.target, 'health'\);/);
  assert.match(app, /`\+\$\{event\.amount\} HEALTH`/);
  assert.match(app, /event\.type === 'drain' && event\.item === 'mana' && hasDrink\(event\.actor, 'mana'\)\) \{\n\s+await drinkPotion\(event\.actor, 'mana'\);\n\s+number\(event\.actor, `\+1 \$\{/);
  assert.match(app, /both: drinksHealth && drinksMana && hasDrink\(event\.actor, 'both'\)/);
  assert.match(app, /Scene\.play\(ref, 'drink-both', \{\}\)/);
  // The steal itself no longer holds the drinkable potions up; the other items still are.
  assert.match(app, /if \(item === 'health' && drinksHealth\) continue;/);
  assert.match(app, /Scene\.play\(event\.actor, `present-\$\{item\}`, \{\}\)/);
});

test('the +1 Aether shows in its own colour', () => {
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  for (const type of ['strength', 'intelligence', 'vitality', 'wisdom']) assert.match(css, new RegExp(`\\.ff-number\\.aether-${type} \\{ color:`));
});
