'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(arena, '../shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
const missionState = { progress: { '/mission/preta-path': [10] }, completed: ['/mission/preta-path'] };
globalThis.ShinobiProfile = { account: { missions: missionState, purchased: ['/chars/preta-path-pein-(s)'] }, save() {} };
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-names.js',
  'character-edits.js', 'combat-kits.js', 'combat.js', 'missions.js']) require(path.join(arena, file));

const engine = globalThis.ShinobiCombat;
const ameyuriId = '/chars/edo-tensei-ameyuri-(s)';
const pretaId = '/chars/preta-path-pein-(s)';
const battle = id => engine.create([
  [id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/hyuuga-hinata', '/chars/inuzuka-kiba'],
], () => 0);
const cast = (game, actor, slot, target) => assert.ok(engine.cast(game, actor, slot, target, { prepaid: true }),
  `turn ${game.turn}: ${actor.fighter.skills[slot].name} on ${target.fighter?.name ?? target}`);
const round = game => { engine.end(game); engine.end(game); };
const expiry = (target, ameyuri) => target.marks.get(ameyuri)?.ameyuriElectricity;

test('Ameyuri keeps her mission progress and uses the six supplied pictures', () => {
  const { roster, art } = globalThis.shinobiRoster;
  const ameyuri = roster.find(fighter => fighter.id === ameyuriId);
  assert.equal(ameyuri.name, 'Ameyuri Ringo (Reanimated)');
  assert.equal(ameyuri.unlock, 'Mission: The Thunder Swordswoman');
  const mission = globalThis.ShinobiMissions.required(ameyuriId)[0];
  assert.equal(mission.id, '/mission/the-mists-deadly-kunoichi');
  assert.equal(mission.name, 'The Thunder Swordswoman');
  assert.deepEqual(mission.rules, [{ type: 'wins', goal: 8, fighters: ['/chars/rock-lee'] }]);
  assert.equal(globalThis.ShinobiMissions.owned(ameyuriId), false);
  for (const ref of [...ameyuri.images.filter(ref => ref.kind === 'pageborda'), ...ameyuri.skills.map(skill => skill.images[0])]) {
    assert.ok(fs.existsSync(path.join(arena, art[ref.asset])), art[ref.asset]);
    assert.match(art[ref.asset], /^art\/ameyuri-ringo\//);
  }
  assert.match(ameyuri.skills[4].description, /5 piercing damage/);
  const game = battle(ameyuriId);
  assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, game.teams[0][0], slot)),
    [['ninjutsu'], ['ninjutsu', 'random'], ['ninjutsu', 'ninjutsu'], ['random']]);
  assert.deepEqual(ameyuri.skills.map(skill => skill.cooldown), ['2', 'None', '2', '4', 'Passive']);
  assert.deepEqual(engine.options(game, game.teams[0][0], 4), []);
});

test('Electricity refreshes the acting enemy, freezes cooldowns and deals piercing damage through invulnerability', () => {
  const game = battle(ameyuriId);
  const [ameyuri] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  cast(game, ameyuri, 0, 'all enemies');
  assert.deepEqual([sasuke, hinata, kiba].map(t => expiry(t, ameyuri)), [3, 3, 3]);
  engine.end(game);
  hinata.shields = 10;
  kiba.effects.invulnerable = { value: true, until: 2 };
  kiba.modifiers.push({ reduction: 25, until: 2 });
  cast(game, sasuke, 3, sasuke);
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp, hinata.shields], [95, 100, 95, 5]);
  assert.deepEqual([sasuke, hinata, kiba].map(t => expiry(t, ameyuri)), [4, 3, 3]);
  assert.ok(engine.effect(game, sasuke, 'cooldownFreeze'));
  assert.equal(engine.effect(game, hinata, 'cooldownFreeze'), undefined);
  const readyAt = sasuke.cooldown[3];
  engine.end(game);
  assert.equal(sasuke.cooldown[3], readyAt + 2);
});

test('Thunder Gate deals normal or affliction damage and adds Electricity when targeted', () => {
  const game = battle(ameyuriId);
  const [ameyuri] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  sasuke.shields = 10;
  cast(game, ameyuri, 1, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.equal(sasuke.shields, 0);
  engine.end(game);
  cast(game, sasuke, 0, ameyuri);
  cast(game, hinata, 0, ameyuri);
  cast(game, kiba, 3, kiba);
  assert.deepEqual([sasuke, hinata, kiba].map(t => expiry(t, ameyuri)), [2, 2, undefined]);
  engine.end(game);
  hinata.shields = 10;
  cast(game, ameyuri, 1, hinata);
  assert.equal(hinata.hp, 70);
  assert.equal(hinata.shields, 10);
});

test('Depth Charge reaches an invulnerable target and refreshes every Electricity mark', () => {
  const game = battle(ameyuriId);
  const [ameyuri] = game.teams[0];
  const targets = game.teams[1];
  cast(game, ameyuri, 0, 'all enemies');
  round(game);
  targets[2].effects.invulnerable = { value: true, until: game.turn };
  cast(game, ameyuri, 2, targets[2]);
  assert.deepEqual(targets.map(t => t.hp), [100, 100, 45]);
  assert.deepEqual(targets.map(t => expiry(t, ameyuri)), [5, 5, 5]);
  engine.end(game);
  cast(game, targets[1], 3, targets[1]);
  assert.deepEqual(targets.map(t => t.hp), [95, 95, 40]);
});

test('Reapplying Electricity extends a single mark and raises its maximum duration', () => {
  const game = battle(ameyuriId);
  const [ameyuri] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  cast(game, ameyuri, 0, 'all enemies');
  round(game);
  cast(game, ameyuri, 1, hinata);
  engine.end(game);
  cast(game, sasuke, 0, ameyuri);
  assert.equal(expiry(sasuke, ameyuri), 8, 'two-turn refresh plus one turn from Thunder Gate');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [95, 65, 95]);
  round(game);
  cast(game, sasuke, 2, ameyuri);
  assert.equal(expiry(sasuke, ameyuri), 10, 'now refreshes for the full three turns');
  assert.deepEqual([sasuke.hp, hinata.hp, kiba.hp], [90, 65, 95]);
});

test('Preta Path’s two taxes stack, include helpful skills, and expire after two turns', () => {
  const game = battle(pretaId);
  const [preta] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  const base = engine.skillCosts(game, sasuke, 3);
  assert.deepEqual([0, 1, 2].map(slot => engine.skillCosts(game, preta, slot)), [[], ['random'], ['random']]);
  cast(game, preta, 1, sasuke);
  assert.deepEqual(engine.skillCosts(game, sasuke, 3), [...base, 'ninjutsu']);
  round(game);
  cast(game, preta, 2, sasuke);
  assert.deepEqual(engine.skillCosts(game, sasuke, 3), [...base, 'ninjutsu', 'bloodline']);
  assert.ok(!engine.skillCosts(game, hinata, 3).includes('bloodline'));
  round(game);
  assert.deepEqual(engine.skillCosts(game, sasuke, 3), [...base, 'bloodline']);
  round(game);
  assert.deepEqual(engine.skillCosts(game, sasuke, 3), base);
});

test('Chakra Blast spends all boosts together and steals health after Chakra Pin', () => {
  const game = battle(pretaId);
  const [preta] = game.teams[0];
  const [sasuke, hinata] = game.teams[1];
  cast(game, preta, 1, sasuke);
  round(game);
  cast(game, preta, 2, hinata);
  round(game);
  preta.hp = 60;
  sasuke.shields = 10;
  cast(game, preta, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  assert.equal(preta.hp, 85);
  assert.equal(sasuke.shields, 10, 'health steal bypasses destructible defense');
  assert.equal(game.chakraLosses.length, 0);
  round(game);
  cast(game, preta, 0, sasuke);
  assert.equal(sasuke.hp, 75);
  assert.equal(sasuke.shields, 5, 'the next Chakra Blast is piercing again');
  assert.equal(preta.hp, 85);

  round(game);
  cast(game, preta, 1, sasuke);
  round(game);
  cast(game, preta, 0, hinata);
  assert.equal(hinata.hp, 85);
  assert.equal(game.chakraLosses.length, 1, 'Absorption drains the enemy team even when Blast targets a different enemy');
  assert.equal(game.chakraLosses[0].side, 1);
});

test('Energy Reversal ignores all non-physical skills but only hostile uses stack Chakra Blast', () => {
  const game = battle(pretaId);
  const [preta, naruto, sakura] = game.teams[0];
  const [sasuke, hinata, kiba] = game.teams[1];
  naruto.hp = 70;
  assert.deepEqual(engine.skillCosts(game, preta, 3), ['ninjutsu']);
  assert.deepEqual(engine.options(game, preta, 3, { ignoreCost: true }), [preta, naruto, sakura]);
  cast(game, preta, 3, naruto);
  assert.ok(!engine.statuses(game, naruto).some(status => status.name === 'Energy Reversal'));
  cast(game, sakura, 1, naruto);
  assert.equal(naruto.hp, 70, 'Cure was ignored');
  engine.end(game);
  cast(game, sasuke, 2, naruto);
  cast(game, kiba, 2, naruto);
  cast(game, hinata, 0, naruto);
  assert.ok(naruto.hp < 70, 'physical attacks still land');
  assert.equal(engine.effect(game, sasuke, 'sharingan'), undefined);
  engine.end(game);
  assert.equal(engine.effect(game, naruto, 'pretaEnergyReversal'), undefined);
  cast(game, preta, 0, kiba);
  assert.equal(kiba.hp, 75, 'only the two enemy non-physical attacks added damage');
  round(game);
  cast(game, preta, 0, kiba);
  assert.equal(kiba.hp, 70);
});

test('An ongoing non-physical attack is stopped by Energy Reversal without adding a stack', () => {
  const game = battle(pretaId);
  const [preta, naruto] = game.teams[0];
  const [, hinata] = game.teams[1];
  engine.end(game);
  cast(game, hinata, 1, 'all enemies');
  assert.equal(naruto.hp, 90);
  engine.end(game);
  cast(game, preta, 3, naruto);
  round(game);
  assert.equal(naruto.hp, 90);
  assert.equal(preta.hp, 80);
  assert.equal(preta.pretaBlastBonus, undefined);
});

test('Preta Path requires the new completion, even with a prior completion or purchase', () => {
  const missions = globalThis.ShinobiMissions;
  const mission = missions.required(pretaId)[0];
  assert.equal(mission.id, '/mission/preta-path');
  assert.equal(missions.progressKey(mission), '/mission/preta-path-rework');
  assert.ok(missions.missionOnlyCharacters.has(pretaId));
  assert.equal(missions.count(mission, 0), 0);
  assert.equal(missions.owned(pretaId), false);

  for (let i = 0; i < mission.rules[0].goal; i++) missions.record({
    winner: 0, startingTeams: [mission.rules[0].fighters], trackedMissions: [mission.id],
  });
  assert.equal(missions.owned(pretaId), true);
  assert.ok(missionState.completed.includes('/mission/preta-path-rework'));
});

test('Only the retired Killer Bee variant is removed from new squads and unlock missions', () => {
  const retired = '/chars/hachibi-bee-(s)';
  const available = ['/chars/killer-bee-(s)', '/chars/shinobi-alliance-bee-(s)', '/chars/uzumaki-naruto'];
  const oldTeam = [retired, ...available.slice(1)];
  assert.equal(engine.validTeam(oldTeam), false);
  assert.equal(engine.validTeam(available), true);
  assert.deepEqual(engine.randomTeam(() => 0, [retired, ...available]), available);
  assert.equal(globalThis.ShinobiMissions.unlocked(retired), false);
  assert.ok(!globalThis.ShinobiMissions.missions.some(mission => mission.id === '/mission/eight-tails-released'));
  assert.equal(engine.create([oldTeam, available]).teams[0][0].fighter.id, retired);
});
