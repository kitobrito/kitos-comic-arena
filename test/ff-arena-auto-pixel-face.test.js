'use strict';

// kito (Dec 29): "Can you add a way to make it automatically pixel a face picture I upload to a characters page
// assuming I upload a smooth one". The editor makes the pixel copy; the edit keeps both; Smooth art shows the upload.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
const tools = require('../prototypes/final-fantasy-arena/character-edits.js');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const PIXEL = 'editor/art/aaaaaaaaaaaaaaaaaaaaaaaa.png';
const SMOOTH = 'editor/art/bbbbbbbbbbbbbbbbbbbbbbbb.jpg';
const byId = id => roster.find(fighter => fighter.id === id);

test('an uploaded face keeps the picture it was made from, and only with an uploaded face', () => {
  tools.apply(roster, []);
  assert.deepEqual(tools.clean('warrior', { portrait: PIXEL, portraitSmooth: SMOOTH }), { id: 'warrior', portrait: PIXEL, portraitSmooth: SMOOTH });
  // Without an uploaded face there is nothing to be the smooth version of.
  assert.ok(tools.isEmpty(tools.clean('warrior', { portrait: byId('warrior').portrait, portraitSmooth: SMOOTH })));
  // Only the editor's own uploads count.
  assert.deepEqual(tools.clean('warrior', { portrait: PIXEL, portraitSmooth: 'https://example.com/x.jpg' }), { id: 'warrior', portrait: PIXEL });
});

test('the edit lays both on the character, and taking it off puts the code\'s face back', () => {
  const before = byId('warrior').portrait;
  tools.apply(roster, [{ id: 'warrior', portrait: PIXEL, portraitSmooth: SMOOTH }]);
  assert.equal(byId('warrior').portrait, PIXEL);
  assert.equal(byId('warrior').portraitSmooth, SMOOTH);
  tools.apply(roster, []);
  assert.equal(byId('warrior').portrait, before);
  assert.equal(byId('warrior').portraitSmooth, undefined);
});

test('the Smooth art setting finds an uploaded face\'s smooth picture through the roster', () => {
  const code = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  assert.match(code, /if \(!m \|\| !SMOOTH\[m\[1\]\]\) return uploadedSmooth\(src\);/);
  assert.match(code, /f\.portraitSmooth && f\.portrait === m\[0\]/);
});

test('the editor makes the pixel copy on upload: 36 cells drawn at 144 pixels, sent with the face it came from', () => {
  const code = fs.readFileSync(path.join(folder, 'characters.js'), 'utf8');
  assert.match(code, /var PIXEL_CELLS = 36, PIXEL_SIZE = 144;/);
  assert.match(code, /pictureField\('Face', fighter\.portrait, base\.portrait, true, \{ current: fighter\.portraitSmooth, base: base\.portraitSmooth \}\)/);
  assert.match(code, /if \(portrait\.smooth\) body\.portraitSmooth = portrait\.smooth;/);
});

test('the held news has the post', () => {
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-auto-pixel-face');
  assert.ok(post);
  assert.match(post.paragraphs.join(' '), /makes its Pixel copy automatically/);
});
