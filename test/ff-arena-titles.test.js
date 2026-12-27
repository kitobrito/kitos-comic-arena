'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena');
const read = name => fs.readFileSync(path.join(dir, name), 'utf8');

test('the heroes are titled Job and Vampire Lord and Lich are titled Boss (kito, Dec 27)', () => {
  const { roster } = require(path.join(dir, 'roster.js'));
  const titles = Object.fromEntries(roster.map(fighter => [fighter.id, fighter.job]));
  for (const id of ['warrior', 'monk', 'black-mage', 'thief', 'red-mage', 'white-mage']) assert.equal(titles[id], 'Job', id);
  assert.equal(titles['vampire-lord'], 'Boss');
  assert.equal(titles.lich, 'Boss');
  // Their missions still work the same way: the Vampire Lord's asks for job characters, Lich's for the Vampire Lord.
  const byId = Object.fromEntries(roster.map(fighter => [fighter.id, fighter]));
  assert.equal(byId['vampire-lord'].mission.group, 'job');
  assert.deepEqual(byId.lich.mission.characters, ['vampire-lord']);
});

test('the title shows under the name on character select, in battle, in news and on Characters & Skills', () => {
  const app = read('app.js');
  assert.ok(app.includes("el('h3', { class: 'ff-detail-name' }, fighter.name),\n        el('p', { class: 'ff-detail-title' }, titleOf(fighter)),"));
  assert.ok(!app.includes('`Job: ${fighter.name}`'));
  assert.ok(app.includes("el('p', { class: 'ff-info-title' }, titleOf(fighterUnit.fighter))"));
  assert.ok(app.includes("el('span', { class: 'ff-news-title' }, titleOf(fighter))"));
  assert.ok(read('home.js').includes("el('span', 'ff-home-kit-title', fighter.job || 'Job')"));
  assert.ok(read('characters.js').includes("el('span', 'ff-chars-title', fighter.job || 'Job')"));
});

test('missions and the character maker call the villain group Boss', () => {
  const catalog = require(path.join(dir, 'maker-catalog.js'));
  const groups = catalog.GROUPS || catalog.groups;
  if (groups) assert.equal(groups.find(group => group.id === 'villain').name, 'Boss');
  assert.ok(read('maker-catalog.js').includes("'a boss'"));
  assert.ok(read('maker.js').includes("field('Title', job, 'Shown under the name, like \"Job\" or \"Boss\".')"));
});

test('the held news post has a section on the titles', () => {
  const news = require(path.join(dir, 'news.js'));
  const post = news.find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Titles: Job and Boss');
  assert.ok(section);
  assert.ok(fs.existsSync(path.join(dir, section.image.src)));
  assert.match(section.text, /Vampire Lord and Lich are Boss/);
});
