'use strict';

// Fantasy Arena UI sounds (kito, Dec 26): FFI sounds for taps, windows, the team, battle start
// and end, under the same mute button and volume bar as the music.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const folder = path.join(root, 'prototypes/final-fantasy-arena');
const access = require('../prototypes/final-fantasy-arena/access.cjs');
const read = name => fs.readFileSync(path.join(folder, name), 'utf8');

// The sound list in sfx.js: name -> [file, loudness, rank].
function soundList() {
  const source = read('sfx.js');
  const block = source.slice(source.indexOf('const SOUNDS = {'), source.indexOf('};', source.indexOf('const SOUNDS = {')));
  return Object.fromEntries([...block.matchAll(/^\s+(\w+):\s+\['([\w-]+)',\s+([\d.]+),\s+(\d)\]/gm)].map(m => [m[1], { file: m[2], loudness: Number(m[3]), rank: Number(m[4]) }]));
}

test('every UI sound is a small file in audio/sfx', () => {
  const sounds = soundList();
  assert.equal(Object.keys(sounds).length, 15);
  let total = 0;
  for (const [name, { file, loudness }] of Object.entries(sounds)) {
    const size = fs.statSync(path.join(folder, 'audio/sfx', `${file}.mp3`)).size;
    assert.ok(size > 1000 && size < 60_000, `${name} is ${size} bytes`);
    assert.ok(loudness > 0 && loudness <= 1, name);
    total += size;
  }
  assert.ok(total < 200_000, `all sounds together are ${total} bytes`);
  // No stray files nobody plays.
  const used = new Set(Object.values(sounds).map(sound => `${sound.file}.mp3`));
  for (const name of fs.readdirSync(path.join(folder, 'audio/sfx'))) if (name !== 'skills') assert.ok(used.has(name), name);
});

test('the private arena serves the sounds', async () => {
  const handler = access({ resolveUser: async () => ({ role: 'admin' }), repositoryRoot: root });
  const res = { statusCode: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(body) { this.body = body; } };
  await handler({ url: '/audio/sfx/cursor.mp3?v=1', originalUrl: '/fantasy-arena/audio/sfx/cursor.mp3?v=1', method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['content-type'], 'audio/mpeg');
  assert.equal(res.body.length, fs.statSync(path.join(folder, 'audio/sfx/cursor.mp3')).size);
});

test('sfx.js loads after music.js and before app.js, with its own mute and volume (kito: "Split them")', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('music.js?v=') < html.indexOf('sfx.js?v=') && html.indexOf('sfx.js?v=') < html.indexOf('app.js?v='));
  const sfx = read('sfx.js');
  assert.match(sfx, /const KEY = 'ff-arena-sfx-v1';/);
  assert.match(sfx, /document\.querySelectorAll\('\[data-ff-sfx\]'\)\.forEach\(wire\)/);
  assert.match(sfx, /if \(!sound \|\| silent\(\)\) return;/);
  assert.match(sfx, /settings\.volume \/ 100/);
  assert.doesNotMatch(sfx, /FFArenaMusic\?\.settings/);
  assert.match(read('music.js'), /'Mute music'/);
  assert.match(html, /aria-label="Mute music"/);
  assert.match(html, /aria-label="Mute sounds"/);
});

test('app.js asks only for sounds that exist, at the moments only it knows about', () => {
  const sounds = soundList();
  const app = read('app.js');
  const asked = [...app.matchAll(/sfx\('(\w+)'/g)].map(m => m[1]);
  for (const name of asked) assert.ok(sounds[name], name);
  for (const name of ['addToTeam', 'removeFromTeam', 'deny', 'battleStart', 'yourTurn', 'confirm', 'cancel', 'exchange', 'surrender', 'missionComplete']) {
    assert.ok(asked.includes(name), name);
  }
  assert.match(app, /sfx\(won \? 'victory' : 'defeat'\)/);
  // The specific sounds outrank a plain tap, so a press makes one sound.
  assert.ok(sounds.deny.rank > sounds.confirm.rank && sounds.confirm.rank > sounds.cursor.rank);
  assert.ok(sounds.battleStart.rank > sounds.confirm.rank);
});

test('the held news post has a Sounds section', () => {
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Sounds');
  assert.ok(section && /FFI sounds/.test(section.text));
  assert.ok(fs.existsSync(path.join(folder, section.image.src)));
});

// Skill sounds (kito, Dec 26): every skill plays a sound from the pack as it's used.
function skillTable(name) {
  const source = read('sfx.js');
  const start = source.indexOf(`const ${name} = {`);
  const block = source.slice(start, source.indexOf('};', start));
  return Object.fromEntries([...block.matchAll(/^\s+'?([\w-]+)'?:\s+'([\w-]+)',/gm)].map(m => [m[1], m[2]]));
}

test('every skill in the roster has its own sound, and every sound file is there and small', () => {
  const skills = skillTable('SKILL_SOUNDS');
  const classes = skillTable('CLASS_SOUNDS');
  const { roster } = require('../prototypes/final-fantasy-arena/roster.js');
  const candidates = [require('../prototypes/final-fantasy-arena/viking.cjs'), require('../prototypes/final-fantasy-arena/ranger.cjs'), require('../prototypes/final-fantasy-arena/sora.cjs').sora];
  const all = [...roster, ...candidates].flatMap(fighter => [...fighter.skills, ...fighter.skills.flatMap(skill => [...Object.values(skill.jack || {}), ...(skill.swap ? [skill.swap] : []),
    ...(skill.tools || [])])]);
  for (const skill of all) assert.ok(skills[skill.id] || skill.cinematic, `${skill.id} has a sound or a cinematic soundtrack`);
  const passives = roster.map(fighter => fighter.passive).filter(Boolean);
  for (const id of Object.keys(skills)) assert.ok([...all, ...passives].some(skill => skill.id === id), `${id} is a real skill`);
  for (const name of ['Physical', 'Magical', 'Affliction', 'Mental', 'Tactical']) assert.ok(classes[name], name);
  const files = new Set([...Object.values(skills), ...Object.values(classes)]);
  for (const file of files) {
    const size = fs.statSync(path.join(folder, 'audio/sfx/skills', `${file}.mp3`)).size;
    assert.ok(size > 1000 && size < 80_000, `${file} is ${size} bytes`);
  }
  for (const name of fs.readdirSync(path.join(folder, 'audio/sfx/skills'))) assert.ok(files.has(name.replace(/\.mp3$/, '')), `${name} is used`);
});

test('a skill plays its sound as it is used, and the battle loads its skills\' sounds when it starts', () => {
  const app = read('app.js');
  assert.match(app, /\$\('#announce'\)\.textContent = `\$\{actor\.fighter\.name\} uses \$\{skill\.name\}\.`;\n\s+fx\(\(\) => window\.FFArenaSfx\?\.skill\(skill\)\);/);
  assert.match(app, /window\.FFArenaSfx\?\.loadSkills\(battle\.game\.teams\.flat\(\)\.flatMap\(member => allSkills\(member\.fighter\)\)\)/);
  assert.match(read('sfx.js'), /if \(!skill \|\| silent\(\)\) return;/);
});

test('the held news post has a Skill sounds section', () => {
  const post = require('../prototypes/final-fantasy-arena/news.js').find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Skill sounds');
  assert.ok(section && /Every skill now plays its own FFI sound/.test(section.text));
  assert.ok(fs.existsSync(path.join(folder, section.image.src)));
});
