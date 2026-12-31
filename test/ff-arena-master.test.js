'use strict';

// Master (kito, Dec 29): the Black Belt's class change. His kit from kito's kit sheet, with kito's notes: Reflecting
// Strike's mark is hidden but the reflect on him shows; Retaliatory Strikes costs 1 random Aether during Awakening Breath;
// his mission is 5 wins with the Black Belt. His art in both settings and his two sets of battle frames.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const missions = require('../prototypes/final-fantasy-arena/missions');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const master = roster.find(fighter => fighter.id === 'master');
const REFLECT = 0, BREATH = 1, RETALIATE = 2, GUARD = 3;

function setup(enemies = ['warrior', 'black-mage', 'white-mage'], mates = ['master', 'monk', 'thief']) {
  const game = engine.create({ teams: [mates, enemies], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, him: game.teams[0][0], foes: game.teams[1] };
}
function cast(game, slot, skill, target, target2) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target, target2 }], engine.autoPayment(game.aether[source.side], costs));
}
const pass = game => engine.endTurn(game);
const foe = slot => ({ side: 1, slot });
const ally = slot => ({ side: 0, slot });
const me = ally(0);
const ids = list => list.map(status => status.kind);

test('the Master is a Job with the kit on kito\'s sheet, unlocked through the Black Belt', () => {
  assert.equal(master.name, 'Master (FFI)');
  assert.equal(master.job, 'Job');
  assert.equal(master.group, 'job');
  const line = s => `${s.name}|${s.cost.join('+') || 'none'}|${s.cooldown}|${s.classes.join(',')}`;
  assert.deepEqual(master.skills.map(line), [
    'Reflecting Strike|vitality+random|1|Physical,Instant',
    'Awakening Breath|wisdom|4|Tactical,Instant',
    'Retaliatory Strikes|random+random|3|Physical,Instant',
    'Evasion Guard|vitality|2|Physical,Instant,Invisible',
  ]);
  assert.equal(master.passive, undefined);
  assert.deepEqual(master.mission, { id: 'master', minLevel: 1, name: 'The Fruits Of My Training', wins: 5, characters: ['monk'], modes: ['ranked', 'quick'], text: master.mission.text });
  assert.match(master.skills[BREATH].description, /Retaliatory Strikes costs 1 random Aether/);
  assert.ok(roster.indexOf(master) === roster.findIndex(f => f.id === 'ninja') + 1, 'after the Ninja');
});

test('his mission: 5 wins with the Black Belt on the team', () => {
  const state = missions.fresh();
  const play = (won, team = ['monk', 'warrior', 'thief']) => missions.recordBattle(state, { roster, team, won, mode: 'ranked' });
  for (let i = 0; i < 4; i++) play(true);
  play(false);
  play(true, ['warrior', 'thief', 'red-mage']);
  assert.deepEqual(missions.progress(state, master), { count: 4, goal: 5, done: false });
  play(true);
  assert.equal(missions.unlocked(state, master), true);
});

test('Reflecting Strike: 30 damage, a hidden mark, and the next enemy harmful skill on him goes to the marked enemy', () => {
  const { game, him, foes } = setup();
  cast(game, 0, REFLECT, foe(1));
  assert.equal(foes[1].hp, 70);
  // kito: "the mark is invisible ... the fact that he used the skill is not": the enemy team sees the reflect on him,
  // not the mark on their Black Mage.
  assert.deepEqual(ids(engine.effectsOn(game, foes[1], 1)), []);
  assert.deepEqual(ids(engine.effectsOn(game, foes[1], 0)), ['reflectMark']);
  assert.deepEqual(ids(engine.effectsOn(game, him, 1)), ['reflect']);
  pass(game);
  // The Warrior's Sword Slash on the Master lands on the marked Black Mage instead.
  const events = cast(game, 0, 0, me);
  assert.equal(him.hp, 100);
  assert.ok(foes[1].hp < 70, 'the marked Black Mage takes it');
  assert.ok(events.some(event => event.type === 'reflected' && event.to.slot === 1));
  // Only the first one.
  pass(game); pass(game);
  assert.deepEqual(ids(engine.effectsOn(game, him, 0)), []);
});

test('Reflecting Strike\'s reflect does nothing once the marked enemy is down', () => {
  const { game, him, foes } = setup();
  cast(game, 0, REFLECT, foe(1));
  foes[1].hp = 0; foes[1].alive = false;
  pass(game);
  cast(game, 0, 0, me);
  assert.ok(him.hp < 100, 'nobody marked to send it to: it hits him');
});

test('Awakening Breath: 2 turns of ignoring non-damage effects, +5 damage, no dropping below 1 health, cheaper skills, usable while stunned', () => {
  const { game, him, foes } = setup(['black-mage', 'warrior', 'white-mage']);
  pass(game);
  // Black Mage's Sleep stuns him.
  cast(game, 0, 3, me);
  pass(game);
  assert.equal(engine.stunned(game, him), true);
  assert.equal(engine.usable(game, him, REFLECT).ok, false);
  assert.equal(engine.usable(game, him, BREATH).ok, true, 'usable while stunned');
  cast(game, 0, BREATH, me);
  assert.equal(engine.stunned(game, him), false, 'the sleep is ignored now');
  assert.deepEqual(engine.effectiveSkill(game, him, REFLECT).cost, ['random', 'random']);
  assert.deepEqual(engine.effectiveSkill(game, him, RETALIATE).cost, ['random']);
  him.hp = 5;
  pass(game);
  cast(game, 1, 0, me); // Sword Slash
  assert.equal(him.hp, 1, 'cannot be reduced below 1');
  pass(game);
  cast(game, 0, REFLECT, foe(2));
  assert.equal(foes[2].hp, 65, '30 + 5');
  pass(game); pass(game); pass(game);
  // Over after 2 turns.
  assert.deepEqual(engine.effectiveSkill(game, him, REFLECT).cost, ['vitality', 'random']);
});

test('Retaliatory Strikes: 20 defense on his team; an enemy using a skill on a guarded ally takes 15, once', () => {
  const { game, foes } = setup(['warrior', 'black-mage', 'white-mage']);
  const mates = game.teams[0];
  cast(game, 0, RETALIATE, me);
  for (const unit of mates) assert.equal(engine.statusesOf(game, unit, 'defense')[0].left, 20);
  pass(game);
  // The Warrior hits the Black Belt: 15 back, once.
  const events = cast(game, 0, 0, ally(1));
  assert.ok(events.some(event => event.type === 'retaliate'));
  assert.equal(foes[0].hp, 85);
  pass(game); pass(game);
  cast(game, 0, 0, ally(2));
  assert.equal(foes[0].hp, 85, 'once per enemy');
});

test('Retaliatory Strikes: no damage back for an attack on an ally whose defense is gone', () => {
  const { game, foes } = setup(['warrior', 'black-mage', 'white-mage']);
  cast(game, 0, RETALIATE, me);
  const thief = game.teams[0][2];
  engine.statusesOf(game, thief, 'defense')[0].left = 0;
  engine.statusesOf(game, thief, 'defense')[0].until = game.turn;
  pass(game);
  cast(game, 0, 0, ally(2));
  assert.equal(foes[0].hp, 100);
});

test('Evasion Guard: invisible; the next physical skill on them misses and its user takes 15; any class during Awakening Breath', () => {
  const { game, foes } = setup(['warrior', 'black-mage', 'white-mage']);
  const monk = game.teams[0][1];
  cast(game, 0, GUARD, ally(1));
  assert.deepEqual(ids(engine.effectsOn(game, monk, 1)), [], 'hidden from the enemy');
  pass(game);
  // A Magical skill gets through.
  cast(game, 1, 0, ally(1));
  assert.ok(monk.hp < 100);
  pass(game); pass(game);
  // Physical: misses, 15 back.
  const { game: g2, foes: f2 } = setup(['warrior', 'black-mage', 'white-mage']);
  cast(g2, 0, GUARD, ally(1));
  pass(g2);
  const events = cast(g2, 0, 0, ally(1));
  assert.equal(g2.teams[0][1].hp, 100);
  assert.equal(f2[0].hp, 85);
  assert.ok(events.some(event => event.type === 'countered' && event.miss && event.owner.slot === 0));
  // With Awakening Breath, a Magical skill misses too.
  const { game: g3, foes: f3 } = setup(['black-mage', 'warrior', 'white-mage']);
  cast(g3, 0, BREATH, me);
  pass(g3); pass(g3);
  cast(g3, 0, GUARD, ally(1));
  pass(g3);
  cast(g3, 0, 0, ally(1)); // Fire
  assert.equal(g3.teams[0][1].hp, 100);
  assert.equal(f3[0].hp, 80, '15 + 5 from Awakening Breath');
});

test('his pictures come in Pixel and Smooth, and every battle frame strip is there', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  const pictures = [master.portrait, master.render, ...master.skills.map(skill => skill.icon)];
  for (const picture of pictures) {
    assert.ok(fs.existsSync(path.join(folder, picture)), picture);
    const name = path.basename(picture);
    const match = new RegExp(`'${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}': '([^']+)'`).exec(smooth);
    assert.ok(match, `${name} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
  const { sprite } = master;
  for (const [name, count] of Object.entries(sprite.frames)) {
    const file = path.join(folder, `${sprite.base}${name}.png`);
    assert.ok(fs.existsSync(file), file);
    const png = fs.readFileSync(file);
    assert.equal(png.readUInt32BE(16), sprite.w * count, `${name} width`);
    assert.equal(png.readUInt32BE(20), sprite.h, `${name} height`);
  }
  // The blue-aura set for Awakening Breath, and the animations his skills play.
  assert.equal(sprite.dual, 'awakening');
  for (const name of ['idle', 'walk', 'move', 'hurt', 'victory', 'ko', 'palm', 'barrier', 'guard']) assert.ok(sprite.frames[`${name}2`], `${name}2`);
  for (const skill of master.skills) for (const anim of [skill.anim, skill.windup, skill.counterAnim].filter(Boolean)) assert.ok(sprite.frames[anim], anim);
});

test('the news post shows the Master and the Ninja\'s new mission', () => {
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-master');
  assert.ok(post);
  assert.deepEqual(post.sections.map(section => section.character), ['master', 'ninja']);
  assert.match(post.paragraphs.join(' '), /5 battles with the Black Belt/);
  assert.match(post.paragraphs.join(' '), /Ninja's mission is now 5 wins with the Thief/);
});
