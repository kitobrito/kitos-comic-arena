'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/mother-and-father-puppeteer-chiyo-(s)';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0.99);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 5])));
  const [[chiyo, naruto, sakura], [sasuke, kiba, enemySakura]] = game.teams;
  return { game, chiyo, naruto, sakura, sasuke, kiba, enemySakura };
}
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const nextRound = game => { engine.end(game); engine.end(game); };
const name = (game, unit, index) => engine.skillName(unit, index, game);
// One of the enemy's skills that can be used on `target`.
const hitOn = (game, enemy, target) => [0, 1, 2].find(index => engine.options(game, enemy, index).includes(target));

test('Puppeteer Chiyo: roster entry before Ten Puppets Chiyo (S), skills, pictures and ANBU mission', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const index = roster.findIndex(fighter => fighter.id === id);
  assert.equal(roster[index + 1].id, '/chars/chiyo-(s)');
  const fighter = roster[index];
  assert.equal(fighter.name, 'Mother and Father Puppeteer Chiyo (S)');
  const face = art[fighter.images.find(ref => ref.kind === 'pageborda').asset];
  assert.equal(face, 'art/puppeteer-chiyo/face.jpg');
  assert.ok(fs.existsSync(path.join(directory, face)));
  const rows = fighter.skills.map(skill => [skill.name, skill.cooldown,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), art[skill.images[0].asset]]);
  assert.deepEqual(rows, [
    ['Razor Cutting Wire', '1', ['random', 'random'], 'art/puppeteer-chiyo/razor-cutting-wire.jpg'],
    ['Wooden Spike Strip', '1', ['random'], 'art/puppeteer-chiyo/wooden-spike-strip.jpg'],
    ['Hug With Swords', '3', ['random', 'random', 'random'], 'art/puppeteer-chiyo/hug-with-swords.jpg'],
    ['Parental Protection', '3', ['random'], 'art/puppeteer-chiyo/parental-protection.jpg'],
    ['String Mastery', 'None', [], 'art/puppeteer-chiyo/string-mastery.jpg'],
  ]);
  assert.ok(engine.ready.has(id));
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.id === '/mission/mother-and-father');
  const old = missions.missions.find(entry => entry.unlocks.includes('/chars/chiyo-(s)'));
  assert.deepEqual(mission.unlocks, [id]);
  assert.equal(missions.rankOf(mission), 4, 'ANBU');
  assert.equal(missions.rankOf(old), 5, 'Ten Puppets Chiyo (S) is one rank higher (Jounin)');
  assert.deepEqual(mission.rules[0], { type: 'wins', goal: 8,
    fighters: ['/chars/haruno-sakura-(s)', '/chars/kankuro', '/chars/gaara-rehabilitated'] });
  assert.equal(missions.owned(id), false);
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Counter');
  assert.equal(art[mission.image.asset], 'art/puppeteer-chiyo/mission.webp');
  const pictures = fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image]);
  for (const image of pictures.filter(entry => entry.kind !== 'page-energy')) {
    assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
  }
});

test('Razor Cutting Wire: 20 piercing for 2 turns, then String Mastery adds a third turn and 10 reduction', () => {
  const { game, chiyo, sasuke } = battle();
  cast(game, chiyo, 0, sasuke);
  assert.equal(sasuke.hp, 80);
  nextRound(game);
  assert.equal(sasuke.hp, 60, 'second cut');
  assert.equal(name(game, chiyo, 0), 'String Mastery', 'the slot swaps for her next turn');
  assert.deepEqual(engine.skillCosts(game, chiyo, 0), [], 'String Mastery is free');
  assert.equal(engine.cooldownRemaining(game, chiyo, 0), 0, 'usable while Razor Cutting Wire cools down');
  assert.equal(name(game, chiyo, 1), 'Wooden Spike Strip', 'other slots stay the same');
  cast(game, chiyo, 0, chiyo);
  assert.equal(engine.effect(game, chiyo, 'hardGuard'), 10);
  nextRound(game);
  assert.equal(sasuke.hp, 40, 'one more cut from String Mastery');
  assert.equal(name(game, chiyo, 0), 'Razor Cutting Wire', 'String Mastery does not swap again');
  nextRound(game);
  assert.equal(sasuke.hp, 40, 'no fourth cut');
});

test('String Mastery lasts only her next turn', () => {
  const { game, chiyo, sasuke } = battle();
  cast(game, chiyo, 0, sasuke);
  engine.end(game);
  assert.equal(name(game, chiyo, 0), 'String Mastery', 'shown on the enemy turn too');
  engine.end(game);
  nextRound(game);
  assert.equal(name(game, chiyo, 0), 'Razor Cutting Wire');
});

test('Wooden Spike Strip: 5 to all, 15 piercing back at enemies who use a skill on Chiyo\'s team once per turn, recast by String Mastery', () => {
  const { game, chiyo, naruto, sakura, sasuke, kiba, enemySakura } = battle();
  cast(game, chiyo, 1, 'all enemies');
  assert.deepEqual([sasuke.hp, kiba.hp, enemySakura.hp], [95, 95, 95]);
  assert.ok([chiyo, naruto, sakura].every(unit => engine.effect(game, unit, 'spikeStrip')), 'on the whole team');
  engine.end(game);
  cast(game, sasuke, hitOn(game, sasuke, naruto), naruto);
  assert.equal(sasuke.hp, 80, 'took 15 piercing for hitting an ally');
  assert.ok(naruto.hp < 100, 'not a counter: the skill still lands');
  const second = [0, 1, 2].find(index => index !== hitOn(game, sasuke, naruto) &&
    engine.options(game, sasuke, index).includes(chiyo));
  if (second !== undefined && engine.cast(game, sasuke, second, chiyo, { prepaid: true })) {
    assert.equal(sasuke.hp, 80, 'only once per turn');
  }
  cast(game, kiba, hitOn(game, kiba, chiyo), chiyo);
  assert.equal(kiba.hp, 80, 'each enemy is punished once');
  engine.end(game);
  assert.equal(name(game, chiyo, 1), 'String Mastery');
  cast(game, chiyo, 1, chiyo);
  assert.deepEqual([sasuke.hp, kiba.hp, enemySakura.hp], [75, 75, 90], 'cast again');
  engine.end(game);
  cast(game, kiba, hitOn(game, kiba, sakura), sakura);
  assert.equal(kiba.hp, 60, 'the recast punishes again');
});

test('Wooden Spike Strip: an area skill on Chiyo\'s whole team is punished only once', () => {
  const { game, chiyo, naruto, sakura } = battle(['/chars/hyuuga-hinata', '/chars/inuzuka-kiba', '/chars/uchiha-sasuke']);
  const hinata = game.teams[1][0];
  cast(game, chiyo, 1, 'all enemies');
  engine.end(game);
  const before = [chiyo, naruto, sakura].map(unit => unit.hp);
  cast(game, hinata, 1, 'all enemies');
  assert.equal([chiyo, naruto, sakura].filter((unit, index) => unit.hp < before[index]).length, 3, 'hit all three');
  assert.equal(hinata.hp, 80, '95 - 15, once');
});

test('Hug With Swords: counters the next enemy skill on the ally, 40 piercing and executes at 10 or less', () => {
  const { game, chiyo, naruto, sasuke, kiba, enemySakura } = battle();
  assert.ok(engine.options(game, chiyo, 2).includes(chiyo), 'can target herself');
  cast(game, chiyo, 2, naruto);
  assert.equal(engine.statuses(game, naruto).length, 0, 'invisible');
  engine.end(game);
  sasuke.hp = 50;
  cast(game, sasuke, hitOn(game, sasuke, naruto), naruto);
  assert.equal(naruto.hp, 100, 'countered');
  assert.equal(sasuke.hp, 0, '50 - 40 = 10, executed');
  // After Hug With Swords, String Mastery hits one enemy for 20 piercing instead of setting another counter.
  engine.end(game);
  assert.equal(name(game, chiyo, 2), 'String Mastery');
  const options = engine.options(game, chiyo, 2);
  assert.ok(options.includes(kiba) && !options.includes(naruto), 'targets an enemy');
  kiba.hp = 100;
  cast(game, chiyo, 2, kiba);
  assert.equal(kiba.hp, 80, '20 piercing');
  assert.equal(engine.effect(game, chiyo, 'hardGuard'), 10);
  engine.end(game);
  cast(game, enemySakura, hitOn(game, enemySakura, naruto), naruto);
  assert.ok(naruto.hp < 100, 'no second counter');
});

test('String Mastery after Hug With Swords executes an enemy left at 10 or less', () => {
  const { game, chiyo, naruto, kiba } = battle();
  cast(game, chiyo, 2, naruto);
  nextRound(game);
  kiba.hp = 30;
  cast(game, chiyo, 2, kiba);
  assert.equal(kiba.hp, 0, '30 - 20 = 10, executed');
  const again = battle();
  cast(again.game, again.chiyo, 2, again.naruto);
  nextRound(again.game);
  again.kiba.hp = 31;
  cast(again.game, again.chiyo, 2, again.kiba);
  assert.equal(again.kiba.hp, 11, 'above 10 survives');
});

test('Parental Protection: 15 destructible defense to the team, cast again by String Mastery', () => {
  const { game, chiyo, naruto, sakura } = battle();
  cast(game, chiyo, 3, 'all allies');
  const defense = unit => (unit.barriers ?? []).filter(entry => entry.until >= game.turn).reduce((sum, entry) => sum + entry.points, 0);
  assert.deepEqual([chiyo, naruto, sakura].map(defense), [15, 15, 15]);
  nextRound(game);
  assert.deepEqual([chiyo, naruto, sakura].map(defense), [0, 0, 0], 'lasts 1 turn');
  assert.equal(name(game, chiyo, 3), 'String Mastery');
  cast(game, chiyo, 3, chiyo);
  assert.deepEqual([chiyo, naruto, sakura].map(defense), [15, 15, 15]);
  assert.equal(engine.effect(game, chiyo, 'hardGuard'), 10);
});

test('Ten Puppets Chiyo (S): new name, portrait, skill pictures and skill names; same skills', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const fighter = roster.find(entry => entry.id === '/chars/chiyo-(s)');
  assert.equal(fighter.name, 'Ten Puppets Chiyo (S)');
  assert.equal(art[fighter.images.find(ref => ref.kind === 'pageborda').asset], 'art/ten-puppets-chiyo/portrait.jpg');
  assert.deepEqual(fighter.skills.map(skill => skill.name), ['White Secret Attack Rampage', 'Sealing Lion Head',
    'The Chikamatsu Collection of Ten Puppets', 'Chakra Buzz Saw', 'One\'s Own Life Reincarnation']);
  assert.deepEqual(fighter.skills.slice(0, 4).map(skill => art[skill.images[0].asset]), [
    'art/ten-puppets-chiyo/white-secret-attack-rampage.jpg', 'art/ten-puppets-chiyo/sealing-lion-head.jpg',
    'art/ten-puppets-chiyo/ten-puppets.jpg', 'art/ten-puppets-chiyo/chakra-buzz-saw.jpg']);
  assert.ok(String(art[fighter.skills[4].images[0].asset]).startsWith('data:image'), 'skill 5 keeps its picture');
  for (const skill of fighter.skills.slice(0, 4)) {
    assert.ok(fs.existsSync(path.join(directory, art[skill.images[0].asset])));
  }
  assert.match(fighter.skills[0].description, /'Sealing Lion Head' will deal 5 aditional damage/);
  assert.doesNotMatch(JSON.stringify(fighter.skills), /Sanbou|Ally Puppetry|Chakra Shield/);
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Support');
  require(path.join(directory, 'effect-tips.js'));
  assert.deepEqual(globalThis.shinobiEffectLines('/chars/chiyo-(s)', 'Sealing Lion Head', { harmful: true, enemy: true }),
    ['Their physical and chakra skills are stunned.', 'Takes 5 more damage from everything.']);
  // Same battle effects: Sealing Lion Head still deals 20 piercing, stuns and makes the enemy take 5 more damage.
  const game = engine.create([['/chars/chiyo-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura']], () => 0.99);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 5])));
  const [[chiyo], [sasuke]] = game.teams;
  cast(game, chiyo, 1, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.ok(engine.effect(game, sasuke, 'stun'));
  assert.equal(engine.effect(game, sasuke, 'poisonFragile'), 5);
});
