'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const arena = '../.shinobi-arena/';
globalThis.ShinobiProfile = { account: { missions: { progress: {}, completed: [] } } };
for (const file of ['roster-data', 'skill-range', 'mission-data', 'war-chouza-content', 'effect-tips', 'combat-kits', 'combat', 'missions']) {
  require(arena + file);
}

const combat = globalThis.ShinobiCombat;
const battle = () => combat.create([
  ['/chars/war-chouza', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/nara-shikamaru'],
], () => 0);
const cast = (g, actor, slot, target) => assert.ok(combat.cast(g, actor, slot, target, { prepaid: true }),
  `Turn ${g.turn}: ${combat.skillName(actor, slot, g)}`);
const options = (g, actor, slot) => combat.options(g, actor, slot, { ignoreCost: true });
const round = g => { combat.end(g); combat.end(g); };
const statuses = (g, target) => combat.statuses(g, target).map(status => status.name);

test('War Chouza is a separate fighter with the requested costs, cooldowns and enlarged form', () => {
  const g = battle();
  const [chouza] = g.teams[0];
  assert.equal(chouza.hp, 100);
  assert.equal(chouza.fighter.unlock, 'Mission: Stand with the Alliance');
  assert.ok(combat.ready.has('/chars/akimichi-chouza-(s)'));
  assert.deepEqual([0,1,2,3].map(slot => combat.skillCosts(g, chouza, slot)),
    [['random'], ['taijutsu'], ['taijutsu','random'], ['random']]);
  assert.deepEqual(chouza.fighter.skills.map(skill => skill.cooldown), ['5','2','2','3','4']);
  cast(g, chouza, 0, chouza);
  assert.equal(combat.skillName(chouza, 3, g), 'Barrier Guard');
  assert.deepEqual(combat.skillCosts(g, chouza, 3), ['ninjutsu']);
  assert.ok(statuses(g, chouza).includes('Chouza Giant Multi-Size'));
  for (let i = 0; i < 4; i++) round(g);
  assert.equal(combat.skillName(chouza, 3, g), 'Chouza Guard');
  assert.ok(!statuses(g, chouza).includes('Chouza Giant Multi-Size'));
});

test('Stand with the Alliance unlocks War Chouza at Jounin with eight wins using the original Chouza', () => {
  const { owned, required, rankOf } = globalThis.ShinobiMissions;
  const id = '/chars/war-chouza';
  const [mission] = required(id);
  assert.equal(mission.id, '/mission/stand-with-the-alliance');
  assert.equal(rankOf(mission), 5);
  assert.deepEqual(mission.rules, [{ type: 'wins', goal: 8, fighters: ['/chars/akimichi-chouza-(s)'] }]);
  assert.equal(owned(id), false);
  globalThis.ShinobiProfile.account.missions.completed.push(mission.id);
  assert.equal(owned(id), true);
});

test('Titan Grapple stops helpful skills on teammates and gains damage and two stuns while enlarged', () => {
  const g = battle();
  const [chouza] = g.teams[0];
  const [sasuke, sakura] = g.teams[1];
  cast(g, chouza, 1, sakura);
  assert.equal(sakura.hp, 75);
  assert.ok(statuses(g, sakura).includes('Titan Grapple'));
  combat.end(g);
  const heal = sakura.fighter.skills.findIndex(skill => /heal/i.test(skill.description) && /ally/i.test(skill.description));
  assert.ok(heal >= 0);
  assert.deepEqual(options(g, sakura, heal), [sakura]);
  combat.end(g);
  cast(g, chouza, 0, chouza);
  round(g);
  assert.ok(combat.cooldownRemaining(g, chouza, 1) > 0);
  round(g);
  cast(g, chouza, 1, sasuke);
  assert.equal(sasuke.hp, 65);
  assert.deepEqual(combat.effect(g, sasuke, 'stun'), ['physical', 'chakra']);
});

test('Staff Sweep damages all enemies and weakens their non-affliction damage only in giant form', () => {
  const g = battle();
  const [chouza, ally] = g.teams[0];
  const [sasuke] = g.teams[1];
  cast(g, chouza, 0, chouza);
  round(g);
  cast(g, chouza, 2, 'all enemies');
  assert.deepEqual(g.teams[1].map(unit => unit.hp), [75,75,75]);
  assert.ok(g.teams[1].every(unit => statuses(g, unit).includes('Gigantic Staff Sweep')));
  combat.end(g);
  const normal = battle();
  combat.end(normal);
  cast(normal, normal.teams[1][0], 0, normal.teams[0][1]);
  cast(g, sasuke, 0, ally);
  assert.equal(ally.hp, normal.teams[0][1].hp + 10);
});

test('Chouza Guard redirects a single-target enemy skill and grants reduction with visible effects', () => {
  const g = battle();
  const [chouza, ally] = g.teams[0];
  const [sasuke, , shikamaru] = g.teams[1];
  assert.ok(!options(g, chouza, 3).includes(chouza));
  cast(g, chouza, 3, ally);
  assert.ok(statuses(g, chouza).includes('Chouza Guard'));
  assert.ok(statuses(g, ally).includes('Chouza Guard'));
  combat.end(g);
  cast(g, sasuke, 0, ally);
  assert.equal(ally.hp, 100);
  assert.equal(chouza.hp, 85);
  assert.deepEqual(g.battleCasts.at(-1).targets, [{side:0,slot:0}]);
  cast(g, shikamaru, 1, 'all enemies');
  assert.equal(ally.hp, 85);
  combat.end(g);
  assert.ok(!statuses(g, ally).includes('Chouza Guard'));
});

test('Barrier Guard limits harmful targets, shortens with attacks and keeps its own cooldown', () => {
  const g = battle();
  const [chouza, ally] = g.teams[0];
  const [sasuke] = g.teams[1];
  cast(g, chouza, 3, ally);
  round(g);
  cast(g, chouza, 0, chouza);
  round(g);
  assert.equal(combat.cooldownRemaining(g, chouza, 3), 0);
  cast(g, chouza, 3, sasuke);
  assert.ok(statuses(g, sasuke).includes('Barrier Guard'));
  const until = sasuke.effects.chouzaBarrier.until;
  combat.end(g);
  assert.deepEqual(options(g, sasuke, 0), [chouza]);
  cast(g, sasuke, 0, chouza);
  assert.equal(sasuke.effects.chouzaBarrier.until, until - 2);
  assert.equal(ally.hp, 100);
});

test('Barrier Guard blocks splash targets on Chouza’s teammates and can expire a turn early', () => {
  const g = battle();
  const [chouza, ...allies] = g.teams[0];
  const [, , shikamaru] = g.teams[1];
  cast(g, chouza, 0, chouza);
  round(g);
  cast(g, chouza, 3, shikamaru);
  combat.end(g);
  cast(g, shikamaru, 1, 'all enemies');
  assert.deepEqual(g.battleCasts.at(-1).targets, [{side:0,slot:0}]);
  assert.deepEqual(allies.map(ally => ally.hp), [100, 100]);
  round(g);
  assert.ok(statuses(g, shikamaru).includes('Barrier Guard'));
  combat.end(g);
  assert.ok(!statuses(g, shikamaru).includes('Barrier Guard'));
});
