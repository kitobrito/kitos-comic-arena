'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
require(path.join(directory, 'effect-tips.js'));
const engine = globalThis.ShinobiCombat;
const protocol = globalThis.ShinobiMatchProtocol;
const id = '/chars/isobu';

function battle(enemies = ['/chars/hyuuga-hinata', '/chars/inuzuka-kiba', '/chars/aburame-shino']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  refill(game);
  const [[isobu, naruto, sakura], [hinata, kiba, shino]] = game.teams;
  return { game, isobu, naruto, sakura, hinata, kiba, shino };
}
const refill = game => {
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 9])));
};
const cast = (game, unit, index, target, options = {}) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true, ...options }), true, `cast ${index}`);
const pass = game => { engine.end(game); refill(game); };
const nextRound = game => { pass(game); pass(game); };

test('Isobu: roster entry next to Matatabi, skills, pictures, role and Jinchuuriki mission', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/matatabi');
  const fighter = roster[index];
  assert.equal(fighter.name, 'Isobu');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Spinning Razor Shell', '2', 'Physical, Melee, Action.', ['taijutsu', 'random'], 'art/isobu/spinning-razor-shell.jpg'],
    ['Great Water Mass Bullet', '2', 'Affliction, Ranged, Instant.', ['ninjutsu', 'random'],
      'art/isobu/great-water-mass-bullet.jpg'],
    ['Isobu Tailed Beast Bomb', '3', 'Chakra, Ranged, Instant.', ['bloodline', 'ninjutsu'], 'art/isobu/tailed-beast-bomb.jpg'],
    ['Three Tailed Defense', '2', 'Physical, Instant.', ['random'], 'art/isobu/three-tailed-defense.jpg'],
  ]);
  for (const skill of fighter.skills) {
    assert.ok(skill.description.split(/\s+/).length <= 45, skill.name);
  }
  assert.ok(engine.ready.has(id));
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Tank');
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/the-three-tailed-turtle');
  assert.equal(mission.name, 'The Three-Tailed Turtle');
  assert.equal(missions.missions.filter(entry => entry.name === mission.name).length, 1);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.requirements, ['Rank: At least Jinchuuriki']);
  assert.equal(missions.rankOf(mission), 7);
  assert.deepEqual(mission.displayObjectives, ['Win 6 battles in a row with Karatachi Yagura.']);
  assert.ok(roster.some(entry => entry.name === 'Karatachi Yagura'));
  assert.ok(missions.newCharacters.has(id));
  assert.equal(missions.owned(id), false);
  assert.equal(art[mission.image.asset], 'art/isobu/mission.webp');
  const pictures = fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image]);
  for (const image of pictures.filter(entry => entry.kind !== 'page-energy')) {
    assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
  for (const skill of fighter.skills) assert.ok(globalThis.shinobiEffectTips[id][skill.name], skill.name);
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  assert.ok(html.indexOf('isobu-content.js') > html.indexOf('matatabi-content.js'));
});

test('Spinning Razor Shell: 20 damage reduction and 20 damage for 2 turns, 20 back to whoever attacks Isobu', () => {
  const { game, isobu, kiba } = battle();
  cast(game, isobu, 0, kiba);
  assert.equal(kiba.hp, 80);
  pass(game);
  cast(game, kiba, 0, isobu);
  assert.equal(isobu.hp, 100 - (30 - 20), 'Garouga loses 20');
  assert.equal(kiba.hp, 60, 'Kiba is dealt 20 for using a new harmful skill on Isobu');
  pass(game);
  assert.equal(kiba.hp, 40, 'second turn of damage');
  pass(game);
  pass(game);
  pass(game);
  assert.equal(kiba.hp, 40, 'it lasts 2 turns');
  cast(game, kiba, 0, isobu);
  assert.equal(isobu.hp, 90 - 30, 'the damage reduction is gone');
  assert.equal(kiba.hp, 40);
});

test('The two skills help each other when used on back-to-back turns', () => {
  const { game, isobu, kiba, shino } = battle();
  assert.deepEqual(engine.skillCosts(game, isobu, 1), ['ninjutsu', 'random']);
  cast(game, isobu, 0, kiba);
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, isobu, 1), ['ninjutsu'], 'Bullet costs 1 less random chakra');
  cast(game, isobu, 1, shino, { secondTarget: kiba });
  nextRound(game);
  assert.deepEqual(engine.skillCosts(game, isobu, 1), ['ninjutsu', 'random'], 'only on the following turn');
  // Bullet, then Razor Shell on the following turn.
  const { game: other, isobu: isobu2, kiba: kiba2, shino: shino2 } = battle();
  cast(other, isobu2, 1, shino2, { secondTarget: kiba2 });
  nextRound(other);
  const before = kiba2.hp;
  cast(other, isobu2, 0, kiba2);
  nextRound(other);
  nextRound(other);
  nextRound(other);
  assert.equal(before - kiba2.hp, 60, 'after Bullet, Razor Shell hits for 3 turns');
});

test('Great Water Mass Bullet: the player picks the first and then a different second enemy', () => {
  const { game, isobu, hinata, kiba, shino } = battle();
  assert.deepEqual(engine.secondTargets(game, isobu, 1, kiba), [hinata, shino]);
  assert.deepEqual(engine.secondTargets(game, isobu, 0, kiba), [], 'other skills have no second pick');
  cast(game, isobu, 1, kiba, { secondTarget: shino });
  assert.deepEqual([hinata.hp, kiba.hp, shino.hp], [100, 80, 80]);
  pass(game);
  assert.deepEqual(engine.options(game, kiba, 0), [], 'the first enemy has their harmful skills stunned');
  assert.ok(engine.options(game, kiba, 3).length, 'and can still use helpful skills');
  assert.deepEqual(engine.options(game, shino, 3), [], 'the second enemy has their helpful skills stunned');
  assert.ok(engine.options(game, shino, 0).length, 'and can still use harmful skills');
  pass(game);
  pass(game);
  assert.ok(engine.options(game, kiba, 0).length, 'the stuns last 1 turn');
  assert.ok(engine.options(game, shino, 3).length);
});

test('Great Water Mass Bullet without a second pick hits a random other enemy, or only one if one is left', () => {
  const { game, isobu, hinata, kiba, shino } = battle();
  cast(game, isobu, 1, kiba, { secondTarget: kiba });
  assert.equal(kiba.hp, 80, 'the same enemy cannot be picked twice');
  assert.equal([hinata, shino].filter(enemy => enemy.hp === 80).length, 1, 'one other enemy is hit');
  const alone = battle();
  alone.hinata.hp = 0;
  alone.shino.hp = 0;
  assert.deepEqual(engine.secondTargets(alone.game, alone.isobu, 1, alone.kiba), []);
  cast(alone.game, alone.isobu, 1, alone.kiba);
  assert.equal(alone.kiba.hp, 80);
});

test('Turns carry the second pick, and a pick equal to the first is refused', () => {
  const { game, isobu, hinata, kiba, shino } = battle();
  const move = second => ({ slot: 0, skill: 1, target: { side: 1, slot: 1 }, secondTarget: second });
  assert.ok(protocol.plan(game, [move({ side: 1, slot: 2 })], []));
  assert.equal(protocol.plan(game, [move({ side: 1, slot: 1 })], []), null);
  assert.equal(protocol.plan(game, [move({ side: 0, slot: 1 })], []), null, 'an ally cannot be the second pick');
  assert.equal(protocol.plan(game, [{ ...move({ side: 1, slot: 2 }), skill: 0 }], []), null, 'only for two-enemy skills');
  assert.ok(protocol.apply(game, { type: 'turn', moves: [move({ side: 1, slot: 2 })], exchanges: [], random: { taijutsu: 1 } }));
  assert.deepEqual([hinata.hp, kiba.hp, shino.hp], [100, 80, 80]);
});

test('Isobu Tailed Beast Bomb: the marked enemy takes what is left of the 20 defense when 2 turns end', () => {
  const { game, isobu, hinata, kiba } = battle();
  cast(game, isobu, 2, kiba);
  assert.equal(isobu.barriers.find(layer => layer.shown).points, 20);
  pass(game);
  cast(game, hinata, 0, isobu);
  assert.equal(isobu.hp, 100, 'the defense takes the hit');
  pass(game);
  assert.equal(kiba.hp, 100);
  pass(game);
  assert.equal(kiba.hp, 100);
  pass(game);
  assert.equal(kiba.hp, 100 - (20 - 15), 'the 5 defense left is dealt to Kiba');
  const untouched = battle();
  cast(untouched.game, untouched.isobu, 2, untouched.kiba);
  nextRound(untouched.game);
  nextRound(untouched.game);
  assert.equal(untouched.kiba.hp, 80);
});

test('Three Tailed Defense: 25 defense for 1 turn, heals what is left, taunts every enemy; cooldown 2', () => {
  const { game, isobu, naruto, hinata, kiba } = battle();
  isobu.hp = 50;
  cast(game, isobu, 3, isobu);
  pass(game);
  assert.deepEqual(engine.options(game, kiba, 0), [isobu], 'enemies may only target Isobu');
  assert.deepEqual(engine.options(game, hinata, 0), [isobu]);
  cast(game, hinata, 0, isobu);
  assert.equal(isobu.hp, 50);
  pass(game);
  assert.equal(isobu.hp, 60, 'heals for the 10 defense left');
  assert.equal(naruto.hp, 100);
  assert.ok(engine.cooldownRemaining(game, isobu, 3) > 0);
  pass(game);
  assert.ok(engine.options(game, kiba, 0).length > 1, 'the taunt lasts 1 turn');
  pass(game);
  assert.ok(engine.cooldownRemaining(game, isobu, 3) > 0);
  nextRound(game);
  assert.ok(engine.options(game, isobu, 3).length, 'usable again after a cooldown of 2');
});
