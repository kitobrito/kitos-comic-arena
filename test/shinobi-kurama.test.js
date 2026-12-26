'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/kurama';
const root = path.join(__dirname, '..');

// Enemies: Sasuke (Lion Combo), Shikamaru (Shadow Imitation stuns all enemies) and Kiba.
function battle() {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[kurama, naruto, sakura], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, kurama, naruto, sakura, sasuke, shikamaru, kiba };
}
const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }), `${unit.fighter.name} ${skill}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const names = (game, unit) => Array.from({ length: engine.slotCount(game, unit) }, (_, index) => engine.skillFor(game, unit, index).name);

test('Kurama follows Gyuki, unlocks by his Jinchuuriki mission, and keeps his alternate skills in two groups', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/gyuki');
  // The last of the nine tailed beasts: Gedo Mazo and Juubi - Ten-Tails come after him (December 20).
  assert.deepEqual(roster.slice(index + 1, index + 3).map(fighter => fighter.id), ['/chars/gedo-mazo', '/chars/juubi']);
  const fighter = roster[index];
  assert.equal(fighter.unlock, 'Mission: The Nine-Tailed Fox');
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-nine-tailed-fox');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6,
    fighters: ['/chars/kyuubi-naruto', '/chars/four-tail-kyuubi-naruto-(s)', '/chars/shinobi-alliance-naruto-(s)'] }]);
  assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', globalThis.shinobiRoster.art[mission.image.asset])));
  assert.equal(owned(id), false);
  assert.equal(engine.ready.has(id), true);
  assert.deepEqual(fighter.skills.slice(0, 2).map(skill => skill.name), ['The Fox Unleashed', 'The Fox Sealed']);
  assert.equal(fighter.skills.slice(0, 2).some(skill => skill.group), false);
  assert.deepEqual([...new Set(fighter.skills.map(skill => skill.group).filter(Boolean))], ['The Kyuubi Unleashed', 'The Kyuubi sealed']);
  assert.equal(fighter.skills.filter(skill => skill.group === 'The Kyuubi Unleashed').length, 4);
  assert.equal(fighter.skills.filter(skill => skill.group === 'The Kyuubi sealed').length, 10);
  for (const skill of fighter.skills) {
    for (const ref of skill.images.filter(image => image.kind === 'skill')) {
      assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', globalThis.shinobiRoster.art[ref.asset])), skill.name);
    }
  }
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Specialist');
});

test('Kurama has only two skill boxes until The Fox Unleashed gives him four', () => {
  const { game, kurama, naruto } = battle();
  assert.equal(engine.slotCount(game, kurama), 2);
  assert.equal(engine.slotCount(game, naruto), 4);
  assert.deepEqual(names(game, kurama), ['The Fox Unleashed', 'The Fox Sealed']);
  cast(game, kurama, 0, kurama);
  assert.deepEqual(names(game, kurama),
    ['Tailed Beast Bomb Heavy Cannon', 'Kyuubi Devastation', 'Mass Chakra Stockpile', 'Kyuubi Nine Tails']);
  const match = fs.readFileSync(path.join(root, '.shinobi-arena/match.js'), 'utf8');
  assert.ok(match.includes("scroll.classList.toggle('two-skill-row', slots < 4)"));
  assert.ok(match.includes('function sealMark(key)'), 'the Eight Trigrams Seal is drawn on the sealed ally');
});

test('The Kyuubi Unleashed shortens stuns on him by 1 turn and takes 15% less damage', () => {
  const { game, kurama, naruto, sasuke, shikamaru } = battle();
  cast(game, kurama, 0, kurama);
  nextRound(game);
  engine.end(game);
  // Shadow Imitation is a 1-turn stun, so on Kurama it lasts 0 turns.
  cast(game, shikamaru, 2, 'all enemies');
  const before = kurama.hp;
  cast(game, sasuke, 0, kurama);
  engine.end(game);
  assert.ok(before - kurama.hp < 30, 'Lion Combo is reduced');
  assert.ok(engine.options(game, kurama, 2).length, 'not stunned');
  assert.deepEqual(engine.options(game, naruto, 0), [], 'Naruto is stunned');
});

test('a 2-turn stun on The Kyuubi Unleashed lasts only 1 turn, and he is not immune', () => {
  const { game, kurama, naruto, shikamaru } = battle();
  cast(game, kurama, 0, kurama);
  nextRound(game);
  engine.end(game);
  // Meditate makes Shadow Imitation last 1 more turn on Kurama (2 turns), which he cuts back to 1.
  cast(game, shikamaru, 0, kurama);
  nextRound(game);
  cast(game, shikamaru, 2, 'all enemies');
  assert.ok(kurama.effects.stun, 'Kurama is stunned');
  assert.equal(kurama.effects.stun.until, naruto.effects.stun.until, 'as long as a plain 1-turn stun');
  engine.end(game);
  assert.deepEqual(engine.options(game, kurama, 0), [], 'his non-mental Heavy Cannon is stunned');
  nextRound(game);
  assert.ok(engine.options(game, kurama, 0).length, 'free again a turn later');
});

test('Mass Chakra Stockpile powers up Heavy Cannon each turn and ends when it fires', () => {
  const { game, kurama, sasuke } = battle();
  cast(game, kurama, 0, kurama);
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, kurama, 0), ['ninjutsu']);
  cast(game, kurama, 2, kurama);
  assert.deepEqual(engine.skillCosts(game, kurama, 0), ['ninjutsu', 'random']);
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, kurama, 0), ['ninjutsu', 'random', 'random']);
  const before = sasuke.hp;
  cast(game, kurama, 0, sasuke);
  assert.equal(before - sasuke.hp, 50, '10 plus 20 for each stockpile level');
  assert.deepEqual(engine.skillCosts(game, kurama, 0), ['ninjutsu']);
});

test('Kyuubi Devastation hits the enemy team and then a random enemy every turn', () => {
  const { game, kurama } = battle();
  cast(game, kurama, 0, kurama);
  nextRound(game);
  const foes = game.teams[1];
  const before = foes.map(unit => unit.hp);
  cast(game, kurama, 1, 'all enemies');
  assert.deepEqual(foes.map((unit, i) => before[i] - unit.hp), [15, 15, 15]);
  const after = foes.map(unit => unit.hp);
  nextRound(game);
  assert.equal(foes.reduce((sum, unit, i) => sum + after[i] - unit.hp, 0), 15, 'one enemy is hit again');
});

test('Kyuubi Devastation is an Action skill that ends when Kurama dies', () => {
  const { game, kurama } = battle();
  assert.equal(globalThis.shinobiRoster.roster.find(f => f.id === id).skills[3].classes, 'Physical, Melee, Ongoing.');
  cast(game, kurama, 0, kurama);
  nextRound(game);
  cast(game, kurama, 1, 'all enemies');
  nextRound(game);
  const foes = game.teams[1];
  const hp = foes.map(unit => unit.hp);
  kurama.hp = 0;
  nextRound(game);
  assert.deepEqual(foes.map(unit => unit.hp), hp, 'no more re-casts once he is dead');
  assert.equal(game.recurring.some(entry => entry.source === kurama), false);
});

test('The Fox Sealed kills Kurama for good and gives the ally the sealed skills', () => {
  const { game, kurama, naruto } = battle();
  assert.deepEqual(engine.options(game, kurama, 1).map(unit => unit.fighter.id), ['/chars/uzumaki-naruto', '/chars/haruno-sakura']);
  cast(game, kurama, 1, naruto);
  assert.equal(kurama.hp, 0);
  assert.equal(kurama.noRevive, true, 'cannot be revived by other characters');
  assert.equal(naruto.shields, 60);
  assert.deepEqual(names(game, naruto).slice(2), ['Three-Tailed Kyuubi', 'Kurama Chakra Mode Level I']);
  assert.deepEqual(engine.skillCosts(game, naruto, 2), []);
  const total = () => Object.values(game.chakra[0]).reduce((sum, value) => sum + value, 0);
  const start = total();
  nextRound(game);
  assert.equal(total() - start, 3, 'two living characters plus the extra chakra');
});

test('the tailed path stacks bonuses and self-damage and ends in Six Tails Chakra Blast', () => {
  const { game, kurama, naruto } = battle();
  cast(game, kurama, 1, naruto);
  nextRound(game);
  cast(game, naruto, 2, naruto);
  assert.deepEqual(names(game, naruto).slice(2), ['Massive Chakra Influx', 'Four-Tailed Kyuubi']);
  nextRound(game);
  const foes = game.teams[1];
  let hp = naruto.hp;
  let enemy = foes[0].hp;
  cast(game, naruto, 0, foes[0]);
  assert.equal(hp - naruto.hp, 5, '5 affliction damage for a new skill');
  assert.equal(enemy - foes[0].hp, 25, '5 more damage');
  nextRound(game);
  cast(game, naruto, 3, naruto);
  assert.deepEqual(names(game, naruto).slice(2), ['Massive Chakra Influx', 'Six-Tailed Kyuubi']);
  nextRound(game);
  cast(game, naruto, 3, naruto);
  assert.deepEqual(names(game, naruto).slice(2), ['Massive Chakra Influx', 'Six Tails Chakra Blast']);
  nextRound(game);
  const before = foes.map(unit => unit.hp);
  hp = naruto.hp;
  cast(game, naruto, 3, foes[1]);
  assert.deepEqual(foes.map((unit, i) => before[i] - unit.hp), [30, 45, 30], '30 and 15 affliction, plus 15 from three tail stages');
  assert.equal(hp - naruto.hp, 15);
});

test('the chakra mode path gives Evasion and ends in Kurama Tailed Beast Bomb', () => {
  const { game, kurama, naruto, sakura } = battle();
  cast(game, kurama, 1, sakura);
  nextRound(game);
  cast(game, sakura, 3, sakura);
  assert.deepEqual(names(game, sakura).slice(2), ['Kurama Chakra Share', 'Kurama Chakra Mode Level II']);
  assert.equal(Math.round(engine.evasionChance(game, sakura) * 100), 15);
  nextRound(game);
  cast(game, sakura, 2, naruto);
  assert.equal(engine.effect(game, naruto, 'kuramaShare'), 10);
  nextRound(game);
  cast(game, sakura, 3, sakura);
  nextRound(game);
  cast(game, sakura, 3, sakura);
  assert.deepEqual(names(game, sakura).slice(2), ['Kurama Chakra Share', 'Kurama Tailed Beast Bomb']);
  assert.equal(Math.round(engine.evasionChance(game, sakura) * 100), 45);
  nextRound(game);
  const kiba = game.teams[1][2];
  const before = kiba.hp;
  cast(game, sakura, 3, kiba);
  assert.equal(before - kiba.hp, 40);
});

test('every Kurama skill has effect tips and the Characters page folds the alternate sets', () => {
  const site = fs.readFileSync(path.join(root, 'scripts/shinobi-site.js'), 'utf8');
  assert.ok(site.includes("el('details', 'shinobi-skill-group')"));
  const router = fs.readFileSync(path.join(root, 'shinobi-router.cjs'), 'utf8');
  assert.ok(router.includes('...(skill.group ? { group: skill.group } : {})'));
  assert.ok(fs.readFileSync(path.join(root, '.shinobi-arena/effect-tips.js'), 'utf8').includes('"/chars/kurama": {'));
});
