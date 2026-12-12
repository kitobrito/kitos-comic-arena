'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
require(path.join(directory, 'effect-tips.js'));
const engine = globalThis.ShinobiCombat;
const id = '/chars/matatabi';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/aburame-shino']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  refill(game);
  const [[matatabi, naruto, sakura], [sasuke, kiba, shino]] = game.teams;
  return { game, matatabi, naruto, sakura, sasuke, kiba, shino };
}
const refill = game => {
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 9])));
};
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const pass = game => { engine.end(game); refill(game); };
const nextRound = game => { pass(game); pass(game); };
// Matatabi Two Tails first, then on to her next turn.
const freed = () => {
  const setup = battle();
  cast(setup.game, setup.matatabi, 3, setup.matatabi);
  nextRound(setup.game);
  return setup;
};

test('Matatabi: roster entry next to Shukaku, skills, pictures, role and Jinchuuriki mission', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index - 1].id, '/chars/shukaku');
  const fighter = roster[index];
  assert.equal(fighter.name, 'Matatabi');
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown, skill.classes,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Matatabi Fire', '1', 'Affliction, Instant, Ranged.', ['ninjutsu', 'random'], 'art/matatabi/matatabi-fire.jpg'],
    ['Matatabi Claw', '1', 'Physical, Instant, Ranged.', ['bloodline'], 'art/matatabi/matatabi-claw.jpg'],
    ['Matatabi Tailed Beast Bomb', '2', 'Chakra, Instant, Ranged.', ['bloodline', 'ninjutsu'],
      'art/matatabi/tailed-beast-bomb.jpg'],
    ['Matatabi Two Tails', '4', 'Chakra, Instant.', [], 'art/matatabi/two-tails.jpg'],
  ]);
  assert.equal(fighter.skills[3].chakra, 'None');
  for (const skill of fighter.skills) {
    assert.ok(skill.description.split(/\s+/).length <= 45, skill.name);
  }
  assert.ok(engine.ready.has(id));
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Scaler');
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/the-two-tailed-cat');
  assert.equal(mission.name, 'The Two-Tailed Cat');
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.requirements, ['Rank: At least Jinchuuriki']);
  assert.equal(missions.rankOf(mission), 7);
  assert.deepEqual(mission.displayObjectives, ['Win 6 battles in a row with Nii Yugito (S).']);
  assert.ok(missions.newCharacters.has(id));
  assert.equal(missions.owned(id), false);
  assert.equal(art[mission.image.asset], 'art/matatabi/mission.webp');
  const pictures = fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image]);
  for (const image of pictures.filter(entry => entry.kind !== 'page-energy')) {
    assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
  assert.ok(globalThis.shinobiEffectTips[id]['Matatabi Two Tails']);
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  assert.ok(html.indexOf('matatabi-content.js') > html.indexOf('shukaku-content.js'));
});

test('Her other skills need Matatabi Two Tails, which gives 15 unpierceable damage reduction', () => {
  const { game, matatabi, sasuke, naruto } = battle();
  for (const index of [0, 1, 2]) assert.deepEqual(engine.options(game, matatabi, index), [], `skill ${index} is locked`);
  assert.ok(engine.options(game, matatabi, 3).length);
  cast(game, matatabi, 3, matatabi);
  pass(game);
  cast(game, sasuke, 0, matatabi);
  assert.equal(matatabi.hp, 100 - (30 - 15), 'Lion Combo loses 15');
  pass(game);
  for (const index of [0, 1, 2]) assert.ok(engine.options(game, matatabi, index).length, `skill ${index} is open`);
  assert.equal(naruto.hp, 100);
});

test('Using Matatabi Two Tails again gives 1 ninjutsu or bloodline chakra', () => {
  const { game, matatabi } = freed();
  let rounds = 0;
  while (!engine.options(game, matatabi, 3).length && rounds++ < 10) nextRound(game);
  assert.equal(rounds, 4, 'cooldown of 4');
  const before = game.chakra[0].ninjutsu + game.chakra[0].bloodline;
  cast(game, matatabi, 3, matatabi);
  assert.equal(game.chakra[0].ninjutsu + game.chakra[0].bloodline, before + 1);
  assert.equal(matatabi.matatabiTails, true);
});

test('Matatabi Fire: 25 affliction, 10 less damage dealt for 1 turn, and 5 more damage every use', () => {
  const { game, matatabi, naruto, sasuke } = freed();
  cast(game, matatabi, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  pass(game);
  cast(game, sasuke, 0, naruto);
  assert.equal(naruto.hp, 100 - 20, 'Lion Combo deals 10 less');
  pass(game);
  nextRound(game);
  cast(game, matatabi, 0, sasuke);
  assert.equal(sasuke.hp, 75 - 30, 'the second use deals 30');
});

test('Matatabi Claw: 15 piercing to one enemy and 5 to the others, 5 more every use', () => {
  const { game, matatabi, sasuke, kiba, shino } = freed();
  cast(game, matatabi, 1, sasuke);
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], [85, 95, 95]);
  nextRound(game);
  nextRound(game);
  cast(game, matatabi, 1, kiba);
  assert.deepEqual([sasuke.hp, kiba.hp, shino.hp], [85 - 10, 95 - 20, 95 - 10]);
});

test('Matatabi Tailed Beast Bomb: 40 damage and a 4-turn mark that makes Fire and Claw grow by 15', () => {
  // Shino: Sasuke awakens at 50 health and would block some of the damage.
  const { game, matatabi, shino: target } = freed();
  cast(game, matatabi, 2, target);
  assert.equal(target.hp, 60);
  nextRound(game);
  cast(game, matatabi, 0, target);
  assert.equal(target.hp, 35);
  nextRound(game);
  cast(game, matatabi, 1, target);
  assert.equal(target.hp, 20);
  nextRound(game);
  cast(game, matatabi, 0, target);
  assert.equal(target.hp, 0, 'Fire deals 40 after growing by 15');
  assert.equal(matatabi.matatabiFire, 30);
  assert.equal(matatabi.matatabiClaw, 15);
});

test('The mark lasts 4 turns: after that Fire grows by 5 again', () => {
  const { game, matatabi, sasuke, kiba } = freed();
  cast(game, matatabi, 2, sasuke);
  for (let round = 0; round < 4; round++) nextRound(game);
  cast(game, matatabi, 0, sasuke);
  assert.equal(matatabi.matatabiFire, 5);
  assert.equal(kiba.hp, 100);
});
