'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const arena = '../prototypes/final-fantasy-arena/';
const engine = require(arena + 'engine');
const missions = require(arena + 'missions');
const catalog = require(arena + 'maker-catalog');
const { roster } = require(arena + 'roster');
const astos = roster.find(fighter => fighter.id === 'astos');

function battle(enemies = ['ninja', 'black-wizard', 'warrior']) {
  const game = engine.create({ teams: [['astos', 'warrior', 'white-mage'], enemies], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, caster: game.teams[0][0], enemies: game.teams[1] };
}
function cast(game, slot, skill, targetSlot = 0, side = 1 - engine.active(game)) {
  const active = engine.active(game);
  const plan = [{ slot, skill, target: { side, slot: targetSlot } }];
  return engine.execute(game, plan, engine.autoPayment(game.aether[active], engine.planCosts(game, active, plan)));
}
const pass = game => engine.endTurn(game);
const round = game => { pass(game); pass(game); };

test('the first boss requires a two-win qualification streak and a server-confirmed trial victory', () => {
  assert.equal(roster.find(fighter => fighter.group === 'villain'), astos);
  const state = { ...missions.fresh(), done: ['astos'], purchased: ['astos'] };
  assert.equal(astos.mission.streak, 2);
  assert.equal(missions.unlocked(state, astos), false, 'old unlocks do not skip the trial');
  state.astosTrial = { goal: 2, streak: 2, ready: true, cleared: false };
  assert.equal(missions.progress(state, astos).ready, true);
  assert.equal(missions.unlocked(state, astos), false);
  state.astosTrial.cleared = true;
  assert.equal(missions.unlocked(state, astos), true);
});

test('the Vampire Lord still requires unlocking Astos, and earlier Vampire Lord unlocks carry over', () => {
  const lord = roster.find(fighter => fighter.id === 'vampire-lord');
  const state = { ...missions.fresh(), done: ['astos'] };
  for (let i = 0; i < 8; i++) missions.recordBattle(state, { roster, team: ['warrior'], mode: 'quick', won: true });
  assert.equal(missions.progress(state, lord).count, 8);
  assert.equal(missions.unlocked(state, lord), false);
  state.astosTrial = { cleared: true };
  assert.equal(missions.unlocked(state, lord), true);
  assert.equal(missions.unlocked({ wins: {}, done: [lord.id] }, lord), true);
});

test('Slow lengthens cooldowns, halves a multi-strike skill and makes it strike once', () => {
  const { game, caster, enemies } = battle(['warrior', 'black-wizard', 'ninja']);
  enemies[0].readyAt[3] = 9;
  enemies[0].statuses.push({ kind: 'mode', mode: 'dual-wield', until: 9 });
  cast(game, 0, 1);
  assert.equal(enemies[0].readyAt[3], 13);
  assert.ok(!engine.targets(game, caster, 1).candidates.includes(enemies[0]));
  pass(game);
  assert.equal(engine.effectiveSkill(game, enemies[0], 0).cooldown, 2);
  const events = cast(game, 0, 0);
  assert.deepEqual(events.filter(event => event.type === 'damage').map(event => event.amount), [5]);
  assert.equal(caster.hp, 95);
  assert.equal(engine.has(game, enemies[0], 'slow'), false);
  assert.equal(enemies[0].readyAt[0], 7);
});

test('Slow caps harmful effects at one turn while preserving one hit on each enemy', () => {
  const { game, caster } = battle();
  cast(game, 0, 1, 1);
  pass(game);
  cast(game, 1, 2); // BANE normally poisons the whole team for three turns.
  for (const ally of game.teams[0]) {
    assert.equal(ally.hp, 95);
    assert.equal(engine.statusesOf(game, ally, 'afflict')[0].until, game.turn + 2);
  }
  round(game); pass(game);
  assert.equal(caster.hp, 95);
});

test('Fog spends one Physical dodge per ally first, then one Magical dodge, and prevents misses', () => {
  const { game, caster, enemies } = battle();
  cast(game, 0, 2, 0, 0);
  pass(game);
  assert.ok(cast(game, 2, 0).some(event => event.type === 'dodge' && event.by === 'Fog'));
  assert.equal(caster.hp, 100);
  cast(game, 0, 1);
  assert.equal(caster.hp, 80, 'the Physical dodge was already used on this ally');
  pass(game);
  caster.statuses.push({ kind: 'blind', casterSide: 1, casterSlot: 1, harmful: true, until: 9 });
  cast(game, 0, 0);
  assert.equal(enemies[0].hp, 75, 'Bolt still hits through Blind');
  assert.equal(engine.stunned(game, enemies[0]), false, 'ordinary Bolt only stuns helpful skills');
  pass(game);
  const magical = cast(game, 1, 0);
  assert.equal(magical.filter(event => event.type === 'dodge' && event.by === 'Fog').length, 3);
});

test('Reaper requires two live conditions and works after Slow expires', () => {
  const { game, caster, enemies } = battle();
  assert.equal(engine.usable(game, caster, 3).ok, false);
  cast(game, 0, 1);
  round(game);
  cast(game, 0, 2, 0, 0);
  round(game);
  assert.equal(engine.usable(game, caster, 3).ok, false);
  cast(game, 0, 0);
  assert.ok(engine.stunned(game, enemies[0]));
  round(game);
  assert.equal(engine.has(game, enemies[0], 'slow'), false);
  assert.deepEqual(engine.targets(game, caster, 3).candidates, [enemies[0]]);
  enemies[0].statuses.push({ kind: 'endure', casterSide: 1, casterSlot: 0, helpful: true, until: 9 });
  const events = cast(game, 0, 3);
  assert.ok(events.some(event => event.type === 'executed'));
  assert.ok(events.some(event => event.type === 'death' && event.executed));
  assert.equal(enemies[0].hp, 0);
  assert.equal(enemies[0].alive, false);
});

test('playable Astos can finish Fog, Slow, Bolt and Reaper in that order', () => {
  const { game, caster, enemies } = battle();
  cast(game, 0, 2, 0, 0);
  round(game);
  cast(game, 0, 1);
  round(game);
  cast(game, 0, 0);
  round(game);
  assert.ok(engine.has(game, caster, 'fog'));
  assert.ok(cast(game, 0, 3).some(event => event.type === 'executed'));
  assert.equal(enemies[0].alive, false);
});

test('ordinary Bolt and another skill’s full stun cannot enable Reaper', () => {
  const { game, caster, enemies } = battle();
  cast(game, 0, 2, 0, 0);
  round(game);
  cast(game, 0, 0);
  round(game);
  enemies[0].statuses.push({ kind: 'stun', casterSide: 0, casterSlot: 0, skillId: 'another-stun', harmful: true, until: 9 });
  assert.equal(engine.stunned(game, enemies[0]), true);
  assert.equal(engine.usable(game, caster, 3).ok, false);
});

test('art and battle strips exist and Reworks retain the Astos skill rules', () => {
  const folder = path.resolve(__dirname, arena);
  for (const file of [astos.render, astos.portrait, ...astos.skills.map(skill => skill.icon)]) assert.ok(fs.existsSync(path.join(folder, file)), file);
  for (const name of Object.keys(astos.sprite.frames)) assert.ok(fs.existsSync(path.join(folder, `${astos.sprite.base}${name}.png`)), name);
  for (const skill of astos.skills) {
    const issues = [];
    const cleaned = catalog.cleanSkill(catalog.skillToBody(skill), skill.name, issues, null, skill);
    assert.deepEqual(issues, []);
    assert.deepEqual(cleaned.effects, skill.effects);
    assert.deepEqual(cleaned.requires, skill.requires);
  }
});
