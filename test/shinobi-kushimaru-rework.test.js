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
const id = '/chars/edo-tensei-kuriarare-(s)';
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const battle = () => engine.create([
  [id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
], () => 0);
// Kushimaru acts, then the enemy team's turn passes.
const round = game => { engine.end(game); engine.end(game); };
const full = units => units.forEach(unit => { unit.hp = 100; });

test('Kushimaru: reworked skills, costs, cooldowns, pictures and mission name', () => {
  const kushimaru = roster.find(entry => entry.id === id);
  const rows = kushimaru.skills.map(skill => [skill.name, skill.cooldown,
    skill.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt)]);
  assert.deepEqual(rows, [
    ['Needle Sewing', 'None', ['taijutsu']],
    ['Stitching Spider', '3', ['random', 'random']],
    ['Wire Crucifixion', '2', []],
    ['Kushimaru Sword Parry', '4', ['random']],
    ['Wire Strings', 'Passive', []],
  ]);
  assert.match(kushimaru.skills[1].description, /^Deals 15 piercing damage to all enemies/);
  assert.match(kushimaru.skills[2].description, /fully stunned and Exposed/);
  assert.ok(globalThis.shinobiEffectTips[id]['Wire Crucifixion'].enemy.includes('Exposed.'));
  for (const skill of kushimaru.skills) assert.ok(fs.existsSync(path.join(arena, art[skill.images[0].asset])), skill.name);
  assert.ok(kushimaru.images.some(ref => ref.kind === 'pageborda' && art[ref.asset] === 'art/kushimaru/portrait.jpg'));
  assert.equal(kushimaru.unlock, 'Mission: The Stitching Needle');
  const mission = globalThis.ShinobiMissions.missions.find(entry => entry.unlocks.includes(id));
  assert.equal(mission.name, 'The Stitching Needle');
  assert.equal(mission.id, '/mission/the-anbu-of-the-mists-past', 'same mission, so progress is kept');
  const { newCharacters, owned } = globalThis.ShinobiMissions;
  assert.ok(newCharacters.has(id) && !owned(id), 'locked behind The Stitching Needle (kito)');
  // The goal keeps the same choices, including Ameyuri for players who have unlocked her.
  assert.equal(globalThis.ShinobiMissions.rankOf(mission), 5, 'Jounin');
  assert.deepEqual(mission.rules, [{ type: 'wins', goal: 8, fighters: ['momochi-zabuza', 'edo-tensei-zabuza-(s)',
    'hoshigaki-kisame', 'kisame-body-double-(s)', 'edo-tensei-mangetsu-(s)', 'edo-tensei-jinpachi-(s)', 'edo-tensei-jinin-(s)',
    'edo-tensei-ameyuri-(s)', 'edo-tensei-fuguki-(s)', 'chojuro-(s)'].map(slug => '/chars/' + slug) }]);
  for (const fighter of mission.rules[0].fighters) {
    if (fighter !== '/chars/edo-tensei-ameyuri-(s)') assert.ok(owned(fighter), fighter);
  }
});

test('Kushimaru: Needle Sewing marks through his next turn, blocks the target and refreshes all marks', () => {
  const game = battle();
  const [kushimaru] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  full([sasuke, hinata, kiba]);
  assert.deepEqual(engine.skillCosts(game, kushimaru, 0), ['taijutsu']);
  assert.equal(engine.options(game, kushimaru, 2).length, 0, 'Wire Crucifixion needs a marked enemy');
  cast(game, kushimaru, 0, sasuke);
  assert.equal(sasuke.hp, 80, '20 piercing');
  engine.end(game);
  // Sasuke can't use a new skill on Kushimaru while marked.
  const sasukeTargets = engine.options(game, sasuke, 0);
  assert.ok(sasukeTargets.length && !sasukeTargets.includes(kushimaru), 'Sasuke cannot target Kushimaru');
  assert.ok(engine.options(game, hinata, 0).includes(kushimaru), 'others still can');
  engine.end(game);
  // His next turn: still marked, so he can't Needle Sewing Sasuke again, and Wire Crucifixion costs 1 random.
  assert.ok(!engine.options(game, kushimaru, 0).includes(sasuke));
  assert.deepEqual(engine.skillCosts(game, kushimaru, 2), ['random']);
  // Marking Hinata refreshes Sasuke's mark too.
  cast(game, kushimaru, 0, hinata);
  round(game);
  assert.ok(!engine.options(game, kushimaru, 0).includes(sasuke), 'Sasuke refreshed');
  assert.ok(!engine.options(game, kushimaru, 0).includes(hinata));
  assert.deepEqual(engine.skillCosts(game, kushimaru, 2), ['random', 'random'], '1 random per marked enemy');
  round(game);
  assert.ok(engine.options(game, kushimaru, 0).includes(sasuke), 'marks end after his following turn');
});

test('Kushimaru: Wire Crucifixion exposes, stuns and hurts every marked enemy, adding a Wire Strings stack', () => {
  const game = battle();
  const [kushimaru] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  full([sasuke, hinata, kiba]);
  cast(game, kushimaru, 0, sasuke);
  round(game);
  cast(game, kushimaru, 0, hinata);
  round(game);
  full([sasuke, hinata, kiba]);
  cast(game, kushimaru, 2, 'all enemies');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [85, 85, 100], '15 to each marked enemy only');
  assert.ok(engine.effect(game, sasuke, 'exposed') && engine.effect(game, sasuke, 'stun').includes('all'));
  engine.end(game);
  assert.equal(engine.options(game, sasuke, 0).length, 0, 'fully stunned on their turn');
  engine.end(game);
  // A Wire Strings stack: his skills now deal 5 more to them.
  full([sasuke, hinata, kiba]);
  cast(game, kushimaru, 1, 'all enemies');
  assert.equal(kiba.hp, 85, 'no stack: 15');
  assert.equal(sasuke.hp, 80, 'one stack: 15 + 5');
});

test('Kushimaru: Stitching Spider extends his effects by 1 turn and stacks Wire Strings with no cap', () => {
  const game = battle();
  const [kushimaru] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  full([sasuke, hinata, kiba]);
  cast(game, kushimaru, 0, sasuke);
  round(game);
  cast(game, kushimaru, 1, 'all enemies');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [65, 85, 85], 'Sasuke: 20 from Needle Sewing, then 15');
  round(game);
  // The mark was extended through his next turn again, so Wire Crucifixion still reaches Sasuke.
  assert.deepEqual(engine.skillCosts(game, kushimaru, 2), ['random']);
  full([sasuke, hinata, kiba]);
  cast(game, kushimaru, 2, 'all enemies');
  assert.equal(sasuke.hp, 80, '15 + 5 for the stack from Stitching Spider');
  round(game);
  // Wire Crucifixion's stun and Exposed are extended by Stitching Spider: stunned on their next turn as well.
  game.teams[0][0].cooldown[1] = 0;
  cast(game, kushimaru, 1, 'all enemies');
  engine.end(game);
  assert.equal(engine.options(game, sasuke, 0).length, 0, 'still fully stunned');
  assert.ok(engine.effect(game, sasuke, 'exposed'));
  engine.end(game);
  assert.equal(sasuke.counters.get(kushimaru).wireStrings, 3, 'three combinations, three stacks (no cap)');
});

test('Kushimaru: Kushimaru Sword Parry makes him invulnerable for 1 turn', () => {
  const game = battle();
  const [kushimaru] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, kushimaru, 3, kushimaru);
  engine.end(game);
  assert.ok(!engine.options(game, sasuke, 0).includes(kushimaru));
});

test('Kushimaru news post shows his whole new kit', async () => {
  const saved = [];
  const news = { updateOne: async (_query, update) => saved.push(update.$set) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-kushimaru-rework-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.deepEqual(saved[0].blocks.find(block => block.type === 'character'),
    { type: 'character', id, allSkills: true });
  assert.ok(saved[0].paragraphs.some(text => text.includes('finish the mission The Stitching Needle')));
  assert.equal(saved[0].blocks.at(-1).href, '/shinobi-missions?mission=the-anbu-of-the-mists-past');
  assert.ok(saved[0].paragraphs.some(text => text.includes('Wire Strings')));
  assert.ok(fs.readFileSync(path.join(repo, 'server.js'), 'utf8').includes("require('./shinobi-kushimaru-rework-news.cjs')"));
});
