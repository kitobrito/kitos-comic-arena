'use strict';

// No broken characters (the "?" box left where text was damaged when saved) in anything the game shows about a character.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const roster = globalThis.shinobiRoster.roster;
// The replacement character, and control characters other than tabs and line breaks.
const broken = /[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

function terms(mode) {
  const store = new Map([['shinobi-terms', mode]]);
  globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
  delete require.cache[require.resolve('../scripts/shinobi-terms.js')];
  return require('../scripts/shinobi-terms.js');
}
test.after(() => { delete globalThis.localStorage; });

test('no character name, bio, skill name, text or class has a broken character, in new or Classic terms', () => {
  const found = [];
  for (const mode of ['new', 'classic']) {
    const api = terms(mode);
    for (const fighter of roster) {
      for (const [what, value] of [['name', fighter.name], ['bio', fighter.bio]]) if (broken.test(value || '')) found.push(`${fighter.id} ${what}`);
      for (const skill of fighter.skills || []) {
        const shown = api.skill(skill, fighter);
        for (const [what, value] of [['name', skill.name], ['text', shown.description], ['classes', shown.classes]]) {
          if (broken.test(value || '')) found.push(`${mode}: ${fighter.id} / ${skill.name} ${what}`);
        }
      }
    }
  }
  assert.deepEqual(found, []);
});

test('the fixed texts read as they should', () => {
  const skill = (id, name) => roster.find(f => f.id === id).skills.find(s => s.name === name).description;
  assert.match(skill('/chars/hyuuga-hinata', 'Eight Trigrams 64 Palms Protection'), /for 2 turns\./);
  assert.match(skill('/chars/aburame-shino', 'Chakra Leach'), /20 health and 1 taijutsu or genjutsu chakra/);
  const bio = id => roster.find(f => f.id === id).bio;
  assert.match(bio('/chars/white-zetsu-(s)'), /Hashirama's cells: harmless in appearance/);
  assert.match(bio('/chars/edo-tensei-yota-(s)'), /naïve/);
  assert.match(bio('/chars/edo-tensei-yagura-(s)'), /an opponent's own strength/);
});

test('effect notes, missions, the Glossary and news posts have no broken characters either', () => {
  require('../.shinobi-arena/effect-tips.js');
  const found = [];
  const walk = (value, where) => {
    if (typeof value === 'string') { if (broken.test(value)) found.push(where); }
    else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) walk(inner, `${where}/${key}`);
  };
  walk(globalThis.shinobiEffectTips, 'tips');
  for (const file of ['.shinobi-arena/glossary.js', '.shinobi-arena/mission-data.js', 'scripts/shinobi-terms.js', 'scripts/shinobi-site.js',
    ...fs.readdirSync(root).filter(name => /^shinobi-.*-news\.cjs$/.test(name))]) {
    if (broken.test(read(file))) found.push(file);
  }
  assert.deepEqual(found, []);
});

test('one news post lists the fixes and shows the two skills that changed', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  await require('../shinobi-clean-text-news.cjs')(news, { findOne: async () => null, updateOne: async () => {} }, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000007d');
  const text = saved[0].paragraphs.join(' ');
  for (const part of ['Eight Trigrams 64 Palms Protection', 'Chakra Leach', 'Zetsu (White)', 'Yota (Reanimated)', 'Yagura Karatachi (Reanimated)', 'nothing about how any skill works has changed'])
    assert.ok(text.includes(part), part);
  assert.deepEqual(saved[0].blocks.filter(b => b.type === 'character').map(b => [b.id, b.allSkills]), [['/chars/hyuuga-hinata', true], ['/chars/aburame-shino', true]]);
  assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
  assert.ok(!/\b(joins?|rework|becomes?)\b/i.test(saved[0].title), 'not listed as a release or rework');
  assert.ok(read('server.js').includes("require('./shinobi-clean-text-news.cjs')"));
  assert.deepEqual(fs.readdirSync(root).filter(f => f.endsWith('.cjs') && f !== 'shinobi-clean-text-news.cjs' && read(f).includes('6a211c11000000000000007d')), []);
});
