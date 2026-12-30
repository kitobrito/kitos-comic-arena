// Computer battle layout (kito, Dec 29: "Pc version broke"): a counter label under a face (Combo, Luck, Wrath, an affinity)
// sits in the card's first column, so the face has to be placed there too or it gets pushed into the second column.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');

test('the modern layout keeps every face in the first column beside its counter label', () => {
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  assert.match(css, /\.pb \.pb-card \.character-face \{ grid-column: 1; grid-row: 1 \/ 4;/);
  assert.match(css, /\.pb \.pb-card \.ff-badge \{ grid-row: 1 \/ 4;/);
  // Later updates (the White Wizard, Dec 30) raised the version again.
  assert.ok(Number(/ff-arena\.css\?v=(\d+)/.exec(fs.readFileSync(path.join(folder, 'index.html'), 'utf8'))?.[1]) >= 66);
});

test('the fix has its news post', () => {
  const news = require('../prototypes/final-fantasy-arena/news.js');
  const post = news.find(entry => entry.key === 'ff-arena-portrait-counter-fix');
  assert.ok(post);
  // Newer than the posts before it (the White Wizard's, Dec 30, came after it).
  assert.ok(news.indexOf(post) < news.findIndex(entry => entry.key === 'ff-arena-win-rates'), 'above the posts before it');
  assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
  assert.match(post.paragraphs.join(' '), /third character/);
});
