'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
require(path.join(directory, 'effect-tips.js'));
const engine = globalThis.ShinobiCombat;
const id = '/chars/shukaku';

// Shukaku with his alternates already out (The Shukaku Unleashed is tested in shinobi-shukaku-forms.test.js).
function battle(enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/aburame-shino']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  refill(game);
  const [[shukaku, naruto, sakura], [sasuke, kiba, shino]] = game.teams;
  Object.assign(shukaku, { shukakuUnleashed: true, beastUnleashed: true, shukakuUnleashedTurn: game.turn });
  return { game, shukaku, naruto, sakura, sasuke, kiba, shino };
}
const refill = game => {
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 9])));
};
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
// To the other side's turn, and to the same side's next turn.
const pass = game => { engine.end(game); refill(game); };
const nextRound = game => { pass(game); pass(game); };
const name = (game, unit, index) => engine.skillName(unit, index, game);

test('Shukaku: roster entry, skills, pictures, role and Jinchuuriki mission', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  const fighter = roster[index];
  assert.equal(fighter.name, 'Shukaku');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['The Shukaku Sealed', 'None', 'Chakra, Instant.', ['random'], 'art/shukaku/the-shukaku-sealed.jpg'],
    ['The Shukaku Unleashed', 'None', 'Chakra, Instant.', ['random'], 'art/shukaku/the-shukaku-unleashed.jpg'],
    ['Sand Buckshot', 'None', 'Physical, Ranged, Instant.', ['bloodline'], 'art/shukaku/sand-buckshot.jpg'],
    ['Drilling Air Bullet', '1', 'Physical, Ranged, Instant.', ['genjutsu', 'random'], 'art/shukaku/drilling-air-bullet.jpg'],
    ['Shukaku Tailed Beast Bomb', '2', 'Chakra, Ranged, Instant.', ['bloodline', 'ninjutsu'],
      'art/shukaku/tailed-beast-bomb.jpg'],
    ['Shukaku Tail Defense', '4', 'Physical, Instant, Melee.', ['random', 'random'], 'art/shukaku/tail-defense.jpg'],
    ['Grand Sand Mausoleum Seal', '5', 'Physical, Instant, Ranged.', ['bloodline', 'genjutsu', 'random'],
      'art/shukaku/grand-sand-mausoleum-seal.jpg'],
  ]);
  assert.deepEqual(fighter.skills.map(skill => skill.group ?? null),
    [null, null, ...Array(5).fill('The Shukaku Unleashed')]);
  assert.match(fighter.skills[5].description, /lowers it by 5, and at 0 this ends\./);
  assert.ok(engine.ready.has(id));
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Disruptor');
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/the-one-tailed-beast');
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.requirements, ['Rank: At least Jinchuuriki']);
  assert.equal(missions.rankOf(mission), 7);
  assert.deepEqual(mission.displayObjectives, ['Win 6 battles in a row with Gaara (Shukaku) or Gaara (of the Desert).']);
  assert.ok(missions.newCharacters.has(id));
  assert.equal(missions.owned(id), false);
  assert.equal(art[mission.image.asset], 'art/shukaku/mission.webp');
  const pictures = fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image]);
  for (const image of pictures.filter(entry => entry.kind !== 'page-energy')) {
    assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
  assert.ok(globalThis.shinobiEffectTips[id]['Shukaku Tail Defense']);
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  assert.ok(html.indexOf('shukaku-content.js') > html.indexOf('roster-data.js'));
});

test('Sand Buckshot delays the target\'s next harmful skill by 1 turn and hits the others for 5', () => {
  const { game, shukaku, naruto, sasuke, kiba, shino } = battle();
  cast(game, shukaku, 0, sasuke);
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], [85, 95, 95]);
  pass(game);
  cast(game, sasuke, 0, naruto);
  assert.equal(naruto.hp, 100, 'Lion Combo is delayed');
  pass(game);
  assert.equal(naruto.hp, 100);
  pass(game);
  assert.equal(naruto.hp, 70, 'it lands 1 turn later');
});

test('Drilling Air Bullet deals 35 piercing and cancels the target\'s delayed skills', () => {
  const { game, shukaku, naruto, sasuke } = battle();
  cast(game, shukaku, 0, sasuke);
  pass(game);
  cast(game, sasuke, 0, naruto);
  pass(game);
  cast(game, shukaku, 1, sasuke);
  assert.equal(sasuke.hp, 85 - 35);
  pass(game);
  pass(game);
  assert.equal(naruto.hp, 100, 'the delayed Lion Combo never lands');
});

test('Shukaku Tailed Beast Bomb hits all enemies, delays them 2 turns and swaps to Grand Sand Mausoleum Seal for 2 turns', () => {
  const { game, shukaku, naruto, sasuke, kiba, shino } = battle();
  cast(game, shukaku, 2, 'all enemies');
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], [80, 80, 80]);
  assert.equal(name(game, shukaku, 2), 'Shukaku Tailed Beast Bomb', 'no swap the same turn');
  pass(game);
  cast(game, kiba, 0, naruto);
  assert.equal(naruto.hp, 100, 'Garouga is delayed');
  pass(game);
  assert.equal(name(game, shukaku, 2), 'Grand Sand Mausoleum Seal');
  assert.equal(engine.cooldownRemaining(game, shukaku, 2), 0, 'the bomb\'s cooldown does not block the seal');
  pass(game);
  assert.equal(naruto.hp, 100, 'still delayed after 1 turn');
  pass(game);
  assert.equal(name(game, shukaku, 2), 'Grand Sand Mausoleum Seal', 'second turn of the swap');
  pass(game);
  assert.equal(naruto.hp, 70, 'Garouga lands 2 turns later');
  pass(game);
  assert.equal(name(game, shukaku, 2), 'Shukaku Tailed Beast Bomb', 'back after 2 turns');
});

test('Grand Sand Mausoleum Seal banishes an enemy for 2 turns and has its own cooldown', () => {
  const { game, shukaku, sasuke, kiba } = battle();
  cast(game, shukaku, 2, 'all enemies');
  nextRound(game);
  cast(game, shukaku, 2, kiba);
  assert.ok(game.log.at(-1).includes('sand tomb') || game.log.some(line => line.includes('sand tomb')));
  pass(game);
  assert.deepEqual(engine.options(game, kiba, 0), [], 'a banished enemy can\'t act');
  assert.ok(!engine.options(game, shukaku, 1).includes(kiba), 'and can\'t be targeted');
  pass(game);
  assert.ok(!engine.options(game, shukaku, 1).includes(kiba));
  nextRound(game);
  assert.ok(engine.options(game, shukaku, 1).includes(kiba), 'back after 2 turns');
  // The bomb came back with its own cooldown over; the seal is still cooling down (5 turns).
  cast(game, shukaku, 2, 'all enemies');
  nextRound(game);
  assert.equal(name(game, shukaku, 2), 'Grand Sand Mausoleum Seal');
  assert.ok(engine.cooldownRemaining(game, shukaku, 2) > 0);
});

test('Win rule: two dead and one banished wins, and so does one banished while the other two die', () => {
  {
    const { game, shukaku, sasuke, kiba, shino } = battle();
    sasuke.hp = 0;
    kiba.hp = 0;
    cast(game, shukaku, 2, 'all enemies');
    assert.equal(game.winner, null);
    nextRound(game);
    cast(game, shukaku, 2, shino);
    assert.equal(game.winner, 0, 'two dead and the last one banished');
  }
  {
    const { game, shukaku, sasuke, kiba, shino } = battle();
    cast(game, shukaku, 2, 'all enemies');
    nextRound(game);
    cast(game, shukaku, 2, shino);
    assert.equal(game.winner, null, 'two enemies still alive');
    sasuke.hp = 5;
    kiba.hp = 5;
    pass(game);
    pass(game);
    cast(game, shukaku, 0, sasuke);
    assert.equal(sasuke.hp, 0);
    assert.equal(kiba.hp, 0);
    assert.equal(game.winner, 0, 'the other two died before the banish ended');
  }
  {
    // Without the banish, one enemy left alive keeps the battle going.
    const { game, shukaku, sasuke, kiba } = battle();
    sasuke.hp = 0;
    kiba.hp = 5;
    cast(game, shukaku, 0, kiba);
    assert.equal(game.winner, null);
  }
});

test('Shukaku Tail Defense: 35 reduction, -5 per new non-affliction harmful skill, hits back every 3 turns', () => {
  const { game, shukaku, sasuke, kiba, shino } = battle();
  cast(game, shukaku, 3, shukaku);
  const tail = () => engine.statuses(game, shukaku).find(status => status.name === 'Shukaku Tail Defense');
  assert.match(tail().lines[0], /^35 points of damage reduction/);
  pass(game);
  cast(game, sasuke, 0, shukaku);
  assert.equal(shukaku.hp, 100, '30 damage, all reduced');
  assert.equal(shukaku.shukakuTail.points, 30);
  cast(game, shino, 0, shukaku);
  assert.equal(shukaku.shukakuTail.points, 30, 'affliction skills don\'t lower it');
  assert.match(tail().lines[0], /^30 points/);
  pass(game);
  // Shukaku's 2nd and 3rd turns: no strike yet.
  const untouched = [sasuke.hp, kiba.hp, shino.hp];
  nextRound(game);
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], untouched);
  // At the end of his 3rd turn (start of the 4th), a random enemy takes 30, the reduction left.
  nextRound(game);
  const lost = [sasuke, kiba, shino].map((unit, index) => untouched[index] - unit.hp);
  assert.deepEqual(lost.filter(Boolean), [30], `one enemy took 30 (${lost})`);
  // And again 3 turns later.
  nextRound(game);
  nextRound(game);
  const before = [sasuke.hp, kiba.hp, shino.hp];
  nextRound(game);
  assert.equal(before.reduce((a, b) => a + b) - [sasuke, kiba, shino].reduce((sum, unit) => sum + unit.hp, 0), 30);
});

test('Shukaku Tail Defense refreshes to 35 without stacking, and is cancelled when it reaches 0', () => {
  const { game, shukaku, sasuke, kiba } = battle();
  cast(game, shukaku, 3, shukaku);
  shukaku.shukakuTail.points = 10;
  shukaku.cooldown = shukaku.cooldown.map(() => 0);
  shukaku.acted = -1;
  cast(game, shukaku, 3, shukaku);
  assert.equal(shukaku.shukakuTail.points, 35, 'refreshed, not 45');
  assert.equal(game.recurring.filter(entry => entry.source === shukaku).length, 1, 'one counter only');
  shukaku.shukakuTail.points = 5;
  pass(game);
  cast(game, sasuke, 0, shukaku);
  assert.equal(shukaku.hp, 75, '30 damage minus the last 5');
  assert.equal(shukaku.shukakuTail, undefined, 'ended at 0');
  assert.equal(engine.statuses(game, shukaku).find(status => status.name === 'Shukaku Tail Defense'), undefined);
  cast(game, kiba, 0, shukaku);
  assert.equal(shukaku.hp, 45, 'no reduction any more');
});
