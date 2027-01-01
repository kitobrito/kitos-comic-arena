'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../prototypes/final-fantasy-arena/engine');
const M = require('../prototypes/final-fantasy-arena/missions');
const catalog = require('../prototypes/final-fantasy-arena/maker-catalog');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const soldier = roster.find(fighter => fighter.id === 'soldier-of-light');
const enemy = slot => ({ side: 1, slot });
const ally = slot => ({ side: 0, slot });
const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
function setup() {
  const game = E.create({ roster, teams: [[soldier.id, 'white-mage', 'knight'], ['warrior', 'monk', 'tiamat']], random: () => 0.99 });
  for (const pool of game.aether) for (const type of E.AETHER) pool[type] = 30;
  return { game, hero: game.teams[0][0], ally: game.teams[0][1], enemies: game.teams[1] };
}
function cast(game, skill, target, slot = 0) {
  const unit = game.teams[E.active(game)][slot];
  const cost = E.effectiveSkill(game, unit, skill).cost;
  return E.execute(game, [{ slot, skill, target }], E.autoPayment(game.aether[unit.side], cost));
}
const next = game => E.endTurn(game);
function defend(unit, kind, extra = {}) {
  unit.statuses.push({ kind, until: 99, action: 'Instant', casterSide: unit.side, casterSlot: unit.slot, ...extra });
}

test('the Hero uses the requested skill costs, cooldowns and targets and the maker preserves every effect', () => {
  assert.equal(soldier.name, 'Warrior of Light (FFI)');
  assert.equal(soldier.job, 'Hero');
  assert.deepEqual(soldier.skills.map(({ cost, cooldown, target, classes }) => [cost.join('+'), cooldown, target, classes]), [
    ['strength', 0, 'enemy', ['Magical', 'Instant']],
    ['wisdom', 1, 'ally', ['Tactical', 'Instant']],
    ['wisdom+wisdom', 4, 'allies', ['Tactical', 'Instant']],
    ['random', 4, 'ally', ['Invisible']],
  ]);
  for (const skill of soldier.skills) {
    const problems = [];
    const rebuilt = catalog.cleanSkill(catalog.skillToBody(skill), skill.name, problems, soldier.passive, skill);
    assert.deepEqual(problems, []);
    assert.deepEqual(rebuilt.effects, skill.effects);
    assert.deepEqual(rebuilt.classes, skill.classes);
  }
});

test('Wave keeps 20 piercing damage, blocks helpful effects only in its one-turn window, then resets', () => {
  const { game, hero, enemies } = setup();
  cast(game, 0, enemy(0));
  assert.equal(enemies[0].hp, 80);
  assert.equal(hero.lightSwords, 1);
  next(game); next(game);
  assert.deepEqual(E.effectiveSkill(game, hero, 0).cost, ['random']);
  cast(game, 0, enemy(0));
  assert.equal(enemies[0].hp, 60);
  assert.equal(E.statusesOf(game, enemies[0], 'ignore')[0].what, 'helpful');
  next(game);
  cast(game, 3, enemy(0));
  assert.equal(E.statusesOf(game, enemies[0], 'counter').length, 0, 'the improved wave suppresses new helpful effects');
  next(game);
  assert.deepEqual(E.effectiveSkill(game, hero, 0).cost, ['strength']);
  cast(game, 0, enemy(0)); next(game); next(game);
  assert.deepEqual(E.effectiveSkill(game, hero, 0).cost, ['random']);
  next(game); next(game);
  assert.deepEqual(E.effectiveSkill(game, hero, 0).cost, ['strength'], 'skipping its improved turn also restores the original cost');
  assert.equal(E.effectiveSkill(game, hero, 0).effects.length, 1);
});

test('Shield spends one sword only when it counters, and the next Barrier costs random Aether', () => {
  const { game, hero, ally: friend, enemies } = setup();
  cast(game, 1, ally(1));
  next(game);
  const events = cast(game, 0, ally(1));
  assert.ok(events.some(event => event.type === 'countered'));
  assert.equal(friend.hp, 100);
  assert.equal(enemies[0].hp, 90);
  assert.equal(hero.lightSwords, 0);
  next(game);
  assert.deepEqual(E.effectiveSkill(game, hero, 2).cost, ['random', 'random']);
  cast(game, 2, null);
  assert.deepEqual(E.effectiveSkill(game, hero, 2).cost, ['wisdom', 'wisdom']);
  for (const fighter of game.teams[0]) {
    assert.equal(E.statusesOf(game, fighter, 'invulnerable').length, 1);
    assert.equal(E.statusesOf(game, fighter, 'defense')[0].left, 20);
    assert.equal(E.statusesOf(game, fighter, 'ignore')[0].what, 'affliction');
  }
  next(game);
  defend(friend, 'afflict', { casterSide: 1, amount: 10, at: 0, classes: ['Affliction', 'Instant'] });
  next(game);
  assert.equal(friend.hp, 100);
  assert.equal(E.statusesOf(game, friend, 'invulnerable').length, 0);
  assert.equal(E.statusesOf(game, friend, 'defense')[0].left, 20);
});

test('Ultimate Defense hides the cast and buff from enemies and spends one sword on the first attacker', () => {
  const { game, hero, ally: friend, enemies } = setup();
  hero.lightSwords = 1;
  const applied = cast(game, 3, ally(1));
  assert.ok(applied.find(event => event.type === 'cast').invisible);
  assert.equal(E.effectsOn(game, friend, 1).length, 0);
  assert.equal(E.effectsOn(game, friend, 0).length, 2);
  next(game);
  cast(game, 0, ally(1));
  cast(game, 0, ally(1), 1);
  assert.equal(friend.hp, 100);
  assert.deepEqual(enemies.map(fighter => fighter.hp), [80, 100, 100]);
  assert.equal(hero.lightSwords, 1);
});

test('Swords reduce normal damage, let piercing damage through, and clear when thrown', () => {
  const { game, hero, ally: friend, enemies } = setup();
  hero.lightSwords = 2;
  enemies[0].fighter = { ...enemies[0].fighter, skills: [{ ...enemies[0].fighter.skills[0], effects: [{ type: 'damage', amount: 35, piercing: true }] }] };
  next(game);
  cast(game, 0, ally(1));
  assert.equal(friend.hp, 65, 'piercing damage bypasses both swords');
  enemies[1].fighter = { ...enemies[1].fighter, skills: [{ ...enemies[1].fighter.skills[0], effects: [{ type: 'damage', amount: 35 }] }] };
  cast(game, 0, ally(1), 1);
  assert.equal(friend.hp, 50, 'two swords reduce a normal hit by twenty');
  hero.lightSwords = 3;
  defend(enemies[0], 'invulnerable');
  const events = next(game);
  assert.equal(hero.lightSwords, 0);
  assert.deepEqual(enemies.map(fighter => fighter.hp), [90, 90, 90]);
  assert.ok(events.some(event => event.type === 'lightBlade' && event.targets.length === 3));
});

test('the mission requires a separate streak for each of six characters at level 16', () => {
  const state = M.fresh();
  const [first, second, ...rest] = soldier.mission.characters;
  const play = (team, won = true, level = 16, mode = 'ranked') => M.recordBattle(state, { roster, team, won, level, mode });
  play([first], true, 15);
  play([first], true, 16, 'bot');
  assert.equal(M.progress(state, soldier).each[0].count, 0);
  play([first, second]); play([first], false);
  assert.deepEqual(M.progress(state, soldier).each.slice(0, 2).map(entry => entry.count), [0, 1]);
  for (let i = 0; i < 4; i++) play([first, second]);
  play([first, second], false);
  assert.equal(M.progress(state, soldier).count, 2);
  assert.equal(M.unlocked(state, soldier, 16), false);
  for (const id of rest) for (let i = 0; i < 4; i++) play([id], true, 16, 'quick');
  assert.equal(M.unlocked(state, soldier, 16), true);
});

test('every supplied animation strip fits its cells and all roster images have a smooth counterpart', () => {
  const sprite = soldier.sprite;
  assert.match(sprite.base, /warrior-of-light/);
  assert.equal(sprite.assetVersion, 'warrior-of-light-1');
  assert.equal(sprite.faces, 'right');
  assert.equal(sprite.facing, undefined);
  for (const [name, count] of Object.entries(sprite.frames)) {
    const png = fs.readFileSync(path.join(folder, `${sprite.base}${name}.png`));
    const { w, h } = sprite.overlays[name] || sprite;
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [count * w, h], name);
  }
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  for (const art of [soldier.portrait, soldier.render, soldier.passive.icon, ...soldier.skills.map(skill => skill.icon)]) {
    assert.ok(fs.existsSync(path.join(folder, art)), art);
    const filename = path.basename(art);
    assert.match(filename, /^warrior-of-light-/);
    const alternative = filename.replace(/-(?:pixel|px36)\.png$/, '.jpg');
    assert.ok(smooth.includes(`'${filename}': 'smooth/${alternative}'`));
    assert.ok(fs.existsSync(path.join(folder, 'art/smooth', alternative)));
  }
});
