'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
require(path.join(directory, 'effect-tips.js'));
const engine = globalThis.ShinobiCombat;
const id = '/chars/true-form-sasori';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/aburame-shino']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0.99);
  refill(game);
  const [[sasori, naruto, sakura], [sasuke, kiba, shino]] = game.teams;
  return { game, sasori, naruto, sakura, sasuke, kiba, shino };
}
const refill = game => {
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 9])));
};
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
// To the same side's next turn.
const nextRound = game => { engine.end(game); engine.end(game); refill(game); };
const name = (game, unit, index) => engine.skillName(unit, index, game);
const stunTurns = (game, unit) => {
  const until = unit.effects.stun?.until ?? -1;
  return until < game.turn ? 0 : Math.ceil((until - game.turn + 1) / 2);
};

test('True Form Sasori (S): new name, skills, pictures and chakra', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const fighter = roster.find(entry => entry.id === id);
  assert.equal(fighter.name, 'True Form Sasori (S)');
  assert.equal(roster.filter(entry => entry.name === fighter.name).length, 1, 'no second copy');
  assert.equal(art[fighter.images.find(ref => ref.kind === 'pageborda').asset], 'art/true-form-sasori/portrait.jpg');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Flamethrower Jets', '2 charges', 'Affliction, Ranged, Instant.', ['ninjutsu'],
      'art/true-form-sasori/flamethrower-jets.jpg'],
    ['Poison-Drenched Wire', '1', 'Affliction, Instant, Ranged.', ['bloodline'],
      'art/true-form-sasori/poison-drenched-wire.jpg'],
    ['Core Shift', '6', 'Physical, Instant.', ['random', 'random', 'random'], 'art/true-form-sasori/core-shift.jpg'],
    ['Red Secret Technique: Dance of 100 Puppets', '8', 'Affliction, Ranged, Instant.',
      ['bloodline', 'ninjutsu', 'random'], 'art/true-form-sasori/dance-of-100-puppets.jpg'],
    ['High-Pressure Water Jets', '2 charges', 'Physical, Ranged, Action.', ['ninjutsu'],
      'art/true-form-sasori/high-pressure-water-jets.jpg'],
  ]);
  for (const image of fighter.images.concat(fighter.skills.flatMap(skill => skill.images))) {
    if (image.kind !== 'page-energy') assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
  assert.ok(globalThis.shinobiEffectTips[id]['Poison-Drenched Wire']);
  assert.equal(globalThis.shinobiEffectTips[id]['Puppet Flamethrower'], undefined, 'old tips gone');
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  assert.ok(html.indexOf('true-form-sasori-content.js') > html.indexOf('roster-data.js'));
});

test('True Form Sasori keeps Perfection Achieved, but everyone has to complete it again', () => {
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/perfection-achieved');
  assert.deepEqual(mission.unlocks, [id]);
  assert.equal(missions.progressKey(mission), '/mission/perfection-achieved-rework');
  assert.ok(missions.missionOnlyCharacters.has(id), 'mission only, no store');
  assert.ok(missions.newCharacters.has(id));
  assert.equal(missions.owned(id), false);
  assert.equal(missions.rankOf(mission), 6, 'Sannin, as before');
  assert.deepEqual(mission.displayObjectives, ['Win 10 battles with Kinuta Dosu.']);
  assert.deepEqual(mission.relatedFighters, ['/chars/kinuta-dosu']);
});

test('Flamethrower Jets and High-Pressure Water Jets swap after 2 charges each', () => {
  const { game, sasori, sasuke, kiba, shino } = battle();
  assert.equal(name(game, sasori, 0), 'Flamethrower Jets');
  assert.match(engine.statuses(game, sasori).find(status => status.name === 'Flamethrower Jets').lines[0], /^2 charges left/);
  cast(game, sasori, 0, sasuke);
  assert.equal(sasuke.hp, 80, '20 affliction');
  nextRound(game);
  assert.equal(name(game, sasori, 0), 'Flamethrower Jets', 'second charge');
  assert.equal(engine.cooldownRemaining(game, sasori, 0), 0, 'no cooldown, only charges');
  cast(game, sasori, 0, sasuke);
  assert.equal(name(game, sasori, 0), 'High-Pressure Water Jets');
  assert.match(engine.statuses(game, sasori).find(status => status.name === 'High-Pressure Water Jets').lines[0],
    /^2 charges left before switching to 'Flamethrower Jets'/);
  nextRound(game);
  // 15 affliction to the chosen enemy and 10 piercing to a different random one (the last one with this random),
  // again next turn.
  const before = [sasuke.hp, kiba.hp, shino.hp];
  cast(game, sasori, 0, kiba);
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], [before[0], before[1] - 15, before[2] - 10]);
  nextRound(game);
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], [before[0], before[1] - 30, before[2] - 20], 'second turn');
  cast(game, sasori, 0, shino);
  assert.equal(name(game, sasori, 0), 'Flamethrower Jets', 'back after 2 charges');
});

test('High-Pressure Water Jets deal 5 more to stunned enemies', () => {
  const { game, sasori, sasuke, kiba, shino } = battle();
  sasori.sasoriWaterJets = true;
  sasuke.effects.stun = { until: game.turn + 1, value: ['all'] };
  cast(game, sasori, 0, sasuke);
  assert.equal(sasuke.hp, 80, 'stunned primary: 15 + 5');
  assert.equal(shino.hp, 90, 'secondary, not stunned: 10');
  assert.equal(kiba.hp, 100);
});

test('Poison-Drenched Wire: 5 affliction each turn for 4 turns, then a 1-turn stun', () => {
  const { game, sasori, sasuke } = battle();
  cast(game, sasori, 1, sasuke);
  assert.equal(sasuke.hp, 95);
  assert.equal(engine.statuses(game, sasuke).find(status => status.name === 'Poison-Drenched Wire').harmful, true);
  for (const hp of [90, 85]) {
    nextRound(game);
    assert.equal(sasuke.hp, hp);
    assert.equal(stunTurns(game, sasuke), 0);
  }
  nextRound(game);
  assert.equal(sasuke.hp, 80, '4 hits');
  engine.end(game);
  assert.equal(stunTurns(game, sasuke), 1, 'stunned on their turn');
  assert.deepEqual(engine.options(game, sasuke, 0), []);
  engine.end(game);
  refill(game);
  assert.equal(sasuke.effects.sasoriWire, undefined, 'over');
  nextRound(game);
  assert.equal(sasuke.hp, 80, 'no more damage');
});

test('Other affliction damage shortens the wire and deals 5 more; Flamethrower makes its stun longer', () => {
  const { game, sasori, sasuke } = battle();
  cast(game, sasori, 1, sasuke);
  assert.equal(sasuke.hp, 95, 'its own damage does not shorten it');
  nextRound(game);
  assert.equal(sasuke.hp, 90, 'hit 2 of 4');
  cast(game, sasori, 0, sasuke);
  // 20 from Flamethrower, 5 from the wire; the wire had 2 hits left, now 1.
  assert.equal(sasuke.hp, 65);
  assert.equal(stunTurns(game, sasuke), 0);
  nextRound(game);
  // Its last hit, then the stun, which Flamethrower's mark no longer lengthens (it lasted 1 turn).
  assert.equal(sasuke.hp, 60);
  assert.equal(stunTurns(game, sasuke), 1);

  const second = battle();
  cast(second.game, second.sasori, 1, second.sasuke);
  nextRound(second.game);
  nextRound(second.game);
  assert.equal(second.sasuke.hp, 85, '1 hit left');
  // Flamethrower marks first, then its affliction damage ends the wire: the stun lasts 2 turns.
  cast(second.game, second.sasori, 0, second.sasuke);
  assert.equal(second.sasuke.hp, 60, '20 + 5');
  assert.equal(stunTurns(second.game, second.sasuke), 2);
  assert.equal(second.sasuke.effects.nextStunLonger, undefined, 'only the first stun');
  nextRound(second.game);
  assert.equal(second.sasuke.hp, 60, 'the wire is over');
});

test('Core Shift: 2 more charges and heals what Sasori lost over the previous 2 turns, even while stunned', () => {
  const { game, sasori, sasuke } = battle();
  engine.end(game);
  refill(game);
  cast(game, sasuke, 0, sasori);
  assert.equal(sasori.hp, 70, 'Lion Combo');
  engine.end(game);
  refill(game);
  nextRound(game);
  engine.end(game);
  refill(game);
  // Sasuke's Lion Combo is still on cooldown here, so this round Sasori takes nothing.
  engine.end(game);
  refill(game);
  cast(game, sasori, 2, sasori);
  assert.equal(sasori.hp, 70, 'lost more than 2 turns ago: nothing to heal');

  const fresh = battle();
  engine.end(fresh.game);
  refill(fresh.game);
  cast(fresh.game, fresh.sasuke, 0, fresh.sasori);
  engine.end(fresh.game);
  refill(fresh.game);
  fresh.sasori.effects.stun = { until: fresh.game.turn + 1, value: ['all'] };
  assert.deepEqual(engine.options(fresh.game, fresh.sasori, 0), [], 'stunned');
  cast(fresh.game, fresh.sasori, 2, fresh.sasori);
  assert.equal(fresh.sasori.hp, 100, 'healed 30');
  assert.equal(fresh.sasori.sasoriJetCharges, 4);
  assert.match(engine.statuses(fresh.game, fresh.sasori).find(status => status.name === 'Flamethrower Jets').lines[0],
    /^4 charges left/);
});

test('Dance of 100 Puppets: 100 defense losing 25 a turn, a random enemy takes 15 + 10 through invulnerability', () => {
  const { game, sasori, sasuke, kiba, shino } = battle();
  shino.effects.invulnerable = { until: game.turn + 1, value: true };
  cast(game, sasori, 3, sasori);
  assert.equal(shino.hp, 75, 'last enemy with this random, invulnerable or not');
  assert.equal(sasori.sasoriDance.points, 75);
  assert.deepEqual(engine.options(game, sasori, 2), [], 'no Core Shift');
  assert.match(engine.statuses(game, sasori).find(status => status.name.startsWith('Red Secret')).lines[0],
    /^75 destructible defense left/);
  engine.end(game);
  refill(game);
  cast(game, sasuke, 0, sasori);
  assert.equal(sasori.hp, 100, 'the defense took it');
  assert.equal(sasori.sasoriDance.points, 45);
  engine.end(game);
  refill(game);
  assert.equal(shino.hp, 50);
  assert.equal(sasori.sasoriDance.points, 20);
  sasori.sasoriDance.points = 0;
  nextRound(game);
  assert.equal(shino.hp, 50, 'destroyed: over');
  assert.equal(engine.statuses(game, sasori).some(status => status.name.startsWith('Red Secret')), false);
  sasori.cooldown[2] = 0;
  assert.notDeepEqual(engine.options(game, sasori, 2), [], 'Core Shift is back');
  assert.equal(sasuke.hp + kiba.hp, 200);
});

test('Dance of 100 Puppets runs 4 turns and favours enemies with the wire', () => {
  const { game, sasori, sasuke, kiba } = battle();
  game.random = () => 0.4;
  cast(game, sasori, 3, sasori);
  assert.equal(kiba.hp, 75, 'without the wire: the second of three');
  for (let round = 0; round < 3; round++) nextRound(game);
  assert.equal(sasori.sasoriDance.points, 0, '4 turns');
  const strikes = 100 - kiba.hp;
  nextRound(game);
  assert.equal(100 - kiba.hp, strikes, 'over after 4 turns');

  const second = battle();
  second.game.random = () => 0.4;
  cast(second.game, second.sasori, 1, second.sasuke);
  nextRound(second.game);
  // The wire counts twice: [Sasuke, Sasuke, Kiba, Shino].
  cast(second.game, second.sasori, 3, second.sasori);
  assert.equal(second.kiba.hp, 100);
  assert.ok(second.sasuke.hp < 90 - 25 + 1, 'Sasuke took the dance');
});

test('True Form Sasori in random battles', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let state = seed;
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
    const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
      [id, '/chars/uchiha-sasuke', '/chars/inuzuka-kiba']], random);
    for (let turn = 0; turn < 60 && game.winner === null; turn++) {
      refill(game);
      for (const unit of game.teams[engine.active(game)]) {
        for (let index = 0; index < 4; index++) {
          const targets = engine.options(game, unit, index);
          if (targets.length && engine.cast(game, unit, index, targets[Math.floor(random() * targets.length)], { prepaid: true })) break;
        }
      }
      engine.end(game);
    }
    for (const unit of game.teams.flat()) {
      assert.ok(Number.isFinite(unit.hp) && unit.hp >= 0 && unit.hp <= 100, `hp ${unit.hp}`);
      engine.statuses(game, unit);
    }
  }
});
