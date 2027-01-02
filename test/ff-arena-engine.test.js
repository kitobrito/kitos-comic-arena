'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../prototypes/final-fantasy-arena/engine.js');
// Passes the turn. Effects from earlier turns act as their user ends a turn (kito, Dec 29), so the new side's
// effects act here too, as if it ended its turn: these tests check what the effects do, and
// ff-arena-tick-timing.test.js checks when.
function nextTurn(game) {
  const events = engine.endTurn(game);
  return game.winner === null ? events.concat(engine.execute(game, [], [])) : events;
}
const { roster, aether } = require('../prototypes/final-fantasy-arena/roster.js');

// A fixed "random" so aether gains are predictable: cycles strength, intelligence, vitality, wisdom.
const cycle = () => { let i = 0; return () => ((i++ % 4) + 0.5) / 4; };
const all = { strength: 9, intelligence: 9, vitality: 9, wisdom: 9 };
const foes = ['thief', 'red-mage', 'white-mage'];
const jobs = ['warrior', 'monk', 'black-mage'];
const byId = id => roster.find(fighter => fighter.id === id);
// Red Mage's Fira, Thundera and Blizzard are slot 1 when her aether picks them.
const skill = (id, name) => byId(id).skills.findIndex(entry => entry.name === name || entry.swap?.name === name || Object.values(entry.jack || {}).some(alt => alt.name === name));
// A game where side 0 is `mine` and side 1 is `theirs`, with plenty of aether, on side 0's turn.
function setup(mine, theirs = foes) {
  const game = engine.create({ teams: [mine, theirs], roster, random: () => 0 });
  game.aether = [{ ...all }, { ...all }];
  return game;
}
// Use one skill (paying random costs automatically unless told how).
function use(game, slot, name, target, payment) {
  const unit = game.teams[engine.active(game)][slot];
  const index = skill(unit.id, name);
  const costs = engine.effectiveSkill(game, unit, index).cost;
  const pay = payment || engine.autoPayment(game.aether[unit.side], costs);
  return engine.execute(game, [{ slot, skill: index, target }], pay);
}
const fullRound = game => { nextTurn(game); nextTurn(game); };
const enemy = slot => ({ side: 1, slot });

test('the roster has Warrior, Black Belt, Thief, Red Mage, White Mage, Black Mage, the Vampire Lord, Lich, Marilith, Kraken, Tiamat and the Warmech, and no blank starters', () => {
  assert.deepEqual(roster.map(f => f.id), ['warrior', 'monk', 'thief', 'red-mage', 'white-mage', 'black-mage', 'ninja', 'master', 'knight', 'black-wizard', 'white-wizard', 'red-wizard', 'barrett-wallace', 'soldier-of-light', 'astos', 'vampire-lord', 'lich', 'marilith', 'kraken', 'tiamat', 'warmech']);
  assert.ok(roster.every(fighter => !fighter.blank && fighter.skills.every(s => !s.empty)), 'every starter has a full kit');
  const names = id => byId(id).skills.map(s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}`);
  assert.deepEqual(names('warrior'), [
    'Sword Slash|strength|0|Physical,Instant', 'Sword Stab|strength+strength|1|Physical,Instant',
    'Dual Wield Mode|random+random|4|Tactical,Instant', 'Sword Parry|random|4|Tactical,Instant']);
  assert.deepEqual(names('monk'), [
    'Punch|random|0|Physical,Instant', 'Strong Uppercut|vitality+strength|2|Physical,Instant',
    'Flurry of Punches|strength|2|Physical,Instant', 'Evasive Dodge|random|4|Tactical,Instant']);
  assert.deepEqual(names('black-mage'), [
    'Fire|strength|1|Affliction,Instant', 'Ice|wisdom|1|Magical,Instant',
    'Thunder|intelligence|1|Magical,Instant', 'Sleep|intelligence+strength|4|Magical,Instant,Bypassing']);
  assert.deepEqual(names('thief'), [
    'Dagger Stab|vitality|0|Physical,Instant', 'Pickpocket|vitality|1|Tactical,Instant',
    'Thief Gloves|random|4|Tactical,Instant', 'Backflip|random|4|Tactical,Instant']);
  assert.deepEqual(names('red-mage'), [
    'Sword Slice|vitality+random|0|Physical,Instant', 'Cure|wisdom|0|Tactical,Instant',
    'Temper|random|0|Tactical,Instant', 'Haste|random|4|Tactical,Instant']);
  assert.deepEqual(Object.values(byId('red-mage').skills[0].jack).map(s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}`), [
    'Fira|strength+random|0|Affliction,Instant', 'Thundera|intelligence+random|0|Magical,Instant', 'Blizzard|wisdom+random|1|Magical,Instant']);
  assert.deepEqual(names('white-mage'), [
    'Silence|wisdom|1|Magical,Instant', 'Regen|random+random|3|Tactical,Control',
    'Life|intelligence+wisdom|1|Tactical,Instant', 'Blink|random|4|Tactical,Instant']);
  assert.equal(byId('white-mage').passive, undefined);
  assert.equal(byId('monk').passive.comboMax, 10);
  assert.match(byId('monk').passive.description, /maximum of 10 combo points/);
  assert.match(byId('red-mage').skills[1].description, /cleanses all affliction skills/);
  assert.equal(byId('red-mage').passive.name, 'Jack of All Trades');
  assert.equal(byId('thief').passive.name, 'Luck');
  assert.equal(byId('monk').passive.name, 'Combo');
  assert.equal(byId('monk').name, 'Black Belt (FFI)');
  assert.ok(!JSON.stringify(byId('monk')).match(/"[^"]*\bMonk\b[^"]*"/), 'no player-facing text calls him the Monk');
  assert.equal(byId('black-mage').passive.name, 'Mage\'s Spellbook');
  assert.doesNotMatch(byId('black-mage').passive.description, /chakra/i);
  assert.ok(!roster.some(f => f.id === 'black-belt'), 'the Black Belt keeps the monk id, so there is no second Black Belt');
});

test('aether is Strength red, Intelligence blue, Vitality green, Wisdom white', () => {
  assert.deepEqual(engine.AETHER, ['strength', 'intelligence', 'vitality', 'wisdom']);
  assert.equal(aether.strength.name, 'Strength');
  assert.match(aether.strength.colour, /^#e/i);
  assert.match(aether.intelligence.colour, /^#2f7/i);
  assert.match(aether.vitality.colour, /^#2fbf/i);
  assert.match(aether.wisdom.colour, /^#f4/i);
});

test('the first player starts with 1 aether, then each side gains 1 per living character', () => {
  const game = engine.create({ teams: [jobs, foes], roster, random: cycle() });
  assert.equal(engine.active(game), 0);
  assert.equal(engine.total(game.aether[0]), 1);
  assert.equal(engine.total(game.aether[1]), 0);
  const events = nextTurn(game);
  assert.equal(engine.active(game), 1);
  assert.equal(engine.total(game.aether[1]), 3);
  assert.equal(events.find(e => e.type === 'gain').types.length, 3);
});

test('a team that falls loses', () => {
  const game = setup(['warrior', 'thief', 'red-mage'], ['white-mage', 'thief', 'monk']);
  game.teams[1].forEach(unit => { unit.hp = 20; });
  game.teams[0][2].jack = 'vitality';
  engine.execute(game, [0, 1, 2].map(slot => ({ slot, skill: 0, target: enemy(slot) })), ['strength']);
  assert.equal(game.winner, 0);
});

test('Warrior: Sword Slash, Sword Stab, Dual Wield Mode and Sword Parry', () => {
  const game = setup(jobs);
  use(game, 0, 'Sword Slash', enemy(0));
  assert.equal(game.teams[1][0].hp, 80);
  assert.equal(game.aether[0].strength, 8);
  fullRound(game);
  const strength = game.aether[0].strength;
  use(game, 0, 'Sword Stab', enemy(0));
  assert.equal(game.teams[1][0].hp, 40);
  assert.equal(game.aether[0].strength, strength - 2);
  assert.equal(engine.usable(game, game.teams[0][0], skill('warrior', 'Sword Stab')).ok, false, '1 turn cooldown');
  nextTurn(game);
  assert.equal(engine.active(game), 1);
  assert.equal(engine.cooldownLeft(game, game.teams[0][0], skill('warrior', 'Sword Stab')), 1, 'shows 1, not 2, while the opponent moves');
  nextTurn(game);
  // A 1 turn cooldown skips the Warrior's next turn: still waiting here, ready the turn after.
  assert.match(engine.usable(game, game.teams[0][0], skill('warrior', 'Sword Stab')).reason, /cooldown for 1 more/);
  game.aether[0] = { strength: 0, intelligence: 2, vitality: 0, wisdom: 0 };
  use(game, 0, 'Dual Wield Mode', { side: 0, slot: 0 }, ['intelligence', 'intelligence']);
  const warrior = game.teams[0][0];
  assert.equal(engine.statusesOf(game, warrior, 'reduce')[0].amount, 15);
  assert.equal(engine.modeStacks(game, warrior, 'dual-wield'), 1);
  fullRound(game);
  // Sword Slash now costs 1 random and casts twice for 10; Sword Stab costs 1 red and 1 random, twice for 20.
  assert.deepEqual(engine.effectiveSkill(game, warrior, 0).cost, ['random']);
  assert.deepEqual(engine.effectiveSkill(game, warrior, 1).cost, ['strength', 'random']);
  assert.equal(engine.usable(game, warrior, skill('warrior', 'Dual Wield Mode')).ok, false, '4 turn cooldown');
  game.aether[0] = { strength: 0, intelligence: 0, vitality: 1, wisdom: 0 };
  const slash = use(game, 0, 'Sword Slash', enemy(1), ['vitality']);
  assert.deepEqual(slash.filter(e => e.type === 'damage').map(e => e.amount), [10, 10]);
  fullRound(game);
  game.aether[0] = { strength: 1, intelligence: 0, vitality: 1, wisdom: 0 };
  const stab = use(game, 0, 'Sword Stab', enemy(1), ['vitality']);
  assert.deepEqual(stab.filter(e => e.type === 'damage').map(e => e.amount), [20, 20]);
  assert.equal(game.teams[1][1].hp, 40);
  // 15 damage reduction while it lasts.
  nextTurn(game);
  game.aether[1] = { ...all };
  game.teams[1][1].jack = 'vitality';
  engine.execute(game, [{ slot: 1, skill: 0, target: { side: 0, slot: 0 } }], ['strength']);
  assert.equal(warrior.hp, 85, 'the Red Mage\'s 30 damage Sword Slice minus 15');
  nextTurn(game);
  assert.equal(engine.modeStacks(game, warrior, 'dual-wield'), 0, 'Dual Wield Mode lasts 3 turns');
  assert.deepEqual(engine.effectiveSkill(game, warrior, 0).cost, ['strength']);
  game.aether[0] = { ...all };
  warrior.readyAt = [0, 0, 0, 0];
  use(game, 0, 'Sword Parry', { side: 0, slot: 0 });
  assert.equal(engine.has(game, warrior, 'invulnerable'), true);
});

test('Black Belt: Flurry hits all enemies for three turns and Punch hits twice during Flurry', () => {
  const game = setup(['monk', 'warrior', 'black-mage']);
  const monk = game.teams[0][0];
  const enemyHealth = () => game.teams[1].map(unit => unit.hp);
  const punchHits = events => events.filter(event => event.type === 'damage').map(event => event.amount);

  assert.deepEqual(punchHits(use(game, 0, 'Punch', enemy(0))), [10]);
  assert.equal(monk.combo, 1);
  fullRound(game);

  const flurry = use(game, 0, 'Flurry of Punches');
  assert.equal(flurry.find(event => event.type === 'cast').targets.length, 3);
  assert.deepEqual(enemyHealth(), [80, 90, 90]);
  assert.equal(monk.combo, 2);
  fullRound(game);
  assert.deepEqual(enemyHealth(), [70, 80, 80]);
  assert.equal(monk.combo, 3);

  assert.deepEqual(punchHits(use(game, 0, 'Punch', enemy(0))), [10, 10]);
  assert.equal(monk.combo, 5, 'one combo point per strike');
  fullRound(game);
  assert.deepEqual(enemyHealth(), [40, 70, 70]);
  assert.equal(monk.combo, 6);
  fullRound(game);
  assert.deepEqual(enemyHealth(), [40, 70, 70], 'Flurry expires after three turns');
  assert.deepEqual(punchHits(use(game, 0, 'Punch', enemy(1))), [10, 10]);
  assert.equal(monk.combo, 8);
});

test('Black Belt: older Flurry effects share a single point per turn across enemies', () => {
  const game = setup(['monk', 'warrior', 'black-mage']);
  const monk = game.teams[0][0];
  monk.fighter = structuredClone(monk.fighter);
  const flurry = monk.fighter.skills[skill('monk', 'Flurry of Punches')];
  delete flurry.effects[0].comboOncePerTurn;
  flurry.effects[0].combo = 3;
  flurry.effects.push({ type: 'combo', amount: 1, on: 'self' });

  use(game, 0, 'Flurry of Punches');
  assert.equal(monk.combo, 1);
  assert.deepEqual(game.teams[1].map(enemy => enemy.hp), [90, 90, 90]);
  fullRound(game);
  assert.equal(monk.combo, 2);
  fullRound(game);
  assert.equal(monk.combo, 3);
  assert.deepEqual(game.teams[1].map(enemy => enemy.hp), [70, 70, 70]);
  fullRound(game);
  assert.equal(monk.combo, 3);
});

test('Black Belt: overlapping Flurries stack damage and still grant only one combo point per turn', () => {
  const game = setup(['monk', 'warrior', 'black-mage']);
  const monk = game.teams[0][0];
  use(game, 0, 'Flurry of Punches');
  fullRound(game);
  monk.readyAt[2] = 0;
  use(game, 0, 'Flurry of Punches');
  assert.equal(monk.combo, 2, 'the recast and existing Flurry share a combo point that turn');
  assert.deepEqual(game.teams[1].map(enemy => enemy.hp), [70, 70, 70]);

  fullRound(game);
  assert.equal(engine.modeStacks(game, monk, 'flurry'), 2);
  assert.deepEqual(game.teams[1].map(enemy => enemy.hp), [50, 50, 50]);
  assert.equal(monk.combo, 3, 'two Flurries still share one combo point');
  monk.combo = 9;
  const punch = use(game, 0, 'Punch', enemy(0));
  assert.deepEqual(punch.filter(event => event.type === 'damage').map(event => event.amount), [10, 10, 10], 'overlap and reaching 10 mid-Punch do not add strikes');
  assert.equal(monk.combo, 10, 'at most 10 combo points');
});

test('Black Belt: Punch gains a strike at each combo threshold, with one extra while Flurry is active', () => {
  for (const [points, strikes] of [[0, 1], [4, 1], [5, 2], [9, 2], [10, 3]]) {
    const game = setup(['monk', 'warrior', 'black-mage']);
    const monk = game.teams[0][0];
    use(game, 0, 'Flurry of Punches');
    fullRound(game);
    assert.equal(engine.usable(game, monk, skill('monk', 'Flurry of Punches')).ok, false);
    fullRound(game);
    assert.equal(engine.usable(game, monk, skill('monk', 'Flurry of Punches')).ok, false);
    monk.combo = points;
    const punch = use(game, 0, 'Punch', enemy(0));
    assert.deepEqual(punch.filter(event => event.type === 'damage').map(event => event.amount), Array(strikes + 1).fill(10));
    assert.equal(monk.combo, Math.min(points + strikes + 1, 10));
    fullRound(game);
    assert.equal(engine.usable(game, monk, skill('monk', 'Flurry of Punches')).ok, true);
    monk.combo = points;
    const normal = use(game, 0, 'Punch', enemy(1));
    assert.deepEqual(normal.filter(event => event.type === 'damage').map(event => event.amount), Array(strikes).fill(10));
    assert.equal(monk.combo, Math.min(points + strikes, 10));
  }
});

test('Black Belt: Strong Uppercut consumes combo points and Evasive Dodge grants invulnerability', () => {
  const game = setup(['monk', 'warrior', 'black-mage']);
  const monk = game.teams[0][0];
  assert.equal(engine.usable(game, monk, skill('monk', 'Strong Uppercut')).ok, false, 'needs a combo point');
  monk.combo = 5;
  use(game, 0, 'Strong Uppercut', enemy(2));
  assert.equal(game.teams[1][2].hp, 50, '5 combo points x 10');
  assert.equal(monk.combo, 0);
  assert.equal(engine.stunned(game, game.teams[1][2]), true);
  nextTurn(game);
  assert.equal(engine.usable(game, game.teams[1][2], 0).ok, false, 'stunned for 1 turn');
  nextTurn(game);
  use(game, 0, 'Evasive Dodge', { side: 0, slot: 0 });
  assert.equal(engine.has(game, monk, 'invulnerable'), true);
});

test('Black Mage: Fire, Ice, Thunder and Sleep, with the Spellbook\'s affinity', () => {
  const game = setup(['black-mage', 'warrior', 'monk'], ['warrior', 'monk', 'thief']);
  const mage = game.teams[0][0];
  assert.ok(['fire', 'frost', 'lightning'].includes(mage.affinity));
  const cast = (affinity, name, target) => { mage.readyAt = [0, 0, 0, 0]; mage.affinity = affinity; return use(game, 0, name, target); };
  // Fire (kito, Dec 29): 15 affliction to one enemy, then 5 affliction the following turn.
  assert.equal(engine.targets(game, mage, skill('black-mage', 'Fire')).candidates.length, 3, 'any one enemy');
  cast('frost', 'Fire', enemy(0));
  assert.deepEqual(game.teams[1].map(u => u.hp), [85, 100, 100], '15 affliction to one enemy');
  assert.equal(game.aether[0].strength, 8, 'Fire costs 1 Strength');
  fullRound(game);
  assert.deepEqual(game.teams[1].map(u => u.hp), [80, 100, 100], '5 more the following turn');
  fullRound(game);
  assert.deepEqual(game.teams[1].map(u => u.hp), [80, 100, 100], 'then it ends');
  // Matching affinity: 10 more damage that turn, and the aether is still spent.
  const strength = game.aether[0].strength;
  const fire = cast('fire', 'Fire', enemy(1));
  assert.deepEqual(game.teams[1].map(u => u.hp), [80, 75, 100], '25 on the first hit');
  assert.equal(game.aether[0].strength, strength - 1, 'no refund');
  assert.ok(!fire.some(e => e.type === 'refund'));
  assert.ok(fire.some(e => e.type === 'cast' && e.boosted));
  fullRound(game);
  assert.deepEqual(game.teams[1].map(u => u.hp), [80, 70, 100], 'the later hit stays at 5');
  fullRound(game);
  assert.deepEqual(game.teams[1].map(u => u.hp), [80, 70, 100]);
  game.teams[1].forEach(u => { u.hp = 60; u.statuses = []; });
  // Ice: 15 and a 1 turn stun (25 with the Frost affinity).
  cast('lightning', 'Ice', enemy(0));
  assert.equal(game.teams[1][0].hp, 45);
  assert.equal(engine.stunned(game, game.teams[1][0]), true);
  fullRound(game);
  cast('frost', 'Ice', enemy(1));
  assert.equal(game.teams[1][1].hp, 35);
  fullRound(game);
  // Thunder: 15 piercing, then the other two enemies on the next two turns, each once.
  game.teams[1].forEach(u => { u.hp = 100; u.statuses = []; });
  game.teams[1][1].statuses.push({ kind: 'reduce', amount: 15, until: 99 });
  cast('frost', 'Thunder', enemy(1));
  assert.equal(game.teams[1][1].hp, 85, 'piercing ignores damage reduction');
  fullRound(game); fullRound(game); fullRound(game);
  assert.deepEqual(game.teams[1].map(u => u.hp), [85, 85, 85], 'every enemy struck exactly once');
  // Sleep: ignores invulnerability, stuns for 2 turns, the next damaging skill deals 10 more, damage wakes them.
  game.teams[1][2].statuses.push({ kind: 'invulnerable', until: game.turn + 2 });
  assert.ok(engine.targets(game, mage, skill('black-mage', 'Sleep')).candidates.includes(game.teams[1][2]));
  cast('frost', 'Sleep', enemy(2));
  const sleeper = game.teams[1][2];
  assert.equal(engine.stunned(game, sleeper), true);
  fullRound(game);
  assert.equal(engine.stunned(game, sleeper), true, 'still asleep a turn later');
  game.teams[0][1].readyAt = [0, 0, 0, 0];
  use(game, 1, 'Sword Slash', enemy(2));
  assert.equal(sleeper.hp, 55, '20 + 10 from Sleep');
  assert.equal(engine.stunned(game, sleeper), false, 'damage wakes them');
});

test('Thief: Luck, Dagger Stab, Pickpocket, Thief Gloves and Backflip', () => {
  // random() = 0 always picks the first item left: Health Potion, then Mana Potion.
  const game = setup(['thief', 'monk', 'warrior'], ['black-mage', 'monk', 'warrior']);
  const thief = game.teams[0][0];
  const mage = game.teams[1][0];
  assert.equal(thief.luck, 1, 'starts with 1 Luck point');
  const stab = use(game, 0, 'Dagger Stab', enemy(0));
  assert.equal(mage.hp, 80);
  assert.equal(thief.luck, 0, 'the Luck point is spent on a critical strike');
  assert.ok(stab.some(e => e.type === 'crit'));
  nextTurn(game);
  assert.deepEqual(engine.effectiveSkill(game, mage, skill('black-mage', 'Fire')).cost, ['strength', 'random'], '1 more random aether');
  nextTurn(game);
  assert.equal(mage.hp, 75, 'bleeds 5 on the Thief\'s next turn');
  // A second stab without Luck: no new bleed, and the cost increase is refreshed, not stacked.
  use(game, 0, 'Dagger Stab', enemy(0));
  assert.equal(mage.hp, 55);
  assert.equal(engine.statusesOf(game, mage, 'bleed').length, 1);
  assert.equal(engine.statusesOf(game, mage, 'tax').length, 1);
  nextTurn(game);
  assert.deepEqual(engine.effectiveSkill(game, mage, skill('black-mage', 'Fire')).cost, ['strength', 'random']);
  nextTurn(game);
  assert.equal(mage.hp, 50, 'the first bleed\'s second hit');
  nextTurn(game); nextTurn(game);
  assert.equal(mage.hp, 50, 'bleeding lasts 2 turns');
  // Pickpocket: one item, then a 1 turn cooldown.
  thief.hp = 60;
  let events = use(game, 0, 'Pickpocket', enemy(1));
  assert.deepEqual(events.find(e => e.type === 'steal').items, ['health']);
  assert.equal(thief.hp, 75);
  fullRound(game);
  assert.equal(engine.usable(game, thief, skill('thief', 'Pickpocket')).ok, false, '1 turn cooldown');
  fullRound(game);
  // Thief Gloves: two different items and no cooldown for 4 turns.
  game.aether = [{ ...all }, { ...all }];
  assert.equal(thief.luck, 0);
  events = use(game, 0, 'Thief Gloves', { side: 0, slot: 0 });
  assert.equal(thief.luck, 1, 'Thief Gloves gives a Luck point when used');
  assert.ok(events.some(e => e.type === 'luck' && e.luck === 1), 'the Luck badge hears about it');
  fullRound(game);
  const [mine, theirs] = [game.aether[0].strength, game.aether[1].strength];
  events = use(game, 0, 'Pickpocket', enemy(1));
  assert.deepEqual(events.find(e => e.type === 'steal').items, ['health', 'mana', 'knife'], 'Mug: two items, and a third for his Luck point');
  assert.equal(thief.luck, 0, 'the Luck point is spent on the extra item');
  assert.equal(game.aether[0].strength, mine + 1, 'the Mana Potion takes a Red aether');
  assert.equal(game.aether[1].strength, theirs - 1);
  fullRound(game);
  assert.equal(engine.usable(game, thief, skill('thief', 'Pickpocket')).ok, true, 'no cooldown with the gloves');
  // Backflip: invulnerable for 1 turn, then a Luck point.
  use(game, 0, 'Backflip', { side: 0, slot: 0 });
  assert.equal(engine.has(game, thief, 'invulnerable'), true);
  nextTurn(game);
  assert.equal(engine.targets(game, game.teams[1][0], skill('black-mage', 'Ice')).candidates.includes(thief), false);
  assert.equal(thief.luck, 0);
  nextTurn(game);
  assert.equal(thief.luck, 1, 'a Luck point when Backflip ends');
});

test('Thief Gloves: a Luck point when used, never past the most he can store', () => {
  const game = setup(['thief', 'monk', 'warrior']);
  const thief = game.teams[0][0];
  thief.luck = 3;
  const events = use(game, 0, 'Thief Gloves', { side: 0, slot: 0 });
  assert.equal(thief.luck, 3, 'already full: stays at 3');
  assert.equal(events.some(e => e.type === 'luck'), false);
  assert.match(byId('thief').skills[skill('thief', 'Thief Gloves')].description, /When used, the Thief generates 1 Luck point\./);
});

test('Thief items: Knife Sharpener, Iron Ring and Lucky Coin', () => {
  let pick = 0.45; // 0.45 * 5 = item 2 of [health, mana, knife, ring, coin]
  const game = engine.create({ teams: [['thief', 'monk', 'warrior'], foes], roster, random: () => pick });
  game.aether = [{ ...all }, { ...all }];
  const thief = game.teams[0][0];
  thief.luck = 0; // one item at a time here
  use(game, 0, 'Pickpocket', enemy(1));
  assert.equal(engine.statusesOf(game, thief, 'boost')[0].amount, 5);
  assert.equal(engine.statusesOf(game, thief, 'boost')[0].icon, 'art/thief-item-knife-px16.png', 'listed with the item\'s picture');
  fullRound(game); fullRound(game);
  thief.luck = 0;
  use(game, 0, 'Dagger Stab', enemy(0));
  assert.equal(game.teams[1][0].hp, 75, 'Knife Sharpener: 5 more damage');
  fullRound(game);
  pick = 0.65; // Iron Ring
  use(game, 0, 'Pickpocket', enemy(1));
  assert.equal(engine.statusesOf(game, thief, 'defense')[0].left, 15);
  assert.equal(engine.statusesOf(game, thief, 'defense')[0].skill, 'Iron Ring');
  for (let i = 0; i < 6; i++) fullRound(game);
  assert.equal(engine.statusesOf(game, thief, 'defense')[0]?.left, 15, 'Iron Ring is permanent: still there 6 turns later');
  assert.equal(engine.statusesOf(game, thief, 'defense')[0].permanent, true);
  pick = 0.85; // Lucky Coin, up to 3
  thief.luck = 2;
  const stolen = use(game, 0, 'Pickpocket', enemy(1)).find(e => e.type === 'steal').items;
  assert.equal(stolen.length, 2, 'his Luck point buys a second item');
  assert.ok(stolen.includes('coin'));
  assert.equal(thief.luck, 2, 'spends 1 for the extra item, then the coin gives 1 back');
  fullRound(game); fullRound(game);
  thief.luck = 3;
  use(game, 0, 'Pickpocket', enemy(1));
  assert.ok(thief.luck <= 3, 'no more than 3 Luck points');
});

test('Red Mage: Jack of All Trades picks slot 1 from her aether, and each skill improves the other kind', () => {
  const game = setup(['red-mage', 'warrior', 'monk'], ['thief', 'black-mage', 'white-mage']);
  const red = game.teams[0][0];
  const slot1 = () => engine.skillAt(game, red, 0).name;
  // Each living character brings one of the turn's new aether; hers picks the skill.
  for (const [type, name] of [['strength', 'Fira'], ['intelligence', 'Thundera'], ['vitality', 'Sword Slice'], ['wisdom', 'Blizzard']]) {
    red.jack = type;
    assert.equal(slot1(), name);
  }
  // Sword Slice: 30 damage, then her non-damage skills are improved through her next turn.
  red.jack = 'vitality';
  use(game, 0, 'Sword Slice', enemy(0));
  assert.equal(game.teams[1][0].hp, 70);
  fullRound(game);
  assert.equal(engine.modeStacks(game, red, 'red-mage-support-up'), 1, 'still improved on her next turn');
  game.teams[0][1].hp = 50;
  use(game, 0, 'Cure', { side: 0, slot: 1 });
  assert.equal(game.teams[0][1].hp, 80, 'improved Cure heals 30');
  // Cure improved her damage skills: Fira deals all 35 at once.
  fullRound(game);
  assert.equal(engine.modeStacks(game, red, 'red-mage-support-up'), 0, 'the earlier improvement ran out');
  assert.equal(engine.modeStacks(game, red, 'red-mage-damage-up'), 1);
  red.jack = 'strength';
  game.aether[0] = { ...all };
  use(game, 0, 'Fira', enemy(1));
  assert.equal(game.teams[1][1].hp, 65);
  fullRound(game);
  assert.equal(game.teams[1][1].hp, 65, 'nothing after an improved Fira');
  // An unimproved Fira: 25 now, then 5 on each of her next 2 turns; Cure takes the rest off.
  game.teams[0][0].statuses = [];
  use(game, 0, 'Fira', enemy(2));
  assert.equal(game.teams[1][2].hp, 75);
  fullRound(game);
  assert.equal(game.teams[1][2].hp, 70);
  // Temper (kito, Dec 28): one other ally's next non-affliction damage is 5 higher; improved, it reaches both.
  red.statuses = [];
  assert.equal(engine.targets(game, red, 2).candidates.includes(red), false, 'Temper is for an ally, not herself');
  game.aether[0] = { ...all };
  use(game, 0, 'Temper', { side: 0, slot: 1 });
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'temper').length, 1);
  assert.equal(engine.statusesOf(game, game.teams[0][2], 'temper').length, 0);
  const before = game.teams[1][0].hp;
  use(game, 1, 'Sword Slash', enemy(0));
  assert.equal(game.teams[1][0].hp, before - 25, 'Temper adds 5');
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'temper').length, 0, 'used up by that hit');
  fullRound(game);
  // Temper improved her damage skills: Thundera ignores invulnerability and stuns their harmful skills.
  red.jack = 'intelligence';
  const thief = game.teams[1][0];
  thief.statuses.push({ kind: 'invulnerable', until: game.turn + 2, casterSide: 1, casterSlot: 0, harmful: false });
  assert.ok(engine.targets(game, red, 0).candidates.includes(thief), 'improved Thundera ignores invulnerability');
  const hp = thief.hp;
  use(game, 0, 'Thundera', enemy(0));
  assert.equal(thief.hp, hp - 35);
  nextTurn(game);
  game.aether[1] = { ...all };
  assert.equal(engine.usable(game, thief, 0).ok, false, 'Dagger Stab is stunned');
  assert.equal(engine.usable(game, thief, 3).ok, true, 'Backflip still works');
  nextTurn(game);
  // Thundera improved her non-damage skills: Temper still goes on one ally (its stack works on any damage, see below),
  // and Haste can go on an ally.
  assert.notEqual(engine.targets(game, red, 2).mode, 'all');
  assert.equal(engine.effectiveSkill(game, red, 2).effects[0].all, true, 'improved Temper boosts any damage');
  assert.deepEqual(engine.targets(game, red, 3).candidates.map(unit => unit.slot), [0, 1, 2]);
  // An unimproved Blizzard hits the whole team for 15; Haste makes her invulnerable.
  red.statuses = [];
  red.jack = 'wisdom';
  assert.equal(engine.targets(game, red, 3).candidates.length, 1, 'Haste is just for her until improved');
  game.aether[0] = { ...all };
  game.teams[1].forEach(unit => { unit.hp = 100; });
  const hps = game.teams[1].map(unit => unit.hp);
  use(game, 0, 'Blizzard');
  assert.deepEqual(game.teams[1].map(unit => unit.hp), hps.map(value => value - 15));
  assert.equal(engine.targets(game, red, 3).candidates.length, 3, 'Blizzard improved Haste again');
  // At the start of her turn the new aether she brings sets slot 1.
  nextTurn(game);
  const gained = nextTurn(game).find(e => e.type === 'gain').types;
  assert.equal(red.jack, gained[0]);
});

test('Temper: no cooldown, stacks, and lasts until the ally deals non-affliction damage', () => {
  const game = setup(['red-mage', 'warrior', 'black-mage']);
  const red = game.teams[0][0];
  // No cooldown, and it stacks: two Tempers make the next hit 10 higher, then it is gone.
  red.statuses = [];
  game.aether[0] = { ...all };
  use(game, 0, 'Temper', { side: 0, slot: 1 });
  fullRound(game);
  assert.equal(engine.cooldownLeft(game, red, 2), 0, 'no cooldown');
  red.statuses = [];
  game.aether[0] = { ...all };
  use(game, 0, 'Temper', { side: 0, slot: 1 });
  const stacked = engine.statusesOf(game, game.teams[0][1], 'temper');
  assert.equal(stacked.length, 1, 'one effect that stacks');
  assert.equal(stacked[0].amount, 10);
  assert.equal(stacked[0].stacks, 2);
  // Still there on later turns until they deal damage.
  fullRound(game);
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'temper')[0].amount, 10, 'lasts until used');
  // A one-hit skill uses one stack: +5, and the other stack waits for the next hit (kito, Dec 28).
  game.aether[0] = { ...all };
  game.teams[1][0].hp = 100;
  use(game, 1, 'Sword Slash', enemy(0));
  assert.equal(game.teams[1][0].hp, 75, 'one stack, 5 more');
  const left = engine.statusesOf(game, game.teams[0][1], 'temper');
  assert.equal(left.length, 1);
  assert.equal(left[0].stacks, 1);
  assert.equal(left[0].amount, 5);
  fullRound(game);
  game.aether[0] = { ...all };
  game.teams[1][0].hp = 100;
  use(game, 1, 'Sword Slash', enemy(0));
  assert.equal(game.teams[1][0].hp, 75, 'the second stack');
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'temper').length, 0, 'all used');
  fullRound(game);
  game.aether[0] = { ...all };
  game.teams[1][0].hp = 100;
  use(game, 1, 'Sword Slash', enemy(0));
  assert.equal(game.teams[1][0].hp, 80, 'the hit after is normal');
});

test('Temper: each hit of a skill that hits more than once uses a stack', () => {
  // Warrior in Dual Wield Mode: Sword Slash hits twice for 10. Each hit spends one Temper stack for 5 more.
  const drop = stacks => {
    const game = setup(['red-mage', 'warrior', 'black-mage']);
    // Tempers on earlier turns; Dual Wield Mode on the last of them, so it is still on for the Sword Slash.
    for (let i = 0; i < Math.max(1, stacks); i++) {
      game.aether[0] = { ...all };
      if (i < stacks) use(game, 0, 'Temper', { side: 0, slot: 1 });
      if (i === Math.max(1, stacks) - 1) use(game, 1, 'Dual Wield Mode');
      fullRound(game);
    }
    game.aether[0] = { ...all };
    const target = game.teams[1][0];
    target.hp = 100;
    use(game, 1, 'Sword Slash', enemy(0));
    const left = engine.statusesOf(game, game.teams[0][1], 'temper')[0];
    return { lost: 100 - target.hp, left: left ? left.stacks : 0 };
  };
  assert.deepEqual(drop(0), { lost: 20, left: 0 }, 'two hits of 10');
  assert.deepEqual(drop(1), { lost: 25, left: 0 }, 'one stack: first hit 15, second 10');
  assert.deepEqual(drop(2), { lost: 30, left: 0 }, 'two stacks: both hits 15');
  assert.deepEqual(drop(3), { lost: 30, left: 1 }, 'three stacks: two used, one left');
});

test('Temper: affliction damage neither uses it nor gets it', () => {
  const run = tempered => {
    const game = setup(['red-mage', 'warrior', 'black-mage']);
    const mage = game.teams[0][2];
    if (tempered) use(game, 0, 'Temper', { side: 0, slot: 2 });
    const target = game.teams[1][0];
    let hp = target.hp;
    use(game, 2, 'Fire', enemy(0));
    const fire = hp - target.hp;
    const kept = engine.statusesOf(game, mage, 'temper').length;
    fullRound(game);
    game.aether[0] = { ...all };
    const second = game.teams[1][1];
    hp = second.hp;
    use(game, 2, 'Ice', enemy(1));
    return { fire, kept, ice: hp - second.hp, after: engine.statusesOf(game, mage, 'temper').length };
  };
  const plainGame = run(false);
  const temperGame = run(true);
  assert.equal(temperGame.fire, plainGame.fire, 'Fire is affliction damage: no extra');
  assert.equal(temperGame.kept, 1, 'Temper waits for non-affliction damage');
  assert.equal(temperGame.ice, plainGame.ice + 5, 'Ice gets the extra 5');
  assert.equal(temperGame.after, 0, 'then it is used up');
});

test('Temper improved: its stack also boosts affliction damage, on one ally (kito, Dec 28)', () => {
  const run = improved => {
    const game = setup(['red-mage', 'warrior', 'black-mage']);
    const [red, , mage] = game.teams[0];
    if (improved) red.statuses.push({ kind: 'mode', mode: 'red-mage-support-up', until: game.turn + 3, casterSide: 0, casterSlot: 0, harmful: false, amount: 0 });
    const targets = engine.targets(game, red, 2);
    use(game, 0, 'Temper', { side: 0, slot: 2 });
    const target = game.teams[1][0];
    const hp = target.hp;
    use(game, 2, 'Fire', enemy(0));
    return { mode: targets.mode, fire: hp - target.hp, left: engine.statusesOf(game, mage, 'temper').length,
      warrior: engine.statusesOf(game, game.teams[0][1], 'temper').length };
  };
  const plain = run(false);
  const improved = run(true);
  assert.equal(plain.left, 1, 'a plain stack waits for non-affliction damage');
  assert.equal(improved.fire, plain.fire + 5, 'Fire gets 5 more');
  assert.equal(improved.left, 0, 'and uses the stack');
  assert.equal(improved.warrior, 0, 'only the one ally gets it');
});

test('Red Mage: slot 1 goes on the used skill\'s cooldown, whichever skill it changes to', () => {
  const game = setup(['red-mage', 'warrior', 'monk'], ['thief', 'black-mage', 'white-mage']);
  const red = game.teams[0][0];
  red.jack = 'wisdom';
  use(game, 0, 'Blizzard');
  fullRound(game);
  // Her next turn: the slot sits out Blizzard's 1 turn cooldown, whatever her aether turns it into.
  game.aether[0] = { ...all };
  for (const type of ['wisdom', 'vitality', 'strength', 'intelligence']) {
    red.jack = type;
    assert.equal(engine.usable(game, red, 0).ok, false, `${engine.skillAt(game, red, 0).name} is on cooldown`);
    assert.equal(engine.cooldownLeft(game, red, 0), 1);
  }
  // The turn after, the slot is ready again, whichever skill it shows.
  fullRound(game);
  game.aether[0] = { ...all };
  for (const type of ['wisdom', 'vitality', 'strength', 'intelligence']) {
    red.jack = type;
    assert.equal(engine.usable(game, red, 0).ok, true, `${engine.skillAt(game, red, 0).name} is ready`);
  }
  // A skill with no cooldown (Fira) leaves the slot ready next turn, Blizzard included.
  red.jack = 'strength';
  use(game, 0, 'Fira', enemy(0));
  fullRound(game);
  game.aether[0] = { ...all };
  red.jack = 'wisdom';
  assert.equal(engine.usable(game, red, 0).ok, true, 'Blizzard is ready after Fira');
  // A cooldown changed in the editor is the one the slot goes on.
  red.jack = 'strength';
  const fira = byId('red-mage').skills[0].jack.strength;
  const before = fira.cooldown;
  fira.cooldown = 2;
  try {
    use(game, 0, 'Fira', enemy(0));
    fullRound(game);
    game.aether[0] = { ...all };
    red.jack = 'vitality';
    assert.equal(engine.cooldownLeft(game, red, 0), 2, 'Sword Slice waits out Fira\'s 2 turns');
  } finally { fira.cooldown = before; }
});

test('effects for future kits: defense, reduction, afflictions, heals and stuns', () => {
  const kit = (id, effects, target = 'enemy') => ({ id, name: id, portrait: '', skills: [
    { id: `${id}-1`, name: 'One', cost: ['random'], cooldown: 0, classes: [], target, effects },
    { id: `${id}-2`, name: 'Two', empty: true, cost: [], cooldown: 0, classes: [], target: 'self', effects: [] },
    { id: `${id}-3`, name: 'Three', empty: true, cost: [], cooldown: 0, classes: [], target: 'self', effects: [] },
    { id: `${id}-4`, name: 'Four', empty: true, cost: [], cooldown: 0, classes: [], target: 'self', effects: [] },
  ] });
  const testRoster = [
    kit('shield', [{ type: 'defense', amount: 15, turns: 1 }, { type: 'reduce', amount: 5, turns: 1 }], 'allies'),
    kit('poison', [{ type: 'afflict', amount: 10, turns: 2 }]),
    kit('cure', [{ type: 'heal', amount: 25 }], 'ally'),
    kit('hit', [{ type: 'damage', amount: 30 }]),
    kit('stop', [{ type: 'stun', amount: 0, turns: 1 }]),
    kit('pierce', [{ type: 'damage', amount: 10, piercing: true }]),
  ];
  const game = engine.create({ teams: [['shield', 'poison', 'cure'], ['hit', 'stop', 'pierce']], roster: testRoster, random: () => 0 });
  game.aether[0] = { strength: 9, intelligence: 0, vitality: 0, wisdom: 0 };
  engine.execute(game, [
    { slot: 0, skill: 0, target: { side: 0, slot: 0 } },
    { slot: 1, skill: 0, target: { side: 1, slot: 0 } },
  ], ['strength', 'strength']);
  assert.equal(game.teams[1][0].hp, 90, 'affliction hits at once');
  nextTurn(game);
  game.aether[1] = { strength: 9, intelligence: 0, vitality: 0, wisdom: 0 };
  engine.execute(game, [
    { slot: 0, skill: 0, target: { side: 0, slot: 0 } },
    { slot: 1, skill: 0, target: { side: 0, slot: 1 } },
    { slot: 2, skill: 0, target: { side: 0, slot: 0 } },
  ], ['strength', 'strength', 'strength']);
  assert.equal(game.teams[0][0].hp, 80);
  assert.equal(engine.has(game, game.teams[0][1], 'stun'), true);
  nextTurn(game);
  assert.equal(game.teams[1][0].hp, 80, 'affliction ticks on the caster\'s next turn');
  assert.equal(engine.usable(game, game.teams[0][1], 0).ok, false, 'stunned');
  engine.execute(game, [{ slot: 2, skill: 0, target: { side: 0, slot: 0 } }], ['strength']);
  assert.equal(game.teams[0][0].hp, 100);
  nextTurn(game); nextTurn(game);
  assert.equal(game.teams[1][0].hp, 80, 'a 2-turn affliction hits twice in all');
});

test('exchange trades 2 of one aether for 1 of another', () => {
  const game = engine.create({ teams: [jobs, foes], roster, random: () => 0 });
  game.aether[0] = { strength: 2, intelligence: 0, vitality: 0, wisdom: 0 };
  assert.equal(engine.exchange(game, 0, 'strength', 'wisdom'), true);
  assert.deepEqual(game.aether[0], { strength: 0, intelligence: 0, vitality: 0, wisdom: 1 });
  assert.equal(engine.exchange(game, 0, 'wisdom', 'strength'), false);
});

test('the practice bot plays legal turns until someone wins, with every kit', () => {
  const ids = roster.map(f => f.id);
  for (const [n, start] of [7, 99, 1234, 4242, 31337, 5, 77].entries()) {
    let seed = start;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    // Seven fighters, three a side: each game leaves a different one out, so every kit plays.
    const teams = [[0, 1, 2], [3, 4, 5]].map(team => team.map(i => ids[(i + n) % ids.length]));
    if (start % 2) teams.reverse();
    const game = engine.create({ teams, roster, random });
    for (let turn = 0; turn < 600 && game.winner === null; turn++) {
      const { plan, payment } = engine.botPlan(game);
      assert.equal(engine.checkPlan(game, engine.active(game), plan), null);
      engine.execute(game, plan, payment);
      nextTurn(game);
    }
    assert.notEqual(game.winner, null, `seed ${start}`);
  }
});

test('White Mage: Silence takes away non-damage effects for 1 turn and hurts them for each new skill', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['monk', 'warrior', 'black-mage']);
  use(game, 0, 'Silence', enemy(0));
  const monk = game.teams[1][0];
  assert.equal(monk.hp, 80, '20 piercing damage');
  assert.equal(engine.has(game, monk, 'silence'), true);
  nextTurn(game);
  // The Black Belt's Punch keeps its damage but not its combo point, and he takes 15 more for using it.
  const events = use(game, 0, 'Punch', { side: 0, slot: 1 });
  assert.equal(game.teams[0][1].hp, 90);
  assert.equal(monk.combo, 0, 'the combo point is nullified');
  assert.ok(events.some(e => e.type === 'silenced'));
  assert.equal(monk.hp, 65, '15 more damage for using a new skill');
  nextTurn(game);
  assert.equal(engine.has(game, monk, 'silence'), false, 'lasts 1 turn');
  nextTurn(game);
  monk.readyAt = [0, 0, 0, 0];
  use(game, 0, 'Punch', { side: 0, slot: 1 });
  assert.equal(monk.combo, 1);
  assert.equal(monk.hp, 65);
});

test('White Mage: Silence stops a stun and a defensive skill', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['black-mage', 'warrior', 'thief']);
  use(game, 0, 'Silence', enemy(0));
  nextTurn(game);
  game.teams[1][0].affinity = 'fire'; // no Frost bonus
  use(game, 0, 'Ice', { side: 0, slot: 1 });
  assert.equal(game.teams[0][1].hp, 85, 'Ice still deals its damage');
  assert.equal(engine.stunned(game, game.teams[0][1]), false, 'but its stun is nullified');
  assert.equal(game.teams[1][0].hp, 65);
});

test('White Mage: Regen heals the whole team and cleanses afflictions now and next turn', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['black-mage', 'warrior', 'thief']);
  game.teams[0].forEach(unit => { unit.hp = 50; });
  nextTurn(game);
  game.teams[1][0].affinity = 'frost';
  use(game, 0, 'Fire', { side: 0, slot: 1 });
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [50, 35, 50], 'Fire: 15 to one enemy');
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'afflict').length, 1);
  nextTurn(game);
  const events = use(game, 0, 'Regen', { side: 0, slot: 0 });
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [70, 55, 70], '20 each, after Fire');
  assert.ok(events.some(e => e.type === 'cleanse'));
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'afflict').length, 0, 'Fire is cleansed');
  assert.equal(engine.usable(game, game.teams[0][0], skill('white-mage', 'Regen')).ok, false);
  nextTurn(game);
  game.teams[1][0].affinity = 'frost';
  game.teams[1][0].readyAt = [0, 0, 0, 0];
  use(game, 0, 'Fire', { side: 0, slot: 1 });
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [70, 40, 70], 'affliction damage goes past the destructible defense');
  nextTurn(game);
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [90, 60, 90], 'second heal on her next turn');
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'afflict').length, 0, 'and the new Fire is cleansed too');
  fullRound(game);
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [90, 60, 90], 'Regen lasts 2 turns');
});

test('White Mage: Regen gives the whole team 15 destructible defense for 1 turn, only on the turn it is used', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['warrior', 'black-mage', 'thief']);
  game.teams[0].forEach(unit => { unit.hp = 50; });
  use(game, 0, 'Regen', { side: 0, slot: 0 });
  assert.deepEqual(game.teams[0].map(unit => unit.hp), [70, 70, 70], 'heals 20 now');
  assert.deepEqual(game.teams[0].map(unit => engine.statusesOf(game, unit, 'defense').reduce((sum, s) => sum + s.left, 0)), [15, 15, 15]);
  nextTurn(game);
  const before = game.teams[0][1].hp;
  const events = use(game, 0, 'Sword Slash', { side: 0, slot: 1 });
  const hit = events.find(e => e.type === 'damage' && e.target.slot === 1 && e.target.side === 0);
  assert.equal(hit.absorbed, 15, 'the defense soaks up the first 15 damage');
  assert.equal(game.teams[0][1].hp, before - (hit.amount), 'only the rest gets through');
  assert.equal(engine.statusesOf(game, game.teams[0][1], 'defense').length, 0, 'used up');
  nextTurn(game);
  assert.deepEqual(game.teams[0].map(unit => engine.statusesOf(game, unit, 'defense').length), [0, 0, 0], 'gone by her next turn');
  fullRound(game);
  assert.deepEqual(game.teams[0].map(unit => engine.statusesOf(game, unit, 'defense').length), [0, 0, 0], 'the second heal brings no new defense');
});

test('White Mage: Life heals 50, revives a fallen ally and grows its cooldown by 2 each revive', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['black-mage', 'warrior', 'thief']);
  const wm = game.teams[0][0];
  const warrior = game.teams[0][1];
  const life = skill('white-mage', 'Life');
  game.teams[0][2].hp = 30;
  use(game, 0, 'Life', { side: 0, slot: 2 });
  assert.equal(game.teams[0][2].hp, 80);
  assert.equal(engine.effectiveSkill(game, wm, life).cooldown, 1, 'healing a living ally keeps the cooldown');
  warrior.hp = 0; warrior.alive = false;
  wm.readyAt = [0, 0, 0, 0];
  fullRound(game);
  assert.ok(engine.targets(game, wm, life).candidates.includes(warrior), 'can be used on a fallen ally');
  assert.ok(!engine.targets(game, wm, skill('white-mage', 'Blink')).candidates.includes(warrior), 'Blink can\'t');
  const events = use(game, 0, 'Life', { side: 0, slot: 1 });
  assert.ok(events.some(e => e.type === 'revive'));
  assert.equal(warrior.alive, true);
  assert.equal(warrior.hp, 50);
  assert.equal(engine.effectiveSkill(game, wm, life).cooldown, 3);
  fullRound(game); fullRound(game); fullRound(game);
  assert.match(engine.usable(game, wm, life).reason, /cooldown/, 'waits 3 turns now');
  fullRound(game);
  assert.equal(engine.usable(game, wm, life).ok, true);
  warrior.hp = 0; warrior.alive = false;
  use(game, 0, 'Life', { side: 0, slot: 1 });
  assert.equal(engine.effectiveSkill(game, wm, life).cooldown, 5, 'stacks');
});

test('White Mage: Blink makes her or one ally invulnerable for 1 turn', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['black-mage', 'warrior', 'thief']);
  use(game, 0, 'Blink', { side: 0, slot: 1 });
  assert.equal(engine.has(game, game.teams[0][1], 'invulnerable'), true);
  nextTurn(game);
  assert.ok(!engine.targets(game, game.teams[1][1], 0).candidates.includes(game.teams[0][1]));
  nextTurn(game);
  assert.equal(engine.has(game, game.teams[0][1], 'invulnerable'), false);
  game.teams[0][0].readyAt = [0, 0, 0, 0];
  use(game, 0, 'Blink', { side: 0, slot: 0 });
  assert.equal(engine.has(game, game.teams[0][0], 'invulnerable'), true);
});

test('Black Belt: Flurry costs 1 Strength, Strong Uppercut costs Vitality and Strength', () => {
  const game = setup(['monk', 'warrior', 'thief']);
  const monk = game.teams[0][0];
  game.aether[0] = { strength: 1, intelligence: 3, vitality: 0, wisdom: 0 };
  assert.equal(engine.usable(game, monk, skill('monk', 'Flurry of Punches')).ok, true);
  game.aether[0] = { strength: 0, intelligence: 3, vitality: 0, wisdom: 0 };
  assert.equal(engine.usable(game, monk, skill('monk', 'Flurry of Punches')).ok, false);
  monk.combo = 10;
  game.aether[0] = { strength: 1, intelligence: 0, vitality: 1, wisdom: 0 };
  assert.equal(engine.usable(game, monk, skill('monk', 'Strong Uppercut')).ok, true);
  use(game, 0, 'Strong Uppercut', enemy(0));
  assert.equal(game.teams[1][0].alive, false, '10 combo points x 10 = 100');
});

test('White Mage: Regen has a 3 turn cooldown', () => {
  const game = setup(['white-mage', 'warrior', 'thief'], ['black-mage', 'warrior', 'thief']);
  const wm = game.teams[0][0];
  const regen = skill('white-mage', 'Regen');
  use(game, 0, 'Regen', { side: 0, slot: 0 });
  for (let round = 1; round <= 3; round++) {
    fullRound(game);
    game.aether[0] = { ...all };
    assert.match(engine.usable(game, wm, regen).reason, /cooldown/, `still waiting after ${round} turn(s)`);
  }
  fullRound(game);
  game.aether[0] = { ...all };
  assert.equal(engine.usable(game, wm, regen).ok, true, 'ready again on the 4th turn');
});

test('Vampire Lord: a villain with Vampire Claw, Gaze, Vampire Bite and Flee, which becomes Swarm of Bats', () => {
  const lord = byId('vampire-lord');
  assert.equal(lord.group, 'villain');
  assert.ok(roster.filter(f => f.group === 'job').length === 13, 'the six starters, the upgraded Jobs and Barrett are Job characters');
  assert.deepEqual(lord.mission && [lord.mission.wins, lord.mission.group], [8, 'job']);
  const line = s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}`;
  assert.deepEqual(lord.skills.map(line), ['Vampire Claw|vitality|1|Physical,Control', 'Gaze (Dazzle)|wisdom|2|Tactical,Instant',
    'Vampire Bite|vitality+wisdom|0|Physical,Instant', 'Flee|random|4|Tactical,Instant']);
  assert.equal(line(lord.skills[3].swap), 'Swarm of Bats|vitality+wisdom+random|5|Physical,Ongoing');
  assert.equal(lord.passive, undefined);
});

test('Vampire Lord: Vampire Claw hits twice, heals 30% of his missing health on the second hit and slows a weakened target', () => {
  const game = setup(['vampire-lord', 'warrior', 'monk']);
  const [lord] = game.teams[0];
  const target = game.teams[1][0];
  lord.hp = 40;
  use(game, 0, 'Vampire Claw', enemy(0));
  assert.equal(target.hp, 85);
  assert.equal(lord.hp, 40, 'no heal on the first hit');
  fullRound(game);
  assert.equal(target.hp, 70);
  assert.equal(lord.hp, 58, '30% of 60 missing');
  fullRound(game);
  assert.equal(target.hp, 70, 'only two hits');
  // A target at 50 health or less: every skill already cooling down waits a turn more after each hit.
  const second = setup(['vampire-lord', 'warrior', 'monk']);
  const victim = second.teams[1][0];
  victim.hp = 60;
  victim.readyAt = [second.turn + 1 + 2 * 2, 0, 0, 0]; // 2 turns of cooldown left on their first skill
  use(second, 0, 'Vampire Claw', enemy(0));
  assert.equal(victim.hp, 45);
  nextTurn(second);
  assert.equal(engine.cooldownLeft(second, victim, 0), 3, 'one more turn');
  assert.equal(engine.cooldownLeft(second, victim, 1), 0, 'ready skills stay ready');
});

test('Vampire Lord: Gaze stuns, freezes cooldowns, marks the target and, at 50 health or less, exposes them', () => {
  const game = setup(['vampire-lord', 'warrior', 'monk']);
  const target = game.teams[1][2]; // White Mage
  target.readyAt = [game.turn + 1 + 2, 0, 0, 0];
  use(game, 0, 'Gaze (Dazzle)', enemy(2));
  nextTurn(game);
  assert.ok(engine.stunned(game, target));
  assert.equal(engine.cooldownLeft(game, target, 0), 2, 'its cooldown waited a turn');
  assert.equal(engine.has(game, target, 'expose'), false, 'not exposed above 50 health');
  nextTurn(game);
  // The next new skill he uses on them steals 10 health.
  use(game, 0, 'Vampire Bite', enemy(2));
  assert.equal(target.hp, 100 - 35 - 10);
  assert.equal(game.teams[0][0].hp, 100);
  assert.equal(engine.statusesOf(game, target, 'mark').length, 0, 'the mark is used up');

  const low = setup(['vampire-lord', 'warrior', 'monk'], ['thief', 'red-mage', 'warrior']);
  const guard = low.teams[1][2];
  guard.hp = 50;
  use(low, 0, 'Gaze (Dazzle)', enemy(2));
  assert.ok(engine.has(low, guard, 'expose'));
  // Invulnerable and damage reduction don't work on them now.
  guard.statuses.push({ kind: 'invulnerable', until: low.turn + 3, casterSide: 1, casterSlot: 2 }, { kind: 'reduce', amount: 15, until: low.turn + 3, casterSide: 1, casterSlot: 2 });
  assert.equal(engine.invulnerable(low, guard), false);
  nextTurn(low); nextTurn(low);
  use(low, 1, 'Sword Slash', enemy(2));
  assert.equal(guard.hp, 30, 'the Warrior\'s full 20 damage: their damage reduction does nothing');
});

test('Vampire Lord: Vampire Bite deals 35 piercing damage, heals him 15 and burns a Red or Blue aether from a weakened target', () => {
  const game = setup(['vampire-lord', 'warrior', 'monk']);
  const [lord] = game.teams[0];
  lord.hp = 50;
  use(game, 0, 'Vampire Bite', enemy(0));
  assert.equal(game.teams[1][0].hp, 65);
  assert.equal(lord.hp, 65);
  assert.deepEqual(game.aether[1], all, 'no aether taken above 50 health');
  // Brought to 50 health or less by the bite: 1 Red or Blue aether leaves their pool.
  const second = setup(['vampire-lord', 'warrior', 'monk']);
  second.teams[1][1].hp = 80;
  use(second, 0, 'Vampire Bite', enemy(1));
  assert.equal(second.teams[1][1].hp, 45);
  const pool = second.aether[1];
  assert.equal(pool.strength + pool.intelligence, 17);
  assert.equal(pool.vitality + pool.wisdom, 18);
});

test('Vampire Lord: Flee makes him invulnerable and its slot is Swarm of Bats while it cools down', () => {
  const game = setup(['vampire-lord', 'warrior', 'monk']);
  const [lord] = game.teams[0];
  assert.equal(engine.skillAt(game, lord, 3).name, 'Flee');
  use(game, 0, 'Flee');
  assert.ok(engine.has(game, lord, 'invulnerable'));
  nextTurn(game);
  assert.equal(engine.skillAt(game, lord, 3).name, 'Swarm of Bats', 'on the opponent\'s turn too');
  nextTurn(game);
  assert.equal(engine.skillAt(game, lord, 3).name, 'Swarm of Bats');
  assert.ok(engine.usable(game, lord, 3).ok, 'Swarm of Bats has its own cooldown');
  // Swarm of Bats: invulnerable for 2 turns, no new skills, and steals 5 from each enemy now and next turn (10 from a weakened one).
  const foesNow = game.teams[1];
  foesNow[1].hp = 40;
  lord.hp = 50;
  use(game, 0, 'Swarm of Bats', null);
  assert.deepEqual(foesNow.map(u => u.hp), [95, 30, 95]);
  assert.equal(lord.hp, 70);
  nextTurn(game);
  assert.ok(engine.invulnerable(game, lord));
  nextTurn(game);
  assert.deepEqual(foesNow.map(u => u.hp), [90, 20, 90]);
  assert.equal(lord.hp, 90);
  assert.equal(engine.usable(game, lord, 0).ok, false, 'no new skills during the swarm');
  assert.match(engine.usable(game, lord, 0).reason, /Swarm of Bats/);
  assert.ok(engine.invulnerable(game, lord), 'still invulnerable');
  fullRound(game);
  assert.deepEqual(foesNow.map(u => u.hp), [90, 20, 90], 'two steals in all');
  assert.equal(engine.invulnerable(game, lord), false);
  assert.ok(engine.usable(game, lord, 0).ok);
  // Flee is ready again (4 of his turns after it) before Swarm of Bats is: the slot goes back to Flee.
  fullRound(game);
  assert.equal(engine.skillAt(game, lord, 3).name, 'Swarm of Bats', 'Flee has 1 turn left');
  fullRound(game);
  assert.equal(engine.skillAt(game, lord, 3).name, 'Flee');
});

test('Mug: while Thief Gloves is on, Pickpocket\'s slot is Mug, which hits for 15, steals two items and has no cooldown', () => {
  const game = setup(['thief', 'monk', 'warrior'], ['warrior', 'red-mage', 'white-mage']);
  const thief = game.teams[0][0];
  const slot = byId('thief').skills.findIndex(entry => entry.id === 'thief-pickpocket');
  assert.equal(engine.skillAt(game, thief, slot).name, 'Pickpocket');
  use(game, 0, 'Thief Gloves', { side: 0, slot: 0 });
  const mug = engine.skillAt(game, thief, slot);
  assert.equal(mug.name, 'Mug');
  assert.equal(mug.icon, byId('thief').skills[slot].icon, 'same picture');
  assert.equal(mug.anim, 'steal', 'same animation');
  assert.deepEqual(engine.effectiveSkill(game, thief, slot).cost, ['vitality'], 'same cost as Pickpocket');
  fullRound(game);
  game.aether = [{ ...all }, { ...all }];
  const foe = game.teams[1][0];
  thief.luck = 0;
  const events = use(game, 0, 'Mug', enemy(0));
  assert.equal(foe.hp, 85, 'Mug deals 15 damage');
  assert.equal(events.find(e => e.type === 'steal').items.length, 2, 'steals two items');
  fullRound(game);
  assert.equal(engine.usable(game, thief, slot).ok, true, 'no cooldown');
  for (let i = 0; i < 4; i++) fullRound(game);
  assert.equal(engine.skillAt(game, thief, slot).name, 'Pickpocket', 'back to Pickpocket when the gloves come off');
});

test('Dagger Stab: its 20 damage pierces when it spends a Luck point, and is normal damage without one', () => {
  const game = setup(['thief', 'monk', 'warrior'], ['warrior', 'red-mage', 'white-mage']);
  const thief = game.teams[0][0];
  const foe = game.teams[1][0];
  nextTurn(game);
  use(game, 0, 'Dual Wield Mode', { side: 1, slot: 0 });
  nextTurn(game);
  game.aether = [{ ...all }, { ...all }];
  assert.equal(thief.luck, 1);
  let before = foe.hp;
  use(game, 0, 'Dagger Stab', enemy(0));
  assert.equal(before - foe.hp, 20, 'with a Luck point: piercing, so 15 damage reduction does nothing');
  assert.equal(thief.luck, 0);
  fullRound(game);
  game.aether = [{ ...all }, { ...all }];
  before = foe.hp;
  use(game, 0, 'Dagger Stab', enemy(0));
  assert.equal(before - foe.hp, 5, 'without one: normal damage, 20 - 15 reduction');
});

test('Thief items (kito, Dec 28): a Luck point buys 1 more item, Mana Potion takes any color, Iron Ring lasts until broken', () => {
  const game = setup(['thief', 'monk', 'warrior'], ['warrior', 'red-mage', 'white-mage']);
  const thief = game.teams[0][0];
  assert.equal(thief.luck, 1);
  let stolen = use(game, 0, 'Pickpocket', enemy(0)).find(e => e.type === 'steal').items;
  assert.equal(stolen.length, 2, 'with a Luck point: 2 items');
  assert.equal(thief.luck, 0, 'and the point is spent');
  fullRound(game); fullRound(game);
  stolen = use(game, 0, 'Pickpocket', enemy(0)).find(e => e.type === 'steal').items;
  assert.equal(stolen.length, 1, 'without one: 1 item');
  // Mana Potion: any color the enemy team has, not only Red or White.
  const mana = engine.create({ teams: [['thief', 'monk', 'warrior'], foes], roster, random: () => 0.25 });
  mana.aether = [{ strength: 0, intelligence: 0, vitality: 1, wisdom: 0 }, { strength: 0, intelligence: 3, vitality: 0, wisdom: 0 }];
  mana.teams[0][0].luck = 0;
  const ev = engine.execute(mana, [{ slot: 0, skill: skill('thief', 'Pickpocket'), target: enemy(0) }], []);
  assert.deepEqual(ev.find(e => e.type === 'steal').items, ['mana']);
  assert.equal(mana.aether[1].intelligence, 2, 'takes a Blue Aether');
  assert.equal(mana.aether[0].intelligence, 1);
  // Iron Ring: permanent, and gone once damage uses it up.
  const ring = engine.create({ teams: [['thief', 'monk', 'warrior'], ['warrior', 'red-mage', 'white-mage']], roster, random: () => 0.65 });
  ring.aether = [{ ...all }, { ...all }];
  const ringThief = ring.teams[0][0];
  ringThief.luck = 0;
  use(ring, 0, 'Pickpocket', enemy(0));
  assert.equal(engine.statusesOf(ring, ringThief, 'defense')[0].permanent, true);
  nextTurn(ring);
  ring.aether = [{ ...all }, { ...all }];
  use(ring, 0, 'Sword Slash', { side: 0, slot: 0 });
  assert.equal(engine.statusesOf(ring, ringThief, 'defense').length, 0, 'a 20 damage hit breaks the 15 defense');
});
