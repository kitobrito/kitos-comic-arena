'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const missions = require('../prototypes/final-fantasy-arena/missions');
const catalog = require('../prototypes/final-fantasy-arena/maker-catalog');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const tiamat = roster.find(fighter => fighter.id === 'tiamat');
const enemy = slot => ({ side: 1, slot });
const ally = slot => ({ side: 0, slot });
const pass = game => engine.endTurn(game);
function setup(enemies = ['warrior', 'black-mage', 'white-mage'], firstSide = 0) {
  const game = engine.create({
    teams: [['tiamat', 'monk', 'white-mage'], enemies], roster, random: () => 0, firstSide,
  });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, hydra: game.teams[0][0], foes: game.teams[1] };
}
function cast(game, slot, skill, target) {
  const fighter = game.teams[engine.active(game)][slot];
  const cost = engine.effectiveSkill(game, fighter, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[fighter.side], cost));
}
const damage = (events, name) => events.filter(event => event.type === 'damage' && event.skill === name).map(event => event.amount);
const pulse = (events, name) => events.find(event => event.type === 'passivePulse' && event.name === name);

test('Tiamat’s new skills have the specified costs and cooldowns', () => {
  assert.equal(tiamat.group, 'villain');
  assert.match(tiamat.description, /six-headed/);
  assert.equal(tiamat.passive.name, 'Sixfold Instinct');
  assert.deepEqual(tiamat.skills.map(skill => [skill.name, skill.cost, skill.cooldown]), [
    ['Tempest Breath', ['vitality'], 3], ['Voltaic Fangs', ['intelligence'], 3],
    ['Venomous Breath', ['strength'], 3], ['Arcane Carapace', ['wisdom'], 4],
  ]);
});

test('Tiamat’s sprite strips have complete frames for the head pairs and force field', () => {
  const { base, frames, sheets, overlays, w, h, dual } = tiamat.sprite;
  assert.equal(dual, 'arcane-carapace');
  assert.equal(frames.idle, 12);
  assert.equal(frames.idle2, 12);
  assert.equal(frames.walk, 8);
  assert.equal(frames.carapace, 12);
  for (const skill of tiamat.skills) assert.equal(frames[skill.anim], 12);
  for (const [name, count] of Object.entries(frames)) {
    const filename = sheets[name] || `${base}${name}.png`;
    const png = fs.readFileSync(path.join(__dirname, '../prototypes/final-fantasy-arena', filename));
    assert.equal(png.readUInt32BE(16), (overlays[name]?.w || w) * count, `${name} sheet width`);
    assert.equal(png.readUInt32BE(20), overlays[name]?.h || h, `${name} sheet height`);
  }
  for (let variant = 1; variant <= 8; variant++) assert.equal(frames[`bolt-${variant}`], 6);
});

test('each head strikes at its own time, and only the first harmful cast triggers Reactive Heads', () => {
  const { game, foes } = setup();
  foes[0].hp = 60;
  foes[1].hp = 70;
  const predatory = pulse(pass(game), 'Predatory Heads');
  assert.deepEqual(predatory.target, enemy(0));
  assert.equal(predatory.anim, 'wind-bite');
  assert.equal(predatory.fx.delivery, 'melee');
  assert.equal(pulse(cast(game, 2, 2, enemy(2)), 'Reactive Heads'), undefined, 'a helpful cast does not count');
  const attack = cast(game, 0, 0, ally(1));
  assert.deepEqual(damage(attack, 'Reactive Heads'), [5]);
  assert.equal(pulse(attack, 'Reactive Heads').anim, 'volt-bite');
  assert.ok(attack.findIndex(event => event.name === 'Reactive Heads') >
    attack.findIndex(event => event.type === 'damage' && event.skill === 'Sword Slash'));
  assert.deepEqual(damage(cast(game, 1, 0, ally(1)), 'Reactive Heads'), []);
  const dominant = pulse(pass(game), 'Dominant Heads');
  assert.deepEqual(dominant.target, enemy(2));
  assert.equal(dominant.anim, 'venom-bite');
  pass(game);
  assert.deepEqual(damage(cast(game, 0, 0, ally(1)), 'Reactive Heads'), [5], 'resets next round');
});

test('passive strikes do not trigger each other and work when Tiamat goes second', () => {
  const { game } = setup(['tiamat', 'black-mage', 'white-mage'], 1);
  const turn = pass(game);
  assert.deepEqual(turn.filter(event => event.type === 'passivePulse').map(event => event.name), ['Predatory Heads', 'Dominant Heads']);
  const next = pass(game);
  assert.deepEqual(next.filter(event => event.type === 'passivePulse').map(event => event.name), ['Predatory Heads', 'Dominant Heads']);
});

test('Tempest Breath pierces, hits only its main target, and lasts for three Predatory strikes', () => {
  const { game, foes, hydra } = setup();
  for (const foe of foes) foe.statuses.push({ kind: 'reduce', amount: 3, until: 99 });
  assert.deepEqual(damage(cast(game, 0, 0), 'Predatory Heads'), []);
  for (const [hp, expected] of [[70, 17], [41, 19], [40, 24]]) {
    foes[1].hp = hp;
    const events = pass(game);
    assert.deepEqual(damage(events, 'Predatory Heads'), [expected]);
    const strike = pulse(events, 'Predatory Heads');
    assert.deepEqual(strike.targets, [enemy(1)]);
    assert.equal(strike.projectile, 'tornado');
    pass(game);
  }
  assert.equal(engine.cooldownLeft(game, hydra, 0), 1);
  assert.deepEqual(damage(pass(game), 'Predatory Heads'), [2]);
});

test('Voltaic Fangs splashes all enemies but makes only its main target spend stacks one hit at a time', () => {
  const { game, foes } = setup(['kraken', 'black-mage', 'white-mage']);
  cast(game, 0, 1);
  pass(game);
  foes[1].statuses.push({ kind: 'reduce', amount: 15, until: 99 });
  for (const foe of foes) foe.readyAt[1] = game.turn + 4;
  const trigger = cast(game, 0, 2, ally(1));
  assert.deepEqual(damage(trigger, 'Reactive Heads'), [15, 5, 5, 5]);
  assert.deepEqual(pulse(trigger, 'Reactive Heads').targets, [enemy(0), enemy(1), enemy(2)]);
  assert.equal(pulse(trigger, 'Reactive Heads').projectile, 'bolt-1');
  assert.deepEqual(trigger.filter(event => event.type === 'cooldowns' && event.skill === 'Voltaic Fangs').map(event => event.target),
    [enemy(0), enemy(1), enemy(2)]);
  assert.ok(foes.every(foe => engine.has(game, foe, 'freeze')));
  assert.deepEqual(foes.map(foe => foe.readyAt[1]), [7, 7, 7], 'each active cooldown is paralyzed for one turn');
  assert.deepEqual(foes.map(foe => foe.readyAt[3]), [0, 0, 0], 'ready skills stay ready');
  const [stack] = engine.statusesOf(game, foes[0], 'nextStrikeDown');
  assert.ok(stack);
  assert.ok(foes.slice(1).every(foe => !engine.has(game, foe, 'nextStrikeDown')));

  foes[0].statuses.push({ ...stack });
  pass(game);
  pass(game);
  cast(game, 0, 3);
  assert.equal(engine.statusesOf(game, foes[0], 'nextStrikeDown').length, 2, 'a helpful skill spends no stack');
  const hits = cast(game, 0, 0, ally(2));
  assert.deepEqual(damage(hits, 'Tentacle Slam'), [0, 0, 5, 5]);
  assert.equal(hits.filter(event => event.type === 'cancel' && event.kind === 'nextStrikeDown').length, 2);
  assert.equal(engine.statusesOf(game, foes[0], 'nextStrikeDown').length, 1, 'the retaliatory hit applies a fresh stack');
});

test('Voltaic stacks survive affliction hits and weaken delayed strikes only if applied before their cast', () => {
  const { game, foes } = setup(['warmech', 'black-mage', 'white-mage']);
  cast(game, 0, 1);
  pass(game);
  cast(game, 0, 1);
  assert.equal(engine.statusesOf(game, foes[0], 'nextStrikeDown').length, 1);
  pass(game);
  pass(game);
  cast(game, 0, 0, ally(1));
  assert.equal(engine.statusesOf(game, foes[0], 'nextStrikeDown').length, 2);
  pass(game);
  pass(game);
  assert.deepEqual(damage(pass(game), 'War Missiles'), [5]);
  pass(game);
  assert.deepEqual(damage(pass(game), 'War Missiles'), [15]);
  assert.equal(engine.statusesOf(game, foes[0], 'nextStrikeDown').length, 1);
});

test('Venomous Breath makes its head strike affliction and stacks poison based on current HP', () => {
  const { game, foes } = setup();
  cast(game, 0, 2);
  pass(game);
  foes[0].hp = 90;
  foes[1].hp = foes[2].hp = 60;
  foes[0].statuses.push({ kind: 'reduce', amount: 20, until: 99 }, { kind: 'defense', left: 20, until: 99 });
  const venom = pass(game);
  assert.deepEqual(damage(venom, 'Dominant Heads'), [10]);
  assert.equal(venom.find(event => event.type === 'damage' && event.skill === 'Dominant Heads').affliction, true);
  assert.equal(pulse(venom, 'Dominant Heads').projectile, 'venom-fangs');
  assert.deepEqual(damage(pass(game), 'Venomous Breath'), [16]);
  assert.deepEqual(damage(pass(game), 'Dominant Heads'), [10]);
  assert.equal(engine.statusesOf(game, foes[0], 'afflict').length, 2);
  assert.equal(engine.has(game, foes[0], 'healDown'), false);
  assert.deepEqual(damage(pass(game), 'Venomous Breath'), [5, 5]);
  const healed = cast(game, 2, 2, enemy(0));
  assert.equal(healed.find(event => event.type === 'heal').amount, 50);
  pass(game);
  assert.deepEqual(damage(pass(game), 'Venomous Breath'), [17, 13]);
  pass(game);
  assert.deepEqual(damage(pass(game), 'Venomous Breath'), [5]);
  pass(game);
  assert.deepEqual(damage(pass(game), 'Venomous Breath'), []);
});

test('Venomous Breath starts or extends only the last skill’s cooldown', () => {
  for (const [slot, expected] of [[0, 1], [1, 2]]) {
    const { game, foes } = setup();
    cast(game, 0, 2);
    pass(game);
    foes[1].hp = foes[2].hp = 60;
    foes[0].readyAt[3] = 9;
    cast(game, 0, slot, ally(1));
    const hit = pass(game);
    assert.ok(hit.some(event => event.type === 'cooldowns' && event.skill === 'Venomous Breath'));
    assert.equal(engine.cooldownLeft(game, foes[0], slot), expected);
    assert.equal(foes[0].readyAt[3], 9);
    assert.equal(engine.cooldownLeft(game, foes[0], 1 - slot), 0);
  }
});

test('Venomous Breath leaves a ready fighter alone before their first cast and follows a skill that swaps out', () => {
  const { game, foes } = setup(['ninja', 'black-mage', 'white-mage']);
  cast(game, 0, 2);
  pass(game);
  foes[1].hp = foes[2].hp = 60;
  assert.equal(pass(game).some(event => event.type === 'cooldowns'), false);
  pass(game);
  foes[0].used['ninja-shuriken'] = 2;
  cast(game, 0, 1, ally(1));
  assert.equal(engine.skillAt(game, foes[0], 1).name, 'Fukiya');
  pass(game);
  assert.equal(foes[0].readyBy['ninja-shuriken'], 7);
  assert.equal(engine.cooldownLeft(game, foes[0], 1), 0, 'Fukiya did not receive Shuriken’s cooldown');
});

test('Venomous poison switches to 20% of current HP at exactly 60', () => {
  for (const [hp, expected] of [[59, 6], [60, 12]]) {
    const { game, foes } = setup();
    cast(game, 0, 2);
    pass(game);
    foes[0].hp = hp + 10;
    foes[1].hp = foes[2].hp = 50;
    pass(game);
    assert.equal(foes[0].hp, hp);
    assert.deepEqual(damage(pass(game), 'Venomous Breath'), [expected]);
  }
});

test('Arcane Carapace reduces magical damage, blocks magical stuns, and retaliates once each round', () => {
  const { game, hydra, foes } = setup(['white-mage', 'black-mage', 'red-mage']);
  cast(game, 0, 3);
  pass(game);
  foes[1].affinity = 'fire';
  const ice = cast(game, 1, 1, ally(0));
  assert.deepEqual(damage(ice, 'Ice'), [0]);
  assert.equal(engine.stunned(game, hydra), false);
  assert.deepEqual(damage(ice, 'Arcane Carapace'), [10]);
  assert.equal(pulse(ice, 'Arcane Carapace').anim, 'carapace');
  assert.deepEqual(damage(ice, 'Reactive Heads'), [5]);
  assert.deepEqual(damage(cast(game, 0, 0, ally(0)), 'Arcane Carapace'), []);
  pass(game);
  pass(game);
  const second = cast(game, 1, 3, ally(0));
  assert.equal(engine.stunned(game, hydra), false);
  assert.deepEqual(damage(second, 'Arcane Carapace'), [10]);
  pass(game);
  pass(game);
  const expired = cast(game, 1, 1, ally(0));
  assert.deepEqual(damage(expired, 'Arcane Carapace'), []);
  assert.equal(engine.stunned(game, hydra), true);
});

test('offensive stuns stop every pair of heads and Carapace retaliation', () => {
  const { game, hydra } = setup();
  cast(game, 0, 3);
  hydra.statuses.push({ kind: 'stun', only: 'harmful', until: 6 });
  assert.equal(pulse(pass(game), 'Predatory Heads'), undefined);
  const castEvents = cast(game, 1, 1, ally(0));
  assert.deepEqual(damage(castEvents, 'Arcane Carapace'), []);
  assert.deepEqual(damage(castEvents, 'Reactive Heads'), []);
  assert.equal(pulse(pass(game), 'Dominant Heads'), undefined);
});

test('online battle replay preserves the head targets and once-per-round strike limits', () => {
  const start = { teams: [['tiamat', 'monk', 'white-mage'], ['warrior', 'black-mage', 'white-mage']],
    roster, seed: 123, firstSide: 1 };
  const firstCast = { side: 1, plan: [{ slot: 0, skill: 0, target: ally(1) }] };
  const live = engine.replay(start);
  firstCast.payment = engine.autoPayment(live.aether[1], ['strength']);
  const events = engine.applyTurn(live, firstCast);
  const replayed = engine.replay({ ...start, actions: [firstCast] });
  assert.deepEqual(live.teams, replayed.teams);
  assert.deepEqual(live.log, replayed.log);
  assert.deepEqual(damage(events, 'Reactive Heads'), [5]);
  assert.deepEqual(damage(events, 'Dominant Heads'), [5]);
});

test('Tiamat unlocks after 10 counted Kraken wins including four in a row (Kraken unlocks Tiamat, kito Dec 28)', () => {
  const state = missions.fresh();
  const play = (id, won = true, mode = 'quick') =>
    missions.recordBattle(state, { roster, team: [id, 'warrior', 'monk'], mode, won });
  assert.equal(missions.unlocked(state, tiamat), false);
  for (let i = 0; i < 3; i++) play('kraken');
  play('kraken', false);
  assert.deepEqual(missions.progress(state, tiamat).streak, { count: 0, goal: 4 });
  play('marilith');
  play('vampire-lord');
  assert.deepEqual(missions.progress(state, tiamat).streak, { count: 0, goal: 4 });
  for (let i = 0; i < 4; i++) play('kraken', true, 'ranked');
  play('kraken', false);
  play('kraken', true, 'local');
  for (let i = 0; i < 2; i++) play('kraken', true, 'quick');
  assert.deepEqual(missions.progress(state, tiamat), { count: 9, goal: 10, streak: { count: 4, goal: 4 }, done: false });
  assert.equal(play('kraken').find(entry => entry.fighter === tiamat).justDone, true);
  assert.equal(missions.unlocked(state, tiamat), true);
});

test('reworking Tiamat keeps the mission requirements, even naming a character the roster doesn\'t have', () => {
  const body = catalog.toBody(tiamat);
  body.mission.characters = [];
  // Leave Kraken out of the roster to stand for a character that isn't there.
  const result = catalog.cleanCharacter(body, { base: tiamat, rosterIds: roster.map(fighter => fighter.id).filter(id => id !== 'kraken') });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.fighter.mission.characters, tiamat.mission.characters);
  assert.equal(result.fighter.mission.streak, 4);
});
