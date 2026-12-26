'use strict';

// Shinobi Arena: every battle follows the skill classes (../scripts/arena-class-rules.js), in Shinobi's own terms.
// Instant effects keep going through stuns and after their user dies; Action effects pause while their user is
// stunned for that kind of skill (or a harmful one's target is invulnerable) and end when the user dies; Control
// effects end at once when their user is stunned or the target becomes invulnerable; Soulbound ones end on death.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(arena, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const protocol = globalThis.ShinobiMatchProtocol;
const id = slug => '/chars/' + slug;
const full = () => Object.fromEntries(engine.chakraTypes.map(type => [type, 20]));
function battle(left, right) {
  const game = engine.create([left.map(id), right.map(id)], () => 0.5);
  game.chakra = [full(), full()];
  return { game, a: game.teams[0], b: game.teams[1] };
}
const pass = game => { engine.end(game); game.chakra = [full(), full()]; };
const skill = (unit, name) => unit.fighter.skills.findIndex(entry => entry.name === name);
const cast = (game, unit, name, target) => assert.ok(engine.cast(game, unit, skill(unit, name), target), `${unit.fighter.name} used ${name}`);

test('Ongoing: Double Headed Wolf pauses while Kiba is stunned for physical skills, and picks up again after', () => {
  const { game, a: [kiba], b: [sakura, , enemy] } = battle(['inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata'],
    ['haruno-sakura', 'uchiha-sasuke', 'nara-shikamaru']);
  cast(game, kiba, 'Double Headed Wolf', 'all enemies');
  assert.equal(enemy.hp, 85);
  assert.equal(engine.effect(game, kiba, 'hardGuard'), 10, '10 unpierceable reduction');
  pass(game);
  cast(game, sakura, 'KO Punch', kiba); // stuns Kiba's physical and mental skills for 1 turn
  assert.equal(engine.effect(game, kiba, 'hardGuard'), undefined, 'the reduction pauses while Kiba is stunned');
  assert.ok(engine.statuses(game, kiba).some(status => status.lines?.includes('Paused while its user is stunned.')));
  const before = enemy.hp;
  pass(game);
  assert.equal(enemy.hp, before, 'no wolf damage on the turn Kiba is stunned');
  pass(game);
  assert.equal(engine.effect(game, kiba, 'hardGuard'), 10, 'back once the stun is over');
  pass(game);
  assert.equal(enemy.hp, before - 15, 'and the wolf hits again');
});

test('Control: Shadow Imitation ends the moment Shikamaru is stunned, but a stun on other kinds of skills leaves it', () => {
  const { game, a: [shikamaru], b: [, sasuke] } = battle(['nara-shikamaru', 'aburame-shino', 'hyuuga-hinata'],
    ['haruno-sakura', 'uchiha-sasuke', 'inuzuka-kiba']);
  cast(game, shikamaru, 'Shadow Imitation', 'all enemies');
  pass(game);
  assert.ok(engine.effect(game, sasuke, 'stun'), 'the enemies are caught');
  // An enemy stun on Shikamaru's physical and mental skills: Shadow Imitation is a Chakra skill, so it holds.
  shikamaru.effects.stun = { until: game.turn + 1, value: ['physical', 'mental'] };
  assert.ok(engine.effect(game, sasuke, 'stun'), 'a physical and mental stun does not end a Chakra Control skill');
  // A full stun ends it at once, and for good.
  shikamaru.effects.stun = { until: game.turn + 1, value: ['all'] };
  assert.equal(engine.effect(game, sasuke, 'stun'), undefined, 'ended the moment Shikamaru was stunned');
  pass(game);
  delete shikamaru.effects.stun;
  assert.equal(engine.effect(game, sasuke, 'stun'), undefined, 'and it does not come back after the stun');
});

test('Instant: Poison Mist keeps burning after Shizune dies', () => {
  const { game, a: [shizune], b: [target] } = battle(['shizune', 'aburame-shino', 'hyuuga-hinata'],
    ['haruno-sakura', 'uchiha-sasuke', 'inuzuka-kiba']);
  cast(game, shizune, 'Poison Mist', target);
  assert.equal(target.hp, 90);
  shizune.hp = 0;
  pass(game);
  pass(game);
  assert.equal(target.hp, 80, 'the Instant poison still ticks with Shizune down');
});

test('a match recorded under the old rules replays by them', () => {
  const game = engine.create([['inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata'].map(id),
    ['haruno-sakura', 'uchiha-sasuke', 'nara-shikamaru'].map(id)], protocol.random(7));
  game.legacyClassRules = true;
  game.chakra = [full(), full()];
  const kiba = game.teams[0][0];
  cast(game, kiba, 'Double Headed Wolf', 'all enemies');
  pass(game);
  cast(game, game.teams[1][0], 'KO Punch', kiba);
  assert.equal(engine.effect(game, kiba, 'hardGuard'), 10, 'old rule: a partial stun pauses nothing');
});

test('random Shinobi battles under the class rules run clean', () => {
  const seeded = seed => () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let m = 0; m < 60; m++) {
    const rnd = seeded(5000 + m);
    const pick = list => list[Math.floor(rnd() * list.length)];
    const ready = [...engine.ready.keys()];
    const team = () => {
      for (;;) {
        const ids = [];
        while (ids.length < 3) { const pickId = pick(ready); if (!ids.includes(pickId)) ids.push(pickId); }
        if (engine.validTeam(ids)) return ids;
      }
    };
    const game = engine.create([team(), team()], protocol.random(Math.floor(rnd() * 1e9)));
    for (let turn = 0; turn < 120 && game.winner === null; turn++) {
      const side = engine.active(game);
      const moves = [];
      for (const unit of game.teams[side]) {
        if (!unit.hp) continue;
        for (const index of [0, 1, 2, 3].sort(() => rnd() - .5)) {
          const options = engine.options(game, unit, index);
          if (!options.length) continue;
          const trial = [...moves, { slot: unit.slot, skill: index, target: protocol.encodeTarget(pick(options)) }];
          if (protocol.plan(game, trial, [])) { moves.push(trial.at(-1)); break; }
        }
      }
      const planned = protocol.plan(game, moves, []);
      const random = {};
      for (let i = 0; i < planned.randomCost; i++) {
        const type = pick(engine.chakraTypes.filter(t => planned.pool[t] - (random[t] ?? 0) > 0));
        random[type] = (random[type] ?? 0) + 1;
      }
      assert.ok(protocol.apply(game, { type: 'turn', moves, exchanges: [], random }));
      for (const unit of game.teams.flat()) assert.ok(Number.isInteger(unit.hp) && unit.hp >= 0, `${unit.fighter.id} health ${unit.hp}`);
    }
  }
});

test('the news post goes out at startup with its own id and real skills', async () => {
  const fs = require('node:fs');
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-class-rules-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c1100000000000000b2');
  assert.equal(saved[0].$setOnInsert.arena, 'shinobi');
  for (const block of saved[0].$set.blocks.filter(entry => entry.type === 'character')) {
    const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === block.id);
    assert.ok(fighter, block.id);
    for (const name of block.skills) assert.ok(fighter.skills.some(entry => entry.name === name), name);
  }
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-class-rules-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-class-rules-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c1100000000000000b2'));
  assert.deepEqual(others, []);
});

test('Ongoing is the new name for Action, and skills and saved edits that still say Action work the same', () => {
  const kiba = globalThis.shinobiRoster.roster.find(entry => entry.id === id('inuzuka-kiba'));
  assert.equal(kiba.skills.find(entry => entry.name === 'Double Headed Wolf').classes, 'Physical, Ongoing, Melee.');
  assert.ok(!globalThis.shinobiRoster.roster.some(fighter => fighter.skills.some(entry => /\bAction\b/.test(entry.classes))),
    'no skill is classed Action any more');
  const rules = require('../scripts/arena-class-rules');
  assert.equal(rules.actionClassOf('shinobi', 'Physical, Action, Melee.'), 'action');
  assert.equal(rules.verdict('action', 'stunned'), rules.verdict('ongoing', 'stunned'));
  const glossary = {};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(path.join(arena, 'glossary.js'), 'utf8'),
    { window: glossary, document: { addEventListener() {} } });
  const terms = glossary.ShinobiGlossary.TERMS.map(([term]) => term);
  assert.ok(terms.includes('Ongoing') && terms.includes('Channeled') && !terms.includes('Action'));
});

test('Channeled: a channeled skill ends when its user uses a new skill', () => {
  const { game, a: [kiba], b: [, , enemy] } = battle(['inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata'],
    ['haruno-sakura', 'uchiha-sasuke', 'nara-shikamaru']);
  const wolf = kiba.fighter.skills.find(entry => entry.name === 'Double Headed Wolf');
  const saved = wolf.classes;
  wolf.classes = 'Physical, Channeled, Melee.'; // as if set in the character editor
  try {
    cast(game, kiba, 'Double Headed Wolf', 'all enemies');
    assert.equal(engine.effect(game, kiba, 'hardGuard'), 10);
    pass(game);
    pass(game);
    const before = enemy.hp;
    assert.equal(engine.effect(game, kiba, 'hardGuard'), 10, 'still channeling');
    cast(game, kiba, 'Garouga', enemy);
    assert.equal(engine.effect(game, kiba, 'hardGuard'), undefined, 'a new skill ended the channel');
    const afterGarouga = enemy.hp;
    pass(game);
    pass(game);
    assert.equal(enemy.hp, afterGarouga, 'no more wolf damage');
    assert.ok(afterGarouga < before);
  } finally {
    wolf.classes = saved;
  }
});

test('the Ongoing and Channeled news post goes out at startup with its own id', async () => {
  const fs = require('node:fs');
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update); } };
  await require('../shinobi-ongoing-channeled-news.cjs')(news, { findOne: async () => null, updateOne: async () => {} },
    function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c1100000000000000c8');
  const text = saved[0].$set.paragraphs.join(' ');
  for (const part of ['Ongoing', 'Channeled', 'new skill']) assert.ok(text.includes(part), part);
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-ongoing-channeled-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-ongoing-channeled-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c1100000000000000c8'));
  assert.deepEqual(others, []);
});
