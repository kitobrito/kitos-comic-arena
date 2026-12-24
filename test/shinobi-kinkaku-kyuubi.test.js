'use strict';

// Kinkaku (Edo Tensei Kyuubi): his kit sheet, Passive: Kyuubi Rage (rage from new and recurring damage, from enemies
// he targets, the loss on a turn without a new skill, and the destructible defense it gives), and the three skills
// that consume rage (Blazing Tail Swipe, Fire Whip and Wide-Area Taunt).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/kinkaku-edo-tensei-kyuubi';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']) {
  const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'], enemies], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
  const [kinkaku, naruto, sakura] = game.teams[0];
  const [sasuke, shikamaru, kiba] = game.teams[1];
  return { game, kinkaku, naruto, sakura, sasuke, shikamaru, kiba };
}
const cast = (game, unit, index, target) => assert.ok(engine.cast(game, unit, index, target, { prepaid: true }),
  `${unit.fighter.name} uses ${engine.skillFor(game, unit, index).name}`);
const rage = unit => unit.kinkakuRage;

test('Kinkaku has the five skills of the sheet, with their costs, cooldowns, classes and pictures', () => {
  const roster = globalThis.shinobiRoster.roster;
  const index = roster.findIndex(fighter => fighter.id === id);
  const fighter = roster[index];
  assert.equal(roster[index - 1].id, '/chars/edo-tensei-ginkaku-(s)', 'right after the Gold and Silver Brothers');
  assert.equal(fighter.name, 'Kinkaku (Edo Tensei Kyuubi)');
  assert.equal(fighter.unlock, 'Mission: The Nine-Tailed Gold Horn');
  assert.deepEqual(fighter.skills.map(skill => skill.name),
    ['Blazing Tail Swipe', 'Burning Chakra Claw', 'Fire Whip', 'Wide-Area Taunt', 'Passive: Kyuubi Rage']);
  assert.deepEqual(fighter.skills.map(skill => skill.cooldown), ['None', 'None', '1', '3', 'None']);
  assert.deepEqual(fighter.skills.map(skill => skill.classes), ['Physical, Instant, Melee, Affliction.',
    'Chakra, Ranged, Instant.', 'Chakra, Instant, Ranged.', 'Mental, Ranged, Instant.', 'Passive, Instant.']);
  const { game, kinkaku } = battle();
  assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, kinkaku, slot)),
    [['taijutsu', 'random'], ['bloodline'], ['bloodline', 'random'], ['random', 'random']]);
  assert.equal(kinkaku.hp, 100);
  assert.equal(rage(kinkaku), 0);
  const { missions, rankOf, owned } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.id === '/mission/the-nine-tailed-gold-horn');
  assert.equal(rankOf(mission), 7, 'Jinchuuriki rank');
  assert.equal(mission.category, 'Tales Missions');
  assert.deepEqual(mission.unlocks, [id]);
  assert.deepEqual(mission.rules, [{ type: 'streak', goal: 6,
    fighters: ['/chars/edo-tensei-kinkaku-(s)', '/chars/edo-tensei-ginkaku-(s)'] }]);
  assert.equal(owned(id), false, 'locked until his mission is done');
  for (const file of ['portrait.jpg', 'mission.jpg', 'blazing-tail-swipe.png', 'burning-chakra-claw.png', 'fire-whip.png',
    'wide-area-taunt.png', 'kyuubi-rage.png']) {
    assert.ok(fs.existsSync(path.join(__dirname, `../.shinobi-arena/art/kinkaku-kyuubi/${file}`)), file);
  }
});

test('Rage: 25 from new damage (10 for a skill\'s extra hits), 10 from recurring damage, 10 per enemy he targets, -35 on an idle turn', () => {
  const { game, kinkaku, sasuke, shikamaru, kiba } = battle();
  engine.end(game);
  // Sasuke's Lion Combo: new damage.
  cast(game, sasuke, 0, kinkaku);
  assert.equal(rage(kinkaku), 25);
  // Kiba's Double Headed Wolf hits all enemies now (25 more) and again on Kiba's next 2 turns (recurring).
  cast(game, kiba, 1, 'all enemies');
  assert.equal(rage(kinkaku), 50);
  engine.end(game);
  // Burning Chakra Claw reaches 3 enemies: +30.
  cast(game, kinkaku, 1, 'all enemies');
  assert.equal(rage(kinkaku), 80);
  assert.deepEqual([sasuke.hp, shikamaru.hp, kiba.hp], [90, 90, 90]);
  engine.end(game);
  // The wolf's recurring hit, soaked up by his rage Shield, still gives 10.
  assert.equal(rage(kinkaku), 90);
  engine.end(game);
  // His turn without a new skill: -35 at its end.
  engine.end(game);
  assert.equal(rage(kinkaku), 65);
  // Rage stays between 0 and 100.
  kinkaku.kinkakuRage = 95;
  cast(game, sasuke, 0, kinkaku);
  assert.equal(rage(kinkaku), 100);
  kinkaku.kinkakuRage = 20;
  engine.end(game);
  engine.end(game);
  assert.equal(rage(kinkaku), 0);
});

test('A skill that hits him twice in one turn gives 25 for the first hit and 10 for the second (kito)', () => {
  // The enemy is a second Kinkaku: Blazing Tail Swipe hits for 20 and then 10 affliction.
  const { game, kinkaku, sasuke: rival } = battle([id, '/chars/nara-shikamaru', '/chars/inuzuka-kiba']);
  engine.end(game);
  cast(game, rival, 0, kinkaku);
  assert.equal(kinkaku.hp, 70);
  assert.equal(rage(kinkaku), 35);
  // The skill's text says so.
  const passive = globalThis.shinobiRoster.roster.find(fighter => fighter.id === id).skills[4];
  assert.match(passive.description, /each additional hit from a skill that hits him more than once in a turn, gives 10 rage/);
});

test('Each of his turns: 10 destructible defense per full 25 rage, through the enemy turn, replaced not added', () => {
  const { game, kinkaku, sasuke } = battle();
  kinkaku.kinkakuRage = 74;
  cast(game, kinkaku, 1, 'all enemies');
  assert.equal(rage(kinkaku), 100);
  engine.end(game);
  engine.end(game);
  // His turn starts with 100 rage: 40 destructible defense, shown on his card and in his status.
  const layers = () => kinkaku.barriers.filter(layer => layer.kinkakuRage);
  assert.deepEqual(layers().map(layer => layer.points), [40]);
  const status = engine.statuses(game, kinkaku).find(entry => entry.name === 'Passive: Kyuubi Rage');
  assert.ok(status.lines.includes('Kinkaku has 100 rage.'));
  assert.ok(status.lines.includes('40 destructible defense from his rage this turn.'));
  kinkaku.kinkakuRage = 49;
  cast(game, kinkaku, 1, 'all enemies');
  engine.end(game);
  // It lasts through the enemy's turn and soaks up damage.
  cast(game, sasuke, 0, kinkaku);
  assert.equal(kinkaku.hp, 100, 'Lion Combo (30) is soaked up by the 40 points');
  assert.deepEqual(layers().map(layer => layer.points), [10]);
  engine.end(game);
  // At his next turn it is replaced by what his rage gives now (100 again: 79 + 25, capped), not added to.
  assert.equal(rage(kinkaku), 100);
  assert.deepEqual(layers().map(layer => layer.points), [40]);
  kinkaku.kinkakuRage = 24;
  engine.end(game);
  engine.end(game);
  assert.deepEqual(layers().map(layer => layer.points), [], 'under 25 rage: none');
});

test('Blazing Tail Swipe: 20 + 10 affliction, heals 5 per 25 consumed, and at 100 removes harmful effects', () => {
  const { game, kinkaku, sasuke } = battle();
  kinkaku.hp = 50;
  kinkaku.kinkakuRage = 60;
  cast(game, kinkaku, 0, sasuke);
  assert.equal(sasuke.hp, 70);
  assert.equal(kinkaku.hp, 60, '60 rage is two full 25s: 10 health');
  assert.equal(rage(kinkaku), 10, 'all consumed, then 10 for the enemy targeted');
  // At 100 rage he also clears what the enemy put on him: Shadow-Neck Bind's lasting hit and its effects.
  const second = battle();
  engine.end(second.game);
  cast(second.game, second.shikamaru, 1, 'all enemies');
  engine.end(second.game);
  const before = second.kinkaku.hp;
  assert.ok(engine.statuses(second.game, second.kinkaku).some(entry => entry.harmful), 'an enemy effect is on him');
  second.kinkaku.kinkakuRage = 100;
  cast(second.game, second.kinkaku, 0, second.sasuke);
  assert.equal(second.kinkaku.hp, Math.min(100, before + 20), '20 health for 100 rage');
  assert.equal(engine.statuses(second.game, second.kinkaku).some(entry => entry.harmful), false, 'no harmful effect left');
  engine.end(second.game);
  assert.equal(second.kinkaku.hp, Math.min(100, before + 20), 'Shadow-Neck Bind does not hit him again');
});

test('Fire Whip: 20 piercing + 5 per 25 consumed, and at 100 the enemy is stunned for 1 turn', () => {
  const { game, kinkaku, sasuke } = battle();
  kinkaku.kinkakuRage = 74;
  cast(game, kinkaku, 2, sasuke);
  assert.equal(sasuke.hp, 70, '20 + 2 x 5 piercing');
  assert.equal(rage(kinkaku), 10);
  engine.end(game);
  engine.end(game);
  assert.equal(engine.cooldownRemaining(game, kinkaku, 2), 1, 'cooldown 1: not on his next turn');
  engine.end(game);
  engine.end(game);
  assert.equal(engine.cooldownRemaining(game, kinkaku, 2), 0);
  const second = battle();
  second.kinkaku.kinkakuRage = 100;
  cast(second.game, second.kinkaku, 2, second.sasuke);
  assert.equal(second.sasuke.hp, 60);
  engine.end(second.game);
  assert.deepEqual(engine.options(second.game, second.sasuke, 0), [], 'Sasuke is stunned on his turn');
  assert.deepEqual(engine.options(second.game, second.sasuke, 3), []);
  engine.end(second.game);
  engine.end(second.game);
  assert.ok(engine.options(second.game, second.sasuke, 0).length, 'for 1 turn only');
});

test('Wide-Area Taunt: enemies must target him; heals the first hit from each enemy; at 100 rage 10 health and 2 turns', () => {
  const { game, kinkaku, naruto, sasuke, kiba } = battle();
  kinkaku.hp = 80;
  cast(game, kinkaku, 3, 'all enemies');
  assert.equal(rage(kinkaku), 30, 'no consumption below 100; 10 per enemy targeted');
  engine.end(game);
  assert.deepEqual(engine.options(game, sasuke, 0), [kinkaku], 'Sasuke can only target Kinkaku');
  assert.deepEqual(engine.options(game, kiba, 1), ['all enemies']);
  cast(game, sasuke, 0, kinkaku);
  assert.equal(kinkaku.hp, 80 - 30 + 5, 'Lion Combo, then 5 back');
  cast(game, sasuke.side === 1 ? kiba : kiba, 0, kinkaku);
  assert.equal(kinkaku.hp, 55 - 30 + 5, 'Garouga, and 5 back for Kiba too');
  engine.end(game);
  engine.end(game);
  assert.ok(engine.options(game, sasuke, 0).includes(naruto), 'the taunt lasts 1 turn');

  const full = battle();
  full.kinkaku.hp = 60;
  full.kinkaku.kinkakuRage = 100;
  cast(full.game, full.kinkaku, 3, 'all enemies');
  assert.equal(rage(full.kinkaku), 30, 'all 100 consumed, then 10 per enemy');
  engine.end(full.game);
  cast(full.game, full.sasuke, 0, full.kinkaku);
  assert.equal(full.kinkaku.hp, 60 - 30 + 10);
  cast(full.game, full.kiba, 0, full.kinkaku);
  assert.equal(full.kinkaku.hp, 40 - 30 + 10);
  engine.end(full.game);
  engine.end(full.game);
  assert.deepEqual(engine.options(full.game, full.shikamaru, 0), [full.kinkaku], 'extended by 1 turn');
  // Shikamaru never hit him on the first turn, but the healing was only for that turn.
  full.kinkaku.barriers = [];
  const before = full.kinkaku.hp;
  cast(full.game, full.shikamaru, 1, 'all enemies');
  assert.equal(full.kinkaku.hp, before - 15, 'no healing on the second turn');
  assert.equal(full.naruto.hp, 100, 'the area skill only reached Kinkaku');
  engine.end(full.game);
  engine.end(full.game);
  assert.ok(engine.options(full.game, full.kiba, 0).includes(full.naruto), 'over after 2 turns');
});

test('His news post shows him as a new character with all his skills', () => {
  const blocks = [];
  const news = { updateOne: async (_query, update) => blocks.push(...update.$set.blocks) };
  const appState = { findOne: async () => null, updateOne: async () => ({}) };
  return require('../shinobi-kinkaku-kyuubi-news.cjs')(news, appState, require('mongodb').ObjectId).then(() => {
    const character = blocks.find(block => block.type === 'character');
    assert.deepEqual(character, { type: 'character', id, allSkills: true, newDrop: true });
  });
});

test('the battle page loads him and draws his rage meter and tails; his news id is his own and published at startup', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.match(read('.shinobi-arena/index.html'), /<script defer src="kinkaku-kyuubi-content\.js\?v=\d+"><\/script>/);
  const match = read('.shinobi-arena/match.js');
  assert.match(match, /function rageMeter\(unit\)/);
  assert.match(match, /function rageTails\(\)/);
  assert.match(read('.shinobi-arena/style.css'), /\.kyuubi-rage-meter/);
  assert.match(read('server.js'), /require\('\.\/shinobi-kinkaku-kyuubi-news\.cjs'\)/);
  const id = read('shinobi-kinkaku-kyuubi-news.cjs').match(/const id = '([0-9a-f]{24})'/)[1];
  const others = fs.readdirSync(path.join(__dirname, '..')).filter(file => /^shinobi-.*\.cjs$/.test(file) && file !== 'shinobi-kinkaku-kyuubi-news.cjs')
    .filter(file => read(file).includes(id));
  assert.deepEqual(others, []);
  assert.ok(fs.existsSync(path.join(__dirname, '../.shinobi-arena/art/kinkaku-kyuubi/rage-meter.jpg')));
});

test('the rage-from-extra-hits change has its own news post, with an id no other post uses', async () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const file = 'shinobi-kinkaku-rage-hits-news.cjs';
  assert.match(read('server.js'), /require\('\.\/shinobi-kinkaku-rage-hits-news\.cjs'\)/);
  const postId = read(file).match(/const id = '([0-9a-f]{24})'/)[1];
  const others = fs.readdirSync(path.join(__dirname, '..')).filter(name => /^shinobi-.*\.cjs$/.test(name) && name !== file)
    .filter(name => read(name).includes(postId));
  assert.deepEqual(others, []);
  const saved = [];
  const publish = require('../' + file);
  await publish({ updateOne: async (filter, update) => saved.push(update.$set) },
    { findOne: async () => null, updateOne: async () => ({}) }, function ObjectId(value) { this.value = value; });
  assert.deepEqual(saved[0].blocks.at(-1), { type: 'character', id, skills: ['Passive: Kyuubi Rage'] });
  assert.match(saved[0].paragraphs[0], /each extra hit from that same skill now gives him 10 more/);
});
