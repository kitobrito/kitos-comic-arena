'use strict';

// Red Wizard (kito, Dec 30): the Red Mage's class change, from kito's kit sheet, with kito's change the same day ("Make
// powerful fire stun helpful skills not harmful"). Powerful Fire and Thunder Bolt each do more when the other was used on
// his last turn, Dualcast is a Channeled hit that builds Arcane Resonance fast, Reflect counters every enemy who uses a new
// skill on him and makes Dualcast cheaper, and Arcane Resonance blasts an enemy at 3 stacks. kito: "his mission should
// unlock him after 5 wins with red mage"; "Make sure the sprite is facing the correct way for each animation frame".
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
const wizard = roster.find(fighter => fighter.id === 'red-wizard');
const FIRE = 0, BOLT = 1, DUAL = 2, REFLECT = 3;

function setup(enemies = ['warrior', 'black-wizard', 'thief'], mates = ['red-wizard', 'white-mage', 'red-mage']) {
  const game = engine.create({ teams: [mates, enemies], roster, random: () => 0.99 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, him: game.teams[0][0], mates: game.teams[0], foes: game.teams[1] };
}
function cast(game, slot, skill, target, side = engine.active(game)) {
  const source = game.teams[side][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
function plan(game, entries) {
  const side = engine.active(game);
  const costs = entries.flatMap(entry => engine.effectiveSkill(game, game.teams[side][entry.slot], entry.skill).cost);
  return engine.execute(game, entries, engine.autoPayment(game.aether[side], costs));
}
const pass = game => engine.endTurn(game);
const round = game => { pass(game); pass(game); };
const foe = slot => ({ side: 1, slot });
const self = { side: 0, slot: 0 };
const hp = units => units.map(unit => unit.hp);
const stacks = (game, unit) => engine.statusesOf(game, unit, 'resonance')[0]?.stacks || 0;
const stunsOf = (game, unit) => engine.statusesOf(game, unit, 'stun').map(status => status.only || 'all');

test('the Red Wizard is a Job with the kit on kito\'s sheet, unlocked through the Red Mage', () => {
  assert.equal(wizard.name, 'Red Wizard (FFI)');
  assert.equal(wizard.job, 'Job');
  assert.equal(wizard.group, 'job');
  const line = s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}|${s.target}`;
  assert.deepEqual(wizard.skills.map(line), [
    'Powerful Fire|strength|0|Affliction,Instant|enemy',
    'Thunder Bolt|random|1|Magical,Instant|enemy',
    'Dualcast|strength+random+random|3|Affliction,Channeled|enemy',
    'Reflect|wisdom|2|Affliction,Instant,Invisible|self',
  ]);
  assert.equal(wizard.skills[FIRE].description, 'Deals 15 affliction damage to one enemy. The following turn, deals 5 affliction damage to the other enemies. If \'Thunder\' was used last turn, this secondary damage is increased by 5 and stuns their helpful skills for 1 turn.');
  assert.equal(wizard.skills[BOLT].description, 'Deals 20 piercing damage to one enemy and stuns their harmful skills for 1 turn. If \'Powerful Fire\' was used last turn, this skill also paralyzes the target\'s cooldowns for 1 turn.');
  assert.equal(wizard.skills[DUAL].description, 'For 3 turns, deals 10 piercing damage to one enemy, applying 2 additional stacks of \'Arcane Resonance\', and deals 5 affliction damage to all other enemies, applying 1 additional stack to each.');
  assert.equal(wizard.skills[REFLECT].description, 'For 1 turn, all enemies that use a new skill on Red Wizard will be countered and dealt 15 affliction damage. This skill is invisible. For each enemy countered, \'Dualcast\' will cost 1 less random aether for 1 turn. If all 3 enemies are countered, \'Dualcast\' will be free to cast.');
  assert.equal(wizard.passive.name, 'Arcane Resonance');
  assert.equal(wizard.passive.description, 'Whenever Red Wizard deals damage to an enemy, they permanently gain 1 stack of Arcane Resonance. When an enemy reaches 3 stacks, all 3 stacks are removed and they receive 15 affliction damage that cannot be ignored.');
  assert.equal(wizard.description, 'A versatile spellcaster who combines offensive black magic with defensive white magic, alternating between spells to amplify their effects and overwhelm enemies with accumulated magical energy.');
  assert.deepEqual(wizard.mission, { id: 'red-wizard', minLevel: 1, name: 'From Jack to Master', wins: 5, characters: ['red-mage'], modes: ['ranked', 'quick'], text: wizard.mission.text });
  assert.equal(roster.indexOf(wizard), roster.findIndex(f => f.id === 'white-wizard') + 1, 'after the White Wizard');
});

test('his mission: 5 wins with the Red Mage on the team', () => {
  const state = missions.fresh();
  const play = (won, team = ['red-mage', 'monk', 'thief']) => missions.recordBattle(state, { roster, team, won, mode: 'ranked' });
  for (let i = 0; i < 4; i++) play(true);
  play(false);
  play(true, ['monk', 'thief', 'white-mage']);
  assert.deepEqual(missions.progress(state, wizard), { count: 4, goal: 5, done: false });
  assert.equal(missions.unlocked(state, wizard), false);
  play(true);
  assert.equal(missions.unlocked(state, wizard), true);
});

test('Powerful Fire: 15 affliction damage now, 5 to the other enemies as he ends his next turn', () => {
  const { game, foes } = setup();
  foes[0].statuses.push({ kind: 'defense', amount: 50, left: 50, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  cast(game, 0, FIRE, foe(0));
  assert.deepEqual(hp(foes), [85, 100, 100], 'affliction damage goes through destructible defense; nothing yet on the others');
  pass(game); pass(game);
  assert.deepEqual(hp(foes), [85, 100, 100], 'not as his next turn starts');
  const events = pass(game);
  assert.deepEqual(hp(foes), [85, 95, 95], 'the following turn, as he ends it');
  assert.equal(events.filter(e => e.type === 'tickFx').length, 2, 'a split fireball to each of them');
  assert.deepEqual(stunsOf(game, foes[1]), [], 'no stun without Thunder Bolt first');
  round(game);
  assert.deepEqual(hp(foes), [85, 95, 95], 'once only');
});

test('Powerful Fire after Thunder Bolt: the secondary damage is 10 and stuns their helpful skills for 1 turn', () => {
  const { game, foes } = setup();
  cast(game, 0, BOLT, foe(0)); // 80
  round(game);
  cast(game, 0, FIRE, foe(0)); // 65
  round(game);
  cast(game, 0, BOLT, foe(1)); // his turn ends first: the split fireballs (10 each), then Thunder Bolt
  assert.equal(foes[2].hp, 90);
  assert.deepEqual(stunsOf(game, foes[2]), ['helpful'], 'kito: "stun helpful skills not harmful"');
  assert.equal(engine.usable(game, foes[2], 0).ok, false, 'not on his own turn, though');
  pass(game);
  assert.equal(engine.blocked(game, foes[2], foes[2].fighter.skills.find(s => !engine.isHarmful(s)) || { effects: [] }), true);
  assert.equal(engine.blocked(game, foes[2], foes[2].fighter.skills[0]), false, 'their harmful skills still work');
  pass(game);
  assert.deepEqual(stunsOf(game, foes[2]), [], 'for 1 turn');
});

test('Thunder Bolt: 20 piercing damage and a harmful stun; after Powerful Fire it also paralyzes their cooldowns', () => {
  const { game, foes } = setup();
  foes[0].statuses.push({ kind: 'reduce', amount: 10, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  cast(game, 0, BOLT, foe(0));
  assert.equal(foes[0].hp, 80, 'piercing: the damage reduction does nothing');
  assert.deepEqual(stunsOf(game, foes[0]), ['harmful']);
  assert.equal(engine.statusesOf(game, foes[0], 'freeze').length, 0, 'no paralysis without Powerful Fire first');
  pass(game);
  assert.equal(engine.usable(game, foes[0], 0).ok, false, 'their harmful skill is stunned on their turn');
  pass(game); round(game);
  cast(game, 0, FIRE, foe(1));
  round(game);
  foes[1].readyAt = [game.turn + 6, 0, 0, 0];
  cast(game, 0, BOLT, foe(1));
  assert.equal(engine.statusesOf(game, foes[1], 'freeze').length, 1, 'after Powerful Fire: paralyzed');
  assert.equal(foes[1].readyAt[0], game.turn + 8, 'a skill cooling down waits a turn longer');
});

test('"last turn" means his last turn: a turn between ends the combo', () => {
  const { game, foes } = setup();
  cast(game, 0, BOLT, foe(0));
  round(game);
  pass(game); pass(game); // he passes a turn
  cast(game, 0, FIRE, foe(0));
  round(game);
  pass(game);
  assert.deepEqual(hp(foes.slice(1)), [95, 95], 'only 5: Thunder Bolt was two turns ago');
});

test('Arcane Resonance: a stack for each hit he lands; at 3 they are removed and the enemy takes 15 that can\'t be ignored', () => {
  const { game, foes } = setup();
  cast(game, 0, BOLT, foe(0));
  assert.equal(stacks(game, foes[0]), 1);
  // kito, Dec 30: "Resonance" with a little blue flame per stack after it
  const one = labels.labelsFor(engine, game, foes[0]);
  assert.deepEqual(one.map(l => l.text), ['Harmful Stun', 'Resonance']);
  assert.equal(one[1].flames, 1);
  round(game);
  cast(game, 0, FIRE, foe(0));
  assert.equal(stacks(game, foes[0]), 2);
  const two = labels.labelsFor(engine, game, foes[0]).find(l => l.kind === 'resonance');
  assert.deepEqual([two.text, two.flames, two.key], ['Resonance', 2, 'Resonance 2']);
  round(game);
  // the third hit: they ignore damage, but the blast is True
  foes[0].statuses.push({ kind: 'ignore', what: 'harmful', until: 99, casterSide: 1, casterSlot: 0, classes: ['Tactical', 'Instant'], action: 'Instant' });
  const before = foes[0].hp;
  cast(game, 0, FIRE, foe(0));
  assert.equal(foes[0].hp, before, 'Powerful Fire is ignored, so it gives no stack');
  foes[0].statuses = foes[0].statuses.filter(s => s.kind !== 'ignore');
  round(game);
  const hit = cast(game, 0, BOLT, foe(0));
  assert.ok(hit.some(e => e.type === 'resonanceBurst'));
  assert.equal(stacks(game, foes[0]), 0, 'all 3 removed');
  assert.equal(engine.statusesOf(game, foes[0], 'resonance').length, 0);
});

test('the blast is True and adds no stack of its own', () => {
  const { game, foes } = setup();
  foes[0].statuses.push({ kind: 'resonance', stacks: 2, max: 3, until: Number.MAX_SAFE_INTEGER, permanent: true, harmful: true, unignorable: true, uncleansable: true,
    casterSide: 0, casterSlot: 0, classes: ['Affliction', 'Instant', 'True'], action: 'Instant', skill: 'Arcane Resonance', source: 'Red Wizard (FFI)' });
  foes[0].statuses.push({ kind: 'defense', amount: 50, left: 50, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  const events = cast(game, 0, BOLT, foe(0));
  assert.equal(foes[0].hp, 85, 'Thunder Bolt hits the defense (that still counts as damage dealt), then 15 affliction damage through it');
  const burst = events.findIndex(e => e.type === 'resonanceBurst');
  assert.ok(burst >= 0);
  assert.deepEqual(events.slice(burst + 1).filter(e => e.type === 'damage').map(e => [e.amount, e.affliction]), [[15, true]]);
  assert.equal(stacks(game, foes[0]), 0, 'the blast adds no stack');
  assert.ok(engine.HARMFUL && wizard.passive.resonance.amount === 15);
});

test('Arcane Resonance stays for the battle: Cleanse can\'t take it off', () => {
  const { game, foes } = setup(['white-mage', 'black-wizard', 'thief']);
  cast(game, 0, BOLT, foe(0));
  pass(game);
  // the White Mage regens herself, which cleanses afflictions; a full Cleanse of harmful effects doesn't take it either
  const white = foes[0];
  white.statuses = white.statuses.filter(s => s.kind !== 'stun');
  cast(game, 0, white.fighter.skills.findIndex(s => s.effects.some(e => e.type === 'regen')), { side: 1, slot: 0 }, 1);
  assert.equal(stacks(game, foes[0]), 1);
});

test('Dualcast: its 10 to the main target is piercing, not affliction (kito, Dec 30: "Piercing"); the 5 to the others is affliction', () => {
  const shield = () => ({ kind: 'defense', amount: 50, left: 50, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  const { game, foes } = setup();
  foes[0].statuses.push(shield()); foes[1].statuses.push(shield());
  cast(game, 0, DUAL, foe(0));
  // the 10 hits the main target's destructible defense (still damage dealt: 3 stacks, and the blast goes through it)
  assert.equal(game.teams[1][0].statuses.find(st => st.kind === 'defense').left, 40);
  assert.equal(foes[0].hp, 85);
  // the 5 is affliction: through the defense, which stays whole
  assert.equal(foes[1].hp, 95);
  assert.equal(foes[1].statuses.find(st => st.kind === 'defense').left, 50);
  const again = setup();
  again.foes[0].statuses.push({ kind: 'reduce', amount: 10, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  cast(again.game, 0, DUAL, foe(0));
  assert.equal(again.foes[0].hp, 75, 'piercing: damage reduction does nothing');
});

test('Dualcast: 10 to one enemy with 2 more stacks each hit, 5 to the others with 1 more, for 3 turns; it is Channeled', () => {
  const { game, foes } = setup();
  cast(game, 0, DUAL, foe(0));
  // 10, and 1 + 2 stacks: the blast at once
  assert.deepEqual(hp(foes), [75, 95, 95]);
  assert.deepEqual(foes.map(f => stacks(game, f)), [0, 2, 2]);
  round(game);
  pass(game); // as he ends his next turn: the second hits
  assert.deepEqual(hp(foes), [50, 75, 75], 'the main target blasts again; the others reach 4: a blast and 1 left');
  assert.deepEqual(foes.map(f => stacks(game, f)), [0, 1, 1]);
  pass(game);
  cast(game, 0, BOLT, foe(1)); // his turn ends first (the third hits), then a new skill
  assert.equal(foes[0].hp, 25);
  pass(game); round(game);
  assert.equal(foes[0].hp, 25, '3 hits in all');
  const again = setup();
  cast(again.game, 0, DUAL, foe(0));
  round(again.game);
  cast(again.game, 0, BOLT, foe(1)); // the second hits come first, then Thunder Bolt ends Dualcast
  round(again.game); pass(again.game);
  assert.equal(again.foes[0].hp, 50, 'ended by his new skill after 2 hits');
});

test('Reflect counters every enemy who uses a new skill on him, deals them 15 affliction damage, and makes Dualcast cheaper', () => {
  const { game, him, foes } = setup();
  const events = cast(game, 0, REFLECT, self);
  assert.ok(events.find(e => e.type === 'cast').invisible, 'its use is hidden from the enemy team');
  pass(game);
  for (const unit of foes) unit.readyAt = [0, 0, 0, 0];
  const hit = plan(game, [{ slot: 0, skill: 0, target: self }, { slot: 1, skill: 1, target: self }, { slot: 2, skill: 0, target: self }]);
  assert.equal(hit.filter(e => e.type === 'countered').length, 3, 'all three countered');
  assert.equal(him.hp, 100, 'their skills do nothing');
  assert.deepEqual(hp(foes), [85, 85, 85]);
  assert.deepEqual(foes.map(f => stacks(game, f)), [1, 1, 1], 'his counter damage builds stacks too');
  assert.deepEqual(hit.filter(e => e.type === 'discount').map(e => e.amount), [1, 2, 3]);
  pass(game);
  him.readyAt[DUAL] = 0;
  assert.deepEqual(engine.effectiveSkill(game, him, DUAL).cost, [], 'all 3 countered: Dualcast is free');
  pass(game); pass(game);
  assert.deepEqual(engine.effectiveSkill(game, him, DUAL).cost, ['strength', 'random', 'random'], 'for 1 turn');
});

test('Reflect: one enemy countered takes 1 random aether off Dualcast', () => {
  const { game, him, foes } = setup();
  cast(game, 0, REFLECT, self);
  pass(game);
  foes[0].readyAt = [0, 0, 0, 0];
  cast(game, 0, 0, self, 1);
  pass(game);
  assert.deepEqual(engine.effectiveSkill(game, him, DUAL).cost, ['strength', 'random']);
  const counter = wizard.skills[REFLECT].effects[0];
  assert.equal(counter.type, 'counter');
  assert.ok(counter.every && counter.discount === 'red-wizard-dualcast');
});

test('his battle frames all face right, toward the enemy team, and his effects are there', () => {
  const { frames, base, faces, overlays } = wizard.sprite;
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.equal(faces, 'right');
  assert.equal(wizard.sprite.facing, undefined, 'no sheet of his is drawn the other way round');
  for (const name of Object.keys(frames)) {
    const file = path.join(folder, `${base}${name}.png`);
    assert.ok(fs.existsSync(file), name);
    const buf = fs.readFileSync(file);
    const w = buf.readUInt32BE(16); const h = buf.readUInt32BE(20);
    const box = overlays[name];
    if (box) { assert.equal(w, box.w * frames[name], `${name} width`); assert.equal(h, box.h, `${name} height`); }
    else { assert.equal(w, wizard.sprite.w * frames[name], `${name} width`); assert.equal(h, wizard.sprite.h, `${name} height`); }
  }
  for (const name of ['idle', 'walk', 'hurt', 'ko', 'victory', 'cast']) assert.ok(frames[name], name);
  for (const skill of wizard.skills) assert.ok(frames[skill.anim], `${skill.name} plays ${skill.anim}`);
  for (const beam of ['bolt-beam', 'dual-beam']) {
    const buf = fs.readFileSync(path.join(folder, `${base}${beam}.png`));
    assert.equal(buf.readUInt32BE(16) % 8, 0, `${beam} has 8 frames for the beam`);
  }
  assert.ok(frames[wizard.skills[REFLECT].counterAnim] && frames[wizard.skills[REFLECT].counterFx.projectile]);
  assert.ok(frames[wizard.skills[FIRE].tickFx.projectile]);
  assert.match(app, /const SPRITE_VERSION = 'barrett-wallace-1';/);
  // The Resonance name's flames (kito, Dec 30): its pixel flame, and the burst at 3 over their head.
  assert.ok(fs.existsSync(path.join(folder, 'art/sprites/red-wizard-tag-flame.png')));
  const css = fs.readFileSync(path.join(folder, 'ff-arena.css'), 'utf8');
  assert.match(css, /\.ff-tag-flame \{[^}]*red-wizard-tag-flame\.png/);
  assert.match(css, /\.ff-tag\[data-kind="resonance"\]\.is-bursting/);
  assert.match(app, /Scene\.resonanceBurst\(event\.target\)/);
  for (const event of ['resonance', 'resonanceBurst', 'tickFx', 'discount']) assert.match(app, new RegExp(`case '${event}'`), event);
});

test('his pictures: pixel and smooth face, skills, passive and full body', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  for (const file of [wizard.portrait, wizard.render, wizard.passive.icon, ...wizard.skills.map(s => s.icon)]) {
    assert.ok(fs.existsSync(path.join(folder, file)), file);
    const name = path.basename(file);
    const match = smooth.match(new RegExp(`'${name.replace('.', '\\.')}': '([^']+)'`));
    assert.ok(match, `${name} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
  const size = file => { const buf = fs.readFileSync(path.join(folder, file)); return [buf.readUInt32BE(16), buf.readUInt32BE(20)]; };
  assert.deepEqual(size(wizard.render), [464, 580]);
  assert.deepEqual(size(wizard.portrait), [144, 144]);
  for (const skill of wizard.skills) assert.deepEqual(size(skill.icon), [144, 144]);
});

test('the Character Maker knows his effects, so a Rework keeps them', () => {
  const problems = [];
  for (const skill of wizard.skills) {
    const kept = catalog.cleanSkill(catalog.skillToBody(skill), skill.name, problems, wizard.passive, skill);
    assert.deepEqual(kept.effects, skill.effects, `${skill.name}'s effects survive a Rework`);
    assert.equal(kept.target, skill.target);
  }
  assert.deepEqual(problems, []);
});

test('admins and testers can play him from the start, and the held news post has him', () => {
  const editor = fs.readFileSync(path.join(folder, 'editor.cjs'), 'utf8');
  assert.match(editor, /ADMIN_UNLOCKED_FROM_THE_START = \[[^\]]*'red-wizard'/);
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-red-wizard');
  assert.ok(post);
  assert.equal(post.id, '6a211c110000000000000156');
  assert.deepEqual(post.sections, [{ character: 'red-wizard' }]);
  assert.match(post.paragraphs.join(' '), /Arcane Resonance/);
  assert.match(post.paragraphs.join(' '), /helpful skills/);
  const ids = news.map(entry => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'news ids are all different');
  for (const page of ['index.html', 'home.html', 'characters.html', 'maker.html']) {
    const html = fs.readFileSync(path.join(folder, page), 'utf8');
    assert.ok(Number(/roster\.js\?v=(\d+)/.exec(html)[1]) >= 83, `${page} roster.js`);
    assert.ok(Number(/news\.js\?v=(\d+)/.exec(html)[1]) >= 128, `${page} news.js`);
  }
});
