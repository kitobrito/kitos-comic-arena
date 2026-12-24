'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const run = async publisher => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../' + publisher)(news, appState, function ObjectId(value) { this.id = value; });
  return saved[0];
};

test('Exposed text post: new id, the three changed skills, published at startup', async () => {
  // The roster as the Shinobi router builds it, so the skill names match the Characters & Skills page.
  const contentFiles = fs.readFileSync(path.join(root, 'shinobi-router.cjs'), 'utf8')
    .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
  for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-edits.js']) {
    require(path.join(root, '.shinobi-arena', file));
  }
  const [query, update] = await run('shinobi-exposed-text-news.cjs');
  assert.equal(query._id.id, '6a211c1100000000000000a9');
  assert.equal(update.$setOnInsert.arena, 'shinobi');
  const roster = globalThis.shinobiRoster.roster;
  const characters = update.$set.blocks.filter(block => block.type === 'character');
  assert.equal(characters.length, 3);
  for (const block of characters) {
    const fighter = roster.find(entry => entry.id === block.id);
    assert.ok(fighter, block.id);
    for (const name of block.skills) {
      const skill = fighter.skills.find(entry => entry.name === name);
      assert.ok(skill, `${block.id}: ${name}`);
      assert.match(skill.description, /Expose/, `${name} says Exposed`);
    }
  }
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-exposed-text-news.cjs')"));
});

test('Classic terminology checkbox post: new id, plain paragraphs, published at startup', async () => {
  const [query, update] = await run('shinobi-select-classic-terms-news.cjs');
  assert.equal(query._id.id, '6a211c1100000000000000aa');
  assert.ok(update.$set.blocks.every(block => block.type === 'paragraph'));
  assert.match(update.$set.paragraphs[0], /Classic terminology checkbox/);
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-select-classic-terms-news.cjs')"));
});

test('the new news ids are not used by any other post', () => {
  const ids = fs.readdirSync(root).filter(file => /^shinobi-.*-news\.cjs$/.test(file))
    .map(file => fs.readFileSync(path.join(root, file), 'utf8').match(/const id = '([0-9a-f]{24})'/)?.[1]).filter(Boolean);
  for (const id of ['6a211c1100000000000000a9', '6a211c1100000000000000aa']) {
    assert.equal(ids.filter(value => value === id).length, 1, id);
  }
});
