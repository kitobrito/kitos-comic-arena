'use strict';

// Black Wizard (kito, Dec 29): the Black Mage's class change. His kit from kito's kit sheet, with ZAP! as kito changed it
// ("Make ZAP! 5 piercing with a +5 damage bonus from QUAKE instead"): QUAKE leaves enemies Fractured, ZAP! does more to
// them and leaves them Electrified, BANE does more to Electrified enemies and lasts longer when QUAKE damages them, and
// NUKE does more for each of his other skills on an enemy and ends them. kito: "make sure he is facing the right way".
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
const wizard = roster.find(fighter => fighter.id === 'black-wizard');
const QUAKE = 0, ZAP = 1, BANE = 2, NUKE = 3;

function setup(enemies = ['warrior', 'monk', 'thief'], mates = ['black-wizard', 'white-mage', 'red-mage']) {
  const game = engine.create({ teams: [mates, enemies], roster, random: () => 0.99 });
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
// One of his turns, then the enemy passes: back to him (his effects act as he ends that turn, before his next skills).
const round = (game, skill) => { cast(game, 0, skill, foe(0)); pass(game); pass(game); };
const hp = foes => foes.map(unit => unit.hp);
const turnsLeft = (game, status) => Math.ceil((status.until - game.turn) / 2);

test('the Black Wizard is a Job with the kit on kito\'s sheet (ZAP! as kito changed it), unlocked through the Black Mage', () => {
  assert.equal(wizard.name, 'Black Wizard (FFI)');
  assert.equal(wizard.job, 'Job');
  assert.equal(wizard.group, 'job');
  const line = s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}|${s.target}`;
  assert.deepEqual(wizard.skills.map(line), [
    'QUAKE|vitality+random|2|Magical,Instant|enemies',
    'ZAP!|intelligence|2|Magical,Instant|enemies',
    'BANE|vitality+random|3|Magical,Instant|enemies',
    'NUKE|strength+strength+random|4|Magical,Instant|enemies',
  ]);
  assert.match(wizard.skills[QUAKE].description, /take 5 additional piercing damage from ZAP!/);
  assert.match(wizard.skills[ZAP].description, /dealing 5 piercing damage and an additional 5 piercing damage to Fractured enemies/);
  assert.equal(wizard.passive, undefined, 'his sheet has no passive');
  assert.deepEqual(wizard.mission, { id: 'black-wizard', minLevel: 1, name: 'Phenomenal Destructive Power', wins: 5, characters: ['black-mage'], modes: ['ranked', 'quick'], text: wizard.mission.text });
  assert.equal(roster.indexOf(wizard), roster.findIndex(f => f.id === 'knight') + 1, 'after the Knight');
});

test('his mission: 5 wins with the Black Mage on the team', () => {
  const state = missions.fresh();
  const play = (won, team = ['black-mage', 'monk', 'thief']) => missions.recordBattle(state, { roster, team, won, mode: 'ranked' });
  for (let i = 0; i < 4; i++) play(true);
  play(false);
  play(true, ['monk', 'thief', 'red-mage']);
  assert.deepEqual(missions.progress(state, wizard), { count: 4, goal: 5, done: false });
  play(true);
  assert.equal(missions.unlocked(state, wizard), true);
});

test('QUAKE: 20 damage to all enemies, Fractured for 3 turns', () => {
  const { game, foes } = setup();
  cast(game, 0, QUAKE, foe(0));
  assert.deepEqual(hp(foes), [80, 80, 80]);
  for (const unit of foes) {
    const [fracture] = engine.statusesOf(game, unit, 'fracture');
    assert.ok(fracture, 'Fractured');
    assert.equal(turnsLeft(game, fracture), 3);
    assert.deepEqual(labels.labelsFor(engine, game, unit).map(l => l.text), ['Fractured']);
  }
});

test('ZAP!: 5 piercing to all enemies, 5 more to Fractured ones, Electrified for 3 turns', () => {
  const { game, foes } = setup();
  cast(game, 0, ZAP, foe(0));
  assert.deepEqual(hp(foes), [95, 95, 95], 'no Fractured enemy: 5 each');
  for (const unit of foes) assert.equal(engine.statusesOf(game, unit, 'electrify').length, 1);
  const second = setup();
  round(second.game, QUAKE);
  round(second.game, ZAP);
  assert.deepEqual(hp(second.foes), [70, 70, 70], '20 from QUAKE, then 5 + 5 from ZAP!');
  // Piercing: damage reduction doesn't take it.
  const third = setup();
  third.foes[1].statuses.push({ kind: 'reduce', amount: 10, until: 99, casterSide: 1, casterSlot: 1, classes: ['Instant'], action: 'Instant' });
  cast(third.game, 0, ZAP, foe(0));
  assert.equal(third.foes[1].hp, 95);
});

test('BANE: 10 affliction each turn for 3 turns, 5 more each turn on Electrified enemies', () => {
  const plain = setup();
  cast(plain.game, 0, BANE, foe(0));
  assert.deepEqual(hp(plain.foes), [90, 90, 90]);
  pass(plain.game); pass(plain.game);
  assert.deepEqual(hp(plain.foes), [90, 90, 90], 'not as his next turn starts (kito, Dec 29: effects act as their user ends a turn)');
  pass(plain.game);
  assert.deepEqual(hp(plain.foes), [80, 80, 80], 'as he ends his next turn');
  for (let i = 0; i < 6; i++) pass(plain.game);
  assert.deepEqual(hp(plain.foes), [70, 70, 70], '3 hits of 10 in all');
  const zapped = setup();
  round(zapped.game, ZAP); // 5 each, Electrified
  cast(zapped.game, 0, BANE, foe(0)); // 10 + 5 now
  assert.deepEqual(hp(zapped.foes), [80, 80, 80]);
  pass(zapped.game); pass(zapped.game); pass(zapped.game);
  assert.deepEqual(hp(zapped.foes), [65, 65, 65], '10 + 5 again as he ends his next turn');
});

test('QUAKE damage makes BANE last 1 turn longer on that enemy, up to 3 turns left', () => {
  const { game, foes } = setup();
  round(game, BANE); // hit 1 now, hit 2 as he ends his next turn
  const bane = () => engine.statusesOf(game, foes[0], 'afflict')[0];
  assert.equal(turnsLeft(game, bane()), 2);
  cast(game, 0, QUAKE, foe(0));
  assert.equal(turnsLeft(game, bane()), 3, 'extended by 1');
  pass(game); pass(game);
  // Another QUAKE would go past 3 turns left: it stays at 3. (QUAKE is cooling down, so reach in as the engine would.)
  const left = turnsLeft(game, bane());
  assert.equal(left, 2);
  let total = 0;
  for (let i = 0; i < 6 && engine.statusesOf(game, foes[0], 'afflict').length; i++) { pass(game); pass(game); total++; }
  assert.equal(total, 2, 'two more hits after the extension, then it ends');
  // Fully absorbed by destructible defense: no health lost, no extension.
  const shielded = setup();
  round(shielded.game, BANE);
  shielded.foes[1].statuses.push({ kind: 'defense', amount: 50, left: 50, until: 99, casterSide: 1, casterSlot: 1, classes: ['Instant'], action: 'Instant' });
  const before = turnsLeft(shielded.game, engine.statusesOf(shielded.game, shielded.foes[1], 'afflict')[0]);
  cast(shielded.game, 0, QUAKE, foe(0));
  assert.equal(turnsLeft(shielded.game, engine.statusesOf(shielded.game, shielded.foes[1], 'afflict')[0]), before);
  assert.equal(turnsLeft(shielded.game, engine.statusesOf(shielded.game, shielded.foes[0], 'afflict')[0]), before + 1);
});

test('QUAKE never takes BANE past 3 turns left', () => {
  const { game, foes } = setup();
  cast(game, 0, BANE, foe(0)); // 3 turns left right after it lands
  const [bane] = engine.statusesOf(game, foes[0], 'afflict');
  const until = bane.until;
  pass(game); pass(game);
  cast(game, 0, QUAKE, foe(0));
  assert.equal(turnsLeft(game, bane), 3);
  assert.equal(bane.until, until + 2);
});

test('NUKE: 25 piercing to all, 10 more for each of his other skills on an enemy, and those effects end', () => {
  const plain = setup();
  cast(plain.game, 0, NUKE, foe(0));
  assert.deepEqual(hp(plain.foes), [75, 75, 75]);
  const { game, foes } = setup();
  round(game, QUAKE);   // 20, Fractured
  round(game, ZAP);    // 10, Electrified
  cast(game, 0, BANE, foe(0)); // 15 (Electrified): all three of his skills on each enemy now
  assert.deepEqual(hp(foes), [55, 55, 55]);
  pass(game); pass(game);
  // As he uses NUKE his effects act first (BANE: 15), then NUKE deals 25 + 3 x 10.
  cast(game, 0, NUKE, foe(0));
  assert.deepEqual(hp(foes), [0, 0, 0]);
  const two = setup();
  round(two.game, QUAKE); // 80, Fractured
  round(two.game, BANE); // 70
  cast(two.game, 0, NUKE, foe(0)); // BANE's second hit as he ends the turn before (10), then 25 + 2 x 10
  assert.equal(two.foes[0].hp, 15);
  const left = 15;
  for (const unit of two.foes) {
    assert.equal(engine.statusesOf(two.game, unit, 'fracture').length, 0, 'Fractured ends');
    assert.equal(engine.statusesOf(two.game, unit, 'afflict').length, 0, 'BANE ends');
  }
  pass(two.game); pass(two.game);
  pass(two.game);
  assert.equal(two.foes[0].hp, left, 'no more BANE hits');
});

test('using a skill again on someone replaces its effect there instead of stacking it', () => {
  const { game, foes } = setup();
  round(game, QUAKE);
  round(game, ZAP);
  // His cooldowns keep this from happening in his own kit; a skill that cut cooldowns could let him.
  game.teams[0][0].readyAt[ZAP] = 0;
  cast(game, 0, ZAP, foe(0)); // ZAP! again while the first one's Electrified is still on
  assert.equal(engine.statusesOf(game, foes[0], 'electrify').length, 1);
  assert.equal(turnsLeft(game, engine.statusesOf(game, foes[0], 'electrify')[0]), 3);
});

test('his battle frames all face right, toward the enemy team, and his effects play on whoever he hits', () => {
  const { frames, base, faces, overlays } = wizard.sprite;
  assert.equal(faces, 'right');
  assert.equal(wizard.sprite.facing, undefined, 'no sheet of his is drawn the other way round');
  for (const name of Object.keys(frames)) assert.ok(fs.existsSync(path.join(folder, `${base}${name}.png`)), name);
  for (const name of ['idle', 'walk', 'hurt', 'ko', 'victory', 'cast']) assert.ok(frames[name], name);
  for (const skill of wizard.skills) {
    assert.ok(frames[skill.anim], `${skill.name} plays ${skill.anim}`);
    assert.ok(frames[skill.overlay] && overlays[skill.overlay], `${skill.name} lands as ${skill.overlay}`);
  }
  assert.ok(frames['zap-bolt'] && overlays['zap-bolt']);
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  // A newer sprite update (the White Wizard's, Dec 30) raised the version past his own.
  assert.match(app, /const SPRITE_VERSION = '[a-z-]+-\d+';/);
  assert.match(app, /skill\.overlayWait \?\? 260/);
  assert.match(app, /case 'extend':/);
});

test('his pictures: pixel and smooth face, skills and full body', () => {
  const smooth = fs.readFileSync(path.join(folder, 'smooth-art.js'), 'utf8');
  for (const file of [wizard.portrait, wizard.render, ...wizard.skills.map(s => s.icon)]) {
    assert.ok(fs.existsSync(path.join(folder, file)), file);
    const name = path.basename(file);
    const match = smooth.match(new RegExp(`'${name.replace('.', '\\.')}': '([^']+)'`));
    assert.ok(match, `${name} has a smooth copy`);
    assert.ok(fs.existsSync(path.join(folder, 'art', match[1])), match[1]);
  }
});

test('the Character Maker knows Fractured, Electrified and his damage options, so a Rework keeps them', () => {
  assert.ok(catalog.EFFECTS.fracture && catalog.EFFECTS.electrify);
  const keys = catalog.EFFECTS.damage.params.map(p => p.key);
  for (const key of ['vsKind', 'vsAmount', 'consume', 'extendAfflict', 'extendMax']) assert.ok(keys.includes(key), key);
  assert.ok(catalog.EFFECTS.afflict.params.some(p => p.key === 'vsKind'));
  const problems = [];
  for (const skill of wizard.skills) {
    const kept = catalog.cleanSkill(catalog.skillToBody(skill), skill.name, problems, wizard.passive, skill);
    assert.deepEqual(kept.effects, skill.effects, `${skill.name}'s effects survive a Rework`);
    assert.equal(kept.refresh, skill.refresh);
  }
  assert.deepEqual(problems, []);
});

test('admins and testers can play him from the start, and the held news post has him', () => {
  const editor = fs.readFileSync(path.join(folder, 'editor.cjs'), 'utf8');
  assert.match(editor, /ADMIN_UNLOCKED_FROM_THE_START = \[[^\]]*'black-wizard'/);
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-black-wizard');
  assert.ok(post);
  assert.equal(post.id, '6a211c110000000000000120');
  assert.deepEqual(post.sections, [{ character: 'black-wizard' }]);
  assert.match(post.paragraphs.join(' '), /ZAP! deals 5 piercing damage to all enemies, 5 more to Fractured ones/);
  const ids = news.map(entry => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'news ids are all different');
});

// kito Dec 30: "ZAP! Isn't highlighted also can we rename QAKE to QUAKE lol".
test('QUAKE is the skill name, and its id stays the same so saved stats keep counting', () => {
  assert.equal(wizard.skills[QUAKE].name, 'QUAKE');
  assert.equal(wizard.skills[QUAKE].id, 'black-wizard-qake');
  for (const s of wizard.skills) assert.doesNotMatch(s.description, /\bQAKE\b/);
});

test('skill text highlights names that end in a mark, like ZAP!', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../prototypes/final-fantasy-arena/app.js'), 'utf8');
  assert.match(src, /\(\?<!\[\\\\w\]\)/, 'the keyword pattern starts with a lookbehind, not \\b');
  assert.match(src, /\(\?!\[\\\\w\]\)`, 'gi'\)/, 'and ends with a lookahead, not \\b');
  const re = /(?<![\w])(QUAKE|ZAP!|BANE)(?![\w])/gi;
  const found = 'take 5 additional piercing damage from ZAP! and from QUAKE, not QUAKES'.match(re);
  assert.deepEqual(found, ['ZAP!', 'QUAKE']);
});
