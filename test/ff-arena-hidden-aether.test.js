'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');

test('the opponent box only shows aether for your own side, so the enemy\'s stays hidden', () => {
  assert.match(app, /function showsAetherOf\(side\) \{ return side === viewSide\(\); \}/);
  assert.match(app, /if \(showsAetherOf\(side\)\) stats\.append\(el\('p', \{ class: 'pb-opp-stat' \}, el\('span', \{\}, 'Aether'\)/);
  // opponentLines is only ever asked about the other side.
  assert.ok(app.includes('const side = 1 - viewSide();\n    const avatar'));
});

test('the held news post says the enemy\'s aether is hidden', () => {
  const news = require(path.join(dir, 'news.js'));
  const post = news.find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Enemy aether is hidden');
  assert.ok(section, 'section is in the held post');
  assert.ok(fs.existsSync(path.join(dir, section.image.src)));
  assert.ok(!JSON.stringify(post).includes('team health and aether'));
});
