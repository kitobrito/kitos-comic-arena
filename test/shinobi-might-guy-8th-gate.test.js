'use strict';

// Might Guy (8th Gate): his kit sheet, the swaps (First Step -> Next Steps -> Final Step, Final Stance -> Night Guy),
// the Next Steps choice, Air Running's 3 uses, Death Gate Rage, Passive: Burn Out, the Final Stance face picture, his
// Akatsuki mission and his news post.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/might-guy-8th-gate';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba'], side = 0) {
  const guyTeam = [id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'];
  const game = engine.create(side === 0 ? [guyTeam, enemies] : [enemies, guyTeam], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
  const [guy, naruto, sakura] = game.teams[side];
  const [sasuke, shikamaru, kiba] = game.teams[1 - side];
  return { game, guy, naruto, sakura, sasuke, shikamaru, kiba };
}
const names = (game, unit) => [0, 1, 2, 3].map(index => engine.skillFor(game, unit, index).name);
const cast = (game, unit, index, target) => assert.ok(engine.cast(game, unit, index, target, { prepaid: true }),
  `${unit.fighter.name} uses ${engine.skillFor(game, unit, index).name}`);
// The rest of this turn and the enemy's turn: back to the same side.
const round = game => { engine.end(game); engine.end(game); };

test('Might Guy (8th Gate) has the eight skills of the sheet with their costs, cooldowns and classes', () => {
  const roster = globalThis.shinobiRoster.roster;
  const index = roster.findIndex(fighter => fighter.id === id);
  const fighter = roster[index];
  assert.equal(roster[index - 1].id, '/chars/twin-dragons-might-guy');
  assert.equal(fighter.name, 'Might Guy (8th Gate)');
  assert.equal(fighter.unlock, 'Mission: The Eighth Gate of Death');
  assert.deepEqual(fighter.skills.map(skill => skill.name), ['Evening Elephant First Step', 'Death Gate Rage', 'Final Stance',
    'Air Running', 'Evening Elephant Next Steps', 'Evening Elephant Final Step', 'Night Guy', 'Passive: Burn Out']);
  assert.deepEqual(fighter.skills.map(skill => skill.cooldown), ['None', '3', '3', 'None', 'None', 'None', 'None', 'None']);
  const { game, guy } = battle();
  assert.deepEqual(names(game, guy), fighter.skills.slice(0, 4).map(skill => skill.name));
  assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, guy, slot)),
    [['genjutsu'], ['bloodline'], ['random'], ['random']]);
  const terms = require('../scripts/shinobi-terms.js');
  assert.deepEqual(fighter.skills.map(skill => terms.newSkill(skill, fighter).classes), [
    'Physical, Ranged, Instant, Uncounterable, Unreflectable.', 'Mental, Instant.', 'Physical, Instant.', 'Physical, Instant.',
    'Physical, Ranged, Instant, Uncounterable, Unreflectable.', 'Physical, Melee, Instant, Uncounterable, Unreflectable.',
    'Physical, Melee, Instant, Uncounterable, Unreflectable.', 'Passive, Instant.']);
  assert.match(terms.newSkill(fighter.skills[2], fighter).description, /50% unpierceable Armor/);
  assert.match(terms.newSkill(fighter.skills[3], fighter).description, /makes Guy Untargetable for 1 turn/);
  assert.equal(globalThis.ShinobiRoles.role(fighter), 'Assassin');
  for (const file of ['portrait.png', 'final-stance-portrait.png', 'mission.jpg', 'evening-elephant-first-step.jpg',
    'death-gate-rage.png', 'final-stance.jpg', 'air-running.png', 'evening-elephant-next-steps.jpg',
    'evening-elephant-final-step.jpg', 'night-guy.jpg', 'burn-out.png']) {
    assert.ok(fs.existsSync(path.join(__dirname, `../.shinobi-arena/art/might-guy-8th-gate/${file}`)), file);
  }
});

test('First Step: 20 piercing and a harmful stun, then Next Steps on his next turn only', () => {
  const { game, guy, sasuke } = battle();
  sasuke.modifiers.push({ until: 99, reduction: 15 });
  cast(game, guy, 0, sasuke);
  assert.equal(sasuke.hp, 80, '20 piercing gets past damage reduction');
  engine.end(game);
  assert.deepEqual(engine.options(game, sasuke, 0), [], 'Sasuke can’t use harmful skills');
  assert.ok(engine.options(game, sasuke, 3).length, 'Swift Block (helpful) still works');
  engine.end(game);
  assert.equal(engine.skillFor(game, guy, 0).name, 'Evening Elephant Next Steps');
  round(game);
  assert.equal(engine.skillFor(game, guy, 0).name, 'Evening Elephant First Step', 'the swap lasts 1 turn');
});

test('Next Steps option 1 hits the enemy team; option 2 hits one enemy every turn for 3 turns; then Final Step', () => {
  {
    const { game, guy, sasuke, shikamaru, kiba } = battle();
    cast(game, guy, 0, sasuke);
    round(game);
    const options = engine.options(game, guy, 0);
    assert.deepEqual(options, ['all enemies', sasuke, shikamaru, kiba], 'the enemy team or any one enemy');
    assert.deepEqual(engine.skillCosts(game, guy, 0), ['genjutsu', 'random', 'random']);
    cast(game, guy, 0, 'all enemies');
    assert.deepEqual([sasuke.hp, shikamaru.hp, kiba.hp], [60, 80, 80]);
    engine.end(game);
    for (const enemy of [shikamaru, kiba]) assert.deepEqual(engine.options(game, enemy, 0), [], `${enemy.fighter.name} is stunned`);
    engine.end(game);
    assert.equal(engine.skillFor(game, guy, 0).name, 'Evening Elephant Final Step');
    assert.deepEqual(engine.skillCosts(game, guy, 0), ['taijutsu', 'genjutsu']);
  }
  {
    const { game, guy, sasuke, shikamaru, kiba } = battle();
    cast(game, guy, 0, sasuke);
    round(game);
    cast(game, guy, 0, kiba);
    assert.deepEqual([shikamaru.hp, kiba.hp], [100, 80]);
    engine.end(game);
    assert.deepEqual(engine.options(game, kiba, 0), []);
    engine.end(game);
    assert.equal(kiba.hp, 60, 'second hit on his next turn');
    cast(game, guy, 0, sasuke); // Final Step
    engine.end(game);
    assert.deepEqual(engine.options(game, kiba, 0), [], 'still stunned');
    engine.end(game);
    assert.equal(kiba.hp, 40, 'third hit');
    round(game);
    assert.equal(kiba.hp, 40, 'no fourth hit');
  }
});

test('Final Step destroys destructible defense and deals 40 piercing, with no stun', () => {
  const { game, guy, sasuke, shikamaru } = battle();
  cast(game, guy, 0, sasuke);
  round(game);
  cast(game, guy, 0, 'all enemies');
  round(game);
  shikamaru.shields = 30;
  shikamaru.modifiers.push({ until: 99, reduction: 15 });
  cast(game, guy, 0, shikamaru);
  assert.equal(shikamaru.shields, 0);
  assert.equal(shikamaru.hp, 80 - 40);
  engine.end(game);
  assert.ok(engine.options(game, shikamaru, 2).length, 'Shadow Imitation is not stunned');
  assert.ok(engine.options(game, shikamaru, 3).length, 'Shikamaru Hide still works');
  engine.end(game);
  assert.equal(engine.skillFor(game, guy, 0).name, 'Evening Elephant First Step');
});

test('Death Gate Rage: enemy damage can’t kill him that turn, and First Step deals 40 on his next turn', () => {
  const { game, guy, sasuke, kiba } = battle();
  cast(game, guy, 1, guy);
  engine.end(game);
  guy.hp = 10;
  cast(game, sasuke, 0, guy);
  assert.equal(guy.hp, 1, 'Lion Combo leaves him at 1');
  engine.end(game);
  cast(game, guy, 0, sasuke);
  assert.equal(sasuke.hp, 60, '20 + 20 piercing');
  engine.end(game);
  cast(game, kiba, 0, guy); // Garouga (Sasuke's harmful skills are stunned by First Step)
  assert.equal(guy.hp, 0, 'the protection is over');
});

test('Final Stance: 50% unpierceable reduction, ignores non-damage effects, Night Guy and the face picture', () => {
  const { game, guy, sasuke, shikamaru } = battle();
  cast(game, guy, 2, guy);
  assert.equal(guy.effects.guyFinalStanceFace?.until, game.turn + 2);
  engine.end(game);
  sasuke.effects.sharingan = { until: 99, value: true };
  cast(game, sasuke, 1, guy); // Chidori: 40 piercing
  assert.equal(guy.hp, 80, 'piercing damage is halved too');
  cast(game, shikamaru, 2, 'all enemies'); // Shadow Imitation: a stun
  assert.equal(engine.effect(game, guy, 'stun'), undefined, 'the stun is ignored');
  engine.end(game);
  assert.equal(engine.skillFor(game, guy, 2).name, 'Night Guy');
  assert.equal(engine.cooldownRemaining(game, guy, 2), 0, 'Final Stance’s cooldown does not block Night Guy');
  assert.deepEqual(engine.skillCosts(game, guy, 2), ['taijutsu', 'bloodline', 'bloodline']);
  assert.ok(engine.effect(game, guy, 'guyFinalStanceFace'), 'still wearing the Final Stance face');
  round(game);
  assert.equal(engine.effect(game, guy, 'guyFinalStanceFace'), undefined, 'the face picture is back to normal');
  assert.equal(engine.skillFor(game, guy, 2).name, 'Final Stance');
  // match.js picks the picture by this kind.
  assert.ok(guy.fighter.images.some(image => image.kind === 'final-stance'));
  const match = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/match.js'), 'utf8');
  assert.match(match, /'guyFinalStanceFace'\) \) return 'final-stance'|'guyFinalStanceFace'\)\) return 'final-stance'/);
});

test('Night Guy deals 300 damage and Guy dies; it can’t target an invulnerable enemy', () => {
  const { game, guy, sasuke, shikamaru } = battle();
  cast(game, guy, 2, guy);
  engine.end(game);
  cast(game, sasuke, 3, sasuke); // Swift Block: invulnerable
  engine.end(game);
  assert.ok(!engine.options(game, guy, 2).includes(sasuke), 'no Bypassing');
  shikamaru.hp = 400; // so the hit can be measured
  cast(game, guy, 2, shikamaru);
  assert.equal(shikamaru.hp, 100);
  assert.equal(guy.hp, 0, 'Guy dies');
});

test('Air Running: invulnerable for 1 turn, 3 times per match', () => {
  const { game, guy, sasuke } = battle();
  for (let use = 1; use <= 3; use++) {
    cast(game, guy, 3, guy);
    engine.end(game);
    assert.ok(!engine.options(game, sasuke, 0).includes(guy), `use ${use}: Guy can’t be targeted`);
    engine.end(game);
  }
  assert.deepEqual(engine.options(game, guy, 3), [], 'no fourth use');
});

test('Passive: Burn Out kills him at the start of his 9th turn, whatever protects him', () => {
  for (const side of [0, 1]) {
    const { game, guy } = battle(undefined, side);
    if (side === 1) engine.end(game);
    const turns = [];
    for (let turn = 1; turn <= 8; turn++) {
      assert.ok(guy.hp > 0, `alive on his turn ${turn}`);
      const status = engine.statuses(game, guy).find(entry => entry.name === 'Passive: Burn Out');
      turns.push(Math.ceil((status.until - game.turn + 1) / 2));
      guy.effects.survival = { until: game.turn + 3, value: true };
      round(game);
    }
    assert.deepEqual(turns, [8, 7, 6, 5, 4, 3, 2, 1], 'the status counts his turns down');
    assert.equal(guy.hp, 0, `dead at the start of his 9th turn (side ${side})`);
    assert.ok(game.log.includes('Might Guy (8th Gate) burned out.'));
  }
});

test('His Akatsuki mission: 6 wins in a row with each of the other two Might Guys, and his news post', () => {
  const mission = globalThis.ShinobiMissions.missions.find(entry => entry.id === '/mission/the-eighth-gate-of-death');
  assert.equal(mission.name, 'The Eighth Gate of Death');
  assert.equal(globalThis.ShinobiMissions.rankOf(mission), 8, 'Akatsuki');
  assert.deepEqual(mission.rules, [
    { type: 'streak', goal: 6, fighters: ['/chars/twin-dragons-might-guy'] },
    { type: 'streak', goal: 6, fighters: ['/chars/shinobi-war-might-guy-(s)'] },
  ]);
  assert.deepEqual(mission.displayObjectives, ['Win 6 battles in a row with Might Guy (Twin Dragons).',
    'Win 6 battles in a row with Might Guy (Shinobi War).']);
  assert.ok(globalThis.ShinobiMissions.newCharacters.has(id));
  const news = require('../shinobi-might-guy-8th-gate-news.cjs');
  assert.equal(typeof news, 'function');
  const source = fs.readFileSync(path.join(__dirname, '../shinobi-might-guy-8th-gate-news.cjs'), 'utf8');
  assert.match(source, /allSkills: true, newDrop: true/);
  assert.match(source, /\/shinobi-missions\?mission=the-eighth-gate-of-death/);
  assert.match(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8'), /shinobi-might-guy-8th-gate-news\.cjs/);
});

test('Pressing Next Steps opens a pop-up: the enemy team, one enemy, or cancel', () => {
  const page = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/index.html'), 'utf8');
  for (const id of ['target-choice', 'target-choice-team', 'target-choice-one', 'target-choice-cancel']) assert.match(page, new RegExp(`id="${id}"`), id);
  const match = fs.readFileSync(path.join(__dirname, '../.shinobi-arena/match.js'), 'utf8');
  assert.match(match, /askTeamChoice\(skillName\);/, 'pressing the skill asks');
  assert.match(match, /targetChoice\.close\('team'\);\n    choose\('all enemies'\);/, 'THE ENEMY TEAM queues option 1');
  for (const css of ['classic-battle.css', 'scroll-battle.css']) {
    assert.match(fs.readFileSync(path.join(__dirname, `../.shinobi-arena/${css}`), 'utf8'), /#surrender-confirm, #target-choice\)/, css);
  }
});

test('News post for Final Step losing its stun and Night Guy dealing 300', async () => {
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(server, /require\('\.\/shinobi-guy-final-step-news\.cjs'\)/);
  const publish = require('../shinobi-guy-final-step-news.cjs');
  const saved = {};
  const news = { updateOne: async (filter, update) => { saved.post = update.$set; saved.id = String(filter._id); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await publish(news, appState, function ObjectId(id) { return { toString: () => id }; });
  assert.equal(saved.id, '6a211c110000000000000096');
  assert.match(saved.post.paragraphs.join(' '), /no longer stuns/);
  assert.match(saved.post.paragraphs.join(' '), /300 damage/);
  assert.deepEqual(saved.post.blocks.at(-1), { type: 'character', id: '/chars/might-guy-8th-gate', skills: ['Evening Elephant Final Step', 'Night Guy'] });
});
