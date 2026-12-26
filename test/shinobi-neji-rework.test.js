'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// Loads the battle engine the same way the Shinobi router does, without the web server.
const repo = path.resolve(__dirname, '..');
const arena = path.join(repo, '.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-edits.js',
  'combat-kits.js', 'combat.js', 'missions.js', 'roles.js', 'effect-tips.js']) {
  require(path.join(arena, file));
}

const engine = globalThis.ShinobiCombat;
const roster = globalThis.shinobiRoster.roster;
const neji = () => roster.find(entry => entry.id === '/chars/hyuuga-neji');
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const pass = game => { engine.end(game); engine.end(game); };
const battle = () => engine.create([
  ['/chars/hyuuga-neji', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
], () => 0.5);
const chakraTotal = (game, side) => Object.values(game.chakra[side]).reduce((sum, value) => sum + value, 0);

test('Neji: new skills, costs, cooldowns, classes and pictures', () => {
  const fighter = neji();
  const art = globalThis.shinobiRoster.art;
  assert.equal(fighter.unlock, 'No requirements', 'still a starter');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Chakra Chop', '2', 'Physical, Instant, Melee.', ['taijutsu'], 'art/neji/chakra-chop.jpg'],
    ['8-Trigrams 64-Palms', 'None', 'Physical, Instant, Melee.', ['random'], 'art/neji/64-palms.jpg'],
    ['8-Trigrams Circle', '4', 'Chakra, Instant, Ranged.', ['bloodline'], 'art/neji/circle.jpg'],
    ['Rotation', '5', 'Chakra, Instant, Melee.', ['random'], 'art/neji/rotation.jpg'],
    ['8-Trigrams 128-Palms', 'None', 'Physical, Ongoing, Melee.', ['bloodline', 'random'], 'art/neji/128-palms.jpg'],
  ]);
  assert.equal(art[fighter.images.find(ref => ref.kind === 'pageborda').asset], 'art/neji/portrait.jpg');
  for (const file of ['portrait', 'chakra-chop', '64-palms', 'circle', 'rotation', '128-palms']) {
    assert.ok(fs.existsSync(path.join(arena, 'art/neji', file + '.jpg')), file);
  }
});

test('Neji: Chakra Chop works while stunned, clears the stun and ignores stuns for 2 turns', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  unit.effects.stun = { until: game.turn + 1, value: ['all'] };
  assert.deepEqual(engine.options(game, unit, 1), [], 'other skills are stunned');
  cast(game, unit, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  assert.equal(unit.effects.stun, undefined, 'the stun is removed');
  engine.end(game);
  unit.effects.stun = { until: game.turn + 3, value: ['all'] };
  unit.effects.harmStun = { until: game.turn + 3, value: true };
  engine.end(game);
  assert.ok(engine.options(game, unit, 1).length, 'he ignores the new stun on his next turn');
  assert.equal(engine.cooldownRemaining(game, unit, 0), 2, '2 turn cooldown');
  pass(game);
  assert.deepEqual(engine.options(game, unit, 1), [], 'after 2 turns stuns work again');
});

test('Neji: 64-Palms doubles each use, drains every 2nd hit and turns into 128-Palms after 32', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  const hits = [];
  for (let use = 0; use < 5; use++) {
    const before = sasuke.hp;
    const chakra = chakraTotal(game, 1);
    cast(game, unit, 1, sasuke);
    hits.push([before - sasuke.hp, chakra - chakraTotal(game, 1)]);
    pass(game);
  }
  assert.deepEqual(hits, [[2, 0], [4, 1], [8, 0], [16, 1], [32, 0]]);
  assert.equal(engine.skillName(unit, 1, game), '8-Trigrams 128-Palms');
});

test('Neji: 128-Palms hits for 2 turns, then the target generates no chakra for 3 turns', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  unit.palmsUsed = 5;
  unit.palms128 = true;
  sasuke.hp = 100;
  cast(game, unit, 1, sasuke);
  assert.equal(sasuke.hp, 68);
  assert.equal(engine.skillName(unit, 1, game), '8-Trigrams 64-Palms', 'back to 64-Palms at once');
  pass(game);
  assert.equal(sasuke.hp, 36, 'second hit');
  assert.ok(engine.effect(game, sasuke, 'noChakraGain'));
  const before = chakraTotal(game, 1);
  engine.end(game);
  assert.equal(chakraTotal(game, 1) - before, 2, 'only 2 of the 3 enemies add chakra');
  for (let step = 0; step < 4; step++) engine.end(game);
  assert.ok(engine.effect(game, sasuke, 'noChakraGain'), 'still on their third turn');
  engine.end(game);
  assert.ok(!engine.effect(game, sasuke, 'noChakraGain'), 'it lasts 3 turns');
});

test('Neji: 8-Trigrams Circle ignores invulnerability, doubles 64-Palms and makes 128-Palms land at once', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke] = game.teams[1];
  sasuke.effects.invulnerable = { until: game.turn + 1, value: true };
  cast(game, unit, 2, sasuke);
  assert.ok(engine.effect(game, sasuke, 'exposed'), 'applied through invulnerability');
  pass(game);
  cast(game, unit, 1, sasuke);
  assert.equal(sasuke.hp, 94, '2 and 4');
  pass(game);
  cast(game, unit, 1, sasuke);
  assert.equal(sasuke.hp, 70, '8 and 16');
  pass(game);
  cast(game, unit, 1, sasuke);
  assert.equal(sasuke.hp, 38, 'only the 32 hit, then it becomes 128-Palms');
  assert.equal(engine.skillName(unit, 1, game), '8-Trigrams 128-Palms');
  sasuke.hp = 100;
  pass(game);
  cast(game, unit, 1, sasuke);
  assert.equal(sasuke.hp, 36, 'both 32 hits at once: 64, not 128');
  assert.ok(engine.effect(game, sasuke, 'noChakraGain'));
  assert.equal(engine.cooldownRemaining(game, unit, 2), 1, 'Circle is still cooling down on its last turn');
  pass(game);
  assert.equal(engine.cooldownRemaining(game, unit, 2), 0, 'Circle comes back after its 4 turn cooldown');
});

test('Neji: Rotation has 2 uses, each on its own 5 turn cooldown', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  cast(game, unit, 3, 'all enemies');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [90, 90, 90]);
  assert.ok(engine.effect(game, unit, 'invulnerable'));
  pass(game);
  cast(game, unit, 3, 'all enemies');
  pass(game);
  assert.deepEqual(engine.options(game, unit, 3), [], 'both uses spent');
  let turns = 0;
  while (!engine.options(game, unit, 3).length) { pass(game); turns++; assert.ok(turns < 10); }
  assert.equal(game.turn, 12, 'the first use is back after its 5 turn cooldown');
  cast(game, unit, 3, 'all enemies');
  pass(game);
  assert.ok(engine.options(game, unit, 3).length, 'the second use is back the turn after');
  cast(game, unit, 3, 'all enemies');
  pass(game);
  assert.deepEqual(engine.options(game, unit, 3), [], 'both uses spent again');
});
