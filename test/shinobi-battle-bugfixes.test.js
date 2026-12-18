'use strict';

// Battle bugs found in the December 16 gameplay audit: half points of defense, copied or mirrored skills that
// counted on their owner's charge-up, Ino (Shinobi War)'s copy used twice, and a late Deidara (S) C2.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;

function battle(allies, enemies) {
  const game = engine.create([allies, enemies].map(team => team.map(slug => '/chars/' + slug)), () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
  return game;
}
const cast = (game, unit, skill, target) =>
  assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }), `${unit.fighter.name} ${skill}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const whole = (unit, label) => {
  assert.ok(Number.isInteger(unit.hp), `${label} health ${unit.hp}`);
  assert.ok(Number.isInteger(unit.shields), `${label} destructible defense ${unit.shields}`);
  for (const barrier of unit.barriers ?? []) assert.ok(Number.isInteger(barrier.points), `${label} barrier ${barrier.points}`);
};
const lasting = game => (unit, key) => Number.isFinite(unit.effects[key]?.until) && unit.effects[key].until >= game.turn;

test('damage cut to a half point is rounded before destructible defense soaks it up', () => {
  const game = battle(['uchiha-sasuke', 'nara-shikamaru', 'inuzuka-kiba'], ['uzumaki-naruto', 'haruno-sakura', 'aburame-shino']);
  const [[sasuke], [naruto]] = game.teams;
  naruto.shields = 30;
  naruto.effects.whirlwindGuard = { until: Infinity, value: true };
  cast(game, sasuke, 0, naruto);
  nextRound(game);
  whole(naruto, 'Naruto');
  assert.ok(naruto.shields < 30, 'the hit landed on his destructible defense');
});

test("Isobu's Three Tailed Defense heals back whole health", () => {
  const game = battle(['uchiha-sasuke', 'nara-shikamaru', 'inuzuka-kiba'], ['isobu', 'haruno-sakura', 'aburame-shino']);
  const [[sasuke], [isobu]] = game.teams;
  isobu.beastFormUnleashed = true; // Isobu's own skills, as after The Isobu Unleashed
  isobu.hp = 50;
  isobu.effects.whirlwindGuard = { until: Infinity, value: true };
  engine.end(game);
  cast(game, isobu, 3, isobu);
  engine.end(game);
  cast(game, sasuke, 0, isobu);
  engine.end(game);
  for (let turn = 0; turn < 4; turn++) { whole(isobu, 'Isobu'); engine.end(game); }
  whole(isobu, 'Isobu');
});

// Yagura's Water Mirror stores a skill the marked enemy uses; Hook Staff Tilt then uses it as Yagura.
function mirrored(enemyTeam, enemySkills) {
  const game = battle(['edo-tensei-yagura-(s)', 'nara-shikamaru', 'inuzuka-kiba'], enemyTeam);
  const [[yagura, ...yaguraAllies], [enemy, other]] = game.teams;
  cast(game, yagura, 0, enemy);
  engine.end(game);
  for (const [index, pick] of enemySkills.entries()) {
    const choices = engine.options(game, enemy, pick);
    cast(game, enemy, pick, choices.includes(yaguraAllies[0]) ? yaguraAllies[0] : choices[0]);
    engine.end(game);
    if (index < enemySkills.length - 1) engine.end(game);
  }
  assert.ok(yagura.mirrorStore?.length, 'Water Mirror stored the skill');
  return { game, yagura, enemy, other };
}

test("Yagura's Hook Staff Tilt can use a mirrored Armored Susanoo without Madara's armor", () => {
  const { game, yagura, other } = mirrored(['uchiha-madara', 'haruno-sakura', 'aburame-shino'], [2, 2]);
  const before = other.hp;
  cast(game, yagura, 1, other);
  whole(other, 'Sakura');
  assert.equal(before - other.hp, 30, 'it hits as on its first turn');
});

test("Ino (Shinobi War) can use a copied Tsukumo without Shisui's Susanoo", () => {
  const game = battle(['shinobi-alliance-ino-(s)', 'nara-shikamaru', 'inuzuka-kiba'], ['uchiha-shisui-(s)', 'haruno-sakura', 'aburame-shino']);
  const [[ino], [shisui, sakura]] = game.teams;
  cast(game, ino, 0, shisui);
  engine.end(game);
  cast(game, shisui, 0, shisui);
  nextRound(game);
  cast(game, shisui, 0, engine.options(game, shisui, 0)[0]);
  engine.end(game);
  assert.ok(ino.interferenceCopy, 'Mind Body Switch Interference copied Tsukumo');
  assert.equal(engine.skillFor(game, ino, 0).name, 'Tsukumo');
  const before = sakura.hp;
  cast(game, ino, 0, engine.options(game, ino, 0)[0]);
  assert.ok(sakura.hp < before, 'the copied Tsukumo hit');
  whole(sakura, 'Sakura');
});

test("Yagura's Hook Staff Tilt can use Killer Bee (Eight-Tailed)'s Lariat without his tails", () => {
  const { game, yagura, enemy } = mirrored(['hachibi-bee-(s)', 'haruno-sakura', 'aburame-shino'], [0, 1]);
  enemy.shields = 50;
  cast(game, yagura, 1, enemy);
  whole(enemy, 'Killer Bee');
  assert.ok(enemy.shields < 50, 'the mirrored Lariat hit as the first tail');
});

test("Yagura's Hook Staff Tilt can use a mirrored C2 - Clay Centipede, with its repeat damage", () => {
  const { game, yagura, other } = mirrored(['deidara-(s)', 'haruno-sakura', 'aburame-shino'], [0, 2]);
  cast(game, yagura, 1, other);
  assert.ok(lasting(game)(other, 'drainSuppressed'), 'the drain lock has a real end');
  const before = other.hp;
  nextRound(game);
  assert.ok(other.hp < before, 'the repeat damage landed');
});

test("Deidara (S)'s C2 still works when a delay makes it land after his clay phase", () => {
  const game = battle(['deidara-(s)', 'nara-shikamaru', 'inuzuka-kiba'], ['uzumaki-naruto', 'haruno-sakura', 'aburame-shino']);
  const [[deidara], [naruto]] = game.teams;
  cast(game, deidara, 0, deidara);
  nextRound(game);
  nextRound(game);
  assert.equal(engine.effect(game, deidara, 'clayPhase'), 4);
  // A delay (like Sticky Earth Drop's) makes his harmful skills land 2 turns later, after the last clay phase.
  deidara.effects.delayCast = { until: game.turn + 10, value: 2 };
  cast(game, deidara, 2, naruto);
  const before = naruto.hp;
  for (let round = 0; round < 3; round++) nextRound(game);
  assert.equal(engine.effect(game, deidara, 'clayPhase'), undefined, 'the clay phase is over');
  assert.ok(Object.values(naruto.effects).every(entry => !Number.isNaN(entry?.until)), 'no broken effect lengths');
  assert.equal(before - naruto.hp, 30, "C2 landed as in his last clay phase: 30 piercing damage once");
});

test("Ino (Shinobi War)'s copied skill can be used a second time (Shisui (S)'s Kotoamatsukami)", () => {
  const game = battle(['shinobi-alliance-ino-(s)', 'nara-shikamaru', 'inuzuka-kiba'], ['uzumaki-naruto', 'haruno-sakura', 'aburame-shino']);
  const [[ino], [naruto]] = game.teams;
  let runs = 0;
  let wrapper;
  ino.interferenceCopy = { target: 'enemy', copiedSkill: naruto.fighter.skills[0], overrideCooldown: true,
    action: (g) => { runs++; wrapper ??= g.context.move; } };
  cast(game, ino, 0, naruto);
  assert.equal(runs, 1);
  assert.equal(ino.interferenceCopy, null, 'the copy is used up');
  assert.doesNotThrow(() => wrapper.action(game, ino, naruto));
  assert.equal(runs, 2);
});

test("Fuu (Reanimated)'s recast lands as the skill used before it when a delay makes it land later", () => {
  const game = battle(['edo-tensei-fuu-(s)', 'nara-shikamaru', 'inuzuka-kiba'], ['uzumaki-naruto', 'haruno-sakura', 'aburame-shino']);
  const [[fuu], [naruto]] = game.teams;
  cast(game, fuu, 0, naruto);
  nextRound(game);
  const before = naruto.hp;
  fuu.effects.delayCast = { until: game.turn + 10, value: 2 };
  cast(game, fuu, 3, naruto);
  assert.doesNotThrow(() => { for (let round = 0; round < 3; round++) nextRound(game); });
  assert.ok(naruto.hp < before, 'the delayed recast hit');
});

test('Sasori (True Form) can use Dance of 100 Puppets again while silenced', () => {
  const game = battle(['true-form-sasori', 'nara-shikamaru', 'inuzuka-kiba'], ['uzumaki-naruto', 'haruno-sakura', 'aburame-shino']);
  const [[sasori]] = game.teams;
  cast(game, sasori, 3, engine.options(game, sasori, 3)[0]);
  for (let round = 0; round < 9; round++) nextRound(game);
  sasori.cooldown = [0, 0, 0, 0];
  // Silenced (its non-damage effects don't happen), so the last Dance's status entry is still the one he has.
  sasori.effects.granite = { until: game.turn + 2, value: true };
  assert.doesNotThrow(() => cast(game, sasori, 3, engine.options(game, sasori, 3)[0]));
});
