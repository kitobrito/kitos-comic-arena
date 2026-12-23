'use strict';

// The Shinobi menu's Characters and New Releases/Reworks buttons, the page that shows the 46 newest
// released or reworked characters, and the news post about them.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { recent } = require('../scripts/shinobi-releases.js');
process.env.JWT_SECRET = 'shinobi-new-releases-test-secret';
require('../server');

// Every Shinobi news post the server publishes, newest first (the order /api/news returns them in).
async function publishedPosts() {
  const files = [...read('server.js').matchAll(/require\('\.\/(shinobi-[a-z0-9-]+-news\.cjs)'\)\(newsPostsCollection/g)].map(match => match[1]);
  assert.ok(files.length > 50);
  const posts = [];
  for (const file of files) {
    const news = {
      updateOne: async (_query, update) => { if (update.$set?.title) posts.push({ title: update.$set.title, blocks: update.$set.blocks || [] }); },
      findOne: async () => null, find: () => ({ toArray: async () => [] }),
    };
    const appState = { findOne: async () => null, updateOne: async () => {} };
    await require(path.join(root, file))(news, appState, function ObjectId(value) { this.id = value; });
  }
  return posts.reverse();
}

test('the newest releases and reworks come from the news, newest first, with balance tweaks left out', async () => {
  const list = recent(await publishedPosts());
  const kind = Object.fromEntries(list.map(entry => [entry.id, entry.kind]));
  assert.deepEqual(list.slice(0, 15), [
    { id: '/chars/juubi', kind: 'new' },
    { id: '/chars/akatsuki-sasuke', kind: 'new' },
    { id: '/chars/mangekyou-sasuke-(s)', kind: 'rework' },
    { id: '/chars/edo-tensei-kuriarare-(s)', kind: 'rework' },
    { id: '/chars/might-guy-8th-gate', kind: 'new' },
    { id: '/chars/gedo-mazo', kind: 'new' }, { id: '/chars/hidan-(s)', kind: 'rework' },
    { id: '/chars/kurama-chakra-mode-ii-naruto', kind: 'new' }, { id: '/chars/kurama', kind: 'new' }, { id: '/chars/gyuki', kind: 'new' },
    { id: '/chars/chomei', kind: 'new' }, { id: '/chars/saiken', kind: 'new' }, { id: '/chars/kokuo', kind: 'new' },
    { id: '/chars/son-goku', kind: 'new' }, { id: '/chars/isobu', kind: 'new' },
  ]);
  assert.equal(kind['/chars/ten-tails-fission'], undefined, 'the Fissions only come with the Juubi, so only he is listed');
  assert.equal(kind['/chars/true-form-sasori'], 'rework');
  assert.equal(kind['/chars/sasori-of-the-red-sand-(s)'], 'rework');
  assert.equal(kind['/chars/hyuuga-neji'], 'rework');
  assert.equal(kind['/chars/the-reaper-of-death'], 'new');
  assert.equal(kind['/chars/edo-tensei-pakura-(s)'], 'rework', 'a rework post counts as a rework even when the block is marked newDrop');
  assert.equal(kind['/chars/chiyo-(s)'], undefined, 'Ten Puppets Chiyo (S) is left off the page');
  assert.equal(kind['/chars/tobi-(s)'], undefined, 'Serious Tobi (S) is left off the page');
  for (const obito of ['/chars/uchiha-obito-(s)', '/chars/rehabilitated-obito-(s)', '/chars/ten-tailed-obito-(s)']) {
    assert.equal(kind[obito], 'new', `${obito} was a new character, not a rework`);
  }
  assert.equal(kind['/chars/mother-and-father-puppeteer-chiyo-(s)'], 'new');
  assert.equal(kind['/chars/drunken-lee'], 'rework');
  assert.equal(kind['/chars/tenten'], undefined, 'shorter skill text is not a rework');
  assert.equal(list.findIndex(entry => entry.id === '/chars/true-form-sasori') > list.findIndex(entry => entry.id === '/chars/shukaku'), true);
  assert.equal(new Set(list.map(entry => entry.id)).size, list.length, 'each character appears once');
  const roster = globalThis.shinobiRoster.roster;
  const ready = globalThis.ShinobiCombat.ready;
  const shown = list.filter(entry => roster.some(fighter => fighter.id === entry.id) && ready.has(entry.id));
  assert.deepEqual(shown.slice(0, 4).map(entry => entry.id),
    ['/chars/juubi', '/chars/akatsuki-sasuke', '/chars/mangekyou-sasuke-(s)', '/chars/edo-tensei-kuriarare-(s)']);
  assert.equal(shown.at(-11)?.id, '/chars/5th-gate-rock-lee');
  assert.deepEqual(shown.slice(-10, -6), [
    { id: '/chars/rock-lee', kind: 'rework' },
    { id: '/chars/hoshigaki-kisame-(s)', kind: 'rework' },
    { id: '/chars/samehada-fusion-kisame-(s)', kind: 'rework' },
    { id: '/chars/uchiha-itachi', kind: 'rework' },
  ]);
  assert.deepEqual(shown.slice(-6), [
    { id: '/chars/edo-tensei-torune-aburame-(s)', kind: 'new' },
    { id: '/chars/shinobi-alliance-darui-(s)', kind: 'new' },
    { id: '/chars/shinobi-alliance-ohnoki-(s)', kind: 'new' },
    { id: '/chars/shinobi-alliance-a-(s)', kind: 'new' },
    { id: '/chars/edo-tensei-susanoo-madara-(s)', kind: 'new' },
    { id: '/chars/et-mokuton-madara-(s)', kind: 'new' },
  ]);
  assert.equal(kind['/chars/5th-gate-rock-lee'], 'new');
  assert.equal(shown.length, 53, 'every release and rework fits on the page');
});

test('a character keeps its newest entry, and posts that are not releases or reworks are skipped', () => {
  const posts = [
    { title: 'Isobu update: Three Tailed Defense now has a cooldown of 2', blocks: [{ type: 'character', id: '/chars/isobu', allSkills: true }] },
    { title: 'Hatake Kakashi (S) rework', blocks: [{ type: 'character', id: '/chars/hatake-kakashi-(s)' }] },
    { title: 'New character: Someone', blocks: [{ type: 'character', id: '/chars/someone', newDrop: true }] },
    { title: 'Kakashi joins', blocks: [{ type: 'character', id: '/chars/hatake-kakashi-(s)', newDrop: true }] },
  ];
  assert.deepEqual(recent(posts), [
    { id: '/chars/hatake-kakashi-(s)', kind: 'rework' }, { id: '/chars/someone', kind: 'new' },
  ]);
  assert.deepEqual(recent(undefined), []);
});

test('a character marked newDrop is a release even when the title does not say joins', () => {
  assert.deepEqual(recent([
    { title: 'Juubi - Ten-Tails takes the whole team in Shinobi Arena', blocks: [
      { type: 'paragraph', text: 'Juubi - Ten-Tails joins the roster as a special character.' },
      { type: 'character', id: '/chars/juubi', newDrop: true },
      { type: 'character', id: '/chars/ten-tails-fission' },
    ] },
    { title: 'Might Guy (8th Gate) opens the Gate of Death in Shinobi Arena', blocks: [
      { type: 'character', id: '/chars/might-guy-8th-gate', newDrop: true },
    ] },
    { title: 'Isobu update: a balance change', blocks: [{ type: 'character', id: '/chars/isobu' }] },
  ]), [{ id: '/chars/juubi', kind: 'new' }, { id: '/chars/might-guy-8th-gate', kind: 'new' }]);
});

test('the two original Madaras stay at the end even after another announcement', () => {
  const susanoo = '/chars/edo-tensei-susanoo-madara-(s)';
  const woodStyle = '/chars/et-mokuton-madara-(s)';
  assert.deepEqual(recent([
    { title: 'Madara rework', blocks: [{ type: 'character', id: woodStyle }] },
    { title: 'Kurama joins', blocks: [{ type: 'character', id: '/chars/kurama', newDrop: true }] },
    { title: 'Shinobi Arena launch and December 1 update' },
  ]).slice(-2), [{ id: susanoo, kind: 'new' }, { id: woodStyle, kind: 'rework' }]);
});

test('variant names lead with the fighter and keep the existing roster IDs', () => {
  const expected = {
    'shinobi-war-might-guy-(s)': 'Might Guy (Shinobi War)',
    'edo-tensei-pakura-(s)': 'Pakura (Reanimated)',
    'edo-tensei-sharingan-madara-(s)': 'Madara Uchiha (Reanimated Sharingan)',
    'edo-tensei-susanoo-madara-(s)': 'Madara Uchiha (Reanimated Susanoo)',
    'et-mokuton-madara-(s)': 'Madara Uchiha (Reanimated Wood Style)',
    'rehabilitated-obito-(s)': 'Obito Uchiha (Rehabilitated)',
    'shodai-hokage': 'Hashirama Senju (Reanimated)',
    'nidaime-hokage': 'Tobirama Senju (Reanimated)',
    'kyuubi-naruto': 'Naruto Uzumaki (One-Tailed)',
    'yondaime-hokage': 'Minato Namikaze (Hokage)',
  };
  const { roster } = globalThis.shinobiRoster;
  assert.equal(new Set(roster.map(fighter => fighter.name)).size, roster.length);
  for (const [slug, name] of Object.entries(expected)) {
    const fighter = roster.find(entry => entry.id === '/chars/' + slug);
    assert.equal(fighter.name, name);
    assert.ok(fighter.previousName);
  }
  assert.ok(roster.some(fighter => fighter.name === 'Hatake Kakashi (S)'));
  const mission = globalThis.ShinobiMissions.missions.find(entry => entry.id === '/mission/the-nine-tailed-fox');
  assert.deepEqual(mission.rules[0].fighters, [
    '/chars/kyuubi-naruto', '/chars/four-tail-kyuubi-naruto-(s)', '/chars/shinobi-alliance-naruto-(s)',
  ]);
  assert.equal(mission.displayObjectives[0],
    'Win 6 battles in a row with Naruto Uzumaki (One-Tailed), Naruto Uzumaki (Four-Tailed) or Naruto Uzumaki (Shinobi War).');
});

test('the Shinobi menu has Characters and New Releases/Reworks on the homepage and every inner page', () => {
  const home = read('shinobi-home.html');
  const missions = home.indexOf('<span>Ninja Missions</span>');
  const characters = home.indexOf('href="/shinobi-charactersandskills"><span>Characters</span>');
  const releases = home.indexOf('href="/shinobi-newreleases"><span>New Releases/Reworks</span>');
  const discord = home.indexOf('<span>Discord</span>');
  assert.ok(missions > 0 && missions < characters && characters < releases && releases < discord, 'after Ninja Missions, before Discord');
  const shell = read('scripts/reference-site.js');
  assert.match(shell, /if\(shinobi\)\{nav\.appendChild\(link\(routes\.characters,'Characters'/);
  assert.ok(shell.includes("link('/shinobi-newreleases','New Releases/Reworks'"));
  const portal = read('scripts/tri-portal.js');
  assert.ok(portal.includes('reference-site.js?v=shinobi-nav-1'));
  assert.ok(portal.includes('shinobi-site.css?v=anime-arena-partner-1'));
  const css = read('styles/shinobi-site.css');
  assert.ok(css.includes('grid-template-rows: 285px'), 'the masthead is tall enough for eight buttons');
  assert.ok(css.includes('.nav-link.shinobi-nav-releases'));
  // Eight 27px buttons with 7px gaps under a 10px margin fit in the taller row.
  assert.ok(10 + 8 * 27 + 7 * 7 <= 285);
});

test('the New Releases/Reworks page is served and draws the faces', () => {
  const page = read('shinobi-newreleases.html');
  assert.match(page, /data-shinobi-page="newreleases"/);
  assert.ok(page.indexOf('/scripts/shinobi-releases.js') < page.indexOf('/scripts/shinobi-site.js'));
  assert.ok(read('server.js').includes("'/shinobi-newreleases': 'shinobi-newreleases.html'"));
  const site = read('scripts/shinobi-site.js');
  assert.ok(site.includes('newreleases: renderReleases'));
  assert.ok(site.includes("count.textContent = entries.length"));
  assert.ok(!site.includes('.slice(0, limit)'));
  assert.ok(site.includes("link(characterHref(entry.fighter.slug), '', 'shinobi-release-card')"));
});

test('the news post about the new menu buttons is published at startup with its own id', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-new-releases-menu-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000063');
  const text = saved[0].paragraphs.join(' ');
  assert.match(saved[0].title, /New Releases\/Reworks/);
  assert.ok(text.includes('Characters opens the Characters & Skills page'));
  assert.ok(text.includes('20 most recently released and reworked characters'));
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  assert.ok(read('server.js').includes("require('./shinobi-new-releases-menu-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-new-releases-menu-news.cjs')
    .filter(file => read(file).includes('6a211c110000000000000063'));
  assert.deepEqual(others, []);
});
