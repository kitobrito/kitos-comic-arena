'use strict';

// Battle face pictures (December 20): Killer Bee (Shinobi War) during Hachibi Chakra Cloak and Madara Uchiha
// (Reanimated Susanoo) during Passive: Perfect Susanoo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const root = path.join(__dirname, '..');
const fighter = id => globalThis.shinobiRoster.roster.find(entry => entry.id === id);
const bee = '/chars/shinobi-alliance-bee-(s)';
const madara = '/chars/edo-tensei-susanoo-madara-(s)';

function battle(first) {
  const game = engine.create([[first, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return game;
}
const round = game => { engine.end(game); engine.end(game); };

test('both characters have their battle face picture', () => {
  const pictures = globalThis.shinobiRoster.art;
  for (const [id, kind, file] of [[bee, 'hachibi-cloak', 'war-bee-hachibi-cloak.jpg'],
    [madara, 'perfect-susanoo', 'susanoo-madara-perfect-susanoo.jpg']]) {
    const ref = fighter(id).images.find(image => image.kind === kind);
    assert.ok(ref, `${id} has a ${kind} picture`);
    assert.equal(pictures[ref.asset], 'art/battle-faces/' + file);
    assert.ok(fs.existsSync(path.join(root, '.shinobi-arena/art/battle-faces', file)), file);
  }
  const match = fs.readFileSync(path.join(root, '.shinobi-arena/match.js'), 'utf8');
  assert.match(match, /beeCloak\?\.points > 0\) return 'hachibi-cloak'/);
  assert.match(match, /'perfectSusanoo'\)\) \{\s*return 'perfect-susanoo'/);
  const html = fs.readFileSync(path.join(root, '.shinobi-arena/index.html'), 'utf8');
  assert.ok(html.indexOf('battle-faces-content.js') > html.indexOf('madara-content.js'));
});

test('Killer Bee (Shinobi War): the cloak face lasts while the cloak has defense left', () => {
  const game = battle(bee);
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  assert.equal(engine.skillFor(game, unit, 2).name, 'Hachibi Chakra Cloak');
  assert.ok(engine.cast(game, unit, 2, unit, { prepaid: true }));
  assert.ok(unit.beeCloak.points > 0);
  engine.end(game);
  assert.ok(engine.cast(game, sasuke, 0, unit, { prepaid: true }), 'Sasuke attacks Bee');
  while (unit.beeCloak.points > 0 && game.turn < 40) {
    engine.end(game); engine.end(game);
    engine.cast(game, sasuke, 0, unit, { prepaid: true });
  }
  assert.equal(unit.beeCloak.points, 0, 'the cloak breaks');
});

test('Madara (Reanimated Susanoo): the Perfect Susanoo face lasts while his passive is active', () => {
  const game = battle(madara);
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  for (let turn = 0; turn < 12 && !engine.effect(game, unit, 'perfectSusanoo'); turn++) {
    const index = [3, 0, 1, 2].find(skill => engine.options(game, unit, skill).length);
    if (index !== undefined) engine.cast(game, unit, index, index === 3 ? unit : sasuke, { prepaid: true });
    round(game);
  }
  assert.ok(engine.effect(game, unit, 'perfectSusanoo'), 'Perfect Susanoo turns on');
  assert.equal(engine.skillFor(game, unit, 0).name, 'Mountain Cutter');
  for (let turn = 0; turn < 6; turn++) round(game);
  assert.ok(!engine.effect(game, unit, 'perfectSusanoo'), 'and ends after his next 3 turns');
});

test('Hachibi Cloak Version 1 reduces normal and piercing damage and ignores stuns for three turns', () => {
  const game = engine.create([
    [bee, '/chars/uzumaki-naruto', '/chars/aburame-shino'],
    ['/chars/killer-bee-(s)', '/chars/haruno-sakura', '/chars/uchiha-sasuke'],
  ], () => 0);
  const [unit] = game.teams[0];
  const [killerBee, sakura] = game.teams[1];
  const skill = engine.skillFor(game, unit, 3);
  assert.equal(skill.name, 'Hachibi Cloak Version 1');
  assert.equal(skill.cooldown, '4');
  assert.deepEqual(engine.skillCosts(game, unit, 3), ['random']);
  assert.ok(engine.cast(game, unit, 3, unit, { prepaid: true }));
  assert.equal(engine.effect(game, unit, 'invulnerable'), undefined);
  assert.ok(engine.statuses(game, unit).some(status => status.name === skill.name && status.until === 5));
  engine.end(game);
  assert.ok(engine.cast(game, killerBee, 1, unit, { prepaid: true }));
  assert.equal(unit.hp, 95);
  assert.ok(engine.cast(game, sakura, 0, unit, { prepaid: true }));
  assert.equal(unit.hp, 90);
  assert.equal(engine.effect(game, unit, 'stun'), undefined);
  engine.end(game);
  unit.effects.harmStun = { until: 9, value: true };
  assert.ok(engine.options(game, unit, 0, { ignoreCost: true }).length, 'the cloak ignores harmful-skill stuns');
  round(game);
  assert.equal(engine.effect(game, unit, 'hardGuard'), 15);
  round(game);
  assert.equal(engine.effect(game, unit, 'hardGuard'), undefined);
  assert.equal(engine.effect(game, unit, 'stunImmune'), undefined);
  assert.deepEqual(engine.options(game, unit, 0, { ignoreCost: true }), []);
  engine.end(game);
  assert.ok(engine.cast(game, sakura, 0, unit, { prepaid: true }));
  assert.equal(unit.hp, 70);
  assert.ok(engine.effect(game, unit, 'stun'));
});

test('the news post shows both new faces, with the names the live site uses', async () => {
  const saved = [];
  const news = { updateOne: async (query, update) => saved.push([query, update.$set]) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-battle-faces-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(saved[0][0]._id.id, '6a211c110000000000000097');
  assert.deepEqual(saved[0][1].blocks.filter(block => block.type === 'character'), [
    { type: 'character', id: bee, skills: ['Hachibi Cloak Version 2'] },
    { type: 'character', id: madara, skills: ['Passive: Perfect Susanoo'] }]);
  for (const block of saved[0][1].blocks.filter(item => item.type === 'image'))
    assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', block.src.replace('/shinobi/', ''))), block.src);
  assert.ok(!/ [-–—] /.test(saved[0][1].paragraphs.join(' ') + saved[0][1].title), 'no dashes');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-battle-faces-news.cjs')"));
});

test('Version 1 Lariat replaces the fourth skill while its cloak is active and bypasses counters and reflects', () => {
  const game = engine.create([
    [bee, '/chars/uzumaki-naruto', '/chars/aburame-shino'],
    ['/chars/killer-bee-(s)', '/chars/haruno-sakura', '/chars/uchiha-sasuke'],
  ], () => 0);
  const [unit] = game.teams[0];
  const [killerBee] = game.teams[1];
  assert.ok(engine.cast(game, unit, 3, unit, { prepaid: true }));
  engine.end(game);
  assert.ok(engine.cast(game, killerBee, 2, killerBee, { prepaid: true }));
  killerBee.effects.reflectAll = { value: true, until: 2 };
  killerBee.modifiers.push({ reduction: 15, until: 2 });
  engine.end(game);
  const lariat = engine.skillFor(game, unit, 3);
  assert.equal(lariat.name, 'Version 1 Lariat');
  assert.equal(lariat.cooldown, '1');
  assert.deepEqual(engine.skillCosts(game, unit, 3), ['taijutsu']);
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', globalThis.shinobiRoster.art[lariat.images[0].asset])));
  assert.equal(engine.cooldownRemaining(game, unit, 3), 0);
  assert.ok(engine.cast(game, unit, 3, killerBee, { prepaid: true }));
  assert.equal(killerBee.hp, 75);
  assert.equal(unit.hp, 100);
  assert.ok(killerBee.traps.some(trap => trap.counter && !trap.spent));
  round(game);
  assert.equal(engine.cooldownRemaining(game, unit, 3), 1);
  assert.equal(engine.skillFor(game, unit, 3).name, lariat.name);
  round(game);
  assert.equal(engine.skillFor(game, unit, 3).name, 'Hachibi Cloak Version 1');
  assert.equal(engine.cooldownRemaining(game, unit, 3), 2);
});

test('Version 1 Lariat hits for 35 piercing damage on an enemy marked by Lightning-Infused Pencil', () => {
  const game = battle(bee);
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  assert.ok(engine.cast(game, unit, 0, sasuke, { prepaid: true }));
  assert.equal(sasuke.hp, 85);
  round(game);
  assert.ok(engine.cast(game, unit, 3, unit, { prepaid: true }));
  round(game);
  assert.ok(engine.cast(game, unit, 3, sasuke, { prepaid: true }));
  assert.equal(sasuke.hp, 50);
});
