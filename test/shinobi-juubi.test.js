'use strict';

// Juubi - Ten-Tails and his Ten-Tails Fissions: the two kit sheets, the whole-team pick (Fission, Juubi, Fission),
// Wood Javelin's bonus and Cutting Sprigs' heal, the bombs, both transformations (face pictures, regeneration,
// revived Fissions, +5 damage), his Akatsuki mission and the news post.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
require('../.shinobi-arena/effect-tips.js');
const engine = globalThis.ShinobiCombat;
const missions = globalThis.ShinobiMissions;
const roster = globalThis.shinobiRoster.roster;
const J = '/chars/juubi';
const F = '/chars/ten-tails-fission';
const foes = ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba'];

function battle(enemies = foes, side = 0) {
  const squad = [F, J, F];
  const game = engine.create(side === 0 ? [squad, enemies] : [enemies, squad], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
  const [top, juubi, bottom] = game.teams[side];
  const [sasuke, shikamaru, kiba] = game.teams[1 - side];
  return { game, top, juubi, bottom, sasuke, shikamaru, kiba };
}
const names = (game, unit) => Array.from({ length: engine.slotCount(game, unit) }, (_, index) => engine.skillFor(game, unit, index).name);
const cast = (game, unit, index, target) => assert.ok(engine.cast(game, unit, index, target, { prepaid: true }),
  `${unit.fighter.name} uses ${engine.skillFor(game, unit, index).name}`);
// The rest of this turn and the enemy's turn: back to the same side.
const round = game => { engine.end(game); engine.end(game); };
const hps = units => units.map(unit => unit.hp);

test('the Juubi and the Fissions have the skills of the two sheets, with their costs, cooldowns and classes', () => {
  const juubi = roster.find(fighter => fighter.id === J);
  const fission = roster.find(fighter => fighter.id === F);
  const at = roster.findIndex(fighter => fighter.id === J);
  assert.equal(roster[at - 2].id, '/chars/kurama', 'after the nine tailed beasts');
  assert.equal(roster[at - 1].id, '/chars/gedo-mazo', 'Gedo Mazo right before the Juubi (kito)');
  assert.equal(roster[at + 1].id, F);
  assert.equal(juubi.name, 'Juubi - Ten-Tails');
  assert.equal(fission.name, 'Ten-Tails Fission');
  assert.equal(juubi.unlock, 'Mission: Rebirth of the Ten-Tails');
  assert.deepEqual(juubi.skills.map(skill => skill.name), ['Juubi Cutting Sprigs', 'Ten-Tailed Beast Bomb', 'Tailed Beast Bomb Laser',
    'Juubi Humanoid Transformation', 'Tailed Beast Bomb Artillery', 'Juubi Mature Transformation', 'Ultra Massive Tailed Beast Bomb']);
  assert.deepEqual(juubi.skills.map(skill => skill.cooldown), ['None', '4', '1', '4', '1', 'None', '3']);
  assert.deepEqual(juubi.skills.map(skill => skill.classes), ['Physical, Instant, Ranged.', 'Chakra, Ongoing, Ranged.',
    'Chakra, Instant, Ranged.', 'Physical, Instant.', 'Chakra, Ongoing, Ranged.', 'Physical, Instant.', 'Chakra, Ongoing, Ranged.']);
  assert.deepEqual(fission.skills.map(skill => [skill.name, skill.cooldown, skill.classes]), [
    ['Wood Javelin', 'None', 'Physical, Instant, Ranged.'], ['Spiked Flesh Barrier', '2', 'Physical, Instant.']]);
  const { game, top, juubi: unit } = battle();
  assert.deepEqual(names(game, unit), juubi.skills.slice(0, 4).map(skill => skill.name));
  assert.deepEqual(names(game, top), ['Wood Javelin', 'Spiked Flesh Barrier'], 'a Fission has two skill boxes');
  assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, unit, slot)),
    [['taijutsu'], ['ninjutsu', 'random', 'random'], ['ninjutsu', 'random'], ['random', 'random']]);
  assert.deepEqual([0, 1].map(slot => engine.skillCosts(game, top, slot)), [['random'], ['random', 'random']]);
  const terms = require('../scripts/shinobi-terms.js');
  assert.match(terms.newSkill(juubi.skills[1], juubi).description, /gains 15 Armor/);
  assert.match(terms.newSkill(fission.skills[1], fission).description, /15 Shield for 2 turns/);
  assert.equal(globalThis.ShinobiRoles.role(juubi), 'Specialist');
  assert.equal(globalThis.ShinobiRoles.role(fission), 'Support');
  assert.ok(globalThis.shinobiEffectTips[J] && globalThis.shinobiEffectTips[F]);
  for (const file of ['portrait.jpg', 'portrait-second-form.jpg', 'portrait-third-form.jpg', 'fission-portrait.jpg', 'mission.jpg',
    'cutting-sprigs.jpg', 'ten-tailed-beast-bomb.jpg', 'tailed-beast-bomb-laser.jpg', 'humanoid-transformation.jpg',
    'tailed-beast-bomb-artillery.jpg', 'mature-transformation.jpg', 'ultra-massive-tailed-beast-bomb.jpg', 'wood-javelin.jpg',
    'spiked-flesh-barrier.jpg']) {
    assert.ok(fs.existsSync(path.join(__dirname, `../.shinobi-arena/art/juubi/${file}`)), file);
  }
});

test('the Juubi takes the whole team: a Fission on top and at the bottom, and Fissions never on their own', () => {
  assert.ok(engine.validTeam([F, J, F]));
  assert.ok(engine.wholeSquad([F, J, F]));
  assert.ok(!engine.validTeam([J, F, F]), 'the Juubi stands in the middle');
  assert.ok(!engine.validTeam([J, ...foes.slice(0, 2)]), 'no Juubi with other characters');
  assert.ok(!engine.validTeam([F, ...foes.slice(0, 2)]), 'no Fission without the Juubi');
  assert.ok(!engine.validTeam([F, F, F]));
  assert.ok(engine.validTeam(foes), 'ordinary teams still work');
  assert.throws(() => engine.create([[J, ...foes.slice(0, 2)], foes]));
  // A computer opponent can field the Juubi's team, and never a Fission alone.
  for (let seed = 0; seed < 300; seed++) {
    let state = seed;
    const random = () => ((state = (state * 9301 + 49297) % 233280) / 233280);
    const team = engine.randomTeam(random);
    assert.ok(engine.validTeam(team), team.join());
  }
  assert.deepEqual(engine.randomTeam(() => 0, [J, ...foes]), [F, J, F]);
  assert.deepEqual(engine.randomTeam(() => 0, [F, ...foes]), foes);
  // The Juubi is locked behind his mission; the Fissions come with him.
  assert.ok(missions.newCharacters.has(J));
  assert.ok(!missions.newCharacters.has(F) && missions.owned(F));
  // The server takes the whole team as a saved squad and in the queue (the router checks with the engine).
  const router = fs.readFileSync(path.join(__dirname, '../shinobi-router.cjs'), 'utf8');
  assert.match(router, /engine\.wholeSquad\(value\)/);
  assert.match(router, /Juubi - Ten-Tails takes the whole team/);
});

test('the select screen puts the Juubi\'s whole team in, and has no card for a Fission', () => {
  const app = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/app.js'), 'utf8');
  assert.match(app, /roster\.filter\(fighter => !fighter\.squadOf\)\.map\(fighter =>/);
  assert.match(app, /if \(squadFor\(fighter\.id\)\) return \[\.\.\.squadFor\(fighter\.id\)\];/);
  assert.match(app, /'Add the whole team'/);
  const page = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/index.html'), 'utf8');
  assert.match(page, /juubi-content\.js\?v=2/);
  assert.match(page, /app\.js\?v=juubi-1/);
  // The same functions the select screen uses, run on a small stand-in roster.
  const source = app.match(/function partnerOf[\s\S]*?\n}\n\nfunction canDragToTeam/)[0].replace(/\n\nfunction canDragToTeam$/, '');
  const byId = new Map(roster.map(fighter => [fighter.id, fighter]));
  const build = new Function('byId', 'teamLimit', `${source}; return { placeInTeam, pairedTeam, withPartner };`);
  const { placeInTeam, pairedTeam, withPartner } = build(byId, 3);
  const naruto = byId.get('/chars/uzumaki-naruto');
  assert.deepEqual(placeInTeam(['/chars/uzumaki-naruto'], byId.get(J)), [F, J, F], 'the Juubi replaces the squad');
  assert.deepEqual(placeInTeam([F, J, F], naruto, 1), ['/chars/uzumaki-naruto'], 'dropping someone on his team replaces all three');
  assert.deepEqual(pairedTeam([F, J]), [F, J, F]);
  assert.deepEqual(pairedTeam([F, '/chars/uzumaki-naruto']), ['/chars/uzumaki-naruto']);
  assert.deepEqual(withPartner(F), [F, J, F], 'removing any of the three removes all of them');
});

test('Wood Javelin: 15 piercing, and the next damaging skill of another Fission or the Juubi deals 5 more once', () => {
  const { game, top, juubi, bottom, sasuke, shikamaru } = battle();
  sasuke.modifiers.push({ until: 99, reduction: 15 });
  cast(game, top, 0, sasuke);
  assert.equal(sasuke.hp, 85, 'piercing gets past damage reduction');
  cast(game, juubi, 0, sasuke);
  assert.equal(sasuke.hp, 55, 'Cutting Sprigs 25 + 5');
  cast(game, bottom, 0, shikamaru);
  assert.equal(shikamaru.hp, 85);
  round(game);
  // The mark is used up: the other Fission's Javelin on Sasuke is 15 again.
  cast(game, bottom, 0, sasuke);
  assert.equal(sasuke.hp, 40);
});

test('Wood Javelin\'s mark is not used up by the Fission that threw it, and does not stack', () => {
  {
    const { game, top, bottom, sasuke } = battle();
    cast(game, top, 0, sasuke);
    cast(game, bottom, 0, sasuke);
    assert.equal(sasuke.hp, 100 - 15 - 20, 'the second Fission gets the bonus');
    round(game);
    cast(game, bottom, 0, sasuke);
    assert.equal(sasuke.hp, 65 - 15, 'its own mark gives it nothing');
  }
  {
    const { game, top, juubi, sasuke } = battle();
    cast(game, top, 0, sasuke);
    cast(game, juubi, 2, sasuke);
    assert.equal(sasuke.hp, 100 - 15 - 35, 'Laser 30 + 5 on the marked enemy');
  }
});

test('Juubi Cutting Sprigs: 25 piercing, and the Juubi heals 5 each time a Fission throws Wood Javelin at that enemy', () => {
  const { game, top, juubi, bottom, sasuke, shikamaru } = battle();
  juubi.hp = 50;
  cast(game, juubi, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  cast(game, top, 0, sasuke);
  cast(game, bottom, 0, shikamaru);
  assert.equal(juubi.hp, 55, 'only the Javelin on Sasuke heals');
  round(game);
  cast(game, top, 0, sasuke);
  assert.equal(juubi.hp, 55, 'the effect lasted 1 turn');
});

test('Spiked Flesh Barrier: a 15 Shield for 2 turns on the Fission and the Juubi, and Wood Javelin +5 while it holds', () => {
  const { game, top, juubi, bottom, sasuke } = battle();
  cast(game, top, 1, top);
  assert.equal(top.barriers.at(-1).points, 15);
  assert.equal(juubi.barriers.at(-1).points, 15);
  assert.ok(!bottom.barriers?.length, 'the other Fission gets none');
  round(game);
  cast(game, top, 0, sasuke);
  assert.equal(sasuke.hp, 80, '20 piercing while its Shield holds');
  assert.equal(engine.cooldownRemaining(game, top, 1), 2, 'cooldown 2: not on his next 2 turns');
  round(game);
  cast(game, top, 0, sasuke);
  assert.equal(sasuke.hp, 65, 'the Shield ended after 2 turns');
  // A broken Shield ends the bonus too.
  const second = battle();
  cast(second.game, second.top, 1, second.top);
  second.top.juubiSpikes.points = 0;
  round(second.game);
  cast(second.game, second.top, 0, second.sasuke);
  assert.equal(second.sasuke.hp, 85);
});

test('Ten-Tailed Beast Bomb: 15 damage reduction while gathering, then 35 piercing to all enemies', () => {
  const { game, juubi, sasuke, shikamaru, kiba } = battle();
  cast(game, juubi, 1, 'all enemies');
  assert.deepEqual(hps([sasuke, shikamaru, kiba]), [100, 100, 100]);
  engine.end(game);
  cast(game, sasuke, 0, juubi);
  assert.equal(juubi.hp, 100 - (30 - 15), 'Lion Combo 30 minus 15');
  engine.end(game);
  assert.deepEqual(hps([sasuke, shikamaru, kiba]), [65, 65, 65]);
  assert.equal(engine.cooldownRemaining(game, juubi, 1), 4);
});

test('Ten-Tailed Beast Bomb is an Action skill: a full stun on the Juubi stops it', () => {
  const { game, juubi, sasuke, shikamaru, kiba } = battle(['/chars/yamanaka-ino', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']);
  cast(game, juubi, 1, 'all enemies');
  engine.end(game);
  cast(game, sasuke, 1, juubi);
  engine.end(game);
  assert.deepEqual(hps([sasuke, shikamaru, kiba]), [100, 100, 100]);
});

test('Tailed Beast Bomb Laser: 30 piercing to one enemy and 10 piercing to the others (not an Untargetable one)', () => {
  const { game, juubi, sasuke, shikamaru, kiba } = battle();
  game.turn = 0;
  kiba.effects.invulnerable = { until: 5, value: true };
  cast(game, juubi, 2, sasuke);
  assert.deepEqual(hps([sasuke, shikamaru, kiba]), [70, 90, 100]);
  assert.equal(engine.cooldownRemaining(game, juubi, 2), 2, 'cooldown 1, counted from now');
});

test('Juubi Humanoid Transformation: from his 5th turn; second form face, +25 health, 5 health a turn for all three, Artillery', () => {
  const { game, top, juubi, bottom, sasuke } = battle();
  for (let turn = 0; turn < 4; turn++) {
    assert.deepEqual(engine.options(game, juubi, 3), [], `not on turn ${turn + 1}`);
    round(game);
  }
  juubi.hp = 40;
  top.hp = 50;
  bottom.hp = 0;
  cast(game, juubi, 3, juubi);
  assert.equal(juubi.juubiStage, 2);
  assert.equal(juubi.portraitKind, 'second-form');
  assert.ok(roster.find(fighter => fighter.id === J).images.some(image => image.kind === 'second-form'));
  assert.equal(juubi.hp, 65);
  assert.deepEqual(names(game, juubi), ['Juubi Cutting Sprigs', 'Ten-Tailed Beast Bomb', 'Tailed Beast Bomb Artillery',
    'Juubi Mature Transformation']);
  round(game);
  assert.deepEqual([juubi.hp, top.hp, bottom.hp], [70, 55, 0], 'living ones heal 5 at the start of their turn');
  // Artillery: 30 piercing now and 15 more to that enemy the next turn.
  cast(game, juubi, 2, sasuke);
  assert.equal(sasuke.hp, 70);
  round(game);
  assert.equal(sasuke.hp, 55);
});

function secondForm() {
  const setup = battle();
  for (let turn = 0; turn < 4; turn++) round(setup.game);
  cast(setup.game, setup.juubi, 3, setup.juubi);
  return setup;
}

test('Juubi Mature Transformation: after 3 turns in the second form; revives Fissions at 30, ends the healing, +5 damage', () => {
  const { game, top, juubi, bottom, sasuke, shikamaru, kiba } = secondForm();
  bottom.hp = 0;
  for (let turn = 0; turn < 3; turn++) {
    round(game);
    assert.equal(engine.skillFor(game, juubi, 3).name, 'Juubi Mature Transformation');
    if (turn < 2) assert.deepEqual(engine.options(game, juubi, 3), [], `not yet after ${turn + 1} turn(s)`);
  }
  assert.deepEqual(engine.options(game, juubi, 3), [juubi], 'usable after 3 turns in the second form');
  top.hp = 60;
  cast(game, juubi, 3, juubi);
  assert.equal(juubi.juubiStage, 3);
  assert.equal(juubi.portraitKind, 'third-form');
  assert.equal(bottom.hp, 30, 'the dead Fission is back with 30 health');
  assert.equal(engine.skillFor(game, juubi, 2).name, 'Ultra Massive Tailed Beast Bomb');
  round(game);
  assert.deepEqual([top.hp, bottom.hp], [60, 30], 'no more regeneration');
  assert.deepEqual(engine.options(game, juubi, 3), [], 'Juubi Mature Transformation is disabled');
  // +5 damage for the Juubi and the Fissions.
  cast(game, top, 0, shikamaru);
  assert.equal(shikamaru.hp, 80, 'Wood Javelin 15 + 5');
  cast(game, juubi, 0, kiba);
  assert.equal(kiba.hp, 70, 'Cutting Sprigs 25 + 5');
  // Ultra Massive Tailed Beast Bomb: next turn, 50 to one and 25 to the others, +5 to all per living Fission, +5 form.
  round(game);
  cast(game, juubi, 2, sasuke);
  assert.equal(sasuke.hp, 100);
  round(game);
  assert.deepEqual(hps([sasuke, shikamaru, kiba]), [100 - 65, 80 - 40, 70 - 40]);
  assert.equal(engine.cooldownRemaining(game, juubi, 2), 3);
});

test('Ultra Massive Tailed Beast Bomb counts the Fissions alive when it lands', () => {
  const { game, top, juubi, bottom, sasuke, shikamaru } = secondForm();
  for (let turn = 0; turn < 3; turn++) round(game);
  cast(game, juubi, 3, juubi);
  round(game);
  cast(game, juubi, 2, sasuke);
  top.hp = 0;
  bottom.hp = 0;
  round(game);
  assert.deepEqual(hps([sasuke, shikamaru]), [100 - 55, 100 - 30], 'no Fission alive: only the third form\'s 5');
});

test('both teams can be the Juubi\'s team, and each Juubi only answers to his own Fissions', () => {
  const game = engine.create([[F, J, F], [F, J, F]], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
  const [a1, aj] = game.teams[0];
  const [b1, bj] = game.teams[1];
  cast(game, a1, 0, b1);
  cast(game, aj, 0, b1);
  assert.equal(b1.hp, 100 - 15 - 30);
  engine.end(game);
  aj.hp = 50;
  cast(game, bj, 0, a1);
  cast(game, b1, 0, a1);
  assert.equal(aj.hp, 50, 'the other side\'s Cutting Sprigs heals the other Juubi only');
});

test('Rebirth of the Ten-Tails: an Akatsuki mission with kito\'s picture that unlocks the Juubi', () => {
  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/rebirth-of-the-ten-tails');
  assert.equal(mission.name, 'Rebirth of the Ten-Tails');
  assert.deepEqual(mission.requirements, ['Rank: At least Akatsuki']);
  assert.deepEqual(mission.unlocks, [J]);
  assert.deepEqual(mission.together, [['/chars/gedo-mazo'], ['/chars/ten-tailed-obito-(s)']]);
  assert.equal(globalThis.shinobiRoster.art[mission.image.asset], 'art/juubi/mission.jpg');
  assert.deepEqual(missions.required(J).map(entry => entry.name), ['Rebirth of the Ten-Tails']);
});

test('the news post shows both kits, the mission picture and the whole-team rule', () => {
  const news = fs.readFileSync(path.join(__dirname, '../shinobi-juubi-news.cjs'), 'utf8');
  assert.match(news, /6a211c110000000000000092/);
  assert.match(news, /\{ type: 'character', id: '\/chars\/juubi', allSkills: true, newDrop: true \}/);
  assert.match(news, /\{ type: 'character', id: '\/chars\/ten-tails-fission', allSkills: true \}/);
  assert.match(news, /href: '\/shinobi-missions\?mission=rebirth-of-the-ten-tails'/);
  assert.match(news, /fills your whole team/);
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(server, /require\('\.\/shinobi-juubi-news\.cjs'\)\(newsPostsCollection, appStateCollection, ObjectId\)/);
  const ids = fs.readdirSync(path.join(__dirname, '..')).filter(file => /^shinobi-.*news\.cjs$/.test(file))
    .map(file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').match(/const id = '([0-9a-f]+)'/)?.[1]).filter(Boolean);
  assert.equal(ids.filter(id => id === '6a211c110000000000000092').length, 1, 'the post id is its own');
});

test('the Cutting Sprigs update has its own news post showing the changed skill', () => {
  const news = fs.readFileSync(path.join(__dirname, '../shinobi-juubi-cutting-sprigs-news.cjs'), 'utf8');
  assert.match(news, /6a211c110000000000000094/);
  assert.match(news, /\{ type: 'character', id: '\/chars\/juubi', skills: \['Juubi Cutting Sprigs'\] \}/);
  assert.match(news, /25 piercing damage/);
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(server, /require\('\.\/shinobi-juubi-cutting-sprigs-news\.cjs'\)\(newsPostsCollection, appStateCollection, ObjectId\)/);
  const juubi = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/juubi');
  assert.match(juubi.skills[0].description, /^Deals 25 piercing damage to one enemy\./);
});
