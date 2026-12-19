'use strict';

// Characters & Skills page: skills two to a row with thin lines between them, and the Classic terms switch
// beside the open character's Skills heading (kept in step with the one in the filter row).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const rule = (css, selector) => {
  const at = css.indexOf(selector + ' {');
  assert.ok(at >= 0, selector);
  return css.slice(at, css.indexOf('}', at));
};

test('skills sit two to a row, split by thin lines', () => {
  const css = read('styles/shinobi-site.css');
  assert.match(rule(css, '.shinobi-skill-list, .shinobi-skill-group-list'), /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(rule(css, '.shinobi-skill-list, .shinobi-skill-group-list'), /border-top: 1px solid/);
  const skill = rule(css, '.shinobi-skill');
  assert.match(skill, /border-right: 1px solid/);
  assert.match(skill, /border-bottom: 1px solid/);
  assert.match(skill, /min-width: 0/);
  // Kurama's folded boxes take the whole row; the skills inside them are two to a row too.
  assert.match(rule(css, '.shinobi-skill-group'), /grid-column: 1 \/ -1/);
  // The editor's skill pictures keep their 64px size; only the list shrinks them.
  assert.match(rule(css, '.shinobi-skill-art'), /width: 64px; height: 64px/);
  assert.match(rule(css, '.shinobi-skill > .shinobi-skill-art'), /width: 48px; height: 48px/);
});

test('a Classic terms switch sits beside the Skills heading and both switches move together', () => {
  const site = read('scripts/shinobi-site.js');
  assert.match(site, /skillsHead\.appendChild\(termsSwitch\('is-in-detail'\)\)/);
  assert.match(site, /tools\.appendChild\(termsSwitch\(\)\)/);
  assert.match(site, /window\.addEventListener\(window\.ShinobiTerms\.EVENT, function \(\) \{[\s\S]*?box\.checked = classic;[\s\S]*?redrawSkills\(\);/);
  assert.match(site, /window\.ShinobiTerms\.set\(box\.checked \? 'classic' : 'new'\)/);
  const css = read('styles/shinobi-site.css');
  assert.match(rule(css, '.shinobi-terms-toggle'), /min-height: 32px/);
  assert.match(css, /\.shinobi-terms-toggle\.is-on::after \{ transform: translateX\(14px\); \}/);
});

test('pages load the new files and the news post is published', () => {
  for (const file of fs.readdirSync(root).filter(f => /^shinobi-.*\.html$/.test(f))) {
    const html = read(file);
    if (!html.includes('/scripts/shinobi-site.js')) continue;
    assert.match(html, /shinobi-site\.js\?v=anime-arena-partner-1/, file);
    assert.match(html, /tri-portal\.js\?v=anime-arena-partner-1/, file);
  }
  assert.match(read('scripts/tri-portal.js'), /shinobi-site\.css\?v=anime-arena-partner-1/);
  const news = read('shinobi-skills-two-per-row-news.cjs');
  assert.match(news, /6a211c11000000000000007f/);
  assert.doesNotMatch(news.match(/const title = '([^']+)'/)[1], /joins|rework|becomes|New character/i);
  assert.match(read('server.js'), /require\('\.\/shinobi-select-skill-bar-news\.cjs'\)[^\n]*\n\s+await require\('\.\/shinobi-skills-two-per-row-news\.cjs'\)\(newsPostsCollection, appStateCollection, ObjectId\)/);
});

test('the news post is written once', async () => {
  const publish = require('../shinobi-skills-two-per-row-news.cjs');
  const saved = [];
  const state = new Set();
  const news = { updateOne: async (filter, update) => saved.push(update.$set) };
  const appState = { findOne: async ({ key }) => (state.has(key) ? { key } : null), updateOne: async ({ key }) => state.add(key) };
  const ObjectId = function (id) { this.id = id; };
  await publish(news, appState, ObjectId);
  await publish(news, appState, ObjectId);
  assert.equal(saved.length, 1);
  assert.match(saved[0].title, /two skills per row/i);
  assert.ok(saved[0].blocks.every(block => block.type === 'paragraph'));
});
