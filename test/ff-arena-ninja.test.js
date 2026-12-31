'use strict';

// Ninja (kito, Dec 29): her kit from kito's kit sheet, Stealth (an invulnerability nothing bypasses that ends when she
// uses a new skill), Ninja Tools' slot 3, Shuriken turning into Fukiya, Caltrops, Metsubushi's blind (2 turns or until a new skill, not twice on one enemy), her mission
// (5 wins with the Thief) and her art in both settings.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const missions = require('../prototypes/final-fantasy-arena/missions');
const labels = require('../prototypes/final-fantasy-arena/effect-labels');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const ninja = roster.find(fighter => fighter.id === 'ninja');
const KATANA = 0, SHURIKEN = 1, TOOL = 2, SMOKE = 3;

function setup(enemies = ['warrior', 'black-mage', 'white-mage'], mates = ['ninja', 'monk', 'thief']) {
  const game = engine.create({ teams: [mates, enemies], roster, random: () => 0 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, her: game.teams[0][0], foes: game.teams[1] };
}
function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const pass = game => engine.endTurn(game);
const round = game => { pass(game); pass(game); }; // her turn ends, the enemy passes, her next turn starts
const foe = slot => ({ side: 1, slot });
const me = { side: 0, slot: 0 };
const stealth = (game, unit) => engine.stealthed(game, unit);

test('the Ninja is a Job with the kit on kito\'s sheet, unlocked through the Thief', () => {
  assert.equal(ninja.name, 'Ninja (FFI)');
  assert.equal(ninja.job, 'Job');
  assert.equal(ninja.group, 'job');
  const line = s => `${s.name}|${s.cost.join('+') || 'none'}|${s.cooldown}|${s.classes.join(',')}`;
  assert.deepEqual(ninja.skills.map(line), [
    'Katana|random+random|0|Physical,Instant',
    'Shuriken|random|0|Physical,Instant,Bypassing',
    'Caltrops|random|0|Physical,Instant',
    'Smoke Bomb|random|4|Tactical,Instant',
  ]);
  assert.deepEqual(ninja.skills[TOOL].tools.map(line), [
    'Caltrops|random|0|Physical,Instant', 'Metsubushi|random|0|Affliction,Instant', 'Kaginawa|random|3|Tactical,Instant']);
  assert.equal(line(ninja.skills[SHURIKEN].swap), 'Fukiya|none|1|Affliction,Instant');
  assert.equal(ninja.passive.name, 'Ninja Tools');
  assert.deepEqual(ninja.mission, { id: 'ninja', minLevel: 1, name: 'Stalker Of The Night', wins: 5, characters: ['thief'], modes: ['ranked', 'quick'], text: ninja.mission.text });
});

test('her mission: 5 wins with the Thief on the team (kito, Dec 29: "just make their mission 5 wins with thief")', () => {
  const state = missions.fresh();
  const play = (won, team = ['thief', 'warrior', 'monk']) => missions.recordBattle(state, { roster, team, won, mode: 'ranked' });
  for (let i = 0; i < 3; i++) play(true);
  play(false); // a loss takes nothing away: no wins in a row needed
  play(true, ['warrior', 'monk', 'red-mage']); // no Thief: doesn't count
  assert.deepEqual(missions.progress(state, ninja), { count: 3, goal: 5, done: false });
  play(true);
  assert.equal(missions.unlocked(state, ninja), false);
  play(true);
  assert.equal(missions.unlocked(state, ninja), true);
  // A browser that counted wins under the old 10-win mission: 5 or more unlock her straight away.
  assert.equal(missions.unlocked(missions.normalize({ wins: { ninja: 7, 'ninja:streak': 2 }, done: [] }), ninja), true);
  assert.equal(missions.unlocked(missions.normalize({ wins: { ninja: 4 }, done: [] }), ninja), false);
});

test('Smoke Bomb: Stealth stops every harmful skill, Bypassing included, and lasts into her next turn', () => {
  const { game, her } = setup(['marilith', 'black-mage', 'white-mage']);
  assert.equal(engine.usable(game, her, KATANA).ok, false, 'Katana only from Stealth');
  cast(game, 0, SMOKE, me);
  assert.equal(stealth(game, her), true);
  pass(game);
  // Marilith's Coil is Bypassing: it still can't reach her.
  const coil = engine.targets(game, game.teams[1][0], 1);
  assert.equal(coil.candidates.includes(her), false);
  assert.equal(engine.targets(game, game.teams[1][0], 0).candidates.includes(her), false);
  pass(game);
  assert.equal(stealth(game, her), true, 'still in Stealth on her next turn');
  assert.equal(engine.usable(game, her, KATANA).ok, true);
  const labelsNow = labels.labelsFor(engine, game, her, 1).map(label => label.text);
  assert.deepEqual(labelsNow, ['Stealth']);
  pass(game); // she passes: it ends with that turn
  assert.equal(stealth(game, her), false);
});

test('using a new skill ends Stealth; Katana deals 33 piercing and a kill puts her back in Stealth', () => {
  const { game, her, foes } = setup();
  cast(game, 0, SMOKE, me);
  round(game);
  foes[0].hp = 30;
  engine.execute(game, [{ slot: 0, skill: KATANA, target: foe(0) }], ['strength', 'strength']);
  assert.equal(foes[0].alive, false);
  assert.equal(stealth(game, her), true, 'Smoke Bomb re-applied after the kill');
  round(game);
  // No kill this time: Stealth is gone after Katana.
  foes[1].hp = 100;
  engine.execute(game, [{ slot: 0, skill: KATANA, target: foe(1) }], ['strength', 'strength']);
  assert.equal(foes[1].hp, 67);
  assert.equal(stealth(game, her), false);
});

test('Katana counts a kill an ally finishes the same turn', () => {
  const { game, her, foes } = setup();
  cast(game, 0, SMOKE, me);
  round(game);
  foes[0].hp = 40;
  // Katana first (33), then the Black Belt's Punch finishes the job this same turn.
  const plan = [{ slot: 0, skill: KATANA, target: foe(0) }, { slot: 1, skill: 0, target: foe(0) }];
  const costs = engine.planCosts(game, 0, plan);
  const events = engine.execute(game, plan, engine.autoPayment(game.aether[0], costs));
  assert.equal(foes[0].alive, false);
  assert.equal(stealth(game, her), true);
  // kito, Dec 29: "toss another smoke bomb at her feet if she gets a kill with katana": the screen is told which bomb.
  const again = (events || game.events || []).find(event => event.type === 'restealth');
  if (events) assert.equal(again?.bomb, 'ninja-smoke-bomb');
});

test('Shuriken deals one piercing hit, gains 5 damage from Stealth, and swaps after three throws', () => {
  const { game, her, foes } = setup();
  const target = foes[0];
  target.statuses.push({ kind: 'reduce', amount: 5, until: 99, casterSide: 1, casterSlot: 0, action: 'Instant' });
  const first = cast(game, 0, SHURIKEN, foe(0));
  const hits = events => events.filter(event => event.type === 'damage' && event.skill === 'Shuriken').map(event => event.amount);
  assert.deepEqual(hits(first), [20]);
  assert.equal(target.hp, 80);
  round(game);
  cast(game, 0, SMOKE, me);
  round(game);
  const aided = cast(game, 0, SHURIKEN, foe(0));
  assert.deepEqual(hits(aided), [25]);
  assert.equal(target.hp, 55);
  assert.equal(stealth(game, her), false);
  assert.equal(engine.skillAt(game, her, SHURIKEN).name, 'Shuriken');
  round(game);
  const events = cast(game, 0, SHURIKEN, foe(0));
  assert.ok(events.some(event => event.type === 'equip' && event.anim === 'equip-blowgun'));
  assert.equal(engine.skillAt(game, her, SHURIKEN).name, 'Fukiya');
});

test('Shuriken bypasses invulnerability and ignores blindness and dodges', () => {
  const { game, her, foes } = setup();
  her.statuses.push({ kind: 'blind', until: 99 });
  foes[0].statuses.push({ kind: 'invulnerable', until: 99 }, { kind: 'ruse', until: 99 },
    { kind: 'fog', at: 0, until: 99 }, { kind: 'counter', miss: true, until: 99 });
  assert.ok(engine.targets(game, her, SHURIKEN).candidates.includes(foes[0]));
  const events = cast(game, 0, SHURIKEN, foe(0));
  assert.equal(foes[0].hp, 80);
  assert.equal(events.some(event => ['blindMiss', 'dodge', 'countered'].includes(event.type)), false);
  assert.ok(engine.has(game, her, 'blind'), 'only a skill that misses spends this blind');
  assert.ok(engine.has(game, foes[0], 'ruse'), 'the dodge was not used');
});

test('Shuriken can still be stopped by a counter and cannot target Stealth', () => {
  const { game, her, foes } = setup(['ninja', 'black-mage', 'white-mage']);
  foes[0].statuses.push({ kind: 'stealth', until: 99 });
  foes[1].statuses.push({ kind: 'counter', until: 99, skill: 'Counter' });
  assert.equal(engine.targets(game, her, SHURIKEN).candidates.includes(foes[0]), false);
  const events = cast(game, 0, SHURIKEN, foe(1));
  assert.equal(foes[1].hp, 100);
  assert.ok(events.some(event => event.type === 'countered'));
});

test('Shuriken executes at the inclusive threshold after damage, including the bonus from Stealth', () => {
  for (const [fromStealth, initialHp, healthAfterHit, executed] of [
    [false, 26, 6, false], [false, 25, 5, true], [false, 20, 0, true],
    [true, 36, 11, false], [true, 35, 10, true],
  ]) {
    const { game, foes } = setup();
    if (fromStealth) {
      cast(game, 0, SMOKE, me);
      round(game);
    }
    foes[0].hp = initialHp;
    const events = cast(game, 0, SHURIKEN, foe(0));
    assert.equal(events.find(event => event.type === 'damage').hp, healthAfterHit);
    assert.equal(events.some(event => event.type === 'executed'), executed);
    assert.equal(foes[0].alive, !executed);
    assert.equal(foes[0].hp, executed ? 0 : healthAfterHit);
  }
});

test('Shielding that prevents all damage and Guardian Spirit can save a target from Shuriken', () => {
  const { game, foes } = setup();
  foes[0].hp = 5;
  foes[0].statuses.push({ kind: 'defense', left: 20, until: 99 });
  assert.equal(cast(game, 0, SHURIKEN, foe(0)).some(event => event.type === 'executed'), false);
  assert.equal(foes[0].hp, 5, 'they must lose health to the hit for it to execute');
  round(game);
  foes[1].hp = 25;
  foes[1].statuses.push({ kind: 'guardian', revive: 30, casterSide: 1, casterSlot: 2, until: 99 });
  const events = cast(game, 0, SHURIKEN, foe(1));
  assert.equal(foes[1].hp, 30);
  assert.ok(events.some(event => event.type === 'guardian'));
  assert.equal(events.some(event => event.type === 'executed'), false);
});

test('Fukiya: 5 affliction (10 from Stealth) and 10 less damage twice, removes Aether on first hit; both hits with Stealth', () => {
  const { game, her, foes } = setup();
  her.used['ninja-shuriken'] = 3;
  const target = foes[1];
  target.readyAt[1] = game.turn + 5; // a skill cooling down
  const enemyBefore = { ...game.aether[1] };
  const ownBefore = { ...game.aether[0] };
  const first = cast(game, 0, SHURIKEN, foe(1));
  assert.equal(target.hp, 95);
  const burns = events => events.filter(event => event.type === 'burn');
  assert.equal(burns(first).length, 1);
  assert.equal(game.aether[1][burns(first)[0].aether], enemyBefore[burns(first)[0].aether] - 1);
  assert.deepEqual(game.aether[0], ownBefore, 'removed, not stolen');
  assert.equal(target.readyAt[1], game.turn + 5, 'cooldown unchanged');
  assert.equal(engine.statusesOf(game, target, 'freeze').length, 0);
  assert.equal(engine.statusesOf(game, target, 'damageDown')[0]?.amount, 10);
  pass(game); pass(game);
  // Her next turn: the second hit as she ends it (any skill or a pass).
  const second = pass(game);
  assert.equal(target.hp, 90);
  assert.equal(burns(second).length, 0);
  assert.equal(engine.statusesOf(game, target, 'freeze').length, 0);
  // From Stealth
  const fresh = setup();
  fresh.her.used['ninja-shuriken'] = 3;
  cast(fresh.game, 0, SMOKE, me);
  round(fresh.game);
  const stealthFirst = cast(fresh.game, 0, SHURIKEN, foe(1));
  assert.equal(fresh.foes[1].hp, 90);
  assert.equal(burns(stealthFirst).length, 1);
  assert.equal(stealth(fresh.game, fresh.her), false, 'cast consumed Stealth');
  round(fresh.game);
  const stealthSecond = pass(fresh.game);
  assert.equal(fresh.foes[1].hp, 80);
  assert.equal(burns(stealthSecond).length, 1);
  assert.equal(engine.statusesOf(fresh.game, fresh.foes[1], 'freeze').length, 0);
  pass(fresh.game);
  assert.equal(burns(pass(fresh.game)).length, 0, 'no third burn');
});

test('Fukiya removes only available Aether, never creates negative Aether', () => {
  const { game, her } = setup();
  her.used['ninja-shuriken'] = 3;
  for (const type of engine.AETHER) game.aether[1][type] = 0;
  game.aether[1].wisdom = 1;
  const events = cast(game, 0, SHURIKEN, foe(1));
  assert.equal(events.find(event => event.type === 'burn')?.aether, 'wisdom');
  assert.ok(Object.values(game.aether[1]).every(count => count === 0));
  const empty = setup();
  empty.her.used['ninja-shuriken'] = 3;
  for (const type of engine.AETHER) empty.game.aether[1][type] = 0;
  assert.equal(cast(empty.game, 0, SHURIKEN, foe(1)).filter(event => event.type === 'burn').length, 0);
  assert.ok(Object.values(empty.game.aether[1]).every(count => count === 0));
});

test('Fukiya round-trips its conditional burn in Character Maker', () => {
  const maker = require('../prototypes/final-fantasy-arena/maker-catalog');
  const skill = ninja.skills[SHURIKEN].swap;
  const body = maker.skillToBody(skill);
  const problems = [];
  const rebuilt = maker.cleanSkill(body, 'Fukiya', problems, ninja.passive, skill);
  assert.deepEqual(problems, []);
  assert.deepEqual(rebuilt.effects, skill.effects);
  assert.match(maker.describe(rebuilt), /cast from Stealth.*removes 1 random Aether/);
});

test('Ninja Tools: slot 3 takes out a different tool every one of her turns, with its equip animation', () => {
  const values = [0.9, 0.1, 0.6, 0.2, 0.7, 0.4, 0.95, 0.05];
  let i = 0;
  const game = engine.create({ teams: [['ninja', 'monk', 'thief'], ['warrior', 'black-mage', 'white-mage']], roster, random: () => values[i++ % values.length] });
  const her = game.teams[0][0];
  const seen = [her.tool];
  for (let turn = 0; turn < 12; turn++) {
    pass(game);
    const events = pass(game);
    const equip = events.find(event => event.type === 'equip');
    assert.ok(equip, 'an equip animation each of her turns');
    assert.notEqual(her.tool, seen[seen.length - 1], 'never the same tool two turns in a row');
    assert.equal(equip.anim, `equip-${engine.skillAt(game, her, TOOL).tool}`);
    seen.push(her.tool);
  }
  assert.equal(new Set(seen).size, 3);
});

test('Caltrops stack on every enemy and sting each new harmful skill for 3 piercing', () => {
  const { game, her, foes } = setup();
  her.tool = 'ninja-caltrops';
  cast(game, 0, TOOL, foe(0));
  round(game);
  her.tool = 'ninja-caltrops';
  cast(game, 0, TOOL, foe(0));
  for (const enemy of foes) assert.equal(engine.statusesOf(game, enemy, 'caltrops')[0].amount, 6);
  pass(game);
  // The Black Mage uses a harmful skill: 6 piercing. The White Mage uses a helpful one (Blink on herself): nothing.
  const plan = [{ slot: 1, skill: 0, target: { side: 0, slot: 1 } }, { slot: 2, skill: 3, target: { side: 1, slot: 2 } }];
  engine.execute(game, plan, engine.autoPayment(game.aether[1], engine.planCosts(game, 1, plan)));
  assert.equal(foes[1].hp, 94);
  assert.equal(foes[2].hp, 100);
});

test('Metsubushi: blinds for 2 turns or until their next new skill, which misses if harmful, and 5 affliction damage', () => {
  const { game, her, foes } = setup();
  her.tool = 'ninja-metsubushi';
  cast(game, 0, TOOL, foe(1));
  assert.equal(foes[1].hp, 95);
  assert.deepEqual(labels.labelsFor(engine, game, foes[1], 0).map(label => label.text).slice(0, 1), ['Blinded']);
  // kito, Dec 29: "make it unusable on an already affected enemy".
  const candidates = () => engine.targets(game, her, TOOL).candidates.map(unit => unit.slot);
  assert.deepEqual(candidates(), [0, 2]);
  // A round with no new skill from them: still blinded, and still out of Metsubushi's reach.
  pass(game); pass(game);
  her.tool = 'ninja-metsubushi';
  assert.ok(engine.statusesOf(game, foes[1], 'blind').length, 'still blinded on their second turn');
  assert.deepEqual(candidates(), [0, 2]);
  pass(game);
  // Black Mage's Fire (Magical) misses, and using it ends the blind.
  const events = cast(game, 1, 0, { side: 0, slot: 1 });
  assert.ok(events.some(event => event.type === 'blindMiss'));
  assert.ok(events.some(event => event.type === 'cancel' && event.kind === 'blind'));
  assert.equal(engine.statusesOf(game, foes[1], 'blind').length, 0, 'gone once they used a new skill');
  pass(game);
  her.tool = 'ninja-metsubushi';
  assert.deepEqual(candidates(), [0, 1, 2], 'can be blinded again');
});

test('Metsubushi: a helpful new skill ends it too, and it runs out after 2 turns', () => {
  const { game, her, foes } = setup();
  her.tool = 'ninja-metsubushi';
  cast(game, 0, TOOL, foe(2));
  pass(game);
  cast(game, 2, 3, { side: 1, slot: 2 }); // White Mage's Blink on herself: it works, and the blind ends
  assert.equal(engine.statusesOf(game, foes[2], 'blind').length, 0);
  assert.ok(engine.has(game, foes[2], 'invulnerable'));
  pass(game);
  her.tool = 'ninja-metsubushi';
  cast(game, 0, TOOL, foe(1));
  for (let turn = 0; turn < 3; turn += 1) pass(game);
  assert.ok(engine.statusesOf(game, foes[1], 'blind').length, 'on through their second turn');
  pass(game);
  assert.equal(engine.statusesOf(game, foes[1], 'blind').length, 0, 'gone after 2 turns');
});

test('Kaginawa removes the enemy effects on her and puts her in Stealth', () => {
  const { game, her, foes } = setup();
  pass(game);
  cast(game, 1, 3, me); // Black Mage's Sleep on her
  assert.ok(engine.has(game, her, 'sleep'));
  pass(game);
  // asleep: she can't act. Wake her by hand to test the cleanse on the effects left.
  her.statuses = her.statuses.filter(status => status.kind !== 'sleep');
  her.statuses.push({ kind: 'afflict', amount: 5, until: 99, casterSide: 1, casterSlot: 0, harmful: true, action: 'Instant' });
  her.tool = 'ninja-kaginawa';
  cast(game, 0, TOOL, me);
  assert.equal(her.statuses.some(status => status.harmful), false);
  assert.equal(stealth(game, her), true);
});

test('her pictures exist in both art settings, and every animation frame strip is there', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  const pictures = [ninja.portrait, ninja.render, ninja.passive.icon, ...ninja.skills.flatMap(s => [s, ...(s.tools || []), ...(s.swap ? [s.swap] : [])]).map(s => s.icon)];
  for (const picture of new Set(pictures)) {
    assert.ok(fs.existsSync(path.join(folder, picture)), picture);
    assert.match(smooth, new RegExp(`'${path.basename(picture)}'`), `${picture} has a smooth copy`);
  }
  for (const name of Object.keys(ninja.sprite.frames)) assert.ok(fs.existsSync(path.join(folder, `${ninja.sprite.base}${name}.png`)), name);
  // The smoke around her in Stealth (kito, Dec 29: "faded out and surrounded by smoke while stealthed").
  for (const puff of ['stealth-puff-small', 'stealth-puff-big']) assert.ok(fs.existsSync(path.join(folder, `${ninja.sprite.base}${puff}.png`)), puff);
  const editor = fs.readFileSync(path.join(folder, 'editor.cjs'), 'utf8');
  assert.match(editor, /ADMIN_UNLOCKED_FROM_THE_START = \[[^\]]*'ninja'/);
});
