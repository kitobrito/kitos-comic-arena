'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
require(path.join(directory, 'effect-tips.js'));
const engine = globalThis.ShinobiCombat;
const id = '/chars/sasori-of-the-red-sand-(s)';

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
const stacks = sasori => (sasori.sasoriSand ?? 0) + (sasori.sasoriOverload ?? 0);
const barrierOn = (game, unit) => (unit.outgoingBarriers ?? [])
  .filter(layer => layer.until >= game.turn).reduce((sum, layer) => sum + layer.points, 0);

test('Kazekage Puppeteer Sasori (S): new name, skills, pictures and chakra', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const fighter = roster.find(entry => entry.id === id);
  assert.equal(fighter.name, 'Kazekage Puppeteer Sasori (S)');
  assert.equal(roster.filter(entry => entry.name === fighter.name).length, 1, 'no second copy');
  assert.equal(roster.some(entry => entry.name === 'Sasori of the Red Sand (S)'), false, 'old name gone');
  assert.equal(art[fighter.images.find(ref => ref.kind === 'pageborda').asset], 'art/kazekage-sasori/portrait.jpg');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Thousand Hands', '2', ['random'], 'art/kazekage-sasori/thousand-hands.jpg'],
    ['Chakra Overload', '3', ['ninjutsu'], 'art/kazekage-sasori/chakra-overload.jpg'],
    ['Five Sun Nails', 'None', ['bloodline'], 'art/kazekage-sasori/five-sun-nails.jpg'],
    ['Iron Sand Block', 'None', ['bloodline', 'random'], 'art/kazekage-sasori/iron-sand-block.jpg'],
    ['Poison Gas Trap', '3', ['random', 'random'], 'art/kazekage-sasori/poison-gas-trap.jpg'],
    ['Iron Sand World Method', '6', ['bloodline', 'ninjutsu', 'random'], 'art/kazekage-sasori/iron-sand-world-method.jpg'],
    ['Passive: Iron Sand', 'None', [], 'art/kazekage-sasori/iron-sand.jpg'],
  ]);
  for (const image of fighter.images.concat(fighter.skills.flatMap(skill => skill.images))) {
    if (image.kind !== 'page-energy') assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
  assert.ok(/cooldowns are paralyzed for 1 turn\./.test(fighter.skills[4].description));
  assert.ok(globalThis.shinobiEffectTips[id]['Poison Gas Trap']);
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  assert.ok(html.indexOf('kazekage-sasori-content.js') > html.indexOf('roster-data.js'));
});

test('Sasori keeps Master of Puppets, but everyone has to complete it again', () => {
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/master-of-puppets');
  assert.deepEqual(mission.unlocks, [id]);
  assert.equal(missions.progressKey(mission), '/mission/master-of-puppets-rework');
  assert.ok(missions.missionOnlyCharacters.has(id), 'mission only, no store');
  assert.ok(missions.newCharacters.has(id));
  assert.equal(missions.owned(id), false);
  assert.equal(missions.rankOf(mission), 6, 'Sannin, as before');
  assert.deepEqual(mission.displayObjectives, ['Win 10 battles with Ten Puppets Chiyo (S).']);
  assert.equal(mission.custom, true);
});

test('Iron Sand: 1 stack each of his turns, 30 at most, 1 unpierceable damage reduction per stack', () => {
  const { game, sasori, sasuke } = battle();
  assert.equal(stacks(sasori), 1, 'first turn');
  nextRound(game);
  assert.equal(stacks(sasori), 2);
  sasori.sasoriSand = 30;
  nextRound(game);
  assert.equal(stacks(sasori), 30, 'capped');
  assert.match(engine.statuses(game, sasori).find(status => status.name === 'Passive: Iron Sand').lines[0], /30 stacks/);
  sasori.sasoriSand = 12;
  engine.end(game);
  refill(game);
  // Lion Combo is 30 damage.
  cast(game, sasuke, 0, sasori);
  assert.equal(sasori.hp, 100 - (30 - 12));
});

test('Thousand Hands: 5 Barrier to every enemy each turn for 2 turns, +1 cooldown, and it becomes Poison Gas Trap', () => {
  const { game, sasori, naruto, sasuke, kiba, shino } = battle();
  cast(game, sasori, 0, 'all enemies');
  for (const enemy of [sasuke, kiba, shino]) assert.equal(barrierOn(game, enemy), 5);
  engine.end(game);
  refill(game);
  // Sasuke's Lion Combo (30) loses 5 to the Barrier, and its cooldown is 1 turn longer than without it.
  cast(game, sasuke, 0, naruto);
  assert.equal(naruto.hp, 100 - 25);
  assert.equal(barrierOn(game, sasuke), 0);
  const plain = battle();
  engine.end(plain.game);
  refill(plain.game);
  cast(plain.game, plain.sasuke, 0, plain.naruto);
  assert.equal(plain.naruto.hp, 100 - 30);
  assert.equal(engine.cooldownRemaining(game, sasuke, 0), engine.cooldownRemaining(plain.game, plain.sasuke, 0) + 1);
  engine.end(game);
  refill(game);
  assert.equal(name(game, sasori, 0), 'Poison Gas Trap');
  assert.equal(barrierOn(game, kiba), 10, 'second 5');
  nextRound(game);
  assert.equal(name(game, sasori, 0), 'Thousand Hands');
  assert.equal(barrierOn(game, kiba), 0, 'ends with the skill');
});

test('Poison Gas Trap: 5 Barrier, affliction equal to their Barrier from Sasori, cooldowns paralyzed each turn', () => {
  const { game, sasori, kiba, sasuke } = battle();
  cast(game, sasori, 0, 'all enemies');
  nextRound(game);
  cast(game, sasori, 0, 'all enemies');
  assert.equal(kiba.hp, 100 - 15, '5 + 5 from Thousand Hands, 5 from the trap');
  assert.ok(engine.effect(game, kiba, 'cooldownFreeze'));
  engine.end(game);
  refill(game);
  cast(game, sasuke, 0, game.teams[0][1]);
  engine.end(game);
  refill(game);
  assert.equal(kiba.hp, 100 - 15 - 5, 'Thousand Hands is over, the trap\'s 5 is left');
  assert.ok(engine.effect(game, kiba, 'cooldownFreeze'), 'paralyzed again');
  assert.equal(engine.cooldownRemaining(game, sasori, 4), 3, 'its own cooldown');
  assert.equal(engine.cooldownRemaining(game, sasori, 0), 1, 'Thousand Hands keeps its own');
});

test('Chakra Overload, Five Sun Nails and Iron Sand Block', () => {
  const { game, sasori, shino } = battle();
  cast(game, sasori, 1, sasori);
  assert.equal(stacks(sasori), 21);
  nextRound(game);
  assert.equal(stacks(sasori), 22);
  // No Barrier on Shino: 22 + 10 piercing.
  const before = shino.hp;
  cast(game, sasori, 2, shino);
  assert.equal(before - shino.hp, 32);
  nextRound(game);
  assert.equal(stacks(sasori), 3, 'Overload is over');
  // Iron Sand Block: 15 Barrier, then 15 + 3 damage, and 3 of 5 stacks used.
  const hp = shino.hp;
  cast(game, sasori, 3, shino);
  assert.equal(barrierOn(game, shino), 15);
  assert.equal(hp - shino.hp, 18);
  assert.equal(stacks(sasori), 0);
  nextRound(game);
  // Five Sun Nails with both sources: 1 stack + 15 Barrier.
  const last = shino.hp;
  cast(game, sasori, 2, shino);
  assert.equal(last - shino.hp, 16);
});

test('Overload lets Iron Sand pass 30; Iron Sand World Method at 30 stacks', () => {
  const { game, sasori, sasuke, kiba } = battle();
  sasori.sasoriSand = 29;
  cast(game, sasori, 1, sasori);
  nextRound(game);
  assert.equal(stacks(sasori), 50, '30 + 20');
  assert.equal(name(game, sasori, 3), 'Iron Sand World Method');
  cast(game, sasori, 3, 'all enemies');
  assert.equal(kiba.hp, 100 - (10 + 50));
  assert.equal(barrierOn(game, kiba), 10);
  assert.equal(stacks(sasori), 40);
  nextRound(game);
  // Overload is over (30 at most again), 10 more Barrier, 20 + 30 piercing, then 10 stacks used.
  assert.equal(sasuke.hp, 0);
  assert.equal(stacks(sasori), 20, 'back to 30 at most, then 10 used');
  assert.equal(name(game, sasori, 3), 'Iron Sand Block');
});

test('random battles with Sasori run without errors', () => {
  const ids = [...engine.ready.keys()].filter(entry => entry !== id);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let round = 0; round < 60; round++) {
    const pick = () => ids[Math.floor(random() * ids.length)];
    let game;
    try {
      game = engine.create([[id, pick(), pick()], [pick(), pick(), pick()]], random);
    } catch { continue; }
    for (let turn = 0; turn < 40 && game.winner === null; turn++) {
      refill(game);
      for (const unit of game.teams[engine.active(game)]) {
        for (const index of [0, 1, 2, 3]) {
          const targets = engine.options(game, unit, index);
          if (targets.length && engine.cast(game, unit, index, targets[0], { prepaid: true })) break;
        }
      }
      engine.end(game);
    }
  }
});
