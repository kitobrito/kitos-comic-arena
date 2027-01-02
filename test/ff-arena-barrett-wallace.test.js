'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../prototypes/final-fantasy-arena/engine');
const M = require('../prototypes/final-fantasy-arena/missions');
const C = require('../prototypes/final-fantasy-arena/maker-catalog');
const { roster } = require('../prototypes/final-fantasy-arena/roster');
const news = require('../prototypes/final-fantasy-arena/news');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const barrett = roster.find(fighter => fighter.id === 'barrett-wallace');
const foe = { side: 1, slot: 0 };
const him = { side: 0, slot: 0 };
function setup() {
  const game = E.create({ roster, random: () => 0,
    teams: [[barrett.id, 'white-mage', 'red-mage'], ['warrior', 'monk', 'thief']] });
  game.aether.forEach(pool => { for (const color of E.AETHER) pool[color] = 30; });
  return { game, source: game.teams[0][0], enemies: game.teams[1] };
}
function cast(game, skill, slot = 0, target = foe) {
  const source = game.teams[E.active(game)][slot];
  const payment = E.autoPayment(game.aether[source.side], E.effectiveSkill(game, source, skill).cost);
  return E.execute(game, [{ slot, skill, target }], payment);
}
const pairOfTurns = game => { E.endTurn(game); E.endTurn(game); };
const hits = events => events.filter(event => event.type === 'damage').map(event => event.amount);

test('Barrett Wallace (FF7) follows the last Job with his kit from the sheet', () => {
  const jobIndex = roster.findLastIndex(fighter => fighter.group === 'job');
  assert.equal(roster[jobIndex], barrett);
  assert.equal(roster[jobIndex - 1].id, 'red-wizard');
  assert.equal(barrett.name, 'Barrett Wallace (FF7)');
  assert.equal(barrett.job, 'Hero');
  assert.deepEqual(barrett.skills.map(skill => [skill.name, skill.cost, skill.cooldown, skill.classes, skill.target]), [
    ['Gatling Gun', ['random'], 0, ['Physical','Instant'], 'randomEnemy'],
    ['Catastrophe', ['random','random','random'], 0, ['Physical','Instant'], 'enemy'],
    ['Tetra Disaster (Summon)', ['vitality','strength','intelligence'], 4, ['Physical','Instant','Bypassing','Uncounterable','Unreflectable'], 'enemies'],
    ['Steelskin', ['random','random'], 4, ['Tactical','Instant'], 'self'],
  ]);
  assert.equal(barrett.skills[3].swap.name, 'Lifesaver');
  assert.deepEqual(barrett.skills[3].swap.cost, ['random']);
});

test('Gatling repeats both shots on consecutive turns and passing breaks the streak', () => {
  const { game, source } = setup();
  assert.deepEqual(hits(cast(game, 0)), [10, 5]);
  assert.equal(source.limit, 10, 'one charge for both shots');
  pairOfTurns(game);
  assert.deepEqual(hits(cast(game, 0)), [10, 5, 10, 5]);
  E.endTurn(game);
  assert.equal(source.consecutivePairs, 2);
  E.endTurn(game);
  assert.equal(source.consecutivePairs, 2, 'an enemy turn does not reset the streak');
  E.endTurn(game);
  assert.equal(source.consecutivePairs, 0, 'ending Barrett’s turn without a skill clears the streak');
  E.endTurn(game);
  assert.deepEqual(hits(cast(game, 0)), [10, 5]);
});

test('using another Barrett skill clears Gatling Gun’s streak immediately', () => {
  const { game, source } = setup();
  cast(game, 0);
  pairOfTurns(game);
  cast(game, 0);
  pairOfTurns(game);
  assert.equal(source.consecutivePairs, 2);
  cast(game, 3, 0, him);
  assert.equal(source.consecutivePairs, 0);
  pairOfTurns(game);
  assert.deepEqual(hits(cast(game, 0)), [10, 5]);
});

test('the Limit caps at 50, needs 30 more from harmful skills and enemy damage, and Catastrophe empties it', () => {
  const { game, source } = setup();
  source.limit = 40;
  assert.deepEqual(hits(cast(game, 0)), [10, 5]);
  assert.equal(source.limit, 50);
  assert.equal(E.limitBreak(source), false);
  E.endTurn(game);
  assert.deepEqual(hits(cast(game, 0, 0, him)), [20]);
  assert.equal(source.limitOverflow, 10);
  E.endTurn(game);
  cast(game, 0);
  E.endTurn(game);
  cast(game, 0, 0, him);
  E.endTurn(game);
  assert.equal(E.limitBreak(source), true);
  assert.deepEqual(hits(cast(game, 1)), [50]);
  assert.deepEqual([source.limit, source.limitOverflow, E.limitBreak(source)], [0, 0, false]);
});

test('Tetra Disaster requires Limit Break, bypasses invulnerability, counters, and reflection, and spends all charge', () => {
  const { game, source, enemies } = setup();
  source.limit = 50;
  source.limitOverflow = 20;
  assert.match(E.usable(game, source, 2).reason, /Limit Break/);
  source.limitOverflow = 30;
  for (const [slot, kind] of ['invulnerable', 'counter', 'reflect'].entries()) {
    enemies[slot].statuses.push({ kind, until: 2, casterSide: 1, casterSlot: slot, action: 'Instant' });
  }
  const events = cast(game, 2);
  assert.equal(events.find(event => event.type === 'cast').cinematic, 'tetra-disaster');
  assert.deepEqual(hits(events), [35, 35, 35]);
  assert.deepEqual(enemies.map(unit => unit.hp), [65, 65, 65]);
  E.endTurn(game);
  assert.ok(enemies.every(unit => E.stunned(game, unit)));
  E.endTurn(game);
  assert.ok(enemies.every(unit => !E.stunned(game, unit)));
  assert.equal(source.hp, 100);
  assert.deepEqual([source.limit, source.limitOverflow], [0, 0]);
});

test('Steelskin has permanent defense and temporarily becomes Lifesaver, whose taunt redirects harmful choices', () => {
  const { game, source, enemies } = setup();
  cast(game, 3, 0, him);
  assert.equal(E.statusesOf(game, source, 'defense')[0].left, 20);
  assert.equal(E.statusesOf(game, source, 'defense')[0].permanent, true);
  assert.equal(E.statusesOf(game, source, 'reduce')[0].unpierceable, true);
  assert.equal(E.statusesOf(game, source, 'reduce')[0].percent, 50);
  pairOfTurns(game);
  assert.equal(E.effectiveSkill(game, source, 3).name, 'Lifesaver');
  cast(game, 3);
  E.endTurn(game);
  for (const enemy of enemies) assert.deepEqual(E.targets(game, enemy, 0).candidates, [source]);
  E.endTurn(game);
  pairOfTurns(game);
  assert.equal(E.effectiveSkill(game, source, 3).name, 'Steelskin');
  assert.equal(E.statusesOf(game, source, 'reduce').length, 0);
  assert.equal(E.statusesOf(game, source, 'defense')[0].left, 20);
});

test('Barrett is available with fresh mission progress', () => {
  assert.equal(barrett.mission, undefined);
  assert.equal(M.unlocked(M.fresh(), barrett), true);
  assert.ok(!M.list(roster).some(({ fighter }) => fighter === barrett));
});

test('art, news, editor, Character Maker and sprites all use the supplied kit', () => {
  const read = name => fs.readFileSync(path.join(folder, name));
  assert.equal(barrett.sprite.faces,'right');
  assert.equal(barrett.sprite.facing,undefined);
  for (const [name,count] of Object.entries(barrett.sprite.frames)) {
    const png=read(`${barrett.sprite.base}${name}.png`);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[(barrett.sprite.overlays[name]?.w || 168) * count,barrett.sprite.overlays[name]?.h || 172],name);
  }
  for (const picture of [barrett.portrait,barrett.render,barrett.passive.icon,...C.allSkills(barrett).map(skill=>skill.icon)]) {
    const png=read(picture);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],picture.includes('full-body')?[464,580]:[144,144]);
    const mapping=read('smooth-art.js').toString().split('\n').find(line=>line.includes(path.basename(picture)));
    assert.ok(read(`art/${mapping.split("'")[3]}`).length>1000);
  }
  for (const skill of C.allSkills(barrett)) {
    const problems=[];
    const result=C.cleanSkill(C.skillToBody(skill),skill.id,problems,barrett.passive,skill);
    assert.deepEqual(problems,[]);
    assert.deepEqual(result,skill);
  }
  assert.ok(read('art/sprites/barrett-wallace-tetra-disaster.mp4').length>50_000);
  assert.doesNotMatch(read('editor.cjs').toString(), /ADMIN_UNLOCKED_FROM_THE_START = .*'barrett-wallace'/);
  assert.equal(news.find(post=>post.key==='ff-arena-barrett-free').sections[0].character,barrett.id);
  assert.equal(new Set(news.map(post=>post.id)).size,news.length);
});
