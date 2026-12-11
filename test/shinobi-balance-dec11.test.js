'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// Loads the battle engine the same way the Shinobi router does, without the web server.
const repo = path.resolve(__dirname, '..');
const arena = path.join(repo, '.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-edits.js',
  'combat-kits.js', 'combat.js', 'missions.js', 'roles.js', 'effect-tips.js']) {
  require(path.join(arena, file));
}

const engine = globalThis.ShinobiCombat;
const roster = globalThis.shinobiRoster.roster;
const team = (...ids) => ids.map(id => '/chars/' + id);
const fighter = id => roster.find(entry => entry.id === '/chars/' + id);
const skillOf = (id, name) => fighter(id).skills.find(skill => skill.name === name);
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const pass = game => { engine.end(game); engine.end(game); };
// Plays back the given rolls, then 0.5 forever.
const rolls = (...values) => () => values.length ? values.shift() : 0.5;
const battle = (mine, random = () => 0.5) => engine.create([
  team(mine, 'uzumaki-naruto', 'haruno-sakura'),
  team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
], random);

test('Tenten: Endless Arsenal replaces Twin Rising Dragons and costs taijutsu plus random', () => {
  const tenten = fighter('tenten');
  assert.equal(tenten.skills[0].name, 'Weapon Scroll: Endless Arsenal');
  assert.ok(!tenten.skills.some(skill => skill.name === 'Twin Rising Dragons'));
  assert.equal(tenten.skills[4].name, 'Weapon Scroll: Single Volley');
  const game = battle('tenten');
  assert.deepEqual(engine.skillCosts(game, game.teams[0][0], 0), ['taijutsu', 'random']);
});

test('Tenten: Endless Arsenal throws 4 weapons a turn for 2 turns and lists each weapon that hit', () => {
  // Every roll of 0.5 aims at the middle enemy and draws a Kunai (5 damage).
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [, hinata] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  assert.equal(hinata.hp, 80);
  const icon = engine.statuses(game, hinata).find(status => status.name === 'Weapon Scroll: Endless Arsenal');
  assert.deepEqual(icon.lines, ['Hit this turn by: Kunai x4.']);
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Single Volley');

  pass(game);
  assert.equal(hinata.hp, 60, 'second turn of throws');
  assert.deepEqual(engine.skillCosts(game, tenten, 0), ['taijutsu'], 'Single Volley costs 1 taijutsu');
  cast(game, tenten, 0, 'all enemies');
  assert.equal(hinata.hp, 40, 'Single Volley throws one more round');
  assert.deepEqual(engine.statuses(game, hinata).find(status => status.name === 'Weapon Scroll: Endless Arsenal').lines,
    ['Hit this turn by: Kunai x8.'], 'the icon lists everything that hit this turn');

  pass(game);
  assert.equal(hinata.hp, 40, 'no third turn of throws');
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Endless Arsenal');
});

test('Tenten: each turn of throws that hits an enemy adds a Twin Rising Dragons Trap stack', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  pass(game);
  cast(game, tenten, 0, 'all enemies');
  pass(game);
  // 3 volleys hit Hinata: Trap deals 15 + 3 x 5 to her and 15 to the others.
  cast(game, tenten, 1, 'all enemies');
  assert.equal(sasuke.hp, 85);
  assert.equal(hinata.hp, 10);
});

test('Tenten: during Full Release, Endless Arsenal lasts 3 turns', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [, hinata] = game.teams[1];
  cast(game, tenten, 2, tenten);
  pass(game);
  cast(game, tenten, 0, 'all enemies');
  pass(game);
  pass(game);
  assert.equal(hinata.hp, 40, '3 turns of 20 damage');
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Single Volley');
  pass(game);
  assert.equal(hinata.hp, 40);
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Endless Arsenal');
});

test('Tenten: the mace stuns physical and chakra skills for 1 turn', () => {
  // Aim at the first enemy, then roll a mace; the other throws aim at the middle enemy with kunai.
  const game = battle('tenten');
  game.random = rolls(0, 0.97);
  const [tenten] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  assert.equal(sasuke.hp, 82);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['physical', 'chakra']);
  assert.deepEqual(engine.statuses(game, sasuke).find(status => status.name === 'Weapon Scroll: Endless Arsenal').lines,
    ['Hit this turn by: Mace.']);
});

test('Young Kushina: Fierce Punch no longer stuns and Dropping Kick stuns non-mental skills', () => {
  const game = battle('young-kushina');
  const [kushina] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, kushina, 2, sasuke);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['non-mental']);
  pass(game);
  cast(game, kushina, 1, hinata);
  assert.equal(hinata.hp, 70, '30 right after Dropping Kick');
  assert.equal(engine.effect(game, hinata, 'stun'), undefined);
  assert.equal(skillOf('young-kushina', 'Dropping Kick').cooldown, '2');
});

test('Young Nagato (S): Air Bullets deals 40 during Rinnegan Dominion', () => {
  const game = battle('young-nagato-(s)');
  const [nagato] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, nagato, 0, nagato);
  pass(game);
  cast(game, nagato, 1, sasuke);
  assert.equal(sasuke.hp, 60);
});

test('Shinobi War Might Guy (S): Hurricane deals 40, and Morning Peacock is not blocked by its cooldown', () => {
  const game = battle('shinobi-war-might-guy-(s)');
  const [guy] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, guy, 1, sasuke);
  assert.equal(sasuke.hp, 60);
  pass(game);
  assert.equal(engine.skillName(guy, 1, game), 'Morning Peacock');
  assert.equal(engine.cooldownRemaining(game, guy, 1), 0);
  assert.equal(skillOf('shinobi-war-might-guy-(s)', 'Daytime Tiger').cooldown, '3');
});

test('Shinobi War A (S): dodge stacks cap at 4 for 10% each and reset when A is stunned', () => {
  const game = engine.create([
    team('shinobi-alliance-a-(s)', 'uzumaki-naruto', 'haruno-sakura'),
    team('young-kushina', 'hyuuga-hinata', 'inuzuka-kiba'),
  ], () => 0.5);
  const [a] = game.teams[0];
  const [kushina, hinata] = game.teams[1];
  cast(game, a, 0, a);
  // Lightning Straight, Shocking Rush and Vertical Lightning Chop in turn, one each turn.
  for (let round = 0; round < 6; round++) {
    pass(game);
    hinata.hp = 100;
    cast(game, a, round % 3, hinata);
  }
  assert.equal(a.allianceDodgeStacks, 4);
  assert.equal(engine.effect(game, a, 'allianceLightningDodge'), 0.4);
  engine.end(game);
  game.random = () => 0.99; // Dropping Kick isn't dodged
  cast(game, kushina, 2, a);
  assert.equal(a.allianceDodgeStacks, 0);
  assert.equal(engine.effect(game, a, 'allianceLightningDodge'), undefined);
});

test('Shinobi War Tsunade (S): the empowered seal heals 30 and gives 1 chakra, and keeps its cooldown', () => {
  const game = battle('shinobi-alliance-tsunade-(s)');
  const [tsunade] = game.teams[0];
  cast(game, tsunade, 2, tsunade);
  assert.equal(tsunade.tsunadeEmpowered, true);
  tsunade.hp = 50;
  pass(game);
  pass(game);
  pass(game);
  const before = Object.values(game.chakra[0]).reduce((sum, value) => sum + value, 0);
  assert.equal(engine.cooldownRemaining(game, tsunade, 2), 0);
  cast(game, tsunade, 2, tsunade);
  assert.equal(tsunade.hp, 80);
  assert.equal(Object.values(game.chakra[0]).reduce((sum, value) => sum + value, 0), before + 1);
  assert.ok(engine.cooldownRemaining(game, tsunade, 2) > 0);
});

test('Twin Dragons Might Guy: the passive no longer lowers Dragon’s Wings’ cooldown', () => {
  assert.match(skillOf('twin-dragons-might-guy', 'Dragon’s Wings').description, /cannot be lowered/);
  assert.equal(skillOf('twin-dragons-might-guy', 'Dragon’s Wings').cooldown, '4');
});

test('Edo Tensei Wood Style Madara (S): Great Forest Fire stacks up to 3 times', () => {
  const game = battle('et-mokuton-madara-(s)');
  const [madara] = game.teams[0];
  cast(game, madara, 0, 'all enemies');
  madara.effects.deepForest.until = game.turn + 99; // keep Deep Forest up for the whole test
  for (let round = 0; round < 5; round++) {
    pass(game);
    pass(game);
    cast(game, madara, 1, 'all enemies');
  }
  assert.equal(game.recurring.filter(entry => entry.source === madara && entry.greatForestFire).length, 3);
});

test('Shinobi War Ohnoki (S): Massive Cube deals 30 with the golem, and Skyscraper turns into Reconstruction', () => {
  const game = battle('shinobi-alliance-ohnoki-(s)');
  const [ohnoki] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, ohnoki, 2, 'all enemies');
  assert.equal(sasuke.hp, 70);
  pass(game);
  cast(game, ohnoki, 3, hinata);
  pass(game);
  assert.equal(engine.skillName(ohnoki, 3, game), 'Dust Release: Reconstruction');
  ohnoki.hp = 50;
  ohnoki.stoneGolem = 0;
  ohnoki.effects.weakness = { until: game.turn + 9, value: 10 };
  cast(game, ohnoki, 3, ohnoki);
  assert.equal(ohnoki.hp, 70);
  assert.equal(ohnoki.stoneGolem, 25);
  assert.equal(engine.effect(game, ohnoki, 'weakness'), undefined);
  assert.equal(engine.skillName(ohnoki, 3, game), 'Dust Release: Skyscraper');
  assert.ok(engine.cooldownRemaining(game, ohnoki, 5) > 0, 'Reconstruction has its own cooldown');
});

test('Edo Tensei Yugito (S): Rage Punch finishes enemies at 15 health and Rinnegan Awareness keeps her stacks', () => {
  const game = battle('edo-tensei-yugito-(s)');
  const [yugito] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, yugito, 0, sasuke);
  pass(game);
  assert.equal(yugito.yugitoStreak, 1);
  cast(game, yugito, 3, yugito);
  pass(game);
  assert.equal(yugito.yugitoStreak, 1, 'kept through the turn she used Rinnegan Awareness');
  hinata.hp = 40;
  cast(game, yugito, 2, hinata);
  assert.equal(hinata.hp, 0, '40 - 25 leaves 15, which Rage Punch finishes');
});

test('Shinobi War Kankuro (S): Puppet Mastery regains 5 a turn, and Sasori deals 5 more', () => {
  const game = battle('shinobi-alliance-kankuro-(s)');
  const [kankuro] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, kankuro, 0, kankuro);
  kankuro.puppetMastery = 10;
  pass(game);
  assert.equal(kankuro.puppetMastery, 15);
  cast(game, kankuro, 1, 'all enemies');
  assert.equal(sasuke.hp, 80);
  for (let round = 0; round < 4; round++) pass(game);
  assert.equal(kankuro.puppetMastery, 25);
});

test('every reworked character is unlocked again through its mission, at Sannin rank or below', () => {
  const missions = globalThis.ShinobiMissions;
  const reworked = {
    tenten: '/mission/the-weapon-scroll',
    'young-kushina': '/mission/red-hot-habanero',
    'young-nagato-(s)': '/mission/the-young-rinnegan-bearer',
    'shinobi-war-might-guy-(s)': '/mission/the-blue-beast-of-the-leaf',
    'shinobi-alliance-a-(s)': '/mission/the-speed-of-lightning',
    'shinobi-alliance-tsunade-(s)': "/mission/hashirama's-granddaughter",
    'twin-dragons-might-guy': '/mission/the-twin-dragons',
    'et-mokuton-madara-(s)': '/mission/the-forest-reborn',
    'shinobi-alliance-ohnoki-(s)': '/mission/the-will-of-stone',
    'edo-tensei-yugito-(s)': '/mission/yugito,-the-path-of-pain',
    'shinobi-alliance-kankuro-(s)': '/mission/the-new-puppet-master',
  };
  for (const [slug, id] of Object.entries(reworked)) {
    const mission = missions.missions.find(entry => entry.id === id);
    assert.ok(mission, id);
    assert.ok(mission.unlocks.includes('/chars/' + slug), id);
    assert.ok(missions.missionOnlyCharacters.has('/chars/' + slug), slug);
    assert.ok(missions.newCharacters.has('/chars/' + slug), slug);
    if (slug !== 'tenten') assert.equal(mission.progressKey, id + '-rework-dec11', 'progress starts over');
    // Wood Style Madara's mission was already a Jinchuuriki mission.
    if (slug !== 'et-mokuton-madara-(s)') assert.ok(missions.rankOf(mission) <= 6, `${id} is Sannin or below`);
  }
  const scroll = missions.missions.find(entry => entry.id === '/mission/the-weapon-scroll');
  assert.equal(missions.rankOf(scroll), 1, 'Genin');
  assert.match(fighter('tenten').unlock, /The Weapon Scroll/);
});

test('reworked characters get roles that match their new skills', () => {
  const roleOf = slug => globalThis.ShinobiRoles.role(fighter(slug));
  assert.equal(roleOf('shinobi-alliance-kankuro-(s)'), 'Protector');
  assert.equal(roleOf('edo-tensei-yugito-(s)'), 'Assassin');
  assert.equal(roleOf('young-kushina'), 'Hybrid');
  assert.equal(roleOf('young-nagato-(s)'), 'Controller');
});

test('Edo Tensei Rinnegan Madara keeps The Second Meteor as it was', () => {
  const madara = roster.find(entry => entry.skills.some(skill => skill.name === 'The Second Meteor'));
  assert.ok(madara);
  assert.ok(!fs.readFileSync(path.join(arena, 'balance-pass-content.js'), 'utf8').includes('Second Meteor'));
});

test('the balance news post shows every changed character with real skill names', async () => {
  const saved = [];
  const news = { updateOne: async (_query, update) => saved.push(update.$set) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-balance-pass-dec11-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  const changes = saved[0].blocks.filter(block => block.type === 'character');
  assert.equal(changes.length, 11);
  for (const change of changes) {
    const entry = roster.find(candidate => candidate.id === change.id);
    assert.ok(entry, change.id);
    assert.ok(change.skills.length <= 8);
    for (const name of change.skills) assert.ok(entry.skills.some(skill => skill.name === name), `${entry.name}: ${name}`);
  }
  assert.ok(!saved[0].paragraphs.join(' ').includes('Second Meteor'));
});
