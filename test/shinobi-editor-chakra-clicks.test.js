'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const site = fs.readFileSync(path.join(root, 'scripts', 'shinobi-site.js'), 'utf8');

test('the chakra cost buttons are not inside a <label>', () => {
  // A <label> passes clicks on its text or empty space to the first button inside it,
  // which added or removed a chakra by mistake.
  assert.ok(!site.includes("field('Chakra cost'"));
  assert.ok(site.includes("group('Chakra cost', costBox)"));
  const groupFn = site.slice(site.indexOf('function group('), site.indexOf('function input('));
  assert.ok(groupFn.includes("el('div', 'shinobi-edit-field')"));
  assert.ok(!groupFn.includes("'label'"));
});

test('pages load the new site script', () => {
  for (const file of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    // Any newer version is fine; older ones must be gone so browsers fetch the current script.
    if (html.includes('/scripts/shinobi-site.js')) {
      assert.match(html, /shinobi-site\.js\?v=[\w-]+/, file);
      for (const old of ['site-script-fix-1', 'arrange-characters-1']) assert.ok(!html.includes(`shinobi-site.js?v=${old}`), file);
    }
  }
});

test('news post shows Mother and Father Chiyo, and the server publishes it', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-parental-protection-cost-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000049');
  assert.ok(saved[0].paragraphs[0].includes('costs 1 random chakra'));
  assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id: '/chars/mother-and-father-puppeteer-chiyo-(s)', allSkills: true }]);
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-parental-protection-cost-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-parental-protection-cost-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000049'));
  assert.deepEqual(others, []);
});
