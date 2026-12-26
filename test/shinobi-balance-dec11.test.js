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

const arsenalLines = (game, target) => engine.statuses(game, target)
  .find(status => status.name === 'Weapon Scroll: Endless Arsenal')?.lines ?? [];
const hitBy = (game, target) => arsenalLines(game, target).filter(line => line.startsWith('Hit this turn by'));
const trapStacks = (game, target) => arsenalLines(game, target).filter(line => line.startsWith('Twin Rising Dragons Trap stacks'));

test('Tenten: skill costs, cooldowns and classes', () => {
  const tenten = fighter('tenten');
  assert.equal(tenten.skills[0].name, 'Weapon Scroll: Endless Arsenal');
  assert.ok(!tenten.skills.some(skill => skill.name === 'Twin Rising Dragons'));
  assert.equal(tenten.skills[4].name, 'Weapon Scroll: Single Volley');
  const game = battle('tenten');
  const unit = game.teams[0][0];
  assert.deepEqual(engine.skillCosts(game, unit, 0), ['taijutsu']);
  assert.deepEqual(engine.skillCosts(game, unit, 2), ['random', 'random']);
  assert.equal(skillOf('tenten', 'Weapon Scroll: Single Volley').cooldown, '1');
  const release = skillOf('tenten', 'Twin Rising Dragons Full Release');
  assert.equal(release.cooldown, '4');
  assert.equal(release.classes, 'Physical, Ongoing, Ranged.');
});

test('Tenten: Endless Arsenal throws 1 weapon at each enemy a turn for 3 turns', () => {
  // With rolls of 0.5 every throw is a Kunai (5).
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [95, 95, 95], 'every enemy is hit');
  assert.deepEqual(hitBy(game, hinata), ['Hit this turn by: Kunai.']);
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Single Volley');
  pass(game);
  assert.equal(hinata.hp, 90, 'turn 2');
  pass(game);
  assert.equal(hinata.hp, 85, 'turn 3');
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Single Volley');
  pass(game);
  assert.equal(hinata.hp, 85, 'no fourth turn');
  assert.equal(engine.skillName(tenten, 0, game), 'Weapon Scroll: Endless Arsenal');
});

test('Tenten: Single Volley throws 1 weapon at each enemy for 1 random chakra, cooldown 1', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [, hinata] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  pass(game);
  assert.deepEqual(engine.skillCosts(game, tenten, 0), ['random']);
  cast(game, tenten, 0, 'all enemies');
  assert.equal(hinata.hp, 85, 'Endless Arsenal turn 2 and Single Volley both hit');
  assert.deepEqual(hitBy(game, hinata), ['Hit this turn by: Kunai x2.']);
  pass(game);
  assert.equal(engine.cast(game, tenten, 0, 'all enemies', { prepaid: true }), false, 'on cooldown');
});

test('Tenten: an enemy gains only one Twin Rising Dragons Trap stack per turn', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  pass(game);
  cast(game, tenten, 0, 'all enemies');
  pass(game);
  // 3 turns of Endless Arsenal; Single Volley in the same turn as turn 2 adds no extra stack.
  assert.equal(sasuke.counters.get(tenten)?.dragons, 3);
  cast(game, tenten, 1, 'all enemies');
  assert.equal(sasuke.hp, 100 - 20 - 30);
  assert.equal(hinata.hp, 100 - 20 - 30);
  assert.equal(sasuke.counters.get(tenten)?.dragons, 0, 'the trap removes the stacks');
});

test('Tenten: the Endless Arsenal icon shows how many trap stacks the enemy has', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  assert.deepEqual(trapStacks(game, sasuke), ['Twin Rising Dragons Trap stacks: 1.']);
  pass(game);
  assert.deepEqual(trapStacks(game, sasuke), ['Twin Rising Dragons Trap stacks: 2.']);
  cast(game, tenten, 1, 'all enemies');
  assert.deepEqual(trapStacks(game, sasuke), ['Twin Rising Dragons Trap stacks: 0.'], 'the trap uses them up');
  const status = engine.statuses(game, sasuke).find(entry => entry.name === 'Weapon Scroll: Endless Arsenal');
  const tips = globalThis.shinobiEffectTips?.['/chars/tenten']?.['Weapon Scroll: Endless Arsenal']?.enemy ?? [];
  assert.ok(status, 'the icon is there');
  assert.ok(!tips.some(line => line.includes('Each turn they are damaged')), 'the old stack line is gone');
});

test('Tenten: Twin Rising Dragons Trap with no stacks deals only 15 piercing damage', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, tenten, 1, 'all enemies');
  assert.equal(sasuke.hp, 85);
});

test('Tenten: Full Release throws at 3 random enemies for 2 turns and adds a weapon for good', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  // Rolls of 0.5 pick the middle enemy (Hinata) and a Kunai for every throw.
  cast(game, tenten, 2, tenten);
  assert.deepEqual(hitBy(game, hinata), ['Hit this turn by: Kunai x3.'], '3 throws at random enemies');
  assert.equal(hinata.hp, 85);
  assert.equal(hinata.counters.get(tenten)?.dragons, 1, 'one trap stack a turn, however many weapons hit');
  assert.equal(tenten.arsenalBonus, 1);
  pass(game);
  assert.equal(hinata.hp, 70, 'second turn of throws');
  cast(game, tenten, 0, 'all enemies');
  assert.deepEqual(hitBy(game, sasuke), ['Hit this turn by: Kunai, Sword.'], 'Endless Arsenal now throws 2 weapons');
  assert.equal(sasuke.hp, 89);
  pass(game);
  assert.equal(sasuke.hp, 78, 'no third turn of Full Release throws');
  assert.equal(hinata.hp, 70 - 11 - 11, 'only Endless Arsenal hits Hinata now');
});

test('Tenten: Full Release stacks with no cap', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  cast(game, tenten, 2, tenten);
  let turns = 0;
  while (!engine.cast(game, tenten, 2, tenten, { prepaid: true })) { pass(game); turns++; assert.ok(turns < 10); }
  assert.equal(tenten.arsenalBonus, 2);
  pass(game);
  const [sasuke] = game.teams[1];
  const before = sasuke.hp;
  cast(game, tenten, 0, 'all enemies');
  assert.equal(hitBy(game, sasuke)[0].split(',').length, 3, 'Endless Arsenal throws 3 weapons');
  assert.doesNotMatch(hitBy(game, sasuke)[0], / x\d/, 'all 3 are different');
  assert.ok(sasuke.hp < before);
});

test('Tenten: Trap stuns only in the 2 turns after Full Release', () => {
  const game = battle('tenten');
  const [tenten] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, tenten, 2, tenten);
  pass(game);
  cast(game, tenten, 1, 'all enemies');
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['physical', 'chakra']);
  const later = battle('tenten');
  cast(later, later.teams[0][0], 2, later.teams[0][0]);
  pass(later);
  pass(later);
  cast(later, later.teams[0][0], 1, 'all enemies');
  assert.ok(!engine.effect(later, later.teams[1][0], 'stun'), 'no stun on the third turn');
  const plain = battle('tenten');
  cast(plain, plain.teams[0][0], 1, 'all enemies');
  assert.ok(!engine.effect(plain, plain.teams[1][0], 'stun'));
});

test('Tenten: the mace stuns physical and chakra skills for 1 turn', () => {
  // The first enemy draws a Mace.
  const game = battle('tenten');
  game.random = rolls(0.97);
  const [tenten] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  assert.equal(sasuke.hp, 82);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['physical', 'chakra']);
  assert.deepEqual(hitBy(game, sasuke), ['Hit this turn by: Mace.']);
});

test('Tenten: new portrait and skill pictures', () => {
  const art = globalThis.shinobiRoster.art;
  const tenten = fighter('tenten');
  const path = ref => art[ref.asset];
  assert.equal(path(tenten.images.find(ref => ref.kind === 'pageborda')), 'art/tenten/portrait.jpg');
  assert.equal(path(tenten.skills[0].images[0]), 'art/tenten/endless-arsenal.jpg');
  assert.equal(path(tenten.skills[4].images[0]), 'art/tenten/single-volley.jpg');
  const trap = tenten.skills.find(entry => entry.name === 'Twin Rising Dragons Trap');
  const release = tenten.skills.find(entry => entry.name === 'Twin Rising Dragons Full Release');
  assert.equal(path(trap.images[0]), 'art/tenten/trap.png');
  assert.equal(path(release.images[0]), 'art/tenten/full-release.png');
  assert.equal(trap.images.filter(ref => ref.kind !== 'page-energy').length, 1);
  assert.deepEqual(release.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), ['random', 'random']);
  for (const file of ['portrait.jpg', 'endless-arsenal.jpg', 'single-volley.jpg', 'trap.png', 'full-release.png']) {
    assert.ok(fs.existsSync(require('node:path').join(arena, 'art/tenten', file)), file);
  }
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

test('reworked characters on the December 14 locked list are unlocked again through their mission, at Sannin rank or below', () => {
  const missions = globalThis.ShinobiMissions;
  const reworked = {
    'shinobi-war-might-guy-(s)': '/mission/the-blue-beast-of-the-leaf',
    'shinobi-alliance-a-(s)': '/mission/the-speed-of-lightning',
    'twin-dragons-might-guy': '/mission/the-twin-dragons',
    'et-mokuton-madara-(s)': '/mission/the-forest-reborn',
    'shinobi-alliance-ohnoki-(s)': '/mission/the-will-of-stone',
  };
  // Taken off the locked list on December 14: everyone owns them.
  for (const slug of ['young-kushina', 'young-nagato-(s)', 'shinobi-alliance-tsunade-(s)', 'edo-tensei-yugito-(s)',
    'shinobi-alliance-kankuro-(s)']) {
    assert.ok(!missions.newCharacters.has('/chars/' + slug) && missions.owned('/chars/' + slug), slug);
  }
  for (const [slug, id] of Object.entries(reworked)) {
    const mission = missions.missions.find(entry => entry.id === id);
    assert.ok(mission, id);
    assert.ok(mission.unlocks.includes('/chars/' + slug), id);
    assert.ok(missions.missionOnlyCharacters.has('/chars/' + slug), slug);
    assert.ok(missions.newCharacters.has('/chars/' + slug), slug);
    assert.equal(mission.progressKey, id + '-rework-dec11', 'progress starts over');
    // Wood Style Madara's mission was already a Jinchuuriki mission.
    if (slug !== 'et-mokuton-madara-(s)') assert.ok(missions.rankOf(mission) <= 6, `${id} is Sannin or below`);
  }
});

test('Tenten stays a starter that every account owns', () => {
  const missions = globalThis.ShinobiMissions;
  assert.equal(fighter('tenten').unlock, 'No requirements');
  assert.ok(!missions.missions.some(entry => entry.id === '/mission/the-weapon-scroll'));
  assert.ok(!missions.missions.some(entry => entry.unlocks.includes('/chars/tenten')));
  assert.ok(!missions.missionOnlyCharacters.has('/chars/tenten'));
  assert.ok(!missions.newCharacters.has('/chars/tenten'));
  assert.ok(missions.owned('/chars/tenten'));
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

test('Tenten: Hooked Sword bleeds for 4 affliction damage for 2 turns', () => {
  const game = battle('tenten');
  game.random = rolls(0.8);
  const [tenten] = game.teams[0];
  const [sasuke] = game.teams[1];
  cast(game, tenten, 0, 'all enemies');
  assert.deepEqual(hitBy(game, sasuke), ['Hit this turn by: Hooked Sword.']);
  assert.equal(sasuke.hp, 100 - 6 - 4, 'Hooked Sword 6 and the first 4 bleed damage');
  pass(game);
  assert.equal(sasuke.hp, 90 - 4 - 5, 'second turn of bleeding, plus a Kunai');
  pass(game);
  assert.equal(sasuke.hp, 81 - 5, 'no third turn of bleeding, just a Kunai');
});

test('Tenten: Endless Arsenal lists each weapon chance, the sword crit chance and the bleed', () => {
  const text = skillOf('tenten', 'Weapon Scroll: Endless Arsenal').description;
  for (const part of ['Shuriken 4 (30%)', 'Kunai 5 (25%)', 'Sword 6 with a 35% chance of 16 (15%)',
    'Hooked Sword 6 plus 4 affliction for 2 turns (15%)', 'Scythe 13 piercing (10%)', 'Mace 18 and a 1-turn stun (5%)']) {
    assert.ok(text.includes(part), part);
  }
});

test('Shinobi War Ohnoki (S): Dust Release: Reconstruction has its own picture', () => {
  const art = globalThis.shinobiRoster.art;
  const reconstruction = skillOf('shinobi-alliance-ohnoki-(s)', 'Dust Release: Reconstruction');
  const skyscraper = skillOf('shinobi-alliance-ohnoki-(s)', 'Dust Release: Skyscraper');
  const pictureOf = skill => skill.images.find(ref => ref.kind !== 'page-energy');
  assert.equal(art[pictureOf(reconstruction).asset], 'art/alliance-ohnoki/reconstruction.jpg');
  assert.notEqual(pictureOf(reconstruction).asset, pictureOf(skyscraper).asset);
  assert.ok(fs.existsSync(path.join(arena, 'art', 'alliance-ohnoki', 'reconstruction.jpg')));
  assert.deepEqual(reconstruction.images.filter(ref => ref.kind === 'page-energy').map(ref => ref.alt), ['random']);
});
