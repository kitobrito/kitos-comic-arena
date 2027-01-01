'use strict';

// Kraken (kito, Dec 28): Tentacle Slam, Waterga, an invisible Tentacle Counter, Ink Defense and Ink Supremacy's blind,
// his mission (Marilith unlocks him, he unlocks Tiamat) and his art in both settings.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const missions = require('../prototypes/final-fantasy-arena/missions');
const labels = require('../prototypes/final-fantasy-arena/effect-labels');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const kraken = roster.find(fighter => fighter.id === 'kraken');
const tiamat = roster.find(fighter => fighter.id === 'tiamat');
const SLAM = 0, WATERGA = 1, COUNTER = 2, INK = 3;

function setup(enemies = ['warrior', 'black-mage', 'white-mage']) {
  const game = engine.create({ teams: [['kraken', 'monk', 'thief'], enemies], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 10;
  return { game, him: game.teams[0][0], mates: game.teams[0], foes: game.teams[1] };
}
function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const pass = game => engine.endTurn(game);
const foe = slot => ({ side: 1, slot });
const ally = slot => ({ side: 0, slot });
const hp = units => units.map(unit => unit.hp);
const blinded = (game, unit) => engine.statusesOf(game, unit, 'blind')[0] || null;

test('Kraken is a Boss with the kit kito wrote, unlocked by Marilith, and he unlocks Tiamat', () => {
  assert.equal(kraken.name, 'Kraken (FFI)');
  assert.equal(kraken.job, 'Boss');
  assert.equal(kraken.group, 'villain');
  assert.deepEqual(kraken.skills.map(s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}`), [
    'Tentacle Slam|intelligence+random|1|Physical,Instant',
    'Waterga|intelligence+random|1|Magical,Instant',
    'Tentacle Counter|random|2|Physical,Instant,Invisible',
    'Ink Defense|random|4|Tactical,Instant',
  ]);
  assert.equal(kraken.passive.name, 'Ink Supremacy');
  assert.doesNotMatch(kraken.skills[COUNTER].description, /40/, 'no more 40 damage on the already blinded');
  assert.deepEqual(kraken.mission, { id: 'kraken', minLevel: 16, name: 'The Fiend of Water', wins: 10, streak: 4, characters: ['marilith'],
    text: kraken.mission.text });
  assert.deepEqual(tiamat.mission.characters, ['kraken']);
  assert.match(tiamat.mission.text, /Kraken/);
  const ids = roster.map(f => f.id);
  assert.deepEqual(ids.slice(ids.indexOf('marilith'), ids.indexOf('marilith') + 3), ['marilith', 'kraken', 'tiamat']);
});

test('the missions chain: wins with Marilith unlock Kraken, wins with Kraken unlock Tiamat', () => {
  const state = { wins: {}, done: [] };
  const win = id => missions.recordBattle(state, { roster, team: [id, 'warrior', 'monk'], won: true, mode: 'quick' });
  for (let i = 0; i < 10; i++) win('marilith');
  assert.equal(missions.unlocked(state, kraken), true);
  assert.equal(missions.unlocked(state, tiamat), false, 'Marilith no longer counts for Tiamat');
  for (let i = 0; i < 10; i++) win('kraken');
  assert.equal(missions.unlocked(state, tiamat), true);
});

test('Tentacle Slam hits 4 times for 5, and blinds the enemy for Physical skills (Ink Supremacy)', () => {
  const { game, foes } = setup();
  const events = cast(game, 0, SLAM, foe(0));
  assert.deepEqual(hp(foes), [80, 100, 100]);
  assert.equal(events.filter(e => e.type === 'damage').length, 4);
  assert.deepEqual(blinded(game, foes[0]).against, ['Physical']);
  assert.ok(events.some(e => e.type === 'status' && e.kind === 'blind' && e.actor.side === 0), 'the ink comes from Kraken');
});

test('against a blinded enemy, Tentacle Slam hits 8 times and Waterga hits twice', () => {
  const { game, foes } = setup();
  cast(game, 0, SLAM, foe(0)); // 20, and blinds the Warrior
  pass(game); pass(game);
  cast(game, 0, WATERGA);
  assert.deepEqual(hp(foes), [60, 90, 90], 'the blinded Warrior is hit twice');
  pass(game); pass(game); // Ink Supremacy's blind lasts 2 turns (kito, Dec 29), so Kraken uses Slam on his next turn
  cast(game, 0, SLAM, foe(1)); // the Black Mage was blinded by Waterga: 8 hits
  assert.ok(foes[1].hp <= 90 - 40, `8 hits of 5 (${foes[1].hp})`);
});

test('Waterga: 10 to every enemy, and for 1 turn they take 5 more from Magical skills, whoever uses them', () => {
  const { game, foes } = setup(['warrior', 'monk', 'thief']);
  const game2 = engine.create({ teams: [['kraken', 'black-mage', 'thief'], ['warrior', 'monk', 'thief']], roster, random: () => 0 });
  for (const pool of game2.aether) for (const color of engine.AETHER) pool[color] = 10;
  // the Black Mage's Ice on a soaked enemy, against the same Ice on a dry one
  const dry = engine.create({ teams: [['kraken', 'black-mage', 'thief'], ['warrior', 'monk', 'thief']], roster, random: () => 0 });
  for (const pool of dry.aether) for (const color of engine.AETHER) pool[color] = 10;
  engine.execute(dry, [{ slot: 1, skill: 1, target: foe(1) }], engine.autoPayment(dry.aether[0], engine.effectiveSkill(dry, dry.teams[0][1], 1).cost));
  const iceDamage = 100 - dry.teams[1][1].hp;
  engine.execute(game2, [{ slot: 0, skill: WATERGA, target: foe(0) }, { slot: 1, skill: 1, target: foe(1) }],
    engine.autoPayment(game2.aether[0], [...kraken.skills[WATERGA].cost, ...engine.effectiveSkill(game2, game2.teams[0][1], 1).cost]));
  assert.equal(game2.teams[1][1].hp, 100 - 10 - iceDamage - 5, 'Waterga, then Ice with 5 more');
  cast(game, 0, WATERGA);
  assert.deepEqual(hp(foes), [90, 90, 90]);
  assert.equal(engine.statusesOf(game, foes[0], 'soak').length, 1);
  pass(game); pass(game);
  assert.equal(engine.statusesOf(game, foes[0], 'soak').length, 0, 'gone after 1 turn');
});

test('Waterga\'s +5 stacks when it hits twice: a blinded enemy takes 10 more from Magical skills, in one effect (kito, Dec 29)', () => {
  const { game, foes } = setup();
  cast(game, 0, SLAM, foe(0)); // blinds the Warrior
  pass(game); pass(game);
  cast(game, 0, WATERGA);
  const soaks = unit => engine.statusesOf(game, unit, 'soak');
  assert.equal(soaks(foes[0]).length, 1, 'one effect');
  assert.equal(soaks(foes[0])[0].amount, 10, 'hit twice: 10');
  assert.equal(soaks(foes[1])[0].amount, 5, 'hit once: 5');
});

test('the stacked soak: Ice after Waterga deals 10 more to a blinded enemy, 5 more to the rest', () => {
  const make = () => {
    const game = engine.create({ teams: [['kraken', 'black-mage', 'thief'], ['warrior', 'monk', 'white-mage']], roster, random: () => 0 });
    for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 10;
    return game;
  };
  const both = (game, target) => (game.teams[0][1].affinity = 'fire') && engine.execute(game, [{ slot: 0, skill: WATERGA, target: foe(0) }, { slot: 1, skill: 1, target }],
    engine.autoPayment(game.aether[0], [...kraken.skills[WATERGA].cost, ...engine.effectiveSkill(game, game.teams[0][1], 1).cost]));
  const dry = make();
  dry.teams[0][1].affinity = 'fire';
  engine.execute(dry, [{ slot: 1, skill: 1, target: foe(1) }], engine.autoPayment(dry.aether[0], engine.effectiveSkill(dry, dry.teams[0][1], 1).cost));
  const ice = 100 - dry.teams[1][1].hp;
  const game = make();
  cast(game, 0, SLAM, foe(0)); // blinds the Warrior: 20 damage
  pass(game); pass(game);
  both(game, foe(0));
  assert.equal(game.teams[1][0].hp, 100 - 20 - 20 - ice - 10, 'Waterga twice, then Ice with 10 more');
  const other = make();
  both(other, foe(1));
  assert.equal(other.teams[1][1].hp, 100 - 10 - ice - 5, 'not blinded: Waterga once, then Ice with 5 more');
});

test('a blinded character misses with their next Physical skill; other classes still work for the Ink Supremacy blind', () => {
  const { game, foes, him } = setup();
  cast(game, 0, WATERGA); // blinds all three
  pass(game);
  const before = him.hp;
  const events = cast(game, 0, 0, ally(0)); // the Warrior's Sword Slash
  assert.equal(him.hp, before, 'it misses');
  assert.ok(events.some(e => e.type === 'blindMiss'));
  assert.equal(blinded(game, foes[0]), null, 'the blind is used up');
  const mage = cast(game, 1, 2, ally(0)); // the Black Mage's Thunder (Magical) isn't stopped by a Physical blind
  assert.ok(him.hp < before, 'Thunder still lands');
  assert.ok(!mage.some(e => e.type === 'blindMiss'));
  assert.ok(blinded(game, foes[1]), 'and he stays blinded');
});

test('Ink Supremacy\'s blind lasts 2 turns, and blinding them again starts the 2 turns over (kito, Dec 29)', () => {
  const { game, foes } = setup();
  cast(game, 0, SLAM, foe(0));
  const first = blinded(game, foes[0]);
  assert.equal(first.until, game.turn + 4, '2 turns, as long as any other 2-turn effect');
  assert.equal(first.untilUsed, true, 'a miss still ends it sooner');
  pass(game); pass(game); // their turn, then Kraken's: 1 turn left
  assert.ok(blinded(game, foes[0]));
  cast(game, 0, WATERGA); // blinded again: back to 2 turns, still one blind
  assert.equal(engine.statusesOf(game, foes[0], 'blind').length, 1, 'it never stacks');
  assert.equal(blinded(game, foes[0]).until, game.turn + 4);
  pass(game); pass(game);
  assert.ok(blinded(game, foes[0]), 'the refreshed blind outlasts the first one');
  pass(game);
  assert.ok(blinded(game, foes[0]));
  pass(game);
  assert.equal(blinded(game, foes[0]), null, 'and runs out 2 turns after it was refreshed');
});

test('the 2 turns are only Ink Supremacy\'s: Ink Defense\'s blind and the countered blind last until they miss', () => {
  const { game, foes, him } = setup();
  cast(game, 0, INK, ally(0));
  pass(game);
  cast(game, 1, 2, ally(0)); // the Black Mage's Thunder on Kraken while Ink Defense is up
  assert.equal(blinded(game, foes[1]).until, Number.MAX_SAFE_INTEGER);
  assert.ok(him.hp < 100);
  const g2 = setup();
  cast(g2.game, 0, SLAM, foe(1)); // a 2-turn Physical blind on the Black Mage
  pass(g2.game); pass(g2.game);
  cast(g2.game, 0, COUNTER, foe(1));
  pass(g2.game);
  cast(g2.game, 1, 2, ally(1)); // countered
  const all = blinded(g2.game, g2.foes[1]);
  assert.equal(all.against, undefined, 'blinded for every class');
  assert.equal(all.until, Number.MAX_SAFE_INTEGER, 'until they miss, with no turn limit');
});

test('Tentacle Counter is invisible, blinds no one when used, and counters the first harmful skill for 20 and a blind on every class', () => {
  const { game, foes, him, mates } = setup();
  const events = cast(game, 0, COUNTER, foe(1));
  assert.equal(blinded(game, foes[1]), null, 'only the countered character is blinded (kito, Dec 28)');
  assert.ok(events.find(e => e.type === 'cast').invisible, 'its use is hidden from the other team');
  assert.ok(events.filter(e => e.type === 'status').every(e => e.invisible));
  assert.equal(engine.effectsOn(game, foes[1], 1).length, 0, 'the enemy can\'t see it');
  assert.equal(engine.effectsOn(game, foes[1], 0).length, 1, 'Kraken\'s team can');
  assert.ok(!game.log.some(line => /Tentacle Counter/.test(line)), 'the battle log keeps it secret too');
  pass(game);
  // A helpful skill doesn't set it off.
  cast(game, 2, 3, foe(2)); // White Mage's Blink on herself
  assert.ok(engine.statusesOf(game, foes[1], 'snare').length, 'still waiting');
  const thunder = cast(game, 1, 2, ally(1)); // the Black Mage's Thunder on the Black Belt
  assert.equal(mates[1].hp, 100, 'countered: it does nothing');
  assert.equal(foes[1].hp, 80, 'he takes 20 (not 40)');
  assert.ok(thunder.some(e => e.type === 'countered' && e.snare && e.target.side === 0 && e.target.slot === 0));
  assert.equal(blinded(game, foes[1]).against, undefined, 'blinded for every class of skill');
  assert.equal(him.hp, 100);
  pass(game); pass(game);
  // Next turn his Magical skill misses.
  const ice = cast(game, 1, 1, ally(0));
  assert.equal(him.hp, 100);
  assert.ok(ice.some(e => e.type === 'blindMiss'));
});

test('a countered skill is stopped before it does anything: only the counter\'s 20 damage and blind happen (kito, Dec 29)', () => {
  const { game, foes, mates } = setup();
  cast(game, 0, COUNTER, foe(1));
  pass(game);
  const events = cast(game, 1, 2, ally(1)); // the Black Mage's Thunder on the Black Belt
  assert.deepEqual(events.map(e => e.type), ['cast', 'countered', 'damage', 'status']);
  assert.deepEqual([events[2].target, events[2].amount], [{ side: 1, slot: 1 }, 20], 'the damage is the counter\'s, on the Black Mage');
  assert.equal(events[3].kind, 'blind');
  assert.deepEqual(hp(mates), [100, 100, 100], 'nobody on Kraken\'s team was touched');
  assert.equal(engine.statusesOf(game, mates[1], null).length, 0, 'and no effect of the skill landed');
});

test('a countered Coil does nothing: Marilith\'s earlier Coil stays where it was (every counter cancels the whole skill)', () => {
  const { game, mates } = setup(['marilith', 'black-mage', 'white-mage']);
  const COIL = roster.find(f => f.id === 'marilith').skills.findIndex(s => s.name === 'Coil');
  pass(game);
  cast(game, 0, COIL, ally(1)); // Coil on the Black Belt
  pass(game); pass(game); pass(game); pass(game); pass(game); // Coil cools down
  cast(game, 0, COUNTER, foe(0));
  pass(game);
  const events = cast(game, 0, COIL, ally(2)); // Coil on the Thief: countered
  assert.ok(events.some(e => e.type === 'countered'));
  assert.ok(!events.some(e => e.type === 'cancel'), 'the old Coil was not ended by a skill that never went off');
  assert.equal(engine.statusesOf(game, mates[1], 'channel').length, 1, 'the Black Belt is still coiled');
  assert.equal(engine.statusesOf(game, mates[2], 'channel').length, 0, 'the Thief never was');
});

test('Tentacle Counter ends after 1 turn if they use no harmful skill', () => {
  const { game, foes } = setup();
  cast(game, 0, COUNTER, foe(0));
  pass(game); pass(game);
  assert.equal(engine.statusesOf(game, foes[0], 'snare').length, 0);
});

test('Ink Defense pulls the enemy\'s harmful skills onto Kraken, cuts his damage by 20% and blinds whoever hits him', () => {
  const { game, him, mates, foes } = setup(['warrior', 'black-mage', 'black-wizard']);
  cast(game, 0, INK);
  pass(game);
  // The Warrior's Sword Stab on the Black Belt lands on Kraken.
  const stab = cast(game, 0, 1, ally(1));
  assert.equal(mates[1].hp, 100);
  assert.equal(him.hp, 100 - 32, '40 damage, 20% less');
  assert.deepEqual(stab.find(e => e.type === 'cast').targets, [{ side: 0, slot: 0 }]);
  assert.deepEqual(blinded(game, foes[0]).against, ['Physical'], 'he who hit Kraken is blinded');
  // An area attack still lands on Kraken alone.
  const quake = cast(game, 2, 0);
  assert.deepEqual(hp(mates.slice(1)), [100, 100]);
  assert.deepEqual(quake.find(event => event.type === 'cast').targets, [ally(0)]);
});

test('Ink Defense cuts damage by 20%', () => {
  const plain = setup(['warrior', 'black-mage', 'white-mage']);
  pass(plain.game);
  cast(plain.game, 0, 1, ally(0));
  const full = 100 - plain.him.hp;
  const { game, him } = setup(['warrior', 'black-mage', 'white-mage']);
  cast(game, 0, INK);
  pass(game);
  cast(game, 0, 1, ally(0));
  assert.equal(100 - him.hp, Math.round(full * 0.8));
});

test('"Blinded" shows over a blinded character\'s head, for both teams; the hidden counter shows nothing to them', () => {
  const { game, foes } = setup();
  cast(game, 0, SLAM, foe(0));
  assert.deepEqual(labels.labelsFor(engine, game, foes[0], 1).map(l => l.text), ['Blinded']);
  assert.deepEqual(labels.labelsFor(engine, game, foes[0], 0).map(l => l.text), ['Blinded']);
  pass(game); pass(game);
  cast(game, 0, COUNTER, foe(2));
  assert.deepEqual(labels.labelsFor(engine, game, foes[2], 1), []);
});

test('Kraken\'s pictures are in both art settings, and his battle sheets have the frames the roster says', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  const pictures = [kraken.portrait, kraken.render, ...kraken.skills.map(s => s.icon), kraken.passive.icon];
  for (const picture of pictures) {
    assert.ok(fs.existsSync(path.join(folder, picture)), picture);
    const name = path.basename(picture);
    const match = smooth.match(new RegExp(`'${name.replace(/[.]/g, '\\.')}': '([^']+)'`));
    assert.ok(match, `${name} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
  const spec = kraken.sprite;
  for (const [name, count] of Object.entries(spec.frames)) {
    const file = path.join(folder, `${spec.base}${name}.png`);
    const png = fs.readFileSync(file);
    const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
    const size = spec.overlays?.[name] || spec;
    assert.equal(width, size.w * count, `${name} width`);
    assert.equal(height, size.h, `${name} height`);
  }
  for (const skill of kraken.skills) assert.ok(skill.anim in spec.frames, skill.anim);
});
