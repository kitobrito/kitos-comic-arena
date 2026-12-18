'use strict';

// With nothing picked, the battle's info box shows the opponent: avatar, name, rank and level, clan, ladder,
// ranked record and team, and the news post says so.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the empty info box is filled with the opponent summary', () => {
  const match = read('.shinobi-arena/match.js');
  assert.ok(!match.includes("'Click a character or a skill to read about it here.'"), 'the empty message is gone');
  assert.match(match, /panel\.replaceChildren\(\.\.\.opponentSummary\(\), skillError\)/);
  const summary = match.slice(match.indexOf('function opponentSummary()'), match.indexOf('function renderSkillPanel()'));
  for (const part of ["stat('CLAN'", "stat('LADDER'", "stat('RECORD'", 'LEVEL ${info.level}', 'playerName(other)',
    'playerAvatarFor(other)', 'game.teams[other]', 'inspect(unit)', "'YOUR OPPONENT'"]) assert.ok(summary.includes(part), part);
  assert.match(summary, /if \(!info\.bot\)/, 'a computer opponent has no ladder place or record');
  assert.match(match, /banners\[1\]\.avatar\.addEventListener\('click', \(\) => \{[\s\S]*?inspected = null;/);
});

test('the classic battle styles the summary for wide and phone screens', () => {
  const css = read('.shinobi-arena/classic-battle.css');
  for (const rule of ['#move-panel .opponent-summary-team', '#move-panel .opponent-summary-face', '#move-panel.opponent-summary .opponent-summary-tag',
    'html.sh-classic-battle.battle-portrait #move-panel .opponent-summary-team']) assert.ok(css.includes(rule), rule);
  assert.match(read('.shinobi-arena/ui-layout.js'), /classic-battle\.css\?v=kurama-2/);
  assert.match(read('.shinobi-arena/index.html'), /match\.js\?v=kurama-9/);
});

test('the news post explains the change', async () => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-opponent-info-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000077');
  const text = saved[0][1].paragraphs.join(' ');
  for (const part of ['username', 'clan', 'ladder', 'wins and losses', 'team', 'avatar in the top bar']) assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + saved[0][1].title), 'no dashes');
  assert.ok(read('server.js').includes("require('./shinobi-opponent-info-news.cjs')"));
});
