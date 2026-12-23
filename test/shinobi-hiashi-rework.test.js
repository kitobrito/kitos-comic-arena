'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const arena = '../.shinobi-arena/';
const id = '/chars/hyuuga-hiashi-(s)';
globalThis.ShinobiProfile = { account: { missions: { progress: {}, completed: [] } } };
for (const file of ['roster-data', 'skill-range', 'mission-data', 'hiashi-rework-content', 'effect-tips', 'combat-kits', 'combat', 'missions']) {
  require(arena + file);
}
const combat = globalThis.ShinobiCombat;
const battle = () => combat.create([
  [id, '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
  ['/chars/uchiha-sasuke', '/chars/aburame-shino', '/chars/nara-shikamaru'],
], () => 0);
const cast = (g, actor, index, target) => assert.ok(combat.cast(g, actor, index, target, { prepaid: true }),
  `Turn ${g.turn}: ${combat.skillName(actor, index, g)}`);
const round = g => { combat.end(g); combat.end(g); };
const statuses = (g, actor) => combat.statuses(g, actor);

test('the existing Hiashi receives six pictures and his ANBU mission preserves completed unlocks', () => {
  const g = battle();
  const [hiashi] = g.teams[0];
  assert.equal(hiashi.fighter.name, 'Hiashi Hyuuga (S)');
  const pictures = [...hiashi.fighter.images.filter(ref => ref.kind === 'pageborda'), ...hiashi.fighter.skills.map(skill => skill.images[0])];
  for (const ref of pictures) {
    const filename = globalThis.shinobiRoster.art[ref.asset];
    assert.match(filename, /^art\/hiashi-rework\//);
    assert.ok(fs.existsSync(path.resolve(__dirname, arena, filename)), filename);
  }
  assert.deepEqual([0, 1, 2, 3].map(index => combat.skillCosts(g, hiashi, index)),
    [['genjutsu'], ['taijutsu'], ['bloodline', 'random'], ['random']]);
  assert.deepEqual(hiashi.fighter.skills.map(skill => skill.cooldown), ['None', '2', '2', '4', 'None']);
  const [mission] = globalThis.ShinobiMissions.required(id);
  assert.equal(mission.id, '/mission/the-master-hyuuga');
  assert.equal(globalThis.ShinobiMissions.rankOf(mission), 4);
  assert.deepEqual(mission.rules, [{ type: 'wins', goal: 8, fighters: ['/chars/hyuuga-neji'] }]);
  assert.ok(!globalThis.ShinobiMissions.owned(id));
  globalThis.ShinobiProfile.account.missions.completed.push(mission.id);
  assert.ok(globalThis.ShinobiMissions.owned(id));
});

test('Vacuum Palm does piercing damage and freezes cooldowns for an extra turn while cloaked', () => {
  for (const cloaked of [false, true]) {
    const g = battle();
    const [hiashi] = g.teams[0];
    const [sasuke] = g.teams[1];
    hiashi.hiashiCloak = cloaked ? 3 : 0;
    sasuke.modifiers.push({ reduction: 10, until: 4 });
    sasuke.cooldown[1] = 8;
    cast(g, hiashi, 0, sasuke);
    assert.equal(sasuke.hp, cloaked ? 75 : 90);
    assert.equal(sasuke.effects.cooldownFreeze.until, cloaked ? 3 : 1);
    round(g);
    assert.equal(sasuke.cooldown[1], 10);
    round(g);
    assert.equal(sasuke.cooldown[1], cloaked ? 12 : 10);
  }
});

test('Cloak protects against chakra loss through the third harmful skill and then expires', () => {
  const g = battle();
  const [hiashi] = g.teams[0];
  combat.end(g);
  const [sasuke, shino, shikamaru] = g.teams[1];
  g.chakra[0].taijutsu = 3;
  cast(g, sasuke, 0, hiashi);
  assert.equal(hiashi.hp, 76);
  cast(g, shikamaru, 0, hiashi);
  assert.equal(hiashi.hiashiCloak, 1);
  cast(g, shino, 0, hiashi);
  assert.equal(g.chakra[0].taijutsu, 3);
  assert.ok(!statuses(g, hiashi).some(status => status.name.includes('Cloak')));
  round(g);
  const before = g.chakra[0].taijutsu;
  cast(g, shino, 0, hiashi);
  assert.equal(g.chakra[0].taijutsu, before - 1);
});

test('Enhanced Palm spends a stack and puts only ready skills on their next two turns of cooldown', () => {
  const g = battle();
  const [hiashi] = g.teams[0];
  const [sasuke] = g.teams[1];
  sasuke.cooldown[1] = 2;
  cast(g, hiashi, 2, sasuke);
  assert.equal(sasuke.hp, 70);
  assert.equal(hiashi.hiashiCloak, 2);
  assert.deepEqual(sasuke.cooldown, [4, 2, 4, 4]);
  combat.end(g);
  assert.deepEqual([0, 1, 2, 3].map(index => combat.cooldownRemaining(g, sasuke, index)), [2, 1, 2, 2]);
  hiashi.hiashiCloak = 0;
  combat.end(g);
  assert.deepEqual(combat.options(g, hiashi, 2, { ignoreCost: true }), []);
});

test('Palm Wall is hidden, reflects at half damage to distinct enemies and stacks permanent cooldown penalties', () => {
  const g = battle();
  const [hiashi] = g.teams[0];
  const [sasuke, shino, shikamaru] = g.teams[1];
  cast(g, hiashi, 1, sasuke);
  assert.ok(!statuses(g, sasuke).some(status => status.name === 'Air Vacuum Palm Wall'));
  combat.end(g);
  cast(g, sasuke, 0, hiashi);
  assert.equal(hiashi.hp, 100);
  assert.equal(hiashi.hiashiCloak, 3);
  assert.deepEqual([sasuke.hp, shino.hp, shikamaru.hp], [85, 85, 100]);
  assert.deepEqual([sasuke, shino, shikamaru].map(t => combat.effect(g, t, 'hiashiPalmTax')), [1, 1, undefined]);
  assert.ok(statuses(g, shino).some(status => status.name === 'Air Vacuum Palm Wall' && status.until === Infinity));
  combat.end(g);
  round(g);
  round(g);
  hiashi.hiashiCloak = 0;
  cast(g, hiashi, 1, sasuke);
  combat.end(g);
  cast(g, sasuke, 0, hiashi);
  assert.deepEqual([sasuke.hp, shino.hp, shikamaru.hp], [70, 85, 100]);
  assert.equal(combat.effect(g, sasuke, 'hiashiPalmTax'), 2);
  assert.equal(combat.effect(g, shino, 'hiashiPalmTax'), 1);
});

test('Palm Wall redirects an area skill away from Hiashi’s whole team', () => {
  const g = battle();
  const [hiashi] = g.teams[0];
  const [, , shikamaru] = g.teams[1];
  cast(g, hiashi, 1, shikamaru);
  combat.end(g);
  cast(g, shikamaru, 1, 'all enemies');
  assert.deepEqual(g.teams[0].map(unit => unit.hp), [100, 100, 100]);
  assert.deepEqual(g.teams[1].map(unit => unit.hp), [92, 92, 100]);
});

test('Hiashi Defense heals twice when cloaked, and always grants one turn of invulnerability', () => {
  const g = battle();
  const [hiashi] = g.teams[0];
  hiashi.hp = 70;
  cast(g, hiashi, 3, hiashi);
  assert.ok(combat.effect(g, hiashi, 'invulnerable'));
  assert.equal(hiashi.hp, 80);
  round(g);
  assert.equal(hiashi.hp, 90);
  assert.equal(combat.effect(g, hiashi, 'invulnerable'), undefined);
  round(g);
  assert.equal(hiashi.hp, 90);
});
