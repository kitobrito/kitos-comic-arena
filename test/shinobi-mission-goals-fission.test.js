'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// Loads the missions the same way the Shinobi router does, without the web server.
const repo = path.resolve(__dirname, '..');
const arena = path.join(repo, '.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-names.js',
  'character-edits.js', 'combat-kits.js', 'combat.js', 'missions.js']) {
  require(path.join(arena, file));
}

test('no mission goal asks for a character that can only be picked with another (the Ten-Tails Fissions)', () => {
  const squadOnly = new Set(globalThis.shinobiRoster.roster.filter(fighter => fighter.squadOf).map(fighter => fighter.id));
  assert.ok(squadOnly.has('/chars/ten-tails-fission'));
  for (const mission of globalThis.ShinobiMissions.missions) {
    for (const rule of (mission.rules ?? []).filter(Boolean)) {
      for (const id of rule.fighters ?? []) assert.ok(!squadOnly.has(id), `${mission.name} asks for ${id}`);
    }
  }
});

test('the fix news post goes out', async () => {
  const saved = [];
  await require('../shinobi-mission-goals-fission-fix-news.cjs')({ updateOne: async (_q, update) => saved.push(update.$set) },
    { findOne: async () => null, updateOne: async () => {} }, function ObjectId(value) { this.id = value; });
  assert.match(saved[0].paragraphs.join(' '), /The Elusive Six-Tails/);
  assert.ok(fs.readFileSync(path.join(repo, 'server.js'), 'utf8').includes("require('./shinobi-mission-goals-fission-fix-news.cjs')"));
});
