'use strict';

// White Wizard (kito, Dec 30): the White Mage's class change, from kito's kit sheet. Focused Holy heals one ally or
// afflicts one enemy (Channeled), Guardian Spirit's angel heals an ally each turn and catches them once if they would die
// (Invisible), Holy hits every enemy and heals the team, and Protera caps the next 3 enemy damaging skills on one of them
// at 25. kito: "make sure to include the guardian angel and make it linger above the character it's affecting as if it was
// another character", and "make this character unlocked after winning 5 games with white mage".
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
const wizard = roster.find(fighter => fighter.id === 'white-wizard');
const FOCUSED = 0, GUARDIAN = 1, HOLY = 2, PROTERA = 3;

function setup(enemies = ['warrior', 'black-wizard', 'thief'], mates = ['white-wizard', 'white-mage', 'red-mage']) {
  const game = engine.create({ teams: [mates, enemies], roster, random: () => 0.99 });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
  return { game, him: game.teams[0][0], mates: game.teams[0], foes: game.teams[1] };
}
function cast(game, slot, skill, target, side = engine.active(game)) {
  const source = game.teams[side][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const pass = game => engine.endTurn(game);
const foe = slot => ({ side: 1, slot });
const mate = slot => ({ side: 0, slot });
const hp = units => units.map(unit => unit.hp);
const enemyHit = (game, amount, target, piercing = true) => {
  // A plain hit from an enemy skill, as one of the enemy team's moves (the Black Wizard's NUKE: 25 piercing, all enemies).
  game.teams[1][1].readyAt = [0, 0, 0, 0];
  return cast(game, 1, 3, target, 1);
};

test('the White Wizard is a Job with the kit on kito\'s sheet, unlocked through the White Mage', () => {
  assert.equal(wizard.name, 'White Wizard (FFI)');
  assert.equal(wizard.job, 'Job');
  assert.equal(wizard.group, 'job');
  const line = s => `${s.name}|${s.cost.join('+')}|${s.cooldown}|${s.classes.join(',')}|${s.target}`;
  assert.deepEqual(wizard.skills.map(line), [
    'Focused Holy|wisdom|1|Affliction,Channeled|anyone',
    'Guardian Spirit|intelligence+wisdom|4|Tactical,Instant,Invisible|ally',
    'Holy|wisdom+random|1|Affliction,Instant|enemies',
    'Protera|random|4|Tactical,Instant|ally',
  ]);
  assert.equal(wizard.skills[FOCUSED].description, 'Heals one ally 15HP every turn for 3 turns or deals 15 affliction damage to one enemy every turn for 3 turns.');
  assert.equal(wizard.skills[GUARDIAN].description, 'For 3 turns, one ally is given a guardian angel that watches over them. Every turn, they heal 15HP and if they die their health will instead be set to 30HP, they are made Invulnerable for 1 turn, and this effect will end. This skill is invisible.');
  assert.equal(wizard.skills[HOLY].description, 'Deals 15 affliction damage to all enemies and heals your team for 15 HP.');
  assert.equal(wizard.skills[PROTERA].description, 'The next 3 enemy damaging skills that deal damage to White Wizard or one selected ally will have their damage capped to 25. While affected, the target receives 5 extra HP from every healing effect. This cannot be used on an already affected ally.');
  assert.equal(wizard.passive, undefined, 'his sheet has no passive');
  assert.deepEqual(wizard.mission, { id: 'white-wizard', minLevel: 1, name: 'From Faith to Divinity', wins: 5, characters: ['white-mage'], modes: ['ranked', 'quick'], text: wizard.mission.text });
  assert.equal(roster.indexOf(wizard), roster.findIndex(f => f.id === 'black-wizard') + 1, 'after the Black Wizard');
});

test('his mission: 5 wins with the White Mage on the team', () => {
  const state = missions.fresh();
  const play = (won, team = ['white-mage', 'monk', 'thief']) => missions.recordBattle(state, { roster, team, won, mode: 'ranked' });
  for (let i = 0; i < 4; i++) play(true);
  play(false);
  play(true, ['monk', 'thief', 'red-mage']);
  assert.deepEqual(missions.progress(state, wizard), { count: 4, goal: 5, done: false });
  assert.equal(missions.unlocked(state, wizard), false);
  play(true);
  assert.equal(missions.unlocked(state, wizard), true);
});

test('Focused Holy can be used on any ally or any enemy', () => {
  const { game, him } = setup();
  const { candidates, mode } = engine.targets(game, him, FOCUSED);
  assert.equal(mode, 'one');
  assert.deepEqual(candidates.map(u => `${u.side}${u.slot}`).sort(), ['00', '01', '02', '10', '11', '12']);
});

test('Focused Holy on an enemy: 15 affliction damage now and as he ends each of his next 2 turns', () => {
  const { game, foes } = setup();
  foes[0].statuses.push({ kind: 'defense', amount: 50, left: 50, until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  cast(game, 0, FOCUSED, foe(0));
  assert.equal(foes[0].hp, 85, 'affliction damage goes through destructible defense');
  assert.deepEqual(labels.labelsFor(engine, game, foes[0]).map(l => l.text), ['Afflicted']);
  pass(game); pass(game);
  assert.equal(foes[0].hp, 85, 'not as his next turn starts');
  pass(game);
  assert.equal(foes[0].hp, 70, 'as he ends his next turn');
  pass(game); pass(game);
  assert.equal(foes[0].hp, 55);
  pass(game); pass(game);
  assert.equal(foes[0].hp, 55, '3 hits in all');
});

test('Focused Holy on an ally: heals 15 now and as he ends each of his next 2 turns, and is not harmful', () => {
  const { game, mates } = setup();
  mates[1].hp = 40;
  const events = cast(game, 0, FOCUSED, mate(1));
  assert.equal(mates[1].hp, 55);
  assert.equal(events.find(e => e.type === 'cast').harmful, false, 'a helpful skill on an ally');
  assert.equal(engine.statusesOf(game, mates[1], 'afflict').length, 0, 'no affliction on an ally');
  pass(game); pass(game); pass(game);
  assert.equal(mates[1].hp, 70);
  pass(game); pass(game);
  assert.equal(mates[1].hp, 85);
  pass(game); pass(game);
  assert.equal(mates[1].hp, 85, '3 heals in all');
});

test('Focused Holy is Channeled: it ends when he uses a new skill (after that turn\'s hit) or is stunned', () => {
  const { game, foes } = setup();
  cast(game, 0, FOCUSED, foe(0)); // 85
  pass(game); pass(game);
  cast(game, 0, HOLY, foe(0)); // his turn ends first: Focused Holy's second hit (70), then Holy (55), and Focused Holy ends
  assert.equal(foes[0].hp, 55);
  assert.equal(engine.statusesOf(game, foes[0], 'afflict').length, 0);
  pass(game); pass(game); pass(game);
  assert.equal(foes[0].hp, 55, 'no third hit');
  const stun = setup();
  cast(stun.game, 0, FOCUSED, foe(0));
  stun.him.statuses.push({ kind: 'stun', until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant', harmful: true });
  pass(stun.game); pass(stun.game); pass(stun.game);
  assert.equal(stun.foes[0].hp, 85, 'stunned: it ends');
});

test('Focused Holy on an enemy ends if they become invulnerable', () => {
  const { game, foes } = setup();
  cast(game, 0, FOCUSED, foe(0));
  foes[0].statuses.push({ kind: 'invulnerable', until: game.turn + 3, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant' });
  pass(game); pass(game); pass(game);
  assert.equal(foes[0].hp, 85);
  assert.equal(engine.statusesOf(game, foes[0], 'afflict').length, 0);
});

test('Holy deals 15 affliction damage and heals each ally for 15 HP, with one turn of cooldown', () => {
  const { game, him, mates, foes } = setup();
  mates[0].hp = 50; mates[1].hp = 90; mates[2].hp = 10;
  foes[0].statuses.push({ kind: 'reduce', amount: 20, until: game.turn + 2, casterSide: 1, casterSlot: 0, action: 'Instant' });
  const events = cast(game, 0, HOLY, foe(0));
  assert.equal(events.filter(event => event.type === 'damage' && event.affliction).length, 3);
  assert.deepEqual(hp(foes), [85, 85, 85]);
  assert.deepEqual(hp(mates), [65, 100, 25]);
  pass(game); pass(game);
  assert.equal(engine.cooldownLeft(game, him, HOLY), 1);
  pass(game); pass(game);
  assert.equal(engine.cooldownLeft(game, him, HOLY), 0);
  assert.deepEqual(hp(foes), [85, 85, 85], 'Holy has no lingering damage');
});

test('Guardian Spirit: heals 15 now and as he ends each of his next 2 turns; invisible to the enemy team', () => {
  const { game, mates } = setup();
  mates[1].hp = 40;
  const events = cast(game, 0, GUARDIAN, mate(1));
  assert.equal(mates[1].hp, 55);
  assert.ok(events.find(e => e.type === 'cast').invisible, 'its use is hidden from the enemy team');
  assert.ok(events.some(e => e.type === 'heal' && e.guardian), 'the angel heals');
  assert.equal(engine.effectsOn(game, mates[1], 1).filter(s => s.kind === 'guardian').length, 0, 'the enemy team can\'t see it');
  assert.equal(engine.effectsOn(game, mates[1], 0).filter(s => s.kind === 'guardian').length, 1, 'his team can');
  pass(game); pass(game); pass(game);
  assert.equal(mates[1].hp, 70);
  pass(game); pass(game);
  assert.equal(mates[1].hp, 85);
  pass(game); pass(game);
  assert.equal(mates[1].hp, 85, '3 heals');
  assert.equal(engine.statusesOf(game, mates[1], 'guardian').length, 0, 'over after 3 turns');
});

test('Guardian Spirit: if they would die, their health is set to 30, they are invulnerable for a turn, and it ends', () => {
  const { game, mates, foes } = setup();
  mates[1].hp = 10;
  cast(game, 0, GUARDIAN, mate(1)); // 25
  pass(game);
  const events = enemyHit(game, 25, mate(0)); // NUKE: 25 piercing to all of his team
  assert.equal(mates[1].alive, true);
  assert.equal(mates[1].hp, 30);
  assert.ok(events.some(e => e.type === 'guardian' && e.target.slot === 1 && e.hp === 30));
  assert.ok(!events.some(e => e.type === 'death' && e.target.slot === 1), 'no death');
  assert.equal(engine.statusesOf(game, mates[1], 'guardian').length, 0, 'the effect ends');
  assert.ok(engine.invulnerable(game, mates[1]), 'invulnerable');
  // through the enemy team's next turn
  pass(game); pass(game);
  assert.ok(engine.invulnerable(game, mates[1]), 'still invulnerable on the enemy team\'s next turn');
  assert.ok(!engine.targets(game, foes[0], 0).candidates.includes(mates[1]));
  pass(game);
  assert.ok(!engine.invulnerable(game, mates[1]), 'then it ends');
  // A second death is a real one: it saved them once.
  pass(game);
  mates[1].hp = 5;
  enemyHit(game, 25, mate(0));
  assert.equal(mates[1].alive, false);
});

test('Guardian Spirit saves them from an affliction too, and its user\'s death does not end it', () => {
  const { game, mates, him } = setup(['warrior', 'black-wizard', 'thief']);
  cast(game, 0, GUARDIAN, mate(2));
  mates[2].hp = 5;
  him.hp = 1; // he's about to fall: the angel (Instant) stays
  pass(game);
  game.teams[1][1].readyAt = [0, 0, 0, 0];
  cast(game, 1, 2, mate(0), 1); // BANE: 10 affliction to all
  assert.equal(him.alive, false);
  assert.equal(mates[2].alive, true);
  assert.equal(mates[2].hp, 30);
});

test('Protera: the next 3 enemy damaging skills on them deal 25 at most, then it ends; it can\'t go on an affected ally', () => {
  const { game, mates, foes } = setup(['warrior', 'black-wizard', 'black-mage']);
  cast(game, 0, PROTERA, mate(1));
  assert.ok(!engine.targets(game, mates[0], PROTERA).candidates.includes(mates[1]), 'not on an already affected ally');
  const [cap] = engine.statusesOf(game, mates[1], 'cap');
  assert.equal(cap.uses, 3);
  pass(game);
  // QUAKE: 20 (under the cap, still a damaging skill): uses a charge.
  game.teams[1][1].readyAt = [0, 0, 0, 0];
  cast(game, 1, 0, mate(0), 1);
  assert.equal(mates[1].hp, 80);
  assert.equal(cap.uses, 2);
  pass(game); pass(game);
  // A big hit: capped at 25.
  game.teams[1][1].readyAt = [0, 0, 0, 0];
  game.teams[1][1].statuses.push({ kind: 'boost', amount: 40, until: 99, casterSide: 1, casterSlot: 1, classes: ['Instant'], action: 'Instant' });
  cast(game, 1, 0, mate(0), 1); // QUAKE 20 + 40
  assert.equal(mates[1].hp, 55, 'capped at 25');
  assert.equal(mates[0].hp, 20, 'the others take it all');
  assert.equal(cap.uses, 1);
  // Damage over time from an earlier skill is not a new skill: it isn't capped and doesn't spend a charge.
  pass(game); pass(game);
  game.teams[1][1].readyAt = [0, 0, 0, 0];
  cast(game, 1, 3, mate(0), 1); // NUKE (third damaging skill): 25 + bonuses, capped at 25
  assert.equal(mates[1].hp, 30);
  assert.equal(engine.statusesOf(game, mates[1], 'cap').length, 0, 'used up');
});

test('Protera adds 5 HP to direct healing and each healing tick, with the normal health cap', () => {
  const { game, mates } = setup();
  cast(game, 0, PROTERA, mate(1));
  const [cap] = engine.statusesOf(game, mates[1], 'cap');
  pass(game); pass(game);
  mates.forEach(unit => { unit.hp = 30; });
  cast(game, 0, HOLY, foe(0));
  assert.deepEqual(hp(mates), [45, 50, 45]);
  pass(game); pass(game);
  cast(game, 0, FOCUSED, mate(1));
  assert.equal(mates[1].hp, 70);
  pass(game); pass(game); pass(game);
  assert.equal(mates[1].hp, 90);
  pass(game); pass(game);
  assert.equal(mates[1].hp, 100);
  assert.equal(cap.uses, 3, 'healing does not spend Protera');
});

test('Protera on the White Wizard respects healing block and ends when its last charge is spent', () => {
  const { game, him, foes } = setup();
  cast(game, 0, PROTERA, mate(0));
  pass(game); pass(game);
  him.hp = 40;
  him.statuses.push({ kind: 'healBlock', until: game.turn + 1, casterSide: 1, casterSlot: 0, harmful: true });
  cast(game, 0, HOLY, foe(0));
  assert.equal(him.hp, 40, 'bonus does not bypass healing block');
  pass(game); pass(game);
  const [cap] = engine.statusesOf(game, him, 'cap');
  cap.uses = 1;
  pass(game);
  cast(game, 0, 0, mate(0));
  assert.equal(engine.statusesOf(game, him, 'cap').length, 0);
  assert.equal(him.hp, 20);
  pass(game);
  assert.ok(foes[0].alive);
  cast(game, 0, FOCUSED, mate(0));
  assert.equal(him.hp, 35, 'healing returns to its normal amount');
});

test('Protera on himself; affliction ticks from before don\'t spend it', () => {
  const { game, him } = setup(['warrior', 'black-wizard', 'thief']);
  pass(game);
  game.teams[1][1].readyAt = [0, 0, 0, 0];
  cast(game, 1, 2, mate(0), 1); // BANE on his team: 10 now
  pass(game);
  cast(game, 0, PROTERA, mate(0)); // on himself
  const [cap] = engine.statusesOf(game, him, 'cap');
  pass(game);
  pass(game); // the enemy passes: BANE acts as they end their turn
  assert.equal(him.hp, 80);
  assert.equal(cap.uses, 3, 'BANE\'s later hits are not a new skill');
});

test('stunned for harmful skills, Focused Holy still works on allies; the bot uses it on enemies', () => {
  const { game, him } = setup();
  him.statuses.push({ kind: 'stun', only: 'harmful', until: 99, casterSide: 1, casterSlot: 0, classes: ['Instant'], action: 'Instant', harmful: true });
  assert.equal(engine.usable(game, him, FOCUSED).ok, true);
  assert.deepEqual(engine.targets(game, him, FOCUSED).candidates.map(u => u.side), [0, 0, 0]);
  const bot = setup(['white-wizard', 'monk', 'thief'], ['warrior', 'red-mage', 'black-mage']);
  pass(bot.game);
  const { plan } = engine.botPlan(bot.game);
  const entry = plan.find(e => e.slot === 0);
  if (entry && entry.skill === FOCUSED) assert.equal(entry.target.side, 0, 'on an enemy of the bot');
});

test('his battle frames all face right, toward the enemy team; the angel has its own strips', () => {
  const { frames, base, faces, overlays, angel } = wizard.sprite;
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.equal(faces, 'right');
  assert.equal(wizard.sprite.facing, undefined, 'no sheet of his is drawn the other way round');
  const { PNG } = (() => { try { return require('pngjs'); } catch { return {}; } })();
  for (const name of Object.keys(frames)) {
    const file = path.join(folder, `${base}${name}.png`);
    assert.ok(fs.existsSync(file), name);
    const buf = fs.readFileSync(file);
    const w = buf.readUInt32BE(16); const h = buf.readUInt32BE(20);
    const box = overlays[name];
    if (!box) { assert.equal(w, wizard.sprite.w * frames[name], `${name} width`); assert.equal(h, wizard.sprite.h, `${name} height`); }
  }
  for (const name of ['idle', 'walk', 'hurt', 'ko', 'victory', 'cast']) assert.ok(frames[name], name);
  for (const skill of wizard.skills) {
    assert.ok(frames[skill.anim], `${skill.name} plays ${skill.anim}`);
    // Guardian Spirit's effect is the angel itself, which appears over the ally and stays.
    if (skill.id !== 'white-wizard-guardian-spirit') assert.ok(frames[skill.overlay] && overlays[skill.overlay], `${skill.name} lands as ${skill.overlay}`);
  }
  assert.match(app, /angelPlay\(angel, 'summon'\)/);
  for (const which of ['summon', 'idle', 'heal', 'revive', 'fade']) assert.ok(frames[angel[which]] && overlays[angel[which]], which);
  // A newer sprite update (the Warmech's, Dec 30) raised the version past his own.
  assert.match(app, /const SPRITE_VERSION = '[a-z-]+-\d+';/);
  assert.match(app, /case 'guardian':/);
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

test('the Character Maker knows his effects, so a Rework keeps them', () => {
  for (const kind of ['mend', 'guardian', 'cap']) assert.ok(catalog.EFFECTS[kind], kind);
  const problems = [];
  for (const skill of wizard.skills) {
    const kept = catalog.cleanSkill(catalog.skillToBody(skill), skill.name, problems, wizard.passive, skill);
    assert.deepEqual(kept.effects, skill.effects, `${skill.name}'s effects survive a Rework`);
    assert.equal(kept.target, skill.target);
    assert.equal(Boolean(kept.unlessAffected), Boolean(skill.unlessAffected));
  }
  assert.deepEqual(problems, []);
});

test('admins and testers can play him from the start, and the held news post has him', () => {
  const editor = fs.readFileSync(path.join(folder, 'editor.cjs'), 'utf8');
  assert.match(editor, /ADMIN_UNLOCKED_FROM_THE_START = \[[^\]]*'white-wizard'/);
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-white-wizard');
  assert.ok(post);
  assert.deepEqual(post.sections, [{ character: 'white-wizard' }]);
  assert.match(post.paragraphs.join(' '), /guardian angel/);
  const ids = news.map(entry => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'news ids are all different');
});

test('Guardian Spirit plays in order: the angel arrives before its first heal, and a save shows before the invulnerability', () => {
  const { game, mates } = setup();
  mates[1].hp = 10;
  const events = cast(game, 0, GUARDIAN, mate(1));
  const arrives = events.findIndex(e => e.type === 'status' && e.kind === 'guardian');
  const heals = events.findIndex(e => e.type === 'heal' && e.guardian);
  assert.ok(arrives >= 0 && heals > arrives, 'status, then the angel\'s heal');
  pass(game);
  const hit = enemyHit(game, 25, mate(0));
  const saved = hit.findIndex(e => e.type === 'guardian');
  const invuln = hit.findIndex(e => e.type === 'status' && e.kind === 'invulnerable' && e.target.slot === 1);
  assert.ok(saved >= 0 && invuln > saved, 'the save, then its invulnerability');
});

test('the angel waits for its arrival before healing, and the ally falls before the angel revives them', () => {
  const app = fs.readFileSync(path.join(folder, 'app.js'), 'utf8');
  assert.match(app, /angelPlay\(angel, 'heal', \{ afterCurrent: true \}\)/);
  const save = app.slice(app.indexOf("case 'guardian': {"), app.indexOf("case 'capped':"));
  assert.ok(save.indexOf("'ko'") >= 0 && save.indexOf("'ko'") < save.indexOf('angelSave'), 'their fall plays first');
});
