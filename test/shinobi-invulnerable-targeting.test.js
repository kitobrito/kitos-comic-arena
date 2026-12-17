'use strict';

// Invulnerable characters can't be targeted by new enemy skills (the glossary's rule). Before, they could be
// picked: the skill was simply wasted on them, and a counter on them was used up by skills that couldn't touch them.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const protocol = globalThis.ShinobiMatchProtocol;

const team = (...ids) => ids.map(id => '/chars/' + id);
const full = () => Object.fromEntries(engine.chakraTypes.map(type => [type, 9]));
function battle(own = ['uzumaki-naruto', 'haruno-sakura', 'inuzuka-kiba'], enemies = ['uchiha-sasuke', 'aburame-shino', 'hyuuga-hinata']) {
  const game = engine.create([team(...own), team(...enemies)], () => 0.5);
  game.chakra = [full(), full()];
  return game;
}
const pass = game => { engine.end(game); game.chakra = [full(), full()]; };
const names = choices => choices.map(choice => typeof choice === 'string' ? choice : choice.fighter.name);

test('an invulnerable enemy is not offered as a target, and nothing is spent trying', () => {
  const game = battle();
  const [naruto, , kiba] = game.teams[0];
  const [sasuke] = game.teams[1];
  pass(game);
  assert.ok(engine.cast(game, sasuke, 3, sasuke, { prepaid: true }), 'Swift Block');
  pass(game);
  assert.deepEqual(names(engine.options(game, naruto, 0)), ['Aburame Shino', 'Hyuuga Hinata']);
  assert.deepEqual(names(engine.options(game, kiba, 2)), ['Aburame Shino', 'Hyuuga Hinata'], 'Dynamic Air Marking');
  const chakra = { ...game.chakra[0] };
  assert.equal(engine.cast(game, naruto, 0, sasuke), false);
  assert.deepEqual(game.chakra[0], chakra);
  assert.equal(engine.cooldownRemaining(game, naruto, 0), 0);
  assert.deepEqual(names(engine.options(game, kiba, 1)), ['all enemies'], 'area skills are still usable');
  // The rule only stops new enemy skills: his own team still reaches him.
  pass(game);
  assert.ok(engine.options(game, game.teams[1][1], 3).length);
});

test('skills that ignore invulnerability still reach an invulnerable enemy', () => {
  const game = battle(['orochimaru', 'haku', 'maito-gai']);
  const [orochimaru, haku, gai] = game.teams[0];
  const [sasuke] = game.teams[1];
  sasuke.effects.invulnerable = { value: true, until: Infinity };
  assert.ok(engine.options(game, orochimaru, 1).includes(sasuke), 'Cursed Seal Technique');
  assert.ok(engine.options(game, haku, 1).includes(sasuke), 'Acupuncture');
  // Strong Whirlwind ignores invulnerability only during Sixth Gate Opening.
  assert.equal(engine.options(game, gai, 0).includes(sasuke), false);
  gai.effects.sixthGate = { value: true, until: Infinity };
  assert.ok(engine.options(game, gai, 0).includes(sasuke));
  assert.ok(engine.cast(game, gai, 0, sasuke, { prepaid: true }));
  assert.equal(sasuke.hp, 35, '65 piercing damage through invulnerability');
});

test('an enemy who can no longer become invulnerable stays targetable', () => {
  const game = battle();
  const [naruto] = game.teams[0];
  const [sasuke] = game.teams[1];
  sasuke.effects.invulnerable = { value: true, until: Infinity };
  sasuke.effects.exposed = { value: true, until: Infinity };
  assert.ok(engine.options(game, naruto, 0).includes(sasuke));
});

test('invulnerability to some kinds of skills only blocks those kinds', () => {
  const game = battle(['uzumaki-naruto', 'yamanaka-ino', 'inuzuka-kiba']);
  const [naruto, ino] = game.teams[0];
  const [sasuke] = game.teams[1];
  sasuke.effects.nonMentalGuard = { value: true, until: Infinity };
  assert.equal(engine.options(game, naruto, 0).includes(sasuke), false, 'a physical skill');
  assert.ok(engine.options(game, ino, 1).includes(sasuke), 'Change of Heart is mental');
});

test("an area skill passes over an invulnerable enemy and leaves their counter up", () => {
  const game = battle(['inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata'], ['shizune-(s)', 'uzumaki-naruto', 'uchiha-sasuke']);
  const [kiba] = game.teams[0];
  const [shizune, naruto, sasuke] = game.teams[1];
  pass(game);
  assert.ok(engine.cast(game, shizune, 1, sasuke, { prepaid: true }), 'Katsuyu Interception on Sasuke');
  assert.ok(engine.cast(game, sasuke, 3, sasuke, { prepaid: true }), 'Swift Block');
  pass(game);
  const start = game.log.length;
  assert.ok(engine.cast(game, kiba, 1, 'all enemies', { prepaid: true }), 'Double Headed Wolf');
  assert.deepEqual([shizune.hp, naruto.hp, sasuke.hp], [85, 85, 100]);
  assert.equal(sasuke.traps[0].spent, false, 'the counter is still up');
  assert.equal(game.log.slice(start).some(line => line.includes('protected by a counter')), false);
});

test('a counter on a fighter who can be targeted still stops the skill', () => {
  const game = battle(['inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata'], ['shizune-(s)', 'uzumaki-naruto', 'uchiha-sasuke']);
  const [kiba] = game.teams[0];
  const [shizune, naruto] = game.teams[1];
  pass(game);
  assert.ok(engine.cast(game, shizune, 1, naruto, { prepaid: true }));
  pass(game);
  assert.ok(engine.cast(game, kiba, 0, naruto, { prepaid: true }));
  assert.equal(naruto.hp, 100);
  assert.ok(game.log.at(-1).includes('protected by a counter'));
});

test('a queued skill whose target turned invulnerable earlier in the turn is refunded, not wasted', () => {
  const game = engine.create([team('uchiha-obito-(s)', 'inuzuka-kiba', 'aburame-shino'), team('temari', 'haku', 'momochi-zabuza')], () => 0.5);
  game.chakra = [full(), full()];
  const [obito, kiba] = game.teams[0];
  const [temari, haku] = game.teams[1];
  assert.ok(engine.cast(game, obito, 3, kiba, { prepaid: true }), 'Uchiha Style Barrier: kiba turns invulnerable once attacked');
  engine.end(game);
  game.chakra[1] = full();
  const moves = [0, 1].map(slot => ({ slot, skill: 0, target: { side: 0, slot: 1 } }));
  const planned = protocol.plan(game, moves, []);
  assert.ok(planned, 'both skills can be queued on Kiba');
  const random = planned.randomCost ? { taijutsu: planned.randomCost } : {};
  assert.ok(protocol.apply(game, { type: 'turn', moves, exchanges: [], random }));
  assert.ok(kiba.hp < 100, "Temari's attack lands first");
  assert.ok(engine.effect(game, kiba, 'invulnerable'));
  assert.ok(game.log.includes("Haku's queued skill could no longer be used."));
  assert.equal(haku.history.length, 0, 'Haku did not use the skill');
  assert.equal(temari.history.length, 1);
});

test('a match recorded under the old rule, with a skill used on an invulnerable enemy, still replays', () => {
  const teams = [team('uzumaki-naruto', 'haruno-sakura', 'inuzuka-kiba'), team('uchiha-sasuke', 'aburame-shino', 'hyuuga-hinata')];
  const match = { teams, seed: 12345, forfeit: null, actions: [{ type: 'turn', moves: [], exchanges: [], random: {} }] };
  const sasukeBlock = { type: 'turn', moves: [{ slot: 0, skill: 3, target: { side: 1, slot: 0 } }], exchanges: [], random: { taijutsu: 1 } };
  match.actions.push(sasukeBlock);
  const current = protocol.rebuild(match);
  assert.equal(current.legacyTargeting, undefined, 'a match without such a turn uses the new rule');
  // Naruto's Uzumaki Naruto Combo on the invulnerable Sasuke, as the old rule allowed.
  const attack = { slot: 0, skill: 0, target: { side: 1, slot: 0 } };
  assert.equal(protocol.plan(current, [attack], []), null, 'no longer allowed');
  const plan = (() => { current.legacyTargeting = true; try { return protocol.plan(current, [attack], []); } finally { delete current.legacyTargeting; } })();
  const color = Object.keys(plan.pool).find(type => plan.pool[type] >= plan.randomCost);
  match.actions.push({ type: 'turn', moves: [attack], exchanges: [], random: plan.randomCost ? { [color]: plan.randomCost } : {} });
  const old = protocol.rebuild(match);
  assert.equal(old.legacyTargeting, true);
  assert.equal(old.teams[1][0].hp, 100, 'the hit was blocked, as it was when it was played');
  assert.equal(engine.active(old), 1);
});

// Counters that answer "damage skills" used to miss skills that steal health (Shino's Chakra Leach), even though
// stealing health deals damage (the glossary's rule).
test('counters that answer damage skills also stop health-stealing skills', () => {
  for (const [fighter, index] of [['kidoumaru', 2], ['edo-tensei-tayuya-(s)', 2]]) {
    const game = battle([fighter, 'haruno-sakura', 'inuzuka-kiba'], ['uchiha-sasuke', 'aburame-shino', 'hyuuga-hinata']);
    const [owner, sakura] = game.teams[0];
    const shino = game.teams[1][1];
    assert.ok(engine.cast(game, owner, index, sakura, { prepaid: true }));
    pass(game);
    const chakra = { ...game.chakra[0] };
    assert.ok(engine.cast(game, shino, 0, sakura, { prepaid: true }), 'Chakra Leach');
    assert.equal(sakura.hp, 100, `${fighter}: Sakura takes no damage`);
    assert.deepEqual(game.chakra[0], chakra, `${fighter}: no chakra is stolen`);
    assert.equal(game.log.at(-1), 'Haruno Sakura was protected by a counter.');
  }
});

test("a counter placed on an enemy stops that enemy's skill and the log names them as countered", () => {
  const game = battle(['omoi-(s)', 'haruno-sakura', 'inuzuka-kiba'], ['uchiha-sasuke', 'aburame-shino', 'hyuuga-hinata']);
  const [omoi] = game.teams[0];
  const shino = game.teams[1][1];
  assert.ok(engine.cast(game, omoi, 2, shino, { prepaid: true }), 'Crescent Moon Reverse Beheading');
  pass(game);
  assert.ok(engine.cast(game, shino, 0, omoi, { prepaid: true }), 'Chakra Leach');
  assert.equal(omoi.hp, 100);
  assert.equal(shino.hp, 90, 'the countered Shino takes 10 piercing damage');
  assert.equal(game.log.at(-1), 'Aburame Shino was countered.');

  const punch = battle(['maito-gai', 'haruno-sakura', 'inuzuka-kiba']);
  const [gai, sakura] = punch.teams[0];
  const sasuke = punch.teams[1][0];
  assert.ok(engine.cast(punch, gai, 2, sasuke, { prepaid: true }), 'Counter Punch');
  pass(punch);
  assert.ok(engine.cast(punch, sasuke, 0, sakura, { prepaid: true }));
  assert.equal(sakura.hp, 100);
  assert.equal(sasuke.hp, 70);
  assert.ok(punch.log.includes('Uchiha Sasuke was countered.'));
});

test('the news post covers the changes and shows each changed skill as it is on the Characters page', async () => {
  const fs = require('node:fs');
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-invulnerable-counters-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000074');
  const characters = saved[0].blocks.filter(block => block.type === 'character');
  assert.ok(characters.length >= 8);
  for (const block of characters) {
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === block.id);
    assert.ok(fighter, block.id);
    for (const name of block.skills) assert.ok(fighter.skills.some(skill => skill.name === name), `${block.id}: ${name}`);
  }
  const text = saved[0].paragraphs.join(' ');
  for (const part of ['can no longer be picked as targets', 'ignore invulnerability', 'chakra is given back', 'instead of setting off their counter',
    'steal or drain health', 'was countered'])
    assert.ok(text.includes(part), part);
  assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-invulnerable-counters-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-invulnerable-counters-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000074'));
  assert.deepEqual(others, []);
});
