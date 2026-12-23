'use strict';

// Arena character select: the skill bar above the featured character, the 75x75 picture, and the stage kept
// clear of the player's stats column in landscape.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const px = (css, selector, prop) => {
  const at = css.indexOf(selector + ' {');
  assert.ok(at >= 0, selector);
  const body = css.slice(at, css.indexOf('}', at));
  const found = body.match(new RegExp(`(?:^|[\\s;{])${prop}:\\s*(-?\\d+)px`));
  assert.ok(found, `${selector} ${prop}`);
  return Number(found[1]);
};

test('the stage holds a skill bar above the featured picture', () => {
  const script = read('.shinobi-arena/arena-select.js');
  const stage = script.slice(script.indexOf('<div class="as-stage">'), script.indexOf('<div class="as-info">'));
  assert.ok(stage.indexOf('class="as-skillbar"') >= 0 && stage.indexOf('class="as-skillbar"') < stage.indexOf('id="character-portrait"'));
  // One button per skill, its icon from the roster art, and a tap opens that skill.
  assert.match(script, /var skills = \(fighter && fighter\.skills\) \|\| \[\];/);
  assert.match(script, /entry\.kind !== 'page-energy'/);
  assert.match(script, /showSkillDetail\(fighter, skill, button, src\);/);
  assert.match(script, /drawSkills\(fighter\);/);
  // Tapping skills never counts as a double tap on the stage (which adds the character to the team).
  assert.match(script, /stage\.addEventListener\('dblclick', function \(event\) \{ if \(!onSkillControl\(event\)\) addFeatured\(\); \}\);/);
  assert.match(script, /event\.pointerType !== 'touch' \|\| onSkillControl\(event\)/);
});

test('the character info button still opens the skill scroll', () => {
  const app = read('.shinobi-arena/app.js');
  assert.match(app, /openSkills\(id, index\) \{[\s\S]*?openSkillScroll\(fighter, \{ selection: true, skill: index \}\)/);
  assert.match(app, /function openSkillScroll\(fighter, \{ selection = false, activeSkills = fighter\.skills, portraitKind, skill: openOn \} = \{\}\)/);
  assert.match(app, /if \(Number\.isInteger\(openOn\) && activeSkills\[openOn\]\) showSkill\(openOn\);\n\s+else if \(selection\) showBio\(\);/);
  // The info button still opens the scroll on the story.
  assert.match(read('.shinobi-arena/arena-select.js'), /window\.ShinobiSelect\.openSkills\(featuredId\);/);
});

test('the featured picture is 75x75 and the stage stays clear of the stats in landscape', () => {
  const shinobi = read('.shinobi-arena/arena-select-shinobi.css');
  const shared = read('styles/arena-select.css');
  for (const mode of ['html.selection-mockup', 'html.selection-mockup.as-portrait']) {
    const sel = `${mode} .as-shell.is-shinobi .as-stage #character-portrait,\n${mode} .as-shell.is-shinobi .as-stage #character-portrait:not(.uses-featured-render)`;
    assert.equal(px(shinobi, sel, 'width'), 75, mode);
    assert.equal(px(shinobi, sel, 'height'), 75, mode);
  }
  const statsRight = px(shared, 'html.selection-mockup .as-info', 'right') + px(shared, 'html.selection-mockup .as-info', 'width');
  assert.ok(px(shinobi, 'html.selection-mockup .as-shell.is-shinobi .as-stage', 'right') >= statsRight);
  // Phones: the stats sit on the left (from 40px, 120px wide), so the stage starts after them.
  assert.ok(px(shinobi, 'html.selection-mockup.as-portrait .as-shell.is-shinobi .as-stage', 'left') >= 40 + 120);
  assert.match(shinobi, /\.as-stats \.player-stat strong \{ white-space: normal; \}/);
});

test('the page loads the new files and the news post is published', () => {
  const page = read('.shinobi-arena/index.html');
  // app.js has been cache-busted again since (Juubi - Ten-Tails's whole-team pick).
  for (const file of ['arena-select.js', 'ui-layout.js']) assert.match(page, new RegExp(`${file.replace('.', '\\.')}\\?v=classic-terms-toggle-1`));
  assert.match(read('.shinobi-arena/ui-layout.js'), /'arena-select-shinobi\.css\?v=classic-terms-toggle-1'/);
  const news = read('shinobi-select-skill-bar-news.cjs');
  assert.match(news, /6a211c11000000000000007e/);
  assert.doesNotMatch(news.match(/const title = '([^']+)'/)[1], /joins|rework|becomes/i);
  assert.match(read('server.js'), /require\('\.\/shinobi-select-skill-bar-news\.cjs'\)\(newsPostsCollection, appStateCollection, ObjectId\)/);
});

test('the news post is written once', async () => {
  const publish = require('../shinobi-select-skill-bar-news.cjs');
  const saved = [];
  const state = new Set();
  const news = { updateOne: async (filter, update) => saved.push(update.$set) };
  const appState = { findOne: async ({ key }) => (state.has(key) ? { key } : null), updateOne: async ({ key }) => state.add(key) };
  const ObjectId = function (id) { this.id = id; };
  await publish(news, appState, ObjectId);
  await publish(news, appState, ObjectId);
  assert.equal(saved.length, 1);
  assert.match(saved[0].title, /skill bar/i);
  assert.ok(saved[0].blocks.every(block => block.type === 'paragraph'));
});
