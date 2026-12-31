'use strict';

// Knight (kito, Dec 29): the Warrior's class change. His kit from kito's kit sheet; his shield thrown means no Shield Slam,
// no Shield Guard and no defense from Sword Lunge, and battle frames without a shield; when a skill misses him he dodges
// it (kito: "use the bottom row for if he dodges an attack", with a shieldless row too, played as the attack comes in).
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const missions = require('../prototypes/final-fantasy-arena/missions');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const knight = roster.find(fighter => fighter.id === 'knight');
const LUNGE = 0, SLAM = 1, THROW = 2, GUARD = 3;

// `roll` is what the battle's random numbers give: 0.99 never passes Ruse's 20% chance, 0 always does.
function setup(enemies = ['warrior', 'black-mage', 'white-mage'], mates = ['knight', 'monk', 'thief']) {
  const dice = { roll: 0.99 };
  const game = engine.create({ teams: [mates, enemies], roster, random: () => dice.roll });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, dice, him: game.teams[0][0], foes: game.teams[1] };
}
function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const pass = game => engine.endTurn(game);
const foe = slot => ({ side: 1, slot });
const ally = slot => ({ side: 0, slot });
const me = ally(0);
const turn = (game, slot, skill, target) => { const events = cast(game, slot, skill, target); events.push(...pass(game)); return events; };
// One of his turns, then the enemy passes: back to him.
const round = (game, skill, target) => { cast(game, 0, skill, target); pass(game); pass(game); };

test('the Knight is a Job with the kit on kito\'s sheet, unlocked through the Warrior', () => {
  assert.equal(knight.name, 'Knight (FFI)');
  assert.equal(knight.job, 'Job');
  assert.equal(knight.group, 'job');
  const line = s => `${s.name}|${s.cost.join('+') || 'none'}|${s.cooldown}|${s.classes.join(',')}`;
  assert.deepEqual(knight.skills.map(line), [
    'Sword Lunge|strength|0|Physical,Instant',
    'Shield Slam|vitality+strength|2|Physical,Instant',
    'Shield Throw|vitality|2|Physical,Instant',
    'Shield Guard|random|2|Tactical,Instant',
  ]);
  assert.equal(knight.passive.name, 'Ruse');
  assert.equal(knight.passive.ruse, 3);
  assert.equal(knight.passive.description, 'After Knight uses 3 new skills, the next enemy harmful skill used on him will miss. This effect cannot stack.');
  assert.deepEqual(knight.passive.classes, ['Passive', 'Instant']);
  assert.deepEqual(knight.mission, { id: 'knight', minLevel: 1, name: 'Power Isn\'t Everything', wins: 5, characters: ['warrior'], modes: ['ranked', 'quick'], text: knight.mission.text });
  assert.ok(roster.indexOf(knight) === roster.findIndex(f => f.id === 'master') + 1, 'after the Master');
});

test('his mission: 5 wins with the Warrior on the team', () => {
  const state = missions.fresh();
  const play = (won, team = ['warrior', 'monk', 'thief']) => missions.recordBattle(state, { roster, team, won, mode: 'ranked' });
  for (let i = 0; i < 4; i++) play(true);
  play(false);
  play(true, ['monk', 'thief', 'red-mage']);
  assert.deepEqual(missions.progress(state, knight), { count: 4, goal: 5, done: false });
  play(true);
  assert.equal(missions.unlocked(state, knight), true);
});

test('Sword Lunge: 15 damage, a taunt for 1 turn, and 15 defense while he has his shield', () => {
  const { game, him, foes } = setup();
  turn(game, 0, LUNGE, foe(0));
  assert.equal(foes[0].hp, 85);
  assert.equal(engine.statusesOf(game, him, 'defense')[0].left, 15);
  // The taunted Warrior can only aim harmful skills at the Knight; the Black Mage still can at anyone.
  assert.deepEqual(engine.targets(game, foes[0], 0).candidates.map(u => u.slot), [0]);
  assert.equal(engine.targets(game, foes[1], 0).candidates.length, 3);
  // Helpful skills aren't held back.
  assert.equal(engine.usable(game, foes[0], 3).ok, true);
  pass(game);
  assert.equal(engine.statusesOf(game, foes[0], 'taunt').length, 0, 'gone at the start of his next turn');
});

test('a taunt on a skill that hits the whole team: only the Knight is hit', () => {
  const { game, him, foes } = setup(['kraken', 'black-mage', 'white-mage']);
  turn(game, 0, LUNGE, foe(0));
  const waterga = game.teams[1][0].fighter.skills.findIndex(skill => skill.target === 'enemies');
  assert.ok(waterga >= 0);
  assert.deepEqual(engine.targets(game, foes[0], waterga).candidates.map(u => u.slot), [0]);
  assert.ok(him);
});

test('Shield Throw: 20 damage, silence, cancels their non-Instant harmful skills, then bounces to another enemy', () => {
  const { game, him, foes } = setup(['vampire-lord', 'black-mage', 'white-mage']);
  pass(game);
  // The Vampire Lord's Vampire Claw (Control) holds the Black Belt.
  cast(game, 0, 0, ally(1));
  pass(game);
  assert.ok(engine.statusesOf(game, game.teams[0][1], 'channel').length, 'the claw holds him');
  const events = cast(game, 0, THROW, foe(0));
  assert.equal(foes[0].hp, 80);
  assert.ok(engine.statusesOf(game, foes[0], 'silence').length);
  assert.ok(events.some(e => e.type === 'cancel' && e.why === 'cancelled'));
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'channel').length, 0, 'the claw is cancelled');
  // No shield until his next turn is over: no Shield Slam or Shield Guard, no defense from Sword Lunge.
  assert.equal(engine.modeStacks(game, him, 'shieldless'), 1);
  pass(game); pass(game);
  assert.equal(engine.usable(game, him, SLAM).ok, false);
  assert.match(engine.usable(game, him, SLAM).reason, /shield/);
  assert.equal(engine.usable(game, him, GUARD).ok, false);
  assert.equal(engine.effectiveSkill(game, him, LUNGE).effects.some(e => e.type === 'defense'), false);
  // As he ends this turn the shield bounces to a different enemy (kito: "only 10 damage and silence ... without cancelling").
  const later = cast(game, 0, LUNGE, foe(0));
  const bounce = later.find(e => e.type === 'cast' && e.bounced);
  assert.ok(bounce, 'it bounces');
  assert.notEqual(bounce.targets[0].slot, 0);
  const second = foes[bounce.targets[0].slot];
  assert.equal(second.hp, 90);
  assert.ok(engine.statusesOf(game, second, 'silence').length);
  assert.equal(later.filter(e => e.type === 'cancel' && e.why === 'cancelled').length, 0, 'the bounce cancels nothing');
  assert.equal(engine.statusesOf(game, him, 'defense').length, 0, 'Sword Lunge without the shield gives no defense');
  pass(game);
  assert.equal(engine.modeStacks(game, him, 'shieldless'), 0, 'his shield is back');
  pass(game);
  assert.equal(engine.effectiveSkill(game, him, LUNGE).effects.some(e => e.type === 'defense'), true);
});

test('Shield Throw countered: nothing lands, he keeps his shield and nothing bounces', () => {
  const { game, him } = setup(['master', 'black-mage', 'white-mage']);
  pass(game);
  cast(game, 0, 3, foe(0)); // Evasion Guard on the Master himself (invisible)
  pass(game);
  const events = cast(game, 0, THROW, foe(0));
  assert.ok(events.some(e => e.type === 'countered'));
  assert.equal(engine.modeStacks(game, him, 'shieldless'), 0);
  assert.equal(engine.statusesOf(game, him, 'bounce').length, 0);
});

test('Shield Slam: 35 damage, stuns harmful skills, and the first enemy skill on him misses', () => {
  const { game, him, foes, dice } = setup();
  cast(game, 0, SLAM, foe(1));
  pass(game);
  assert.equal(foes[1].hp, 65);
  assert.equal(engine.usable(game, foes[1], 0).ok, false, 'the Black Mage\'s harmful skills are stunned');
  const events = cast(game, 0, 0, me);
  assert.ok(events.some(e => e.type === 'dodge' && e.target.side === 0 && e.target.slot === 0));
  assert.equal(him.hp, 100);
  // Used up: the next skill on him lands.
  cast(game, 2, 0, me);
  assert.ok(dice);
  assert.ok(him.hp < 100);
});

test("Shield Slam's miss doesn't stack with one he already holds from Ruse", () => {
  const { game, him } = setup();
  round(game, LUNGE, foe(1)); round(game, LUNGE, foe(1)); round(game, LUNGE, foe(1));
  const held = engine.statusesOf(game, him, 'ruse');
  assert.equal(held.length, 1);
  assert.equal(held[0].untilUsed, true);
  cast(game, 0, SLAM, foe(1));
  assert.equal(engine.statusesOf(game, him, 'ruse').length, 1, 'still one');
  pass(game);
  cast(game, 0, 0, me);
  assert.equal(him.hp, 100, 'the first one misses');
  cast(game, 2, 0, me);
  assert.ok(him.hp < 100, 'the second one lands');
});

test('Ruse: after 3 new skills, the next enemy harmful skill used on him misses (only him), and it stays until then', () => {
  const { game, him, foes } = setup(['kraken', 'black-mage', 'white-mage']);
  round(game, GUARD, me);
  assert.equal(him.ruseCount, 1);
  assert.equal(engine.statusesOf(game, him, 'ruse').length, 0);
  round(game, LUNGE, foe(1));
  cast(game, 0, LUNGE, foe(1));
  pass(game);
  assert.equal(him.ruseCount, 0);
  assert.equal(engine.statusesOf(game, him, 'ruse').length, 1, 'he holds the miss');
  // Nothing on him that turn: it stays.
  pass(game);
  assert.equal(engine.statusesOf(game, him, 'ruse').length, 1, 'still held a turn later');
  // While he holds it, his new skills don't count toward another (it can't stack).
  cast(game, 0, LUNGE, foe(1));
  assert.equal(him.ruseCount, 0);
  pass(game);
  const waterga = foes[0].fighter.skills.findIndex(skill => skill.target === 'enemies');
  const events = cast(game, 0, waterga, me);
  const dodge = events.find(e => e.type === 'dodge');
  assert.ok(dodge && dodge.all === false, 'it misses him, and still hits his team');
  assert.equal(him.hp, 100);
  assert.ok(game.teams[0][1].hp < 100);
  assert.equal(engine.statusesOf(game, him, 'ruse').length, 0, 'used up');
});

test('Shield Guard: 50% unpierceable damage reduction on his whole team for 1 turn', () => {
  const { game, him } = setup(['ninja', 'black-mage', 'white-mage']);
  turn(game, 0, GUARD, me);
  for (const unit of game.teams[0]) assert.equal(engine.statusesOf(game, unit, 'reduce')[0].percent, 50);
  cast(game, 0, 1, ally(1)); // Shuriken: 20 piercing damage.
  assert.equal(game.teams[0][1].hp, 90, 'the unpierceable reduction halves the hit');
  assert.ok(him);
});

test('his pictures: pixel and smooth face, skills, Ruse and full body; battle frames with and without his shield', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  for (const file of [knight.portrait, knight.render, knight.passive.icon, ...knight.skills.map(s => s.icon)]) {
    assert.ok(fs.existsSync(path.join(folder, file)), file);
    const name = path.basename(file);
    const match = smooth.match(new RegExp(`'${name.replace('.', '\\.')}': '([^']+)'`));
    assert.ok(match, `${name} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
  const { frames, base } = knight.sprite;
  for (const name of Object.keys(frames)) assert.ok(fs.existsSync(path.join(folder, `${base}${name}.png`)), name);
  for (const name of ['idle', 'move', 'walk', 'hurt', 'victory', 'lunge', 'dodge']) assert.ok(frames[`${name}2`], `${name} without his shield`);
  assert.equal(knight.sprite.dual, 'shieldless');
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /case 'dodge':/);
  assert.match(app, /dodgeNow/, 'he dodges as the attack comes in');
  // Bumped since by later sprite changes (the Black Wizard's sheets).
  assert.doesNotMatch(app, /SPRITE_VERSION = 'knight-1'/);
});

test('the held news post has the Knight', () => {
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-knight');
  assert.ok(post);
  assert.deepEqual(post.sections, [{ character: 'knight' }, { character: 'monk' }]);
  assert.match(post.paragraphs.join(' '), /combo points now show/);
  assert.match(post.paragraphs.join(' '), /5 battles with the Warrior/);
  assert.match(post.paragraphs.join(' '), /faces the enemy team in every animation/);
  assert.match(post.paragraphs.join(' '), /face picture is a close-up/);
});

test('kito\'s fixes in this update: combo points on the portrait, tooltips beside effects, a clearer description font', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  // The classic card shows the passive's counter now, and the phone card no longer hides it.
  assert.match(app, /rankHat\(fighterUnit\.side\), passiveBadge\(fighterUnit\), hpBox\(fighterUnit\)/);
  assert.match(css, /\.pb \.pb-card \.ff-badge, \.cl \.cl-card \.ff-badge \{\n  display: inline-flex;/);
  assert.match(app, /number\(event\.target, `COMBO \$\{event\.combo\}`/);
  // Tooltips on every layout's effect icons and portraits.
  assert.equal((app.match(/\(\) => statusTip\(status, left\)/g) || []).length, 3);
  assert.equal((app.match(/withPortraitTip\(/g) || []).length, 3, "the wide, phone and classic cards");
  // Descriptions in Atkinson Hyperlegible, bundled with its licence.
  assert.match(css, /\.ff-rich, \.ff-rich \* \{ font-family: 'Atkinson Hyperlegible'/);
  for (const file of ['atkinson-hyperlegible-latin-400-normal.woff2', 'atkinson-hyperlegible-latin-700-normal.woff2', 'AtkinsonHyperlegible-OFL.txt']) {
    assert.ok(fs.existsSync(path.join(folder, 'fonts', file)), file);
  }
});
