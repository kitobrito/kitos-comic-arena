'use strict';

// Partner banner: Soul-Arena Remake sits in a Partners box at the bottom of the left sidebar on every
// Shinobi page, opens https://soul-arena.online/ in a new tab, and has its own news post.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the left sidebar gets a clickable Soul-Arena banner that opens in a new tab', () => {
  const site = read('scripts/shinobi-site.js');
  assert.match(site, /name: 'Soul-Arena Remake', href: 'https:\/\/soul-arena\.online\/', src: '\/assets\/images\/ShinobiArena\/partners\/soul-arena-sidebar\.webp', width: 480, height: 160/);
  // Anime Arena uses the same banner and link as the Comic and Pokémon home page.
  assert.match(site, /name: 'Anime Arena', href: 'https:\/\/anime-arena\.itch\.io\/game', src: '\/assets\/images\/animearenalogo\.png', width: 531, height: 225/);
  const home = read('index.html');
  assert.match(home, /href="https:\/\/anime-arena\.itch\.io\/game"[\s\S]{0,200}src="assets\/images\/animearenalogo\.png"/);
  assert.match(site, /var sidebar = doc\.querySelector\('aside\.sidebar'\);/);
  assert.match(site, /banner\.target = '_blank';\s*banner\.rel = 'noopener';/);
  assert.match(site, /accountPanel\(sidebar\);\s*partnersPanel\(\);/);
  for (const file of ['soul-arena-sidebar.webp', 'soul-arena.webp']) {
    assert.ok(fs.statSync(path.join(root, 'assets/images/ShinobiArena/partners', file)).size > 1000, file);
  }
  const css = read('styles/shinobi-site.css');
  assert.match(css, /\.shinobi-partners \.shinobi-partner-banner \{ display: block; width: 100%; height: auto; \}/);
  // Every Shinobi page has a left sidebar for the box to go in.
  for (const file of fs.readdirSync(root).filter(f => /^shinobi-.*\.html$/.test(f))) {
    assert.match(read(file), /<aside class="sidebar/, file);
  }
});

test('news pictures may link to the partner site, and nowhere else outside the arena', () => {
  const server = read('server.js');
  assert.match(server, /const NEWS_PARTNER_HREFS = new Set\(\['https:\/\/soul-arena\.online\/', 'https:\/\/anime-arena\.itch\.io\/game'\]\);/);
  assert.match(server, /block\.href = NEWS_LINK_HREF_RE\.test\(href\) \|\| \(type === 'image' && NEWS_PARTNER_HREFS\.has\(href\)\) \? href : '';/);
  const site = read('scripts/shinobi-site.js');
  assert.match(site, /if \(partner\) \{ pictureLink\.target = '_blank'; pictureLink\.rel = 'noopener';/);
});

test('the partner news post is published once, with the banner linking to the site', async () => {
  const server = read('server.js');
  assert.match(server, /require\('\.\/shinobi-gedo-mazo-news\.cjs'\)[^\n]*\n\s*await require\('\.\/shinobi-soul-arena-partner-news\.cjs'\)/);
  const publish = require('../shinobi-soul-arena-partner-news.cjs');
  const posts = [];
  const state = new Set();
  const news = { updateOne: async (filter, update) => posts.push({ filter, update }) };
  const appState = {
    findOne: async ({ key }) => (state.has(key) ? { key } : null),
    updateOne: async ({ key }) => state.add(key),
  };
  function ObjectId(id) { this.id = id; }
  await publish(news, appState, ObjectId);
  await publish(news, appState, ObjectId);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].filter._id.id, '6a211c110000000000000082');
  const { title, blocks } = posts[0].update.$set;
  assert.equal(title, 'New partner: Soul-Arena Remake');
  assert.equal(posts[0].update.$setOnInsert.arena, 'shinobi');
  const image = blocks.find(block => block.type === 'image');
  assert.deepEqual(image, { type: 'image', src: '/assets/images/ShinobiArena/partners/soul-arena.webp', alt: 'Soul-Arena Remake', href: 'https://soul-arena.online/' });
});

test('the Anime Arena news post is published once, after the Soul-Arena one, with the banner linking to the game', async () => {
  const server = read('server.js');
  assert.match(server, /require\('\.\/shinobi-soul-arena-partner-news\.cjs'\)[^\n]*\n\s*await require\('\.\/shinobi-anime-arena-partner-news\.cjs'\)/);
  const publish = require('../shinobi-anime-arena-partner-news.cjs');
  const posts = [];
  const state = new Set();
  const news = { updateOne: async (filter, update) => posts.push({ filter, update }) };
  const appState = {
    findOne: async ({ key }) => (state.has(key) ? { key } : null),
    updateOne: async ({ key }) => state.add(key),
  };
  function ObjectId(id) { this.id = id; }
  await publish(news, appState, ObjectId);
  await publish(news, appState, ObjectId);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].filter._id.id, '6a211c110000000000000083');
  assert.equal(posts[0].update.$set.title, 'New partner: Anime Arena');
  const image = posts[0].update.$set.blocks.find(block => block.type === 'image');
  assert.deepEqual(image, { type: 'image', src: '/assets/images/animearenalogo.png', alt: 'Anime Arena', href: 'https://anime-arena.itch.io/game' });
});
