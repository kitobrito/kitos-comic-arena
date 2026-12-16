'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const match = fs.readFileSync(path.join(root, '.shinobi-arena/match.js'), 'utf8');

// Builds the queue box's click handler from match.js itself, with the board's calls stubbed out.
function queueBoxClicks() {
  const counter = match.match(/  let lastQueueBoxClick = null;\n  function queueBoxTappedTwice[\s\S]*?\n  }\n/)[0];
  const handler = match.match(/const queueBox = button\('', (event => \{[\s\S]*?\n    \}), 'skillqueue'\);/)[1];
  const calls = [];
  let now = 0;
  const board = {
    performance: { now: () => now },
    queued: [{ slot: 0, skill: 2 }, { slot: 1, skill: 0 }],
    pending: null,
    inspect: (unit, skill) => calls.push(['inspect', unit.slot, skill]),
    unqueue: slot => { calls.push(['unqueue', slot]); board.queued = board.queued.filter(move => move.slot !== slot); },
    cancelTargeting: () => { calls.push(['cancel']); board.pending = null; },
  };
  const make = new Function('board', `with (board) { ${counter}; return unit => ${handler}; }`);
  const forUnit = make(board);
  return {
    calls,
    board,
    // detail: the click count the browser reports (2 on a mouse double click, often 1 for each tap on a phone).
    click: (slot, { after = 0, detail = 1, unit = { slot } } = {}) => { now += after; forUnit(unit)({ detail }); },
  };
}

test('a mouse double click on the queue box takes the queued skill back', () => {
  const box = queueBoxClicks();
  box.click(0);
  box.click(0, { after: 120, detail: 2 });
  assert.deepEqual(box.calls, [['inspect', 0, 2], ['unqueue', 0]]);
  assert.deepEqual(box.board.queued, [{ slot: 1, skill: 0 }]);
});

test('two quick taps count too, even when the browser reports each as a single click', () => {
  const box = queueBoxClicks();
  box.click(1);
  box.click(1, { after: 300 });
  assert.deepEqual(box.calls, [['inspect', 1, 0], ['unqueue', 1]]);
});

test('slow clicks, or clicks on two different boxes, only show the skill', () => {
  const box = queueBoxClicks();
  box.click(0);
  box.click(0, { after: 900 });
  box.click(1, { after: 100 });
  assert.deepEqual(box.calls, [['inspect', 0, 2], ['inspect', 0, 2], ['inspect', 1, 0]]);
  assert.equal(box.board.queued.length, 2);
});

test('a double click on the box while that skill is still being aimed cancels the aiming', () => {
  const box = queueBoxClicks();
  const aiming = { slot: 2 };
  box.board.pending = { unit: aiming };
  box.click(2, { unit: aiming });
  box.click(2, { unit: aiming, after: 150, detail: 2 });
  assert.deepEqual(box.calls, [['cancel']]);
  assert.equal(box.board.queued.length, 2, 'queued skills stay');
});

test('the box says how to take a skill back, and the page loads the new match.js', () => {
  assert.match(match, /queueBox\.title = queuedMove \? 'Double-click to remove this skill from your turn\.'/);
  assert.ok(!/queueBox\.addEventListener\('dblclick'/.test(match), 'one way to remove, so a double click never removes twice');
  const html = fs.readFileSync(path.join(root, '.shinobi-arena/index.html'), 'utf8');
  assert.match(html, /match\.js\?v=kurama-([3-9]|\d\d)/);
});

test('news post explains the change and the server publishes it', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-queue-cancel-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000006c');
  const { title, paragraphs, blocks } = saved[0];
  assert.match(title, /Double-click a queued skill/);
  assert.ok(!/joins|New character:/.test(title));
  assert.deepEqual(blocks.filter(block => block.type === 'character'), []);
  assert.ok(!/ [-–—] /.test(paragraphs.join(' ')), 'no dashes');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-queue-cancel-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-queue-cancel-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c11000000000000006c'));
  assert.deepEqual(others, []);
});
