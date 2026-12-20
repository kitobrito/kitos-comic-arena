'use strict';

// Gedo Mazo: Titan Statue (Dormant) and (Awakened), Phantom Dragons stacks, the awakened skills, his Akatsuki
// mission and his news post.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/gedo-mazo';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  const [[gedo, naruto, sakura], [sasuke, shikamaru, kiba]] = game.teams;
  return { game, gedo, naruto, sakura, sasuke, shikamaru, kiba };
}
const names = (game, unit) => [0, 1, 2, 3].map(index => engine.skillFor(game, unit, index).name);
const cast = (game, unit, index, target) => assert.ok(engine.cast(game, unit, index, target, { prepaid: true }),
  `${unit.fighter.name} uses ${engine.skillFor(game, unit, index).name}`);
const round = game => { engine.end(game); engine.end(game); };
// Both allies die (to Phantom Dragons on Naruto at 15 health, then Sakura by other means): 3 + 0 stacks.
function awakened(stacks = 3) {
  const b = battle();
  b.gedo.gedoStacks = stacks - 3;
  b.naruto.hp = 15;
  b.sakura.hp = 0;
  cast(b.game, b.gedo, 0, b.naruto);
  return b;
}

test('Gedo Mazo has the six skills of the sheet with their costs, and sits right before Juubi - Ten-Tails', () => {
  const roster = globalThis.shinobiRoster.roster;
  const index = roster.findIndex(fighter => fighter.id === id);
  const fighter = roster[index];
  // kito (December 20): Gedo Mazo comes right before the Ten-Tails, after the nine tailed beasts.
  assert.equal(roster[index - 1].id, '/chars/kurama');
  assert.equal(roster[index + 1].id, '/chars/juubi');
  assert.equal(fighter.unlock, 'Mission: The Demonic Statue of the Outer Path');
  assert.deepEqual(fighter.skills.map(skill => skill.name), ['Phantom Dragons Nine Consuming Seal', 'Shockwave Cataclysm',
    'Lightning Apocalypse', 'Titan Statue (Dormant)', 'Titan Statue (Awakened)', 'Demonic Statue Chains']);
  assert.deepEqual(fighter.skills.map(skill => skill.cooldown), ['None', 'Duration +2 turns', '2', 'None', 'None', 'None']);
  const { game, gedo } = battle();
  assert.deepEqual([0, 1, 2].map(index => engine.skillCosts(game, gedo, index)),
    [['random'], ['random', 'random', 'random'], ['ninjutsu', 'ninjutsu', 'random']]);
  assert.deepEqual(names(game, gedo), fighter.skills.slice(0, 4).map(skill => skill.name));
  for (const file of ['portrait', 'mission', 'phantom-dragons-nine-consuming-seal', 'shockwave-cataclysm', 'lightning-apocalypse',
    'titan-statue-dormant', 'titan-statue-awakened', 'demonic-statue-chains']) {
    assert.ok(fs.existsSync(path.join(__dirname, `../.shinobi-arena/art/gedo-mazo/${file}.jpg`)), file);
  }
  assert.equal(globalThis.ShinobiRoles.of?.(fighter) ?? 'Scaler', 'Scaler');
});

test('Dormant: enemies cannot target him, and only Phantom Dragons can be used, on an ally', () => {
  const { game, gedo, naruto, sakura, sasuke } = battle();
  assert.deepEqual(engine.options(game, gedo, 0), [naruto, sakura]);
  for (const index of [1, 2, 3]) assert.deepEqual(engine.options(game, gedo, index), [], `skill ${index}`);
  engine.end(game);
  assert.ok(!engine.options(game, sasuke, 0).includes(gedo), 'Lion Combo cannot target him');
  const shikamaru = game.teams[1][1];
  cast(game, shikamaru, 1, 'all enemies');
  assert.equal(gedo.hp, 100, 'Shadow-Neck Bind does not reach him');
});

test('Dormant: he ignores everything, Bypassing skills, ally help and effects that land later included', () => {
  const { game, gedo, naruto, sakura } = battle(['/chars/uchiha-obito-(s)', '/chars/yamanaka-ino', '/chars/inuzuka-kiba']);
  assert.ok(!engine.options(game, sakura, 1).includes(gedo), 'Cure (ally heal) cannot target him');
  assert.ok(engine.options(game, sakura, 1).includes(naruto));
  engine.end(game);
  const [obito, ino] = game.teams[1];
  assert.ok(!engine.options(game, obito, 0).includes(gedo), 'Wood Style Absorb (Bypassing) cannot target him');
  assert.ok(!engine.options(game, obito, 2).includes(gedo), 'Blast Wave Wild Dance (Bypassing affliction) cannot target him');
  // Mind Body Disturbance's random 20 Bypassing damage to another enemy never lands on him.
  for (let tries = 0; tries < 5; tries++) {
    const g = battle(['/chars/yamanaka-ino', '/chars/uchiha-sasuke', '/chars/inuzuka-kiba']);
    engine.end(g.game);
    cast(g.game, g.game.teams[1][0], 0, g.naruto);
    assert.equal(g.gedo.hp, 100);
  }
  assert.ok(ino);
  // Once awake he can be targeted like anyone else.
  const awake = awakened(1);
  engine.end(awake.game);
  assert.ok(engine.options(awake.game, awake.sasuke, 0).includes(awake.gedo));
});

test('Phantom Dragons: 15 affliction damage and a stun through the ally\'s next turn, 1 stack, or 3 if the ally dies', () => {
  const { game, gedo, naruto, sakura } = battle();
  cast(game, gedo, 0, naruto);
  assert.equal(naruto.hp, 85);
  assert.equal(gedo.gedoStacks, 1);
  round(game);
  assert.ok([0, 1, 2, 3].every(index => !engine.options(game, naruto, index).length), 'Naruto is stunned on his turn');
  round(game);
  assert.ok(engine.options(game, naruto, 0).length, 'and free again after it');
  sakura.hp = 10;
  cast(game, gedo, 0, sakura);
  assert.equal(sakura.hp, 0);
  assert.equal(gedo.gedoStacks, 4);
  assert.ok(!gedo.gedoAwakened, 'Naruto still lives');
});

test('Awakening: when the last ally dies, 1 random chakra and 5 Shield per stack, and the swaps', () => {
  const b = battle();
  b.gedo.gedoStacks = 2;
  b.sakura.hp = 0;
  b.naruto.hp = 15;
  const before = Object.values(b.game.chakra[0]).reduce((a, n) => a + n, 0);
  cast(b.game, b.gedo, 0, b.naruto);
  assert.ok(b.gedo.gedoAwakened);
  assert.equal(b.gedo.gedoStacks, 5, 'the 3 stacks from killing Naruto count');
  assert.equal(b.gedo.shields, 25);
  assert.equal(Object.values(b.game.chakra[0]).reduce((a, n) => a + n, 0), before + 1, 'gained 1 (the cost was prepaid)');
  assert.deepEqual(names(b.game, b.gedo), ['Demonic Statue Chains', 'Shockwave Cataclysm', 'Lightning Apocalypse',
    'Titan Statue (Awakened)']);
  engine.end(b.game);
  assert.ok(engine.options(b.game, b.sasuke, 0).includes(b.gedo), 'targetable once awake');
});

test('Awakening also happens when the enemy kills his allies', () => {
  const { game, gedo, naruto, sakura, sasuke } = battle();
  gedo.gedoStacks = 1;
  engine.end(game);
  sakura.hp = 0;
  naruto.hp = 20;
  cast(game, sasuke, 0, naruto);
  assert.equal(naruto.hp, 0);
  assert.ok(gedo.gedoAwakened);
  assert.equal(gedo.shields, 5);
});

test('Shockwave Cataclysm stuns all enemies for a turn per stack, with that duration + 2 as its cooldown', () => {
  const { game, gedo, sasuke, kiba } = awakened(2);
  round(game);
  cast(game, gedo, 1, 'all enemies');
  // Cooldown 2 + 2 stacks (cooldownRemaining counts the current turn too, as for every skill).
  assert.equal(engine.cooldownRemaining(game, gedo, 1), 5);
  engine.end(game);
  assert.deepEqual(engine.options(game, sasuke, 0), [], 'stunned turn 1');
  engine.end(game);
  engine.end(game);
  assert.deepEqual(engine.options(game, kiba, 0), [], 'stunned turn 2');
  engine.end(game);
  engine.end(game);
  assert.ok(engine.options(game, sasuke, 0).length, 'free on turn 3');
});

test('Lightning Apocalypse: 5 piercing + 10 per stack to the enemy team, passing over Untargetable enemies', () => {
  const { game, gedo, sasuke, shikamaru, kiba } = awakened(3);
  round(game);
  engine.end(game);
  cast(game, sasuke, 3, sasuke);
  engine.end(game);
  cast(game, gedo, 2, 'all enemies');
  assert.deepEqual([sasuke.hp, shikamaru.hp, kiba.hp], [100, 65, 65], 'Untargetable Sasuke is passed over');
  assert.equal(engine.cooldownRemaining(game, gedo, 2), 3);
});

test('Lightning Apocalypse: no stack limit, with no Bypassing class but still Uncounterable and Unreflectable', () => {
  const { game, gedo, shikamaru } = awakened(12);
  round(game);
  cast(game, gedo, 2, 'all enemies');
  assert.equal(shikamaru.hp, 0, '5 + 10 x 12 = 125 damage');
  const skill = globalThis.shinobiRoster.roster.find(entry => entry.id === id).skills
    .find(entry => entry.name === 'Lightning Apocalypse');
  assert.doesNotMatch(skill.description, /ignores invulnerability/);
  assert.match(skill.description, /cannot be countered or reflected/);
  const terms = require('../scripts/shinobi-terms.js');
  const shown = terms.newSkill(skill);
  assert.doesNotMatch(shown.classes, /Bypassing/);
  assert.match(shown.classes, /Uncounterable/);
  assert.match(shown.classes, /Unreflectable/);
  assert.doesNotMatch(shown.description, /Bypassing|invulnerab/i);
});

test('the Lightning Apocalypse news post shows the changed skill and is published at startup', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-gedo-lightning-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000086');
  assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id, skills: ['Lightning Apocalypse'] }]);
  const text = saved[0].paragraphs.join(' ');
  assert.match(text, /no longer reaches Untargetable enemies/);
  assert.match(text, /cannot be countered or reflected/);
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-gedo-lightning-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-gedo-lightning-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000086'));
  assert.deepEqual(others, []);
});

test('Demonic Statue Chains: 20 affliction and 1 stolen chakra each turn for 2 turns, once per enemy', () => {
  const { game, gedo, sasuke, shikamaru } = awakened(3);
  round(game);
  const mine = () => Object.values(game.chakra[0]).reduce((a, n) => a + n, 0);
  const before = mine();
  cast(game, gedo, 0, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.equal(mine(), before + 1, 'stole 1 (the cost was prepaid)');
  engine.end(game);
  engine.end(game);
  assert.equal(sasuke.hp, 60, 'second turn');
  assert.ok(!engine.options(game, gedo, 0).includes(sasuke), 'already affected');
  assert.ok(engine.options(game, gedo, 0).includes(shikamaru));
  round(game);
  assert.equal(sasuke.hp, 60, 'over after 2 turns');
  assert.ok(engine.options(game, gedo, 0).includes(sasuke), 'can be used again');
});

test('Demonic Statue Chains steals 3 chakra from the team when it kills, and ends if Gedo Mazo is stunned', () => {
  const { game, gedo, sasuke, shikamaru } = awakened(3);
  round(game);
  sasuke.hp = 15;
  const theirs = () => Object.values(game.chakra[1]).reduce((a, n) => a + n, 0);
  const before = theirs();
  cast(game, gedo, 0, sasuke);
  assert.equal(sasuke.hp, 0);
  assert.equal(before - theirs(), 3);
  // Gedo Mazo stunned before the second hit: the chains end.
  const b = awakened(3);
  round(b.game);
  cast(b.game, b.gedo, 0, b.shikamaru);
  engine.end(b.game);
  b.gedo.effects.stun = { until: b.game.turn + 1, value: ['all'] };
  engine.end(b.game);
  assert.equal(b.shikamaru.hp, 80);
});

test('his Akatsuki mission needs Obito (S) or War Tobi and a Reanimated Madara on the same team, 6 wins in a row', () => {
  const missions = globalThis.ShinobiMissions;
  const mission = missions.missions.find(entry => entry.unlocks.includes(id));
  assert.equal(mission.name, 'The Demonic Statue of the Outer Path');
  assert.equal(missions.rankOf(mission), 8, 'Akatsuki');
  assert.equal(mission.rules[0].type, 'streak');
  assert.equal(mission.rules[0].goal, 6);
  assert.deepEqual(mission.displayObjectives, ['Win 6 battles in a row with Uchiha Obito (S) or Obito Uchiha (Shinobi War) and any Madara Uchiha (Reanimated) on the same team.']);
  assert.ok(missions.newCharacters.has(id));
  const all = mission.together.flat();
  assert.ok(all.every(fighter => engine.ready.has(fighter)), 'every named character exists');
  const profile = globalThis.ShinobiProfile;
  globalThis.ShinobiProfile = { account: { level: 41 }, save() {} };
  const result = (winner, team) => missions.record({ winner, startingTeams: [team, []], missionActions: [] });
  try {
    result(0, ['/chars/uchiha-obito-(s)', '/chars/uzumaki-naruto']);
    assert.equal(missions.count(mission, 0), 0, 'Obito alone does not count');
    result(0, ['/chars/et-mokuton-madara-(s)']);
    assert.equal(missions.count(mission, 0), 0, 'Madara alone does not count');
    result(0, ['/chars/uchiha-obito-(s)', '/chars/edo-tensei-rinnegan-madara-(s)']);
    result(0, ['/chars/shinobi-war-tobi-(s)', '/chars/edo-tensei-susanoo-madara-(s)']);
    assert.equal(missions.count(mission, 0), 2);
    result(1, ['/chars/shinobi-war-tobi-(s)', '/chars/edo-tensei-sharingan-madara-(s)']);
    assert.equal(missions.count(mission, 0), 0, 'a loss ends the streak');
    for (let win = 0; win < 6; win++) result(0, ['/chars/shinobi-war-tobi-(s)', '/chars/et-mokuton-madara-(s)']);
    assert.ok(missions.owned(id));
  } finally {
    globalThis.ShinobiProfile = profile;
  }
});

test('the news post shows all his skills, the mission picture linked to the mission, and is published at startup', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-gedo-mazo-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c110000000000000081');
  const { blocks, paragraphs } = saved[0];
  assert.deepEqual(blocks.filter(block => block.type === 'character'),
    [{ type: 'character', id, allSkills: true, newDrop: true }]);
  assert.ok(blocks.some(block => block.href === '/shinobi-missions?mission=the-demonic-statue-of-the-outer-path' &&
    block.src === '/shinobi/art/gedo-mazo/mission.jpg'));
  const text = paragraphs.join(' ');
  assert.match(text, /ignore all skills and effects/);
  assert.match(text, /Update: Titan Statue \(Dormant\) now makes Gedo Mazo ignore everything/);
  for (const skill of globalThis.shinobiRoster.roster.find(entry => entry.id === id).skills) {
    assert.ok(text.includes(skill.name.replace(' Nine Consuming Seal', '')), skill.name);
  }
  assert.ok(!/ [-–—] /.test(text), 'no dashes');
  const root = path.join(__dirname, '..');
  assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-gedo-mazo-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-gedo-mazo-news.cjs')
    .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000081'));
  assert.deepEqual(others, []);
});
