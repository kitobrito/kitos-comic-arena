// Selected Move box (kito, Dec 30: "Remove the record vs you part", because in the Modern layout it cut off Recent moves):
// no win/loss record for the computer or for players, and on phones Recent moves gets its room before the opponent's lines.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const read = file => fs.readFileSync(path.join(folder, file), 'utf8');

test('the opponent box shows no win/loss record', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /Record vs you/);
  assert.doesNotMatch(app, /'Record'\), el\('b'/);
  assert.doesNotMatch(app, /ff-arena-record-v1/);
  assert.match(app, /'Team health'/);
});

test('on phones, Recent moves comes first while the opponent is shown', () => {
  const css = read('ff-arena.css');
  assert.match(css, /@media \(max-aspect-ratio: 5\/8\) \{[^}]*\.pb-move:has\(\.pb-move-body\.is-opp\) \{ grid-template-rows: auto minmax\(calc\(7 \* var\(--u\)\), 1fr\) minmax\(0, max-content\); \}/);
  assert.ok(Number(/ff-arena\.css\?v=(\d+)/.exec(read('index.html'))?.[1]) >= 68);
  assert.ok(Number(/app\.js\?v=(\d+)/.exec(read('index.html'))?.[1]) >= 83);
});

test('the change has its news post', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-recent-moves-room');
  assert.ok(post);
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
  assert.match(post.paragraphs.join(' '), /Record vs you/);
  assert.match(post.paragraphs.join(' '), /Recent moves/);
});
