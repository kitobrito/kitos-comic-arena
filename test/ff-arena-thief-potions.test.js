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

// kito, Dec 29: redone from the empty-potion sheet, 5 frames for one potion; drinking both leaves out that row's 4th frame.
test('the Thief has drink-health and drink-mana (5 frames) and drink-both (4 frames), cut to his sprite size', () => {
  const sprite = roster.find(fighter => fighter.id === 'thief').sprite;
  for (const [name, count] of [['drink-health', 5], ['drink-mana', 5], ['drink-both', 4]]) {
    assert.equal(sprite.frames[name], count, name);
    const size = pngSize(path.join(folder, `${sprite.base}${name}.png`));
    assert.deepEqual(size, { width: sprite.w * count, height: sprite.h }, name);
  }
});

test('the empty bottle stays up while what the potion gave shows', () => {
  assert.match(app, /const DRINK_LINGER = \d+;/);
  assert.match(app, /Scene\.play\(ref, `drink-\$\{kind\}`, \{ linger: DRINK_LINGER \}\)/);
  assert.match(app, /Scene\.play\(ref, 'drink-both', \{ linger: DRINK_LINGER \}\)/);
  assert.match(app, /if \(actor\.once\.linger > 0 && !actor\.after\)/);
});

test('a stolen potion is drunk before what it gives shows, and both are drunk together', () => {
  assert.match(app, /if \(potion\) await drinkPotion\(event\.target, 'health'\);/);
  assert.match(app, /`\+\$\{event\.amount\} HEALTH`/);
  assert.match(app, /event\.type === 'drain' && event\.item === 'mana' && hasDrink\(event\.actor, 'mana'\)\) \{\n\s+await drinkPotion\(event\.actor, 'mana'\);\n\s+number\(event\.actor, `\+1 \$\{/);
  assert.match(app, /both: drinksHealth && drinksMana && hasDrink\(event\.actor, 'both'\)/);
    // The steal itself no longer holds the drinkable potions up; the other items still are.
  assert.match(app, /if \(item === 'health' && drinksHealth\) continue;/);
  assert.match(app, /Scene\.play\(event\.actor, `present-\$\{item\}`, \{\}\)/);
});

test('the +1 Aether shows in its own colour', () => {
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  for (const type of ['strength', 'intelligence', 'vitality', 'wisdom']) assert.match(css, new RegExp(`\\.ff-number\\.aether-${type} \\{ color:`));
});

// kito, Dec 29: stealing Aether takes from one enemy, never "the enemy team" (unless the skill hits everyone),
// and the Mana Potion says which Aether it stole.
test('the Mana Potion steals from that enemy and names the Aether it took', () => {
  const thief = roster.find(fighter => fighter.id === 'thief');
  const mana = (thief.items || []).find(item => item.id === 'mana') || JSON.stringify(thief).match(/Mana Potion[^}]*/)[0];
  assert.match(JSON.stringify(mana), /from that enemy/);
  assert.doesNotMatch(JSON.stringify(roster), /Aether[^"]*from (the enemy|their) team/);
  assert.match(app, /return `Stole 1 \$\{AETHER_WORD\[manaDrain\.aether\] \|\| manaDrain\.aether\} Aether from \$\{whom\}\.`;/);
  assert.match(app, /no Aether to steal\./);
  assert.match(app, /if \(event\.item === 'mana'\) \{\n\s+\/\/ The Mana Potion's own line/);
});
