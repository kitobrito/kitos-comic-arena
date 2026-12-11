'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// Loads the battle engine the same way the Shinobi router does, without the web server.
const repo = path.resolve(__dirname, '..');
const arena = path.join(repo, '.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-edits.js',
  'combat-kits.js', 'combat.js', 'missions.js', 'roles.js', 'effect-tips.js']) {
  require(path.join(arena, file));
}

const engine = globalThis.ShinobiCombat;
const roster = globalThis.shinobiRoster.roster;
const lee = () => roster.find(entry => entry.id === '/chars/drunken-lee');
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
let roll = 0;
const battle = () => {
  roll = 0;
  return engine.create([
    ['/chars/drunken-lee', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
  ], () => roll);
};

test('Drunken Lee: new skills, costs, cooldowns, classes and pictures', () => {
  const fighter = lee();
  const art = globalThis.shinobiRoster.art;
  assert.equal(fighter.unlock, 'Mission: The Drunken Master', 'same unlock mission');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Unpredictable Assault', 'None', 'Physical, Instant, Melee.', ['taijutsu'], 'art/drunken-lee/unpredictable-assault-3.jpg'],
    ['Drunken Fist', '1', 'Physical, Instant, Melee.', ['genjutsu', 'random'], 'art/drunken-lee/drunken-fist-2.jpg'],
    ['Lee’n Back', '2', 'Physical, Instant.', ['random'], 'art/drunken-lee/leen-back-2.jpg'],
    ['Sippin’ on Gin and Juice', '4', 'Physical, Instant.', ['random'], 'art/drunken-lee/sippin-2.jpg'],
    ['Drunken Frenzy', 'None', 'Physical, Instant.', [], 'art/drunken-lee/drunken-frenzy-2.jpg'],
  ]);
  assert.equal(art[fighter.images.find(ref => ref.kind === 'pageborda').asset], 'art/drunken-lee/portrait-2.jpg');
  for (const file of ['portrait', 'drunken-fist', 'leen-back', 'sippin', 'drunken-frenzy']) {
    assert.ok(fs.existsSync(path.join(arena, 'art/drunken-lee', file + '-2.jpg')), file);
  }
  assert.ok(fs.existsSync(path.join(arena, 'art/drunken-lee/unpredictable-assault-3.jpg')));
  const tips = globalThis.shinobiEffectTips['/chars/drunken-lee'];
  for (const name of ['Unpredictable Assault', 'Lee’n Back', 'Sippin’ on Gin and Juice', 'Drunken Frenzy']) {
    assert.ok(tips[name], `effect tip for ${name}`);
  }
});

test('Drunken Lee: Unpredictable Assault hits a random enemy, stacks +5 damage and gives 25% dodge', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke, , kiba] = game.teams[1];
  roll = 0; // the random pick lands on the first enemy, whoever was clicked
  cast(game, unit, 0, kiba);
  assert.equal(kiba.hp, 100, 'the clicked enemy is not hit');
  assert.equal(sasuke.hp, 80, '20 damage to the random enemy');
  assert.equal(engine.effect(game, unit, 'drunkDodge'), .25);
  engine.end(game); engine.end(game);
  assert.equal(engine.effect(game, unit, 'drunkDodge'), undefined, 'the dodge lasts 1 turn');
  cast(game, unit, 0, sasuke);
  assert.equal(sasuke.hp, 55, 'second use deals 25');
});

test('Drunken Lee: dodges at most one skill per turn', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, unit, 0, sasuke);
  engine.end(game);
  roll = 0; // every dodge roll succeeds
  cast(game, sasuke, 0, unit);
  assert.equal(unit.hp, 100, 'first skill dodged');
  const before = unit.hp;
  cast(game, hinata, 0, unit);
  assert.ok(unit.hp < before, 'the second skill that turn lands');
});

test('Drunken Lee: Lee’n Back dodges the first enemy skill and hits that enemy with Unpredictable Assault', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  roll = .99;
  cast(game, unit, 2, unit);
  assert.ok(engine.effect(game, unit, 'leenBack'));
  assert.equal(unit.effects.leenBack.origin, undefined, 'invisible');
  engine.end(game);
  cast(game, hinata, 0, unit);
  assert.equal(unit.hp, 100, 'dodged even with a high roll');
  assert.equal(hinata.hp, 80, 'Unpredictable Assault hits the dodged enemy');
  assert.equal(unit.drunkBonus, 5, 'and stacks its bonus');
  const before = unit.hp;
  cast(game, sasuke, 0, unit);
  assert.ok(unit.hp < before, 'only one skill is dodged per turn');
  engine.end(game);
  assert.equal(engine.cooldownRemaining(game, unit, 2), 2, '2 turn cooldown');
});

test('Drunken Lee: Sippin’ on Gin and Juice heals, stacks, sets up Lee’n Back and casts Drunken Frenzy', () => {
  const game = battle();
  const [unit] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  unit.hp = 50;
  roll = .99;
  cast(game, unit, 3, unit);
  assert.equal(unit.hp, 65, 'heals 15');
  assert.equal(unit.drunkBonus, 5, '+5 damage');
  assert.ok(engine.effect(game, unit, 'drunkenFrenzy'), 'Drunken Frenzy is on');
  engine.end(game);
  // Stunned on the enemy turn: Drunken Frenzy ignores it.
  unit.effects.stun = { until: game.turn + 2, value: ['all'] };
  // Damage during Drunken Frenzy lands half now, half a turn later.
  unit.hp = 65;
  cast(game, sasuke, 0, unit);
  const first = 65 - unit.hp;
  assert.ok(first > 0);
  engine.end(game);
  assert.ok(engine.options(game, unit, 1).length, 'stuns are ignored');
  assert.equal(engine.cooldownRemaining(game, unit, 3), 4, '4 turn cooldown');
  // Drunken Fist on his next turn casts Lee’n Back.
  cast(game, unit, 1, hinata);
  assert.equal(hinata.hp, 65, '30 + 5 damage');
  assert.ok(engine.effect(game, unit, 'leenBack'), 'Lee’n Back is cast');
  const hpBefore = unit.hp;
  engine.end(game);
  assert.ok(unit.hp < hpBefore, 'the delayed half of the damage lands on the next turn');
  assert.equal(hpBefore - unit.hp, first, 'split evenly');
  // Unpredictable Assault can be aimed during Drunken Frenzy.
  engine.end(game);
  roll = 0;
  cast(game, unit, 0, kiba);
  assert.equal(kiba.hp, 75, 'the chosen enemy is hit (20 + 5)');
  // The dodge chance from Unpredictable Assault grew by 5%.
  assert.equal(engine.effect(game, unit, 'drunkDodge'), .3);
});

test('Drunken Lee: Lee’n Back on an ally makes them dodge one skill, and Lee hits that enemy', () => {
  const game = battle();
  const [unit, friend] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  roll = .99;
  cast(game, unit, 2, friend);
  assert.ok(engine.effect(game, friend, 'leenBack'), 'the ally gets Lee’n Back');
  assert.equal(engine.effect(game, unit, 'leenBack'), undefined, 'Lee does not');
  assert.equal(friend.effects.leenBack.origin, undefined, 'invisible');
  engine.end(game);
  const friendBefore = friend.hp;
  cast(game, hinata, 0, friend);
  assert.equal(friend.hp, friendBefore, 'the ally dodged even with a high roll');
  assert.equal(hinata.hp, 80, 'Lee hits the dodged enemy with Unpredictable Assault');
  assert.equal(unit.drunkBonus, 5, 'the bonus is Lee’s');
  cast(game, sasuke, 0, friend);
  assert.ok(friend.hp < friendBefore, 'only one skill is dodged per turn');
});
