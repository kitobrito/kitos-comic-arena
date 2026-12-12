'use strict';

// The character editor's Role box takes any typed role, and the news says so.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const arena = path.join(root, '.shinobi-arena');
globalThis.shinobiMissions = globalThis.shinobiMissions ?? [];
require(path.join(arena, 'roster-data.js'));
require(path.join(arena, 'character-edits.js'));
require(path.join(arena, 'roles.js'));

test('a typed role that is not one of the usual names is the role shown everywhere', (t) => {
  const tools = globalThis.ShinobiCharacterEdits;
  const roles = globalThis.ShinobiRoles;
  t.after(() => tools.apply([]));
  const kiba = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/inuzuka-kiba');
  const code = roles.codeRole(kiba);
  tools.apply([{ id: kiba.id, role: 'Beast Tamer', from: { role: code } }]);
  assert.equal(roles.role(kiba), 'Beast Tamer');
  tools.apply([{ id: kiba.id, role: '   ', from: { role: code } }]);
  assert.equal(roles.role(kiba), code);
});

test('the editor page uses a text box with the usual roles as suggestions, and the filter lists typed roles', () => {
  const site = fs.readFileSync(path.join(root, 'scripts', 'shinobi-site.js'), 'utf8');
  assert.ok(site.includes("roleList.id = 'shinobi-edit-role-options'"));
  assert.ok(site.includes("role.setAttribute('list', roleList.id)"));
  assert.ok(site.includes('role: role.value.trim() || undefined'));
  assert.ok(site.includes("Roles typed in the character editor that aren't one of the usual names get their own filter entry."));
  const editor = fs.readFileSync(path.join(root, 'shinobi-editor.cjs'), 'utf8');
  assert.ok(!editor.includes('roles?.names.includes(body.role)'), 'the server no longer limits roles to the usual names');
});

test('the free text roles news post is published at startup with its own id', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-free-text-roles-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000052');
  const text = saved[0].paragraphs.join(' ');
  assert.match(saved[0].title, /any role/);
  assert.ok(text.includes('any role you type'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-free-text-roles-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-free-text-roles-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000052'));
  assert.deepEqual(others, []);
});
