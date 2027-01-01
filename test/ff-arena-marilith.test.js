'use strict';

// Marilith (kito, Dec 27): Sword Slash, Coil, Flame Sword, Slither Away and Wrath of a Snake, her mission and her art.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
// Passes the turn. Effects from earlier turns act as their user ends a turn (kito, Dec 29), so the new side's
// effects act here too, as if it ended its turn: these tests check what the effects do, and
// ff-arena-tick-timing.test.js checks when.
function nextTurn(game) {
  const events = engine.endTurn(game);
  return game.winner === null ? events.concat(engine.execute(game, [], [])) : events;
}
const missions = require('../prototypes/final-fantasy-arena/missions');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const marilith = roster.find(fighter => fighter.id === 'marilith');
const SLASH = 0, COIL = 1, FLAME = 2, SLITHER = 3;

function setup(enemies = ['warrior', 'white-mage', 'black-mage']) {
  const game = engine.create({ teams: [['marilith', 'warrior', 'monk'], enemies], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 10;
  return { game, her: game.teams[0][0], foes: game.teams[1] };
}
function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const round = game => { nextTurn(game); return nextTurn(game); };
const foe = slot => ({ side: 1, slot });
const hp = units => units.map(unit => unit.hp);

test('Marilith is a Boss with the kit kito wrote, unlocked by 10 wins with Lich including 4 in a row', () => {
  assert.equal(marilith.name, 'Marilith (FFI)');
  assert.equal(marilith.job, 'Boss');
  assert.equal(marilith.group, 'villain');
  assert.deepEqual(marilith.skills.map(s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}`), [
    'Sword Slash|random|0|Physical,Instant',
    'Coil|strength+random|2|Physical,Control,Bypassing',
    'Flame Sword|strength+strength|3|Tactical,Instant',
    'Slither Away|random|4|Tactical,Instant',
  ]);
  assert.equal(marilith.passive.name, 'Wrath of a Snake');
  assert.deepEqual(marilith.mission, { id: 'marilith', minLevel: 11, name: 'The Snake Queen', wins: 10, streak: 4, characters: ['lich'],
    text: marilith.mission.text });
  // kito, Dec 28: "Move Marilith before Tiamat", then Kraken between them.
  const ids = roster.map(f => f.id);
  assert.ok(ids.indexOf('marilith') < ids.indexOf('tiamat'));
});

test('Sword Slash deals piercing damage now and on each of the next two turns', () => {
  const { game, foes } = setup();
  foes[0].statuses.push({ kind: 'reduce', amount: 10, until: 99 });
  const events = cast(game, 0, SLASH, foe(0));
  assert.equal(events.some(event => event.type === 'crit'), false);
  assert.deepEqual(hp(foes), [95, 100, 100]);
  round(game);
  assert.deepEqual(hp(foes), [90, 100, 100]);
  round(game);
  assert.deepEqual(hp(foes), [85, 100, 100]);
  round(game);
  assert.deepEqual(hp(foes), [85, 100, 100]);
});

test('Sword Slash follow-ups refresh on the same enemy and can run on different enemies', () => {
  const { game, foes } = setup();
  cast(game, 0, SLASH, foe(0));
  round(game);
  cast(game, 0, SLASH, foe(0));
  round(game);
  assert.deepEqual(hp(foes), [80, 100, 100]);
  cast(game, 0, SLASH, foe(1));
  round(game);
  assert.deepEqual(hp(foes), [75, 90, 100]);
  round(game);
  assert.deepEqual(hp(foes), [75, 85, 100]);
});

test('Flame Sword deals affliction damage to all enemies and burns twice after the initial hit', () => {
  const { game, her, foes } = setup();
  assert.equal(engine.targets(game, her, SLASH).mode, 'one');
  cast(game, 0, FLAME);
  round(game);
  assert.equal(engine.targets(game, her, SLASH).mode, 'all');
  foes[1].statuses.push({ kind: 'reduce', amount: 15, until: 99 });
  const events = cast(game, 0, SLASH);
  assert.ok(events.filter(event => event.type === 'damage').every(event => event.affliction));
  assert.deepEqual(hp(foes), [90, 90, 90]);
  assert.ok(foes.every(unit => !engine.has(game, unit, 'bleed')));
  round(game);
  assert.equal(engine.targets(game, her, SLASH).mode, 'one');
  assert.deepEqual(hp(foes), [85, 85, 85]);
  round(game);
  assert.deepEqual(hp(foes), [80, 80, 80]);
  round(game);
  assert.deepEqual(hp(foes), [80, 80, 80]);
});

test('Reapplying Flame Sword burn refreshes it without stacking', () => {
  const { game, her, foes } = setup();
  cast(game, 0, FLAME);
  round(game);
  cast(game, 0, SLASH);
  her.statuses.find(status => status.mode === 'flame-sword').until += 2;
  round(game);
  cast(game, 0, SLASH);
  assert.deepEqual(hp(foes), [75, 75, 75]);
  round(game);
  assert.deepEqual(hp(foes), [70, 70, 70]);
  round(game);
  assert.deepEqual(hp(foes), [65, 65, 65]);
  round(game);
  assert.deepEqual(hp(foes), [65, 65, 65]);
});

test('Wrath boosts only the opening hit of either version of Sword Slash', () => {
  for (const flame of [false, true]) {
    const { game, her, foes } = setup();
    her.wrath = 5;
    if (flame) {
      cast(game, 0, FLAME);
      round(game);
    }
    cast(game, 0, SLASH, flame ? undefined : foe(0));
    const afterHit = flame ? 65 : 70;
    assert.equal(foes[0].hp, afterHit);
    round(game);
    assert.equal(foes[0].hp, afterHit - 5);
    round(game);
    assert.equal(foes[0].hp, afterHit - 10);
  }
});

test('Coil hits every turn and goes through invulnerability (Bypassing)', () => {
  const { game, foes } = setup();
  foes[0].statuses.push({ kind: 'invulnerable', until: 3 });
  assert.ok(engine.targets(game, game.teams[0][0], COIL).candidates.includes(foes[0]));
  cast(game, 0, COIL, foe(0));
  assert.equal(foes[0].hp, 90);
  for (let i = 1; i <= 5; i++) { round(game); assert.equal(foes[0].hp, 90 - 10 * i); }
});

test('Coil ends if Marilith is stunned, put to sleep or dies', () => {
  for (const how of ['stun', 'sleep', 'die']) {
    const { game, her, foes } = setup();
    cast(game, 0, COIL, foe(0));
    nextTurn(game);
    if (how === 'stun') cast(game, 2, 1, { side: 0, slot: 0 }); // Black Mage's Ice
    if (how === 'sleep') cast(game, 2, 3, { side: 0, slot: 0 }); // Black Mage's Sleep
    if (how === 'die') { her.hp = 10; cast(game, 0, 1, { side: 0, slot: 0 }); } // Warrior's Sword Stab
    assert.equal(engine.has(game, foes[0], 'channel'), false, how);
    nextTurn(game);
    assert.equal(foes[0].hp, 90, `${how}: no more hits`);
  }
});

test('Coil is on one enemy at a time: using it on another ends the first', () => {
  const { game, foes } = setup();
  cast(game, 0, COIL, foe(0));
  round(game); round(game); round(game);
  assert.equal(foes[0].hp, 60);
  cast(game, 0, COIL, foe(1));
  assert.equal(engine.has(game, foes[0], 'channel'), false);
  assert.equal(foes[1].hp, 90);
  round(game);
  assert.deepEqual(hp(foes), [60, 80, 100]);
});

test('Coil can\'t be removed by helpful effects (Cleanse, Regen)', () => {
  const { game, foes } = setup(['red-mage', 'white-mage', 'black-mage']);
  cast(game, 0, COIL, foe(1));
  nextTurn(game);
  cast(game, 1, 1); // Regen on the whole team
  nextTurn(game);
  assert.equal(engine.has(game, foes[1], 'channel'), true);
  nextTurn(game);
  cast(game, 0, 1, foe(1)); // Cure cleanses afflictions
  assert.equal(engine.has(game, foes[1], 'channel'), true);
  assert.ok(foes[1].statuses.filter(status => status.kind === 'channel').every(status => status.uncleansable));
});

test('Slither Away makes her invulnerable for 1 turn', () => {
  const { game, her } = setup();
  cast(game, 0, SLITHER);
  nextTurn(game);
  assert.equal(engine.invulnerable(game, her), true);
  assert.equal(engine.targets(game, game.teams[1][0], 0).candidates.includes(her), false);
  nextTurn(game);
  assert.equal(engine.invulnerable(game, her), false);
});

test('Wrath of a Snake: each enemy skill that damages her adds a stack, +5 to all her damage, up to 5', () => {
  const { game, her, foes } = setup();
  nextTurn(game);
  cast(game, 0, 0, { side: 0, slot: 0 }); // Warrior's Sword Slash: 20
  assert.equal(her.wrath, 1);
  assert.equal(her.hp, 80);
  nextTurn(game);
  cast(game, 0, SLASH, foe(0));
  assert.equal(foes[0].hp, 90, '5 + 5');
  // Five more hits: the stacks stop at 5.
  for (let i = 0; i < 5; i++) {
    nextTurn(game);
    her.hp = 100;
    cast(game, 0, 0, { side: 0, slot: 0 });
    nextTurn(game);
  }
  assert.equal(her.wrath, 5);
  foes[0].hp = 100;
  cast(game, 0, COIL, foe(0));
  assert.equal(foes[0].hp, 65, 'Coil: 10 + 25');
  round(game);
  assert.equal(foes[0].hp, 30, 'every Coil hit gets the stacks too');
});

test('Wrath: damage over time from earlier turns and her own team add no stacks, and one skill adds one', () => {
  const { game, her } = setup();
  nextTurn(game);
  cast(game, 2, 0, { side: 0, slot: 0 }); // Black Mage's Fire: 15 now and 5 as he ends his next turn
  assert.equal(her.wrath, 1);
  round(game);
  round(game);
  assert.equal(her.wrath, 1, 'the burn on later turns adds nothing');
  const twice = setup();
  nextTurn(twice.game);
  twice.game.teams[1][0].statuses.push({ kind: 'mode', mode: 'dual-wield', until: 99 });
  cast(twice.game, 0, 0, { side: 0, slot: 0 }); // Dual Wield Sword Slash hits twice
  assert.equal(twice.her.wrath, 1);
});

test('her stacks show in the events, and the battle page swaps her face and plays her anger', () => {
  const { game } = setup();
  nextTurn(game);
  const events = cast(game, 0, 0, { side: 0, slot: 0 });
  assert.deepEqual(events.find(event => event.type === 'wrath'), { type: 'wrath', target: { side: 0, slot: 0 }, wrath: 1, max: 5 });
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /case 'wrath':/);
  assert.match(app, /angryPortrait/);
});

test('her mission counts wins with Lich on the team, and four in a row', () => {
  const state = missions.fresh();
  const team = ['lich', 'warrior', 'monk'];
  for (let i = 0; i < 3; i++) missions.recordBattle(state, { roster, team, mode: 'quick', won: true });
  missions.recordBattle(state, { roster, team, mode: 'quick', won: false });
  for (let i = 0; i < 3; i++) missions.recordBattle(state, { roster, team: ['warrior', 'monk', 'thief'], mode: 'quick', won: true });
  let now = missions.progress(state, marilith);
  assert.equal(now.count, 3);
  assert.equal(now.streak.count, 0);
  for (let i = 0; i < 7; i++) missions.recordBattle(state, { roster, team, mode: 'quick', won: true });
  now = missions.progress(state, marilith);
  assert.equal(now.count, 10);
  assert.equal(now.done, true);
  assert.equal(missions.recordBattle(missions.fresh(), { roster, team, mode: 'local', won: true }).length, 0, 'local games don\'t count');
});

test('every picture has a pixel and a smooth copy, and every animation sheet is there', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  const pictures = [marilith.portrait, marilith.angryPortrait, marilith.render, marilith.passive.icon, ...marilith.skills.map(s => s.icon)];
  for (const picture of pictures) {
    assert.ok(fs.existsSync(path.join(folder, picture)), picture);
    const file = picture.replace(/^art\//, '');
    const match = smooth.match(new RegExp(`'${file.replace(/[.]/g, '\\.')}': '([^']+)'`));
    assert.ok(match, `${file} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
  for (const name of Object.keys(marilith.sprite.frames)) {
    const file = marilith.sprite.sheets?.[name] || `${marilith.sprite.base}${name}.png`;
    assert.ok(fs.existsSync(path.join(folder, file)), file);
  }
});

test('the held news post shows her full kit, her mission and a link to her page', () => {
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-marilith');
  assert.ok(post);
  assert.equal(news.filter(entry => entry.id === post.id).length, 1, 'its id is its own');
  assert.deepEqual(post.sections, [{ character: 'marilith' }]);
  assert.match(post.paragraphs.join(' '), /10 battles with Lich on your team, including four in a row/);
  assert.equal(post.link.href, '/fantasy/characters?character=marilith');
});

test('wins with Marilith count toward Kraken now, not Tiamat (kito, Dec 28)', () => {
  const tiamat = roster.find(fighter => fighter.id === 'tiamat');
  const kraken = roster.find(fighter => fighter.id === 'kraken');
  assert.equal(tiamat.name, 'Tiamat (FFI)');
  assert.equal(marilith.name, 'Marilith (FFI)');
  assert.equal(missions.counts(kraken.mission, roster, ['marilith', 'warrior', 'monk']), true);
  assert.equal(missions.counts(tiamat.mission, roster, ['marilith', 'warrior', 'monk']), false);
});
