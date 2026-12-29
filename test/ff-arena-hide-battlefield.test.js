'use strict';

// kito, Dec 26: an option to hide the characters battling. Only the option for now (kito: leave the rearranging alone).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'ff-arena.css'), 'utf8');

test('the battlefield can be hidden from character select and from both battle menus', () => {
  assert.match(html, /class="ff-layout-pick ff-field-pick"[\s\S]*data-field="show"[\s\S]*data-field="hide"/);
  assert.match(html, /id="pb-field"/, 'the modern battle menu has the switch');
  assert.match(html, /id="cl-field"/, 'the classic menu box has the switch');
  assert.match(app, /\$\('#pb-field'\)\.addEventListener\('click'/);
  assert.match(app, /\$\('#cl-field'\)\.addEventListener\('click'/);
  assert.match(app, /\.ff-layout-pick \[data-field\]/);
});

test('the choice is kept in this browser and marks the page', () => {
  assert.match(app, /const FIELD_KEY = 'ff-arena-hide-field-v1';/);
  assert.match(app, /localStorage\.setItem\(FIELD_KEY, hideField \? 'on' : 'off'\)/);
  assert.match(app, /document\.body\.classList\.toggle\('ff-hide-field', hideField\)/);
});

test('only the characters are hidden, and both layouts stay as they are', () => {
  assert.match(css, /body\.ff-hide-field \.pb-actor, body\.ff-hide-field \.pb-bolt \{ display: none; \}/);
  assert.doesNotMatch(css, /body\.ff-hide-field #pb-scene/, 'the battlefield box itself stays');
  assert.doesNotMatch(css, /body\.ff-hide-field \.pb \{/, 'the modern layout is not rearranged');
  assert.doesNotMatch(css, /body\.ff-hide-field \.cl \{|body\.ff-hide-field \.cl-mid/, 'the classic layout is not rearranged');
});

test('effect names move onto the cards, and turns do not wait for sprites nobody sees', () => {
  assert.match(app, /const cardTags = el\('div', \{ class: 'ff-tags ff-card-tags'/);
  assert.match(app, /for \(const holder of \[actor\.tags, actor\.cardTags\]\) Labels\.render\(holder, labels/);
  assert.match(app, /Scene\.mountCardTags\(\);/);
  assert.match(css, /\.ff-card-tags \{ display: none; \}/);
  assert.match(css, /body\.ff-hide-field \.ff-card-tags \{/);
  assert.match(app, /if \(!actor \|\| !actor\.spec \|\| fieldHidden\(\)\) return Promise\.resolve\(\);/);
  assert.match(app, /async cast\(fighterUnit, skill, targets = \[\], \{ anim: animName[^}]*\} = \{\}\) \{\n {8}if \(fieldHidden\(\)\) return;/);
});

test('the held news post has the change and its picture', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Hide the battlefield');
  assert.ok(section, 'news section');
  assert.ok(fs.existsSync(path.join(dir, section.image.src)), section.image.src);
  assert.match(html, /news\.js\?v=\d+/);
  assert.match(html, /app\.js\?v=(?:4[4-9]|[5-9]\d|\d{3,})\b/);
  assert.match(html, /ff-arena\.css\?v=\d+/);
});
