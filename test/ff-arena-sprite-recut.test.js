'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const folder = path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena');
const { roster } = require('../prototypes/final-fantasy-arena/roster.js');

// Reads a PNG's size and, for 8-bit RGBA files, every alpha value.
function readPng(file, visitRow) {
  const buffer = fs.readFileSync(file);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const depth = buffer[24];
  const colorType = buffer[25];
  let offset = 8;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') idat.push(buffer.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
  }
  if (depth !== 8 || colorType !== 6) return { width, height, alphas: null };
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const alphas = new Set();
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? line[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      if (filter === 1) line[x] = (line[x] + a) & 255;
      else if (filter === 2) line[x] = (line[x] + b) & 255;
      else if (filter === 3) line[x] = (line[x] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
        line[x] = (line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    for (let x = 3; x < stride; x += 4) alphas.add(line[x]);
    visitRow?.(y, line);
    prev = line;
  }
  return { width, height, alphas };
}

test('every Thief sheet is cut at his wider frame, so his whole cape fits and he stands in the same spot', () => {
  const sprite = roster.find(fighter => fighter.id === 'thief').sprite;
  assert.equal(sprite.w, 230);
  assert.equal(sprite.ax, 110); // 40 pixels more room on the left, so the anchor moves 40 to stay put
  for (const [name, count] of Object.entries(sprite.frames)) {
    const { width, height } = readPng(path.join(folder, `${sprite.base}${name}.png`));
    assert.deepEqual({ width, height }, { width: sprite.w * count, height: sprite.h }, name);
  }
});

test('Tiamat and the Thief battle frames are pixel art with hard edges (no see-through pixels)', () => {
  for (const id of ['tiamat', 'thief']) {
    const sprite = roster.find(fighter => fighter.id === id).sprite;
    // Tiamat’s two force-field sheets deliberately composite a translucent shield over the sprite.
    const body = Object.keys(sprite.frames).filter(name => !sprite.overlays?.[name] && !name.startsWith('drink-') &&
      !(id === 'tiamat' && ['idle2', 'carapace'].includes(name)));
    for (const name of body) {
      const { width, alphas } = readPng(path.join(folder, sprite.sheets?.[name] || `${sprite.base}${name}.png`));
      assert.equal(width, sprite.w * sprite.frames[name], `${id} ${name}`);
      assert.ok(alphas, `${id} ${name} is RGBA`);
      assert.deepEqual([...alphas].filter(value => value !== 0 && value !== 255), [], `${id} ${name}`);
    }
  }
});

test('Warmech’s far leg stays connected in the last idle frame', () => {
  const { base, w, frames } = roster.find(fighter => fighter.id === 'warmech').sprite;
  const start = (frames.idle - 1) * w;
  const { alphas } = readPng(path.join(folder, `${base}idle.png`), (y, row) => {
    if (y >= 158 && y <= 186) assert.equal(row[(start + 219) * 4 + 3], 255, `shin at row ${y}`);
    if (y >= 166 && y <= 177) assert.equal(row[(start + 244) * 4 + 3], 0, `outside the shin at row ${y}`);
  });
  assert.ok(alphas);
});

test('battle sprite sheets load with a version, so browsers fetch the recut pictures', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /const SPRITE_VERSION = '[^']+';/);
  assert.match(app, /function spriteSrc\(spec, name\) \{\n\s+return `\$\{spec\.sheets\?\.\[name\] \|\| `\$\{spec\.base\}\$\{name\}\.png`\}\?v=\$\{spec\.assetVersion \|\| SPRITE_VERSION\}`;/);
  assert.doesNotMatch(app, /src: `\$\{actor\.spec\.base\}/);
});

test('the news says the sprites were recut', () => {
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-sprite-recut');
  assert.ok(post);
  assert.ok(fs.existsSync(path.join(folder, post.sections[0].image.src)));
  assert.match(post.paragraphs.join(' '), /Tiamat/);
  assert.match(post.paragraphs.join(' '), /cape/);
});
