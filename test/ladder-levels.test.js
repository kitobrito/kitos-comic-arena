'use strict';

// Experience, levels and ranks every arena shares (kito, Dec 30, following Naruto-Arena's rules).
const assert = require('node:assert/strict');
const test = require('node:test');
const L = require('../ladder-levels.cjs');

test('level 2 needs 200 experience, level 50 needs 50,000, and each level costs more than the last', () => {
  assert.equal(L.experienceForLevel(1), 0);
  assert.equal(L.experienceForLevel(2), 200);
  assert.equal(L.experienceForLevel(50), 50_000);
  for (let level = 2; level < 50; level += 1) {
    assert.ok(L.experienceToLevelUp(level) > L.experienceToLevelUp(level - 1), `level ${level}`);
  }
  assert.equal(L.levelFor(199), 1);
  assert.equal(L.levelFor(200), 2);
  assert.equal(L.levelFor(49_999), 49);
  assert.equal(L.levelFor(50_000), 50);
  assert.equal(L.levelFor(300_000), 50, 'experience keeps counting past level 50');
  assert.equal(L.experienceToLevelUp(50), 0);
});

test('a win gives 15 to 600 and a loss takes 0 to 600, by the level gap; the first 25 levels lose half as much', () => {
  for (let level = 1; level <= 50; level += 1) {
    for (let other = 1; other <= 50; other += 1) {
      const win = L.experienceChange(level, other, true);
      const loss = L.experienceChange(level, other, false);
      assert.ok(win >= 15 && win <= 600, `win ${level} vs ${other}: ${win}`);
      assert.ok(loss <= 0 && loss >= -600, `loss ${level} vs ${other}: ${loss}`);
    }
  }
  // Beating a much higher level gives a lot; beating a much lower one gives little.
  assert.ok(L.experienceChange(20, 40, true) > 550);
  assert.ok(L.experienceChange(40, 20, true) < 20);
  // Losing to a much lower level costs a lot; losing to a much higher one costs almost nothing.
  assert.ok(L.experienceChange(45, 20, false) < -550);
  assert.ok(L.experienceChange(30, 50, false) >= -1);
  // Same gap, but level 25 loses half of what level 26 loses.
  assert.equal(Math.round(L.experienceChange(26, 26, false) / 2), L.experienceChange(25, 25, false));
  // Even matches are the same for winners at every level.
  assert.equal(L.experienceChange(1, 1, true), L.experienceChange(40, 40, true));
  assert.equal(L.applyChange(50, -200), 0, 'experience never drops below 0');
});

test('a new rank every 5 levels, and the top rank only for the number 1 at level 46 or higher', () => {
  assert.deepEqual([1, 5, 6, 10, 11, 41, 45, 46, 50].map(L.rankBand), [0, 0, 1, 1, 2, 8, 8, 9, 9]);
  assert.equal(L.earnsTopRank(46, 1), true);
  assert.equal(L.earnsTopRank(45, 1), false);
  assert.equal(L.earnsTopRank(50, 2), false);
});

test('totals saved under an arena\'s old table keep their level', () => {
  for (const arena of ['comic', 'pokemon', 'shinobi', 'final-fantasy']) {
    let last = -1;
    for (let experience = 0; experience <= 200_000; experience += 37) {
      const moved = L.convertOldExperience(experience, arena);
      assert.equal(L.levelFor(moved), L.oldLevelFor(experience, arena), `${arena} ${experience}`);
      assert.ok(moved >= last, 'a higher old total never ends up lower');
      last = moved;
    }
  }
  assert.equal(L.convertOldExperience(500, 'comic'), 200, 'the start of level 2 stays the start of level 2');
  assert.equal(L.convertOldExperience(151_500, 'comic'), 50_000);
});
