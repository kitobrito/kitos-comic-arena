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
const art = globalThis.shinobiRoster.art;
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const battle = () => engine.create([
  ['/chars/edo-tensei-pakura-(s)', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
], () => 0);
// Pakura acts, then the enemy team's turn passes.
const round = game => { engine.end(game); engine.end(game); };
const name = (game, unit, index) => engine.skillFor(game, unit, index).name;

test('Edo Tensei Pakura: reworked skills, costs, cooldowns, pictures and ANBU mission', () => {
  const pakura = roster.find(entry => entry.id === '/chars/edo-tensei-pakura-(s)');
  const rows = pakura.skills.map(skill => [skill.name, skill.cooldown,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt)]);
  assert.deepEqual(rows, [
    ['Incinerate', 'None', ['bloodline']],
    ['Orb Conjuration (1)', 'None', []],
    ['Extremely Steaming Murder', '1', ['bloodline', 'bloodline']],
    ['Block', '4', ['random']],
    ['Orb Conjuration (2)', 'None', ['random']],
    ['Orb Conjuration (3)', 'None', ['random']],
    ['Orb Conjuration (4)', 'None', ['random']],
    ['Great Steaming Explosive Blast', '3', ['bloodline', 'random', 'random']],
  ]);
  assert.deepEqual(pakura.skills.map(skill => skill.classes.includes('Affliction') && !skill.classes.includes('Chakra')),
    [true, true, true, false, true, true, true, true], 'affliction skills, Block is physical');
  assert.equal(pakura.skills[3].classes, 'Physical, Instant.');
  for (const skill of pakura.skills) assert.ok(fs.existsSync(path.join(arena, art[skill.images[0].asset])), skill.name);
  assert.ok(fs.existsSync(path.join(arena, art[pakura.images[0].asset])));
  const { missions, rankOf, owned, newCharacters } = globalThis.ShinobiMissions;
  const mission = missions.find(entry => entry.unlocks.includes(pakura.id));
  assert.equal(mission.name, 'The Kind Kunoichi of the Past');
  assert.equal(rankOf(mission), 4, 'ANBU');
  assert.ok(newCharacters.has(pakura.id) && !owned(pakura.id), 'unlocked by her mission');
  assert.ok(fs.existsSync(path.join(arena, art[mission.image.asset])));
});

test('Edo Tensei Pakura: orbs heal, burn attackers for a turn, power up her skills and end in the blast', () => {
  const game = battle();
  const [pakura] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  pakura.hp = 40;
  assert.deepEqual(engine.skillCosts(game, pakura, 1), [], 'Orb (1) is free');
  cast(game, pakura, 1, pakura);
  assert.equal(pakura.hp, 45, 'Orb (1) heals 5');
  assert.equal(name(game, pakura, 1), 'Orb Conjuration (2)');
  engine.end(game);
  // A non-mental skill on Pakura this turn burns the attacker for 10.
  const before = sasuke.hp;
  cast(game, sasuke, 0, pakura);
  assert.equal(sasuke.hp, before - 5, 'attacker takes 5 affliction');
  engine.end(game);
  assert.deepEqual(engine.skillCosts(game, pakura, 1), ['random'], 'Orb (2) costs 1 random');
  cast(game, pakura, 1, pakura);
  round(game);
  assert.equal(name(game, pakura, 1), 'Orb Conjuration (3)');
  assert.deepEqual(engine.skillCosts(game, pakura, 1), ['random']);
  cast(game, pakura, 1, pakura);
  round(game);
  cast(game, pakura, 1, pakura);
  assert.equal(name(game, pakura, 1), 'Great Steaming Explosive Blast');
  assert.deepEqual(engine.skillCosts(game, pakura, 1), ['bloodline', 'random', 'random']);
  round(game);
  // Incinerate: 15 + 5 per orb (4 orbs = 35).
  kiba.hp = 100;
  cast(game, pakura, 0, kiba);
  assert.equal(kiba.hp, 65);
  round(game);
  pakura.hp = 20;
  [sasuke, hinata, kiba].forEach(unit => { unit.hp = 100; });
  cast(game, pakura, 1, 'all enemies');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [75, 75, 75], '25 affliction to all enemies');
  assert.equal(pakura.hp, 45, 'heals 25');
  assert.equal(name(game, pakura, 1), 'Great Steaming Explosive Blast', 'stays the blast');
  engine.end(game);
  cast(game, hinata, 0, pakura);
  assert.equal(hinata.hp, 50, 'attacker takes 25 affliction');
});

test('Edo Tensei Pakura: Incinerate also applies the orb she is on, without making a new orb', () => {
  const game = battle();
  const [pakura] = game.teams[0];
  const [sasuke, , kiba] = game.teams[1];
  pakura.hp = 40;
  cast(game, pakura, 0, kiba);
  assert.equal(kiba.hp, 85, '15 with no orbs');
  assert.equal(pakura.hp, 45, 'Orb (1) heal');
  assert.equal(name(game, pakura, 1), 'Orb Conjuration (1)', 'no orb made');
  engine.end(game);
  const before = sasuke.hp;
  cast(game, sasuke, 0, pakura);
  assert.equal(sasuke.hp, before - 5, 'Orb (1) burn');
  engine.end(game);
  cast(game, pakura, 1, pakura); // orb 1 made: now on Orb (2)
  round(game);
  pakura.hp = 40;
  kiba.hp = 100;
  cast(game, pakura, 0, kiba);
  assert.equal(kiba.hp, 80, '15 + 5');
  assert.equal(pakura.hp, 50, 'Orb (2) heal');
});

test('Edo Tensei Pakura: Extremely Steaming Murder executes at 5 health plus 5 per orb', () => {
  const game = battle();
  const [pakura] = game.teams[0];
  const [, , kiba] = game.teams[1];
  kiba.hp = 46;
  cast(game, pakura, 2, kiba);
  assert.equal(kiba.hp, 6, 'not executed above 5');
  assert.equal(kiba.hpCap, 6, 'a survivor\'s maximum health is capped at what is left');
  kiba.hp = 50;
  assert.equal(kiba.hp, 6, 'cannot be healed past the cap');
  round(game); round(game);
  kiba.hpCap = null;
  kiba.hp = 45;
  cast(game, pakura, 2, kiba);
  assert.equal(kiba.hp, 0, 'executed at 5');
  const other = battle();
  const [p2] = other.teams[0];
  const [, , k2] = other.teams[1];
  cast(other, p2, 1, p2); round(other);
  cast(other, p2, 1, p2); round(other);
  k2.hp = 55;
  cast(other, p2, 2, k2);
  assert.equal(k2.hp, 0, 'with 2 orbs the threshold is 15');
});

test('Edo Tensei Pakura news post shows her full kit and links her mission', async () => {
  const saved = [];
  const news = { updateOne: async (_query, update) => saved.push(update.$set) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-pakura-rework-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  const { blocks } = saved[0];
  assert.deepEqual(blocks.find(block => block.type === 'character'),
    { type: 'character', id: '/chars/edo-tensei-pakura-(s)', allSkills: true, newDrop: true });
  assert.equal(blocks.find(block => block.type === 'image').href, '/shinobi-missions?mission=the-kind-kunoichi-of-the-past');
  assert.ok(fs.readFileSync(path.join(repo, 'server.js'), 'utf8').includes("require('./shinobi-pakura-rework-news.cjs')"));
});
