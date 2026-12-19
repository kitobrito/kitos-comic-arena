'use strict';

// December 19: five borders let newer characters win one of their streaks. Same number of streaks and wins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);

const missions = () => Object.fromEntries(globalThis.ShinobiMissions.missions.map(mission => [mission.id, mission]));
const options = {
  '/mission/orochimarus-snakes-border': [['orochimaru'], ['orochimaru-(s)', 'white-snake-orochimaru-(s)', 'eight-headed-serpent-(s)']],
  '/mission/toads-border': [['sennin-jiraiya-(s)', 'fukasaku-(s)', 'shima-(s)'], ['sennin-naruto-(s)']],
  '/mission/rasenshuriken-border': [['fuuton-naruto-(s)'], ['shinobi-alliance-naruto-(s)', 'kurama-chakra-mode-ii-naruto']],
  '/mission/truthseeking-orbs-border': [['shinobi-alliance-naruto-(s)'], ['shinobi-war-tobi-(s)', 'ten-tailed-obito-(s)']],
  '/mission/gedo-mazo-border': [['shinobi-war-tobi-(s)', 'gedo-mazo'], ['edo-tensei-nagato-(s)']],
};
// December 19, second change (kito's yes): three more borders.
const moreOptions = {
  '/mission/akatsuki-border': [['uchiha-itachi-(s)'], ['hoshigaki-kisame-(s)', 'hidan-(s)'],
    ['deidara-(s)', 'sasori-of-the-red-sand-(s)', 'true-form-sasori']],
  '/mission/gaara-border': [['gaara-of-the-desert', 'shukaku'], ['shinobi-alliance-gaara-(s)']],
  '/mission/shinos-bugs-border': [['aburame-shino'], ['shinobi-alliance-shino-(s)', 'edo-tensei-torune-aburame-(s)']],
  '/mission/8th-gate-border': [['shinobi-war-might-guy-(s)', 'might-guy-8th-gate'], ['shinobi-alliance-lee-(s)']],
};

test('five borders list the newer characters in one objective each, with the same streak counts', () => {
  const byId = missions();
  const roster = new Set(globalThis.shinobiRoster.roster.map(fighter => fighter.id));
  for (const [id, slots] of Object.entries({ ...options, ...moreOptions })) {
    const mission = byId[id];
    assert.deepEqual(mission.rules.map(rule => rule.fighters), slots.map(slot => slot.map(slug => `/chars/${slug}`)), id);
    assert.equal(mission.streakFighters.length, slots.length, 'saved progress keeps one count per streak');
    assert.deepEqual(mission.streakFighters, slots.map(slot => `/chars/${slot[0]}`));
    for (const rule of mission.rules) for (const fighter of rule.fighters) assert.ok(roster.has(fighter), fighter);
  }
  assert.equal(byId['/mission/toads-border'].displayObjectives[0],
    'Win 8 battles in a row with Jiraiya (Sage Mode), Fukasaku (S) or Shima (S).');
  assert.equal(byId['/mission/gedo-mazo-border'].displayObjectives[0],
    'Win 9 battles in a row with Obito Uchiha (Shinobi War) or Gedo Mazo.');
  assert.deepEqual(byId['/mission/ohnoki-stone-border'].displayObjectives,
    ['Win 8 battles in a row with Ohnoki (Tsuchikage).', 'Win 8 battles in a row with Ohnoki (Shinobi War).']);
  // Every border still names only real characters, one streak per objective.
  for (const mission of globalThis.ShinobiMissions.missions.filter(entry => entry.borderReward)) {
    assert.equal(mission.rules.length, mission.streakFighters.length, mission.id);
    for (const rule of mission.rules) for (const fighter of rule.fighters) assert.ok(roster.has(fighter), `${mission.id} ${fighter}`);
  }
});

test('a win with any listed character counts, and a loss with any of them ends the streak', () => {
  const { record, count } = globalThis.ShinobiMissions;
  const toads = missions()['/mission/toads-border'];
  const battle = (winner, team) => record({ winner, startingTeams: [team.map(slug => `/chars/${slug}`), []], missionActions: [] });
  battle(0, ['fukasaku-(s)']);
  battle(0, ['shima-(s)', 'sennin-naruto-(s)']);
  battle(0, ['sennin-jiraiya-(s)']);
  assert.deepEqual([count(toads, 0), count(toads, 1)], [3, 1]);
  battle(1, ['shima-(s)']);
  assert.deepEqual([count(toads, 0), count(toads, 1)], [0, 1]);
});

test('the news post lists each border change', async () => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-border-missions-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000083');
  const text = saved[0][1].paragraphs.join(' ');
  for (const objective of Object.keys(options).flatMap(id => missions()[id].displayObjectives)) {
    const part = objective.replace(/^Win /, '').replace(/\.$/, '');
    assert.ok(text.includes(part), part);
  }
  assert.ok(!/ [-–—] /.test(text + saved[0][1].title), 'no dashes');
  assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes("require('./shinobi-border-missions-news.cjs')"));
});

test('the second news post lists the Akatsuki, Gaara’s Sand, Shino’s Bugs and Eighth Gate changes', async () => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-border-missions-2-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000087');
  const text = saved[0][1].paragraphs.join(' ');
  for (const objective of Object.keys(moreOptions).flatMap(id => missions()[id].displayObjectives)) {
    const part = objective.replace(/^Win /, '').replace(/\.$/, '');
    assert.ok(text.includes(part), part);
  }
  assert.ok(!/ [-–—] /.test(text + saved[0][1].title), 'no dashes');
  assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes("require('./shinobi-border-missions-2-news.cjs')"));
});
