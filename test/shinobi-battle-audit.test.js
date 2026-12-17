'use strict';

// Battle audit (December 16): random full matches through the real match protocol, plus the specific bugs the
// audit found. Every match must stay sane (whole-number health and defense, no failing skills), end as soon as a
// team is down, and replay to the same result after a reconnect.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(arena, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const protocol = globalThis.ShinobiMatchProtocol;

function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
}

function playRandomMatch(seed) {
  const rnd = seeded(seed);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const ready = [...engine.ready.keys()];
  const team = () => {
    for (;;) {
      const ids = [];
      while (ids.length < 3) { const id = pick(ready); if (!ids.includes(id)) ids.push(id); }
      if (engine.validTeam(ids)) return ids;
    }
  };
  const teams = [team(), team()];
  const matchSeed = Math.floor(rnd() * 1e9);
  const game = engine.create(teams, protocol.random(matchSeed));
  const actions = [];
  for (let turn = 0; turn < 120 && game.winner === null; turn++) {
    const side = engine.active(game);
    const moves = [];
    for (const unit of game.teams[side]) {
      if (!unit.hp) continue;
      for (const skill of [0, 1, 2, 3].sort(() => rnd() - .5)) {
        const options = engine.options(game, unit, skill);
        if (!options.length) continue;
        const trial = [...moves, { slot: unit.slot, skill, target: protocol.encodeTarget(pick(options)) }];
        if (protocol.plan(game, trial, [])) { moves.push(trial.at(-1)); break; }
      }
    }
    const planned = protocol.plan(game, moves, []);
    const random = {};
    const pool = { ...planned.pool };
    for (let i = 0; i < planned.randomCost; i++) {
      const type = pick(engine.chakraTypes.filter(t => pool[t] - (random[t] ?? 0) > 0));
      random[type] = (random[type] ?? 0) + 1;
    }
    const action = { type: 'turn', moves, exchanges: [], random };
    assert.ok(protocol.apply(game, action), `turn ${turn} of ${teams.flat().join(', ')}`);
    actions.push(JSON.parse(JSON.stringify(action)));
    for (const unit of game.teams.flat()) {
      assert.ok(Number.isInteger(unit.hp) && unit.hp >= 0 && unit.hp <= (unit.hpCap ?? 100), `${unit.fighter.id} health ${unit.hp}`);
      assert.ok(Number.isFinite(unit.shields) && unit.shields >= 0, `${unit.fighter.id} defense ${unit.shields}`);
      for (let index = 0; index < 4; index++) engine.skillCosts(game, unit, index);
      engine.statuses(game, unit);
    }
    for (const side of [0, 1]) {
      const pendingRevive = game.ticks.some(entry => entry.keepsTeamAlive && entry.source.side === side);
      if (game.teams[side].every(unit => !unit.hp) && !pendingRevive) assert.notEqual(game.winner, null, 'a fallen team ends the match');
    }
  }
  const replayed = protocol.rebuild({ teams, seed: matchSeed, actions, forfeit: null });
  const state = g => JSON.stringify([g.winner, g.turn, g.chakra, g.teams.flat().map(u => [u.hp, u.shields, u.cooldown])]);
  assert.equal(state(replayed), state(game), 'replaying the match gives the same battle');
}

test('random matches stay sane, end when a team falls, and replay identically', () => {
  const failures = [];
  const original = console.error;
  console.error = (message, error) => failures.push(`${message} ${error?.message ?? ''}`);
  try {
    for (let seed = 1; seed <= 150; seed++) playRandomMatch(seed);
  } finally {
    console.error = original;
  }
  assert.deepEqual(failures, [], 'no skill failed part-way');
});

test('a team finished off by a start-of-turn passive (Chomei) loses right away', () => {
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/shinobi-chomei-final-blow.json'), 'utf8'));
  // Recorded before invulnerable enemies stopped being targetable: it replays by the old rule.
  const game = protocol.rebuild({ ...saved, forfeit: null });
  assert.ok(game.teams[1].every(unit => !unit.hp));
  assert.equal(game.winner, 0);
});

test('effects still resolving after their user died do not keep a fallen team in the match', () => {
  const game = engine.create([
    ['/chars/edo-tensei-rinnegan-madara-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/aburame-shino'],
  ], protocol.random(3));
  const [madara] = game.teams[0];
  const target = engine.options(game, madara, 2, { ignoreCost: true })[0];
  assert.ok(engine.cast(game, madara, 2, target, { prepaid: true }), 'Heaven Concealed');
  assert.ok(game.ticks.some(entry => entry.resolveWhileDefeated && entry.source === madara), 'the meteor is pending');
  for (const unit of game.teams[0]) unit.hp = 0;
  engine.end(game);
  assert.equal(game.winner, 1);
});

test('Edo Tensei Fuu: Rinnegan Awareness can be read before Fuu has used a skill, and never recasts itself', () => {
  const game = engine.create([
    ['/chars/edo-tensei-fuu-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/aburame-shino'],
  ], protocol.random(4));
  const [fuu] = game.teams[0];
  assert.deepEqual(engine.skillCosts(game, fuu, 3), []);
  assert.deepEqual(engine.options(game, fuu, 3, { ignoreCost: true }), []);
});

test('Drunken Fist says the 30 damage it deals', () => {
  const lee = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/drunken-lee');
  assert.match(lee.skills[1].description, /^Deals 30 damage to one enemy/);
  const game = engine.create([
    ['/chars/drunken-lee', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/aburame-shino'],
  ], protocol.random(5));
  const [sasuke] = game.teams[1];
  assert.ok(engine.cast(game, game.teams[0][0], 1, sasuke, { prepaid: true }));
  assert.equal(sasuke.hp, 70);
});

test('lowering maximum health also lowers health above it', () => {
  const game = engine.create([
    ['/chars/uzumaki-naruto', '/chars/haruno-sakura', '/chars/uchiha-sasuke'],
    ['/chars/inuzuka-kiba', '/chars/aburame-shino', '/chars/hyuuga-hinata'],
  ], protocol.random(6));
  const [kiba] = game.teams[1];
  kiba.hpCap = 60;
  assert.equal(kiba.hp, 60);
  kiba.hp = 90;
  assert.equal(kiba.hp, 60);
});

test('the battle fixes are announced on the Shinobi news page', async () => {
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.ok(server.includes("require('./shinobi-battle-audit-news.cjs')"));
  const saved = [];
  await require('../shinobi-battle-audit-news.cjs')({ updateOne: async (_query, update) => saved.push(update.$set) },
    { findOne: async () => null, updateOne: async () => {} }, function ObjectId(value) { this.id = value; });
  const { blocks } = saved[0];
  assert.deepEqual(blocks.find(block => block.type === 'character' && block.id === '/chars/drunken-lee'),
    { type: 'character', id: '/chars/drunken-lee', skills: ['Drunken Fist'] });
  // Every section starts with a divider and a short title, which the news page shows as a heading.
  const titles = blocks.filter((block, index) => index && blocks[index - 1].type === 'divider').map(block => block.text);
  assert.deepEqual(titles, ['Matches end on time', 'No more frozen matches', 'Fuu (Reanimated)',
    'Health and maximum health', 'Skill text', 'Keeping it fixed']);
  assert.ok(titles.every(text => text.length <= 40));
  // Characters named in the post use their current names and existing skills.
  const roster = globalThis.shinobiRoster.roster;
  for (const block of blocks.filter(entry => entry.type === 'character')) {
    const fighter = roster.find(entry => entry.id === block.id);
    assert.ok(fighter, block.id);
    for (const name of block.skills ?? []) assert.ok(fighter.skills.some(skill => skill.name === name), name);
  }
});
