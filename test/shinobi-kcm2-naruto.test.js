'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/kurama-chakra-mode-ii-naruto';
const root = path.join(__dirname, '..');

// Allies: Naruto (Kurama Chakra Mode II), Sakura and Kiba. Enemies: Sasuke (Lion Combo), Shikamaru and Kiba.
function battle() {
  const game = engine.create([[id, '/chars/haruno-sakura', '/chars/uzumaki-naruto'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[naruto, sakura, genin], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, naruto, sakura, genin, sasuke, shikamaru, kiba };
}
const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }), `${unit.fighter.name} ${skill}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const names = (game, unit) => Array.from({ length: engine.slotCount(game, unit) }, (_, index) => engine.skillFor(game, unit, index).name);
const total = chakra => Object.values(chakra).reduce((sum, count) => sum + count, 0);

test('Naruto (Kurama Chakra Mode II) follows the other Narutos and unlocks by his Jinchuuriki mission', () => {
  const { roster } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/shinobi-alliance-naruto-(s)');
  const fighter = roster[index];
  assert.equal(fighter.name, 'Naruto Uzumaki (Kurama Chakra Mode II)');
  assert.equal(fighter.unlock, 'Mission: Naruto and Kurama');
  assert.deepEqual(fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes]), [
    ['Kurama Chakra Share', '1', 'Chakra, Instant.'],
    ['Repeated Rasenshuriken', 'None', 'Chakra, Ongoing.'],
    ['Tailed Beast Avatar Protection', '5', 'Chakra, Instant.'],
    ['Kurama Chakra Mode', '3', 'Chakra, Instant.'],
    ['Kurama Tailed Beast Bomb', '5', 'Affliction, Instant.'],
  ]);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/naruto-and-kurama');
  assert.equal(rankOf(mission), 7);
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6,
    fighters: ['/chars/shinobi-alliance-naruto-(s)', '/chars/sennin-naruto-(s)', '/chars/kurama'] }]);
  assert.equal(owned(id), false);
  assert.equal(engine.ready.has(id), true);
  for (const asset of [mission.image.asset, ...fighter.images.map(image => image.asset),
    ...fighter.skills.flatMap(skill => skill.images.filter(image => image.kind === 'skill').map(image => image.asset))]) {
    assert.ok(fs.existsSync(path.join(root, '.shinobi-arena', roster.length && globalThis.shinobiRoster.art[asset])), asset);
  }
  assert.deepEqual(fighter.images.map(image => image.kind), ['pageborda', 'kurama-avatar']);
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Support');
});

test('Kurama Chakra Share: 30% unpierceable reduction, 15 healing every turn, ends after one harmful enemy skill', () => {
  const { game, naruto, sakura, sasuke } = battle();
  assert.equal(engine.options(game, naruto, 0).includes(naruto), false, 'not on Naruto himself');
  sakura.hp = 50;
  cast(game, naruto, 0, sakura);
  assert.equal(sakura.hp, 65);
  assert.ok(engine.effect(game, sakura, 'kcm2Share'));
  engine.end(game);
  const before = sakura.hp;
  const chakra = total(game.chakra[0]);
  cast(game, sasuke, 0, sakura);
  const taken = before - sakura.hp;
  assert.ok(taken > 0 && taken < 30, `Lion Combo is reduced by 30% (took ${taken})`);
  assert.equal(engine.effect(game, sakura, 'kcm2Share'), undefined, 'the share ends');
  assert.equal(total(game.chakra[0]), chakra + 1, '1 random chakra');
  engine.end(game);
  assert.equal(sakura.hp, before - taken, 'no more healing once it ended');
});

test('Kurama Chakra Share keeps healing every turn and cannot be stacked', () => {
  const { game, naruto, sakura } = battle();
  sakura.hp = 40;
  cast(game, naruto, 0, sakura);
  assert.equal(engine.options(game, naruto, 0).includes(sakura), false);
  nextRound(game);
  assert.equal(sakura.hp, 70);
  nextRound(game);
  assert.equal(sakura.hp, 85);
});

test('Repeated Rasenshuriken hits for 20 then 15 piercing, each cutting the enemy\'s damage by 25% for 1 turn', () => {
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === id);
  const rasen = fighter.skills.find(skill => skill.name === 'Repeated Rasenshuriken');
  assert.deepEqual(rasen.images.filter(image => image.kind === 'page-energy').map(image => image.alt), ['genjutsu', 'random']);
  assert.match(rasen.description, /20 piercing damage.*25% for 1 turn.*15 piercing damage.*another 25% for 1 turn/);

  const { game: plain, sakura: target, sasuke: attacker } = battle();
  engine.end(plain);
  cast(plain, attacker, 0, target);
  const full = 100 - target.hp;

  const { game, naruto, sakura, sasuke } = battle();
  const before = sasuke.hp;
  cast(game, naruto, 1, sasuke);
  assert.equal(sasuke.hp, before - 35, '20 + 15 piercing');
  assert.equal(engine.skillFor(game, naruto, 1).cooldown, 'None');
  assert.equal(sasuke.kcm2Cuts.length, 2);
  assert.deepEqual(sasuke.kcm2Cuts.map(cut => cut.amount), [.25, .25]);
  engine.end(game);
  // Both cuts: 50% less damage on the enemy's next turn.
  cast(game, sasuke, 0, sakura);
  assert.equal(100 - sakura.hp, Math.round(full * .5));
  sakura.hp = 100;
  engine.end(game);
  engine.end(game);
  // 1 turn only: gone by their following turn.
  sasuke.cooldown = [];
  cast(game, sasuke, 0, sakura);
  assert.equal(100 - sakura.hp, full);
  assert.equal(engine.effect(game, sasuke, 'kcm2Rasenshuriken'), undefined);

  // Naruto dies: the cut is gone (it is an Action skill).
  const again = battle();
  cast(again.game, again.naruto, 1, again.sasuke);
  engine.end(again.game);
  again.naruto.hp = 0;
  cast(again.game, again.sasuke, 0, again.sakura);
  assert.equal(100 - again.sakura.hp, full);

  // The first hit kills: no second hit and no cut on a dead enemy.
  const low = battle();
  low.sasuke.hp = 20;
  cast(low.game, low.naruto, 1, low.sasuke);
  assert.equal(low.sasuke.hp, 0);
  assert.equal(low.sasuke.kcm2Cuts, undefined);
});

test('Tailed Beast Avatar Protection shares Kurama chakra, guards the team, swaps to the Bomb and shows the avatar face', () => {
  const { game, naruto, sakura, genin, sasuke, shikamaru, kiba } = battle();
  cast(game, naruto, 2, naruto);
  assert.ok(engine.effect(game, sakura, 'kcm2Share'));
  assert.ok(engine.effect(game, genin, 'kcm2Share'));
  assert.equal(engine.effect(game, naruto, 'kcm2Share'), undefined);
  for (const unit of [naruto, sakura, genin]) assert.ok(engine.effect(game, unit, 'invulnerable'), unit.fighter.name);
  assert.equal(naruto.portraitKind, 'kurama-avatar');
  assert.deepEqual(names(game, naruto),
    ['Kurama Chakra Share', 'Repeated Rasenshuriken', 'Kurama Tailed Beast Bomb', 'Kurama Chakra Mode']);
  nextRound(game);
  // The Bomb is ready at once (it has its own cooldown) and consumes the whole chakra pool.
  assert.ok(engine.options(game, naruto, 2).length);
  game.chakra[0] = { taijutsu: 1, bloodline: 1, ninjutsu: 1, genjutsu: 0 };
  cast(game, naruto, 2, sasuke);
  assert.equal(total(game.chakra[0]), 0);
  assert.equal(sasuke.hp, 70);
  assert.equal(shikamaru.hp, 85);
  assert.equal(kiba.hp, 85);
  assert.equal(naruto.portraitKind, undefined);
  assert.equal(engine.skillFor(game, naruto, 2).name, 'Tailed Beast Avatar Protection');
  assert.equal(engine.options(game, naruto, 2).length, 0, 'Avatar is still on cooldown');
  const match = fs.readFileSync(path.join(root, '.shinobi-arena/match.js'), 'utf8');
  assert.ok(match.includes('if (unit.portraitKind) return unit.portraitKind;'));
});

test('Kurama Chakra Mode splits damage into thirds; using it again removes the rest, heals 20 and adds damage', () => {
  const { game, naruto, sasuke } = battle();
  cast(game, naruto, 3, naruto);
  assert.ok(engine.effect(game, naruto, 'kcm2Mode'));
  engine.end(game);
  cast(game, sasuke, 0, naruto);
  const first = 100 - naruto.hp;
  assert.ok(first > 0);
  nextRound(game);
  const second = 100 - naruto.hp - first;
  assert.ok(second > 0, 'a third lands on the next turn');
  assert.ok(first >= second);
  nextRound(game);
  const { game: plain, naruto: target, sasuke: attacker } = battle();
  engine.end(plain);
  cast(plain, attacker, 0, target);
  assert.equal(100 - naruto.hp, 100 - target.hp, 'all of it lands in the end');

  // Again: hit, then use Kurama Chakra Mode before the rest lands.
  const fresh = battle();
  cast(fresh.game, fresh.naruto, 3, fresh.naruto);
  engine.end(fresh.game);
  cast(fresh.game, fresh.sasuke, 0, fresh.naruto);
  engine.end(fresh.game);
  const hpBefore = fresh.naruto.hp;
  fresh.game.turn += 6; // past the cooldown
  fresh.naruto.cooldown = [];
  fresh.game.ticks.forEach(entry => { entry.turn += 6; });
  cast(fresh.game, fresh.naruto, 3, fresh.naruto);
  assert.equal(fresh.naruto.hp, Math.min(100, hpBefore + 20));
  assert.equal(engine.effect(fresh.game, fresh.naruto, 'kcm2Power'), 5);
  const hp = fresh.naruto.hp;
  nextRound(fresh.game);
  cast(fresh.game, fresh.naruto, 1, fresh.kiba);
  assert.equal(fresh.kiba.hp, 55, 'each Repeated Rasenshuriken hit deals 5 more');
  nextRound(fresh.game);
  nextRound(fresh.game);
  assert.equal(fresh.naruto.hp, hp, 'the removed damage never lands');
});

test('Silenced, Naruto’s skills keep only their damage', () => {
  const { game, naruto, sakura, sasuke } = battle();
  game.context = null;
  naruto.effects.daruiSoulNullification = { until: Infinity, value: true };
  cast(game, naruto, 1, sasuke);
  assert.equal(sasuke.hp, 65);
  assert.equal(engine.effect(game, sasuke, 'kcm2Rasenshuriken'), undefined);
  nextRound(game);
  cast(game, naruto, 2, naruto);
  assert.equal(engine.effect(game, sakura, 'kcm2Share'), undefined);
  assert.equal(naruto.portraitKind, undefined);
});
