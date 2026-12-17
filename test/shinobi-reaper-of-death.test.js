'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/the-reaper-of-death';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 3])));
  const [[reaper, naruto, sakura], [sasuke, kiba, enemySakura]] = game.teams;
  return { game, reaper, naruto, sakura, sasuke, kiba, enemySakura };
}
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const chakraTotal = (game, side) => Object.values(game.chakra[side]).reduce((sum, count) => sum + count, 0);

test('The Reaper of Death: roster entry, skills, pictures and Jinchuuriki mission', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/yondaime-hokage');
  const fighter = roster[index];
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Soul Snatch', 'None', ['genjutsu'], 'art/reaper-of-death/soul-snatch.jpg'],
    ['Spirit Grasp', '4', ['random'], 'art/reaper-of-death/spirit-grasp.jpg'],
    ['Reaper Sealing', '2', ['ninjutsu', 'genjutsu'], 'art/reaper-of-death/reaper-sealing.jpg'],
    ['Reaper’s Hand', '3', [], 'art/reaper-of-death/reapers-hand.jpg'],
    ['Passive: Ethereal Being', 'None', [], 'art/reaper-of-death/ethereal-being.jpg'],
  ]);
  assert.ok(engine.ready.has(id));
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/the-dead-demon-consuming-seal');
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.requirements, ['Rank: At least Jinchuuriki']);
  assert.equal(missions.rankOf(mission), 7);
  assert.equal(missions.owned(id), false);
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Specialist');
  const pictures = fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image]);
  assert.equal(art[mission.image.asset], 'art/reaper-of-death/mission.webp');
  assert.equal(art[fighter.images[0].asset], 'art/reaper-of-death/portrait.jpg');
  for (const image of pictures.filter(entry => entry.kind !== 'page-energy')) {
    assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
});

test('Soul Snatch: 20 damage through invulnerability, lowers max health, sets the health aside', () => {
  const { game, reaper, sasuke } = battle();
  sasuke.effects.invulnerable = { until: game.turn + 1, value: true };
  cast(game, reaper, 0, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.equal(sasuke.hpCap, 80);
  assert.equal(reaper.reaperHealth, 20);
  assert.equal(reaper.hp, 100, 'the Reaper does not heal');
  assert.equal(reaper.shields, 10, 'he gains 10 destructible defense');
  assert.match(reaper.effects.reaperStore.lines[0], /20 health/);
  assert.match(sasuke.effects.soulSnatched.lines[0], /80/);
  sasuke.hp = 100;
  assert.equal(sasuke.hp, 80, 'healing stops at the lowered maximum');
});

test('Spirit Grasp: invulnerable, takes 1/3 of damage to the ally, and Soul Snatch feeds the ally', () => {
  const { game, reaper, naruto, sasuke } = battle();
  naruto.hp = 50;
  cast(game, reaper, 1, naruto);
  assert.ok(engine.effect(game, reaper, 'invulnerable'));
  engine.end(game);
  // The enemy hits Naruto for 30 (Sasuke's Lion Combo): the Reaper takes 10 of it.
  const sasukeHit = [0, 1, 2, 3].find(index => engine.options(game, sasuke, index).includes(naruto));
  const before = naruto.hp;
  cast(game, sasuke, sasukeHit, naruto);
  const lost = before - naruto.hp;
  const taken = 100 - reaper.hp;
  assert.ok(taken > 0, 'the Reaper took a share');
  assert.equal(lost + taken, 30);
  assert.equal(taken, 10);
  engine.end(game);
  const chakra = chakraTotal(game, 1);
  const narutoBefore = naruto.hp;
  cast(game, reaper, 0, sasuke);
  assert.equal(naruto.hp, narutoBefore + 20, 'stolen health goes straight to Naruto');
  assert.equal(reaper.reaperHealth ?? 0, 0);
  assert.equal(chakraTotal(game, 1), chakra - 1, 'removed 1 chakra');
  assert.ok(['taijutsu', 'genjutsu'].includes(reaper.reaperChakra[0]));
});

test("Reaper's Hand: takes 15 from an ally, then Soul Snatch steals 25 and nin/blood chakra", () => {
  const { game, reaper, naruto, sasuke } = battle();
  assert.ok(!engine.options(game, reaper, 3).includes(reaper), 'not on himself');
  cast(game, reaper, 3, naruto);
  assert.equal(naruto.hp, 85);
  assert.equal(reaper.reaperHealth, 15);
  nextRound(game);
  cast(game, reaper, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  assert.equal(reaper.reaperHealth, 40);
  assert.ok(['ninjutsu', 'bloodline'].includes(reaper.reaperChakra[0]));
  assert.equal(engine.cooldownRemaining(game, reaper, 3), 3, 'used a turn ago, 3 turn cooldown');
});

test('Reaper Sealing: gives everything to an ally, or turns it on an enemy', () => {
  const { game, reaper, naruto, sasuke, kiba } = battle();
  reaper.reaperHealth = 30;
  reaper.reaperChakra = ['ninjutsu', 'taijutsu'];
  naruto.hp = 50;
  const ownChakra = chakraTotal(game, 0);
  cast(game, reaper, 2, naruto);
  assert.equal(naruto.hp, 80);
  assert.equal(chakraTotal(game, 0), ownChakra + 2);
  assert.equal(reaper.reaperHealth, 0);
  assert.equal(reaper.effects.reaperStore, undefined);
  nextRound(game);
  nextRound(game);
  nextRound(game);
  reaper.reaperHealth = 30;
  reaper.reaperChakra = ['ninjutsu', 'taijutsu'];
  const enemyChakra = chakraTotal(game, 1);
  cast(game, reaper, 2, kiba);
  assert.equal(kiba.hp, 70, 'affliction damage');
  assert.equal(chakraTotal(game, 1), enemyChakra - 2);
  assert.ok(sasuke.hp === 100);
});

test('Ethereal Being: affliction counts as normal damage, so invulnerability blocks it', () => {
  const afflicter = globalThis.shinobiRoster.roster[4].id;
  const { game, reaper, naruto, sasuke: enemy } = battle([afflicter, '/chars/uchiha-sasuke', '/chars/inuzuka-kiba']);
  cast(game, reaper, 1, naruto);
  engine.end(game);
  assert.equal(engine.options(game, enemy, 0).includes(reaper), false, "an invulnerable Reaper can't be targeted");
  // Matches recorded before that rule still let the skill be used on him: the affliction hit is blocked.
  game.legacyTargeting = true;
  assert.ok(engine.options(game, enemy, 0).includes(reaper));
  cast(game, enemy, 0, reaper);
  assert.equal(reaper.hp, 100, 'the affliction hit is blocked');
});

test('Ethereal Being: no damage reduction, destructible defense, damage boosts, ally healing or instant kills', () => {
  const { game, reaper, sakura, sasuke, kiba } = battle();
  reaper.effects.hardGuard = { until: Infinity, value: 15 };
  reaper.barriers = [{ points: 20, until: Infinity }];
  reaper.shields = 20;
  assert.equal(reaper.shields, 0, 'he gains no destructible defense');
  engine.end(game);
  sasuke.effects.sharingan = { until: Infinity, value: kiba };
  sasuke.effects.power = { until: Infinity, value: 10 };
  reaper.effects.skeletalWound = { until: Infinity, value: true };
  cast(game, sasuke, 1, reaper);
  assert.equal(reaper.hp, 60, "Chidori's 40 piercing: not reduced, not increased");
  engine.end(game);
  cast(game, sakura, 1, reaper);
  assert.equal(reaper.hp, 60, "Sakura's heal does nothing on him");
  reaper.reaperHealth = 20;
  cast(game, reaper, 2, reaper);
  assert.equal(reaper.hp, 80, 'Reaper Sealing heals himself');
  engine.end(game);
  reaper.hp = 40;
  sasuke.payback = reaper;
  cast(game, sasuke, 0, reaper);
  assert.equal(reaper.hp, 10, 'the execute at 15 health does not kill him');
});

test("Soul Snatch's 10 defense lasts one turn and doesn't stack; Reaper's Hand gives 25% reduction", () => {
  const { game, reaper, naruto, sasuke } = battle();
  cast(game, reaper, 0, sasuke);
  assert.equal(reaper.shields, 10);
  engine.end(game);
  assert.equal(reaper.shields, 10, 'still there on the enemy turn');
  engine.end(game);
  assert.equal(reaper.shields, 0, 'gone at the start of his next turn');
  cast(game, reaper, 0, sasuke);
  nextRound(game);
  cast(game, reaper, 0, sasuke);
  assert.equal(reaper.shields, 10, 'never more than 10');
  nextRound(game);
  cast(game, reaper, 3, naruto);
  assert.ok(engine.effect(game, reaper, 'reaperGuard'));
  engine.end(game);
  reaper.shields = 0;
  sasuke.effects.sharingan = { until: Infinity, value: naruto };
  cast(game, sasuke, 1, reaper);
  assert.equal(reaper.hp, 70, "Chidori's 40 piercing is cut by 25%");
});

test('The Reaper of Death: Soul Snatch, Reaper Sealing and Reaper\'s Hand are affliction skills', () => {
  const entry = globalThis.shinobiRoster.roster.find(candidate => candidate.id === '/chars/the-reaper-of-death');
  const classesOf = name => entry.skills.find(skill => skill.name === name).classes;
  assert.equal(classesOf('Soul Snatch'), 'Affliction, Ranged, Instant.');
  assert.equal(classesOf('Spirit Grasp'), 'Chakra, Instant.');
  assert.equal(classesOf('Reaper Sealing'), 'Affliction, Ranged, Instant.');
  assert.equal(classesOf('Reaper’s Hand'), 'Affliction, Instant.');
});
