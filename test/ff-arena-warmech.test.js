'use strict';

// Warmech (kito, Dec 30): the FFI superboss. His kit from kito's kit sheet, word for word, with War Lasers' classes from
// kito ("War lasers classes should be affliction, action"): War Missiles and Nuclear Strike lock on to enemies and strike
// as he ends the mark's last turn, War Lasers burns every enemy and hits back at anyone who attacks him, War Booster
// Blowback blasts the first attacker and sets off their War Missiles marks, and his Regenerator heals him every turn,
// turning healing past 100 into destructible defense. kito: "make sure he's facing the right way". His mission (kito):
// "4 in a row with Tiamat. And 10 Wins with Tiamat", "No job".
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../prototypes/final-fantasy-arena/engine');
const missions = require('../prototypes/final-fantasy-arena/missions');
const labels = require('../prototypes/final-fantasy-arena/effect-labels');
const catalog = require('../prototypes/final-fantasy-arena/maker-catalog');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
const warmech = roster.find(fighter => fighter.id === 'warmech');
const MISSILES = 0, LASERS = 1, NUKE = 2, BLOWBACK = 3;

// `pick` is the battle's random number: 0.99 sends War Missiles' random mark to the last enemy, 0 to the first.
function setup({ enemies = ['warrior', 'monk', 'thief'], mates = ['warmech', 'white-mage', 'red-mage'], pick = 0.99, first = 0 } = {}) {
  const game = engine.create({ teams: [mates, enemies], roster, random: () => pick, firstSide: first });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, him: game.teams[0][0], foes: game.teams[1] };
}
function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const pass = game => engine.endTurn(game);
const foe = slot => ({ side: 1, slot });
const me = { side: 0, slot: 0 };
const hp = foes => foes.map(unit => unit.hp);
const turnsLeft = (game, status) => Math.ceil((status.until - game.turn) / 2);
const regenDefense = (game, unit) => engine.statusesOf(game, unit, 'defense').filter(status => status.skillId === 'warmech-regenerator')
  .reduce((sum, status) => sum + status.left, 0);
// Keeps his Regenerator out of a test that counts health exactly: he starts each of these at 60.
const hurtHim = (him, to = 60) => { him.hp = to; };

test('Warmech is a Boss with the kit on kito\'s sheet (War Lasers: Affliction, Ongoing, from kito), after Tiamat', () => {
  assert.equal(warmech.name, 'Warmech (FFI)');
  assert.equal(warmech.job, 'Boss');
  assert.equal(warmech.group, 'villain');
  const line = s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}|${s.target}`;
  assert.deepEqual(warmech.skills.map(line), [
    'War Missiles|random+random|1|Physical,Instant,Unreflectable|enemy',
    'War Lasers|strength+random|4|Affliction,Ongoing|enemies',
    'Nuclear Strike|intelligence+random|3|Magical,Ongoing|enemy',
    'War Booster Blowback|strength+strength|3|Affliction,Instant,Invisible|self',
  ]);
  assert.match(warmech.skills[MISSILES].description, /^Marks one enemy for 2 turns and a random enemy for 3 turns\. When a mark expires, that enemy takes 15 damage that bypasses invulnerability\./);
  assert.match(warmech.skills[LASERS].description, /^Deals 15 affliction damage to all enemies for 2 turns\. During this time, whenever an enemy uses a new harmful skill on Warmech, that enemy takes 10 affliction damage\.$/);
  assert.match(warmech.skills[NUKE].description, /they take 45 damage and have their physical and tactical skills stunned for 2 turns\.$/);
  assert.match(warmech.skills[BLOWBACK].description, /This skill is invisible\.$/);
  assert.equal(warmech.passive.name, 'Regenerator');
  assert.match(warmech.passive.description, /^Warmech heals 10 health every turn, reduced to 5 while at 50 health or below\./);
  assert.equal(roster.indexOf(warmech), roster.findIndex(f => f.id === 'tiamat') + 1, 'the last boss, after Tiamat');
});

test('his mission: 10 wins with Tiamat on the team, 4 of them in a row (kito, Dec 30)', () => {
  assert.equal(warmech.mission.wins, 10);
  assert.equal(warmech.mission.streak, 4);
  assert.deepEqual(warmech.mission.characters, ['tiamat']);
  assert.equal(warmech.mission.group, undefined, 'no Job needed');
  const state = missions.fresh();
  const play = (won, team = ['tiamat', 'lich', 'kraken']) => missions.recordBattle(state, { roster, team, won, mode: 'quick' });
  for (let i = 0; i < 3; i++) play(true);
  play(true, ['warrior', 'monk', 'thief']); // no Tiamat: doesn't count or break the streak
  play(false); // a loss with Tiamat breaks it
  for (let i = 0; i < 6; i++) play(true);
  assert.deepEqual(missions.progress(state, warmech).count, 9);
  assert.equal(missions.unlocked(state, warmech), false);
  play(true);
  assert.equal(missions.unlocked(state, warmech), true);
});

test('War Missiles: one enemy marked for 2 turns and a random one for 3; each strikes for 15 as he ends the mark\'s last turn', () => {
  const { game, him, foes } = setup();
  hurtHim(him);
  cast(game, 0, MISSILES, foe(0));
  const marks = unit => engine.statusesOf(game, unit, 'timedHit');
  assert.deepEqual(marks(foes[0]).map(m => turnsLeft(game, m)), [2]);
  assert.deepEqual(marks(foes[2]).map(m => turnsLeft(game, m)), [3], 'the random mark');
  assert.deepEqual(hp(foes), [100, 100, 100], 'no damage yet');
  assert.deepEqual(labels.labelsFor(engine, game, foes[0]).map(l => l.text), ['Locked On']);
  pass(game); pass(game);
  assert.deepEqual(hp(foes), [100, 100, 100], 'not as his next turn starts');
  pass(game);
  assert.deepEqual(hp(foes), [85, 100, 100], 'the 2 turn mark strikes as he ends his next turn');
  assert.equal(marks(foes[0]).length, 0);
  pass(game); pass(game);
  assert.deepEqual(hp(foes), [85, 100, 85], 'the 3 turn mark strikes a turn later');
  // Damage reduction and destructible defense still take some of it: it only bypasses invulnerability.
  const shielded = setup();
  shielded.foes[0].statuses.push({ kind: 'reduce', amount: 5, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  cast(shielded.game, 0, MISSILES, foe(0));
  pass(shielded.game); pass(shielded.game); pass(shielded.game);
  assert.equal(shielded.foes[0].hp, 90);
});

test('War Missiles: marks coexist, and the random mark can land on the enemy he picked', () => {
  const { game, him, foes } = setup({ pick: 0 });
  hurtHim(him);
  cast(game, 0, MISSILES, foe(0));
  assert.equal(engine.statusesOf(game, foes[0], 'timedHit').length, 2);
  pass(game); pass(game); pass(game); pass(game); // the 2 turn mark strikes as he ends his next turn
  assert.equal(foes[0].hp, 85);
  cast(game, 0, MISSILES, foe(0)); // the 3 turn mark strikes as he ends this turn, then two more land
  assert.equal(foes[0].hp, 70);
  assert.equal(engine.statusesOf(game, foes[0], 'timedHit').length, 2);
});

test('War Missiles\' strike bypasses invulnerability (never Stealth), and the skill can\'t be reflected', () => {
  const { game, foes } = setup();
  cast(game, 0, MISSILES, foe(0));
  pass(game);
  foes[0].statuses.push({ kind: 'invulnerable', until: game.turn + 4, casterSide: 1, casterSlot: 0, classes: ['Tactical', 'Instant'], action: 'Instant' });
  pass(game); pass(game);
  assert.equal(foes[0].hp, 85, 'invulnerable, and it still strikes');
  const hidden = setup();
  cast(hidden.game, 0, MISSILES, foe(0));
  pass(hidden.game);
  hidden.foes[0].statuses.push({ kind: 'stealth', until: hidden.game.turn + 4, casterSide: 1, casterSlot: 0, classes: ['Tactical', 'Instant'], action: 'Instant' });
  pass(hidden.game); pass(hidden.game);
  assert.equal(hidden.foes[0].hp, 100, 'nothing gets through Stealth');
  assert.equal(engine.statusesOf(hidden.game, hidden.foes[0], 'timedHit').length, 0, 'the mark ends');
  const mirror = setup();
  mirror.foes[0].statuses.push({ kind: 'reflect', until: 99, casterSide: 1, casterSlot: 0, classes: ['Tactical', 'Instant'], action: 'Instant' });
  cast(mirror.game, 0, MISSILES, foe(0));
  assert.equal(engine.statusesOf(mirror.game, mirror.foes[0], 'timedHit').length, 1, 'Unreflectable: the mark lands on them');
  assert.equal(engine.statusesOf(mirror.game, mirror.him, 'timedHit').length, 0);
});

test('Nuclear Strike: 45 damage and a Physical and Tactical stun for 2 turns as he ends the mark\'s last turn', () => {
  const { game, him, foes } = setup();
  hurtHim(him);
  cast(game, 0, NUKE, foe(1));
  assert.equal(turnsLeft(game, engine.statusesOf(game, foes[1], 'timedHit')[0]), 2);
  pass(game); pass(game); pass(game);
  assert.equal(foes[1].hp, 55);
  const [stun] = engine.statusesOf(game, foes[1], 'stun');
  assert.deepEqual(stun.against, ['Physical', 'Tactical']);
  assert.deepEqual(labels.labelsFor(engine, game, foes[1]).map(l => l.text), ['Phys/Tac Stun']);
  // On their turn: the Black Belt's Physical skills are stunned, and he is not fully stunned.
  assert.equal(engine.active(game), 1);
  assert.equal(engine.stunned(game, foes[1]), false);
  assert.equal(engine.usable(game, foes[1], 0).ok, false);
  assert.match(engine.usable(game, foes[1], 0).reason, /Physical and Tactical skills are stunned/);
  // A Magical skill still works (the Black Mage).
  const mage = setup({ enemies: ['black-mage', 'monk', 'thief'] });
  cast(mage.game, 0, NUKE, foe(0));
  pass(mage.game); pass(mage.game); pass(mage.game);
  const fire = mage.foes[0].fighter.skills.findIndex(skill => skill.classes.includes('Magical') && engine.isHarmful(skill));
  assert.equal(engine.usable(mage.game, mage.foes[0], fire).ok, true);
  // It lasts through 2 of their turns.
  pass(game); pass(game);
  assert.equal(engine.usable(game, foes[1], 0).ok, false, 'their second turn');
  pass(game); pass(game);
  assert.equal(engine.usable(game, foes[1], 0).ok, true, 'over');
});

test('Nuclear Strike strikes only a targetable enemy: invulnerable when it expires, it does nothing', () => {
  const { game, foes } = setup();
  cast(game, 0, NUKE, foe(0));
  pass(game);
  foes[0].statuses.push({ kind: 'invulnerable', until: game.turn + 3, casterSide: 1, casterSlot: 0, classes: ['Tactical', 'Instant'], action: 'Instant' });
  pass(game); pass(game);
  assert.equal(foes[0].hp, 100);
  assert.equal(engine.statusesOf(game, foes[0], 'stun').length, 0);
  pass(game); pass(game); pass(game);
  assert.equal(foes[0].hp, 100, 'the mark is gone');
});

test('War Missiles deals 10 more to an enemy stunned by Nuclear Strike', () => {
  const { game, him, foes } = setup({ pick: 0 });
  hurtHim(him);
  cast(game, 0, NUKE, foe(0));
  pass(game); pass(game);
  cast(game, 0, MISSILES, foe(0)); // the nuke strikes as he ends this turn: 45, stunned
  assert.equal(foes[0].hp, 55);
  pass(game); pass(game); pass(game); // the 2 turn missile mark strikes while they are stunned: 25
  assert.equal(foes[0].hp, 30);
  // Both expiring as he ends the same turn: the nuke goes first, so the missile gets its bonus.
  const same = setup({ pick: 0 });
  cast(same.game, 0, MISSILES, foe(0)); // 2 and 3 turn marks on the first enemy
  pass(same.game); pass(same.game);
  cast(same.game, 0, NUKE, foe(0)); // the 2 turn mark strikes now: 15
  assert.equal(same.foes[0].hp, 85);
  pass(same.game); pass(same.game); pass(same.game); // nuke 45, then the 3 turn mark 15 + 10
  assert.equal(same.foes[0].hp, 15);
});

test('War Lasers: 15 affliction to all enemies for 2 turns; attackers take 10 affliction while it lasts', () => {
  const { game, him, foes } = setup();
  hurtHim(him);
  cast(game, 0, LASERS, foe(0));
  assert.deepEqual(hp(foes), [85, 85, 85]);
  assert.equal(engine.statusesOf(game, him, 'thorns').length, 1);
  pass(game);
  // The Warrior uses a harmful skill on him: 10 affliction damage back (through destructible defense).
  foes[0].statuses.push({ kind: 'defense', amount: 50, left: 50, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  const events = cast(game, 0, 0, me);
  assert.equal(foes[0].hp, 75);
  assert.ok(events.some(e => e.type === 'thorns'));
  // A helpful skill doesn't count. The Black Belt's harmful skill on another of them doesn't either.
  pass(game); pass(game);
  assert.deepEqual(hp(foes), [60, 70, 70], 'its second hit as he ends his next turn');
  cast(game, 1, 0, { side: 0, slot: 1 });
  assert.equal(foes[1].hp, 70);
  pass(game); pass(game);
  // Over: no more hits, no more hitting back.
  cast(game, 2, 0, me);
  assert.equal(foes[2].hp, 70);
});

test('War Lasers is Ongoing: it pauses while he is stunned', () => {
  const { game, him, foes } = setup();
  hurtHim(him);
  cast(game, 0, LASERS, foe(0));
  pass(game);
  him.statuses.push({ kind: 'stun', until: game.turn + 3, casterSide: 1, casterSlot: 0, classes: ['Tactical', 'Instant'], action: 'Instant', harmful: true });
  cast(game, 0, 0, me);
  assert.equal(foes[0].hp, 85, 'no hit back while he is stunned');
  pass(game);
  assert.deepEqual(hp(foes), [85, 85, 85], 'no second hit while he is stunned');
});

test('War Booster Blowback: the first attacker takes 40 affliction and their War Missiles marks strike at once', () => {
  const { game, him, foes } = setup({ pick: 0 });
  hurtHim(him);
  cast(game, 0, MISSILES, foe(0)); // two marks on the Warrior
  pass(game); pass(game);
  // The 2 turn mark strikes as he ends this turn (15); then he sets Blowback.
  const used = cast(game, 0, BLOWBACK, me);
  assert.equal(foes[0].hp, 85);
  assert.ok(used.find(e => e.type === 'cast').invisible, 'invisible');
  assert.equal(engine.effectsOn(game, him, 1).some(s => s.kind === 'blowback'), false, 'the enemy team can\'t see it');
  pass(game);
  const events = cast(game, 0, 0, me); // the Warrior attacks him: 40, and the 3 turn mark strikes now (15)
  assert.equal(foes[0].hp, 30);
  assert.ok(events.some(e => e.type === 'blowback'));
  assert.equal(engine.statusesOf(game, foes[0], 'timedHit').length, 0);
  assert.equal(engine.statusesOf(game, him, 'blowback').length, 0, 'used up by the first');
  cast(game, 1, 0, me);
  assert.equal(foes[1].hp, 100, 'the second attacker takes nothing');
});

test('War Booster Blowback lasts 1 turn', () => {
  const { game, him, foes } = setup();
  hurtHim(him);
  cast(game, 0, BLOWBACK, me);
  pass(game); pass(game); pass(game);
  cast(game, 0, 0, me);
  assert.equal(foes[0].hp, 100);
});

test('Regenerator: 10 health as he ends each turn, 5 at 50 or below, and healing past 100 becomes up to 30 defense', () => {
  const { game, him } = setup();
  him.hp = 70;
  pass(game);
  assert.equal(him.hp, 80);
  him.hp = 50;
  pass(game); pass(game);
  assert.equal(him.hp, 55, 'only 5 at 50 or below');
  him.hp = 95;
  pass(game); pass(game);
  assert.equal(him.hp, 100);
  assert.equal(regenDefense(game, him), 5, 'the 5 past 100');
  for (let i = 0; i < 6; i++) { pass(game); pass(game); }
  assert.equal(regenDefense(game, him), 30, 'never more than 30');
  // The defense takes damage and fills up again.
  if (engine.active(game) === 0) pass(game);
  cast(game, 0, 0, me); // the Warrior's Physical skill: the defense takes it first
  assert.ok(regenDefense(game, him) < 30);
  // Healing blocked: no health, no defense.
  const blocked = setup();
  blocked.him.hp = 60;
  blocked.him.statuses.push({ kind: 'healBlock', until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant', harmful: true });
  pass(blocked.game);
  assert.equal(blocked.him.hp, 60);
});

test('his battle frames all face right, toward the enemy team, and his effects are there', () => {
  const { frames, base, faces, overlays, beamFrom } = warmech.sprite;
  assert.equal(faces, 'right');
  assert.equal(warmech.sprite.facing, undefined, 'no sheet of his is drawn the other way round');
  const { PNG } = (() => { try { return require('pngjs'); } catch { return {}; } })();
  for (const [name, count] of Object.entries(frames)) {
    const file = path.join(folder, `${base}${name}.png`);
    assert.ok(fs.existsSync(file), name);
    const buffer = fs.readFileSync(file);
    const width = buffer.readUInt32BE(16), height = buffer.readUInt32BE(20);
    const box = overlays[name] || warmech.sprite;
    assert.equal(width, box.w * count, `${name} is ${count} frames of ${box.w}`);
    assert.equal(height, box.h, `${name} is ${box.h} tall`);
    void PNG;
  }
  for (const name of ['idle', 'walk', 'hurt', 'ko', 'victory', 'cast']) assert.ok(frames[name], name);
  for (const skill of warmech.skills) assert.ok(frames[skill.anim], `${skill.name} plays ${skill.anim}`);
  assert.ok(frames[warmech.passive.anim], 'Regenerator plays repair');
  assert.ok(fs.existsSync(path.join(folder, `${base}${warmech.skills[LASERS].beam}.png`)), 'the laser beam');
  assert.ok(beamFrom);
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  // A newer sprite update (the Red Wizard's, Dec 30) raised the version past his own.
  assert.match(app, /const SPRITE_VERSION = '[a-z-]+-\d+';/);
  assert.doesNotMatch(app, /const SPRITE_VERSION = 'warmech-1';/);
  for (const event of ['detonate', 'thorns', 'blowback', 'regenerate']) assert.match(app, new RegExp(`case '${event}'`), event);
});

test('his pictures: pixel and smooth face, skills, passive and full body', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  const size = file => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const file of [warmech.portrait, warmech.render, ...warmech.skills.map(s => s.icon), warmech.passive.icon]) {
    assert.ok(fs.existsSync(path.join(folder, file)), file);
    assert.deepEqual(size(path.join(folder, file)), file === warmech.render ? [464, 580] : [144, 144], file);
    const name = path.basename(file);
    const match = smooth.match(new RegExp(`'${name.replace('.', '\\.')}': '([^']+)'`));
    assert.ok(match, `${name} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
});

test('the Character Maker knows his effects, so a Rework keeps his skills', () => {
  for (const kind of ['timedHit', 'thorns', 'blowback']) assert.ok(catalog.EFFECTS[kind], kind);
  assert.ok(catalog.EFFECTS.stun.params.some(p => p.key === 'against'));
  const problems = [];
  for (const skill of warmech.skills) {
    const kept = catalog.cleanSkill(catalog.skillToBody(skill), skill.name, problems, warmech.passive, skill);
    assert.deepEqual(kept.effects, skill.effects, `${skill.name}'s effects survive a Rework`);
    assert.deepEqual(kept.classes, skill.classes);
  }
  assert.deepEqual(problems, []);
});

test('admins and testers can play him from the start, and the held news post has him', () => {
  const editor = fs.readFileSync(path.join(folder, 'editor.cjs'), 'utf8');
  assert.match(editor, /ADMIN_UNLOCKED_FROM_THE_START = \[[^\]]*'warmech'/);
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-warmech');
  assert.ok(post);
  assert.deepEqual(post.sections, [{ character: 'warmech' }]);
  const ids = news.map(entry => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'news ids are all different');
});
