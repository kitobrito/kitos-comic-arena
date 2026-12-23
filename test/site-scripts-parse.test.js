'use strict';

// A syntax error in a page script blanks every page that loads it (December 23: an unescaped apostrophe in
// scripts/shinobi-site.js emptied the Shinobi News page and the rest of the Shinobi site).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

test('every browser script in scripts/ and .shinobi-arena/ parses', () => {
  for (const dir of ['scripts', '.shinobi-arena']) {
    for (const file of fs.readdirSync(path.join(root, dir)).filter(name => name.endsWith('.js'))) {
      const code = fs.readFileSync(path.join(root, dir, file), 'utf8');
      if (/^\s*(import|export)\s/m.test(code)) continue;
      assert.doesNotThrow(() => new vm.Script(code, { filename: `${dir}/${file}` }), `${dir}/${file}`);
    }
  }
});

test('the site fix news post has its own id and is published at startup', async () => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push(query) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-site-pages-fix-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0]._id.id, '6a211c1100000000000000ab');
  const ids = fs.readdirSync(root).filter(file => /^shinobi-.*-news\.cjs$/.test(file))
    .map(file => fs.readFileSync(path.join(root, file), 'utf8').match(/const id = '([0-9a-f]{24})'/)?.[1]);
  assert.equal(ids.filter(value => value === '6a211c1100000000000000ab').length, 1);
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-site-pages-fix-news.cjs')"));
});
