'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-kisame-test-secret';
require('../server');

const engine = () => globalThis.ShinobiCombat;
const team = (...ids) => ids.map(id => '/chars/' + id);
const cast = (game, unit, index, target) =>
  assert.equal(engine().cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);
const fill = (game, side, amount = 3) => {
  for (const type of ['taijutsu', 'bloodline', 'ninjutsu', 'genjutsu']) game.chakra[side][type] = amount;
};
const total = (game, side) => Object.values(game.chakra[side]).reduce((sum, value) => sum + value, 0);
const pass = game => engine().end(game);

const kisameBattle = () => engine().create([
  team('hoshigaki-kisame-(s)', 'uzumaki-naruto', 'hyuuga-hinata'),
  team('uzumaki-naruto', 'haruno-sakura', 'aburame-shino'),
], () => 0.5);
const sharkBattle = () => engine().create([
  team('samehada-fusion-kisame-(s)', 'haruno-sakura', 'hyuuga-hinata'),
  team('uzumaki-naruto', 'haruno-sakura', 'aburame-shino'),
], () => 0.5);

test('Kisame (S): 1000 Hungry Sharks grants 5 unpierceable reduction, punishes attackers and swaps to Samehada Ravage', () => {
  const game = kisameBattle();
  const [kisame] = game.teams[0];
  const [naruto] = game.teams[1];
  cast(game, kisame, 0, kisame);
  assert.equal(engine().skillName(kisame, 0, game), 'Samehada Ravage');
  pass(game);
  cast(game, naruto, 0, kisame); // Uzumaki Naruto Combo: 20 damage
  assert.equal(kisame.hp, 85, '20 damage minus 5 reduction');
  assert.equal(naruto.hp, 90, 'the sharks deal 10 piercing back');
});

test('Kisame (S): Samehada Ravage deals 25 piercing, removes a bloodline/ninjutsu chakra and triggers the sharks', () => {
  const game = kisameBattle();
  const [kisame] = game.teams[0];
  const sakura = game.teams[1][1];
  cast(game, kisame, 0, kisame);
  pass(game);
  pass(game);
  fill(game, 1);
  const before = { ...game.chakra[1] };
  cast(game, kisame, 0, sakura);
  assert.equal(sakura.hp, 65, '25 piercing + 10 from the sharks');
  assert.equal(game.chakra[1].bloodline + game.chakra[1].ninjutsu, before.bloodline + before.ninjutsu - 1);
  assert.equal(game.chakra[1].taijutsu, before.taijutsu);
});

test('Kisame (S): Shark Bomb punishes harmful skills, and a second bomb deals piercing damage and removes chakra', () => {
  const game = kisameBattle();
  const [kisame, ally] = game.teams[0];
  const [naruto] = game.teams[1];
  cast(game, kisame, 1, naruto);
  pass(game);
  fill(game, 1);
  cast(game, naruto, 0, ally);
  assert.equal(naruto.hp, 80, '20 damage for using a harmful skill');
  assert.equal(game.chakra[1].taijutsu + game.chakra[1].genjutsu, 5, 'lost one taijutsu or genjutsu');
  pass(game);
  fill(game, 1);
  const mine = total(game, 0);
  cast(game, kisame, 1, naruto); // no cooldown
  assert.equal(naruto.hp, 60, '20 piercing on an already-bombed enemy');
  assert.equal(game.chakra[1].taijutsu + game.chakra[1].genjutsu, 5);
  assert.equal(total(game, 0), mine, 'the chakra is removed, not stolen');
});

test('Kisame (S): Super Shark Bomb hits everyone and makes Kisame ignore non-physical skills', () => {
  const game = kisameBattle();
  const [kisame] = game.teams[0];
  const shino = game.teams[1][2];
  fill(game, 1);
  cast(game, kisame, 2, 'all enemies');
  for (const enemy of game.teams[1]) assert.equal(enemy.hp, 80);
  assert.equal(game.chakra[1].taijutsu, 3, 'never removes taijutsu');
  assert.equal(total(game, 1), 12 - 3);
  pass(game);
  // Chakra Leach (Affliction): a non-physical skill can't be used on him.
  assert.equal(engine().cast(game, shino, 0, kisame, { prepaid: true }), false);
  assert.equal(kisame.hp, 100, 'non-physical skill ignored');
});

test('Kisame (S): Samehada Heal heals 15 only after Kisame removed or stole chakra last turn', () => {
  const game = kisameBattle();
  const [kisame] = game.teams[0];
  const [naruto] = game.teams[1];
  kisame.hp = 50;
  cast(game, kisame, 3, kisame);
  assert.equal(kisame.hp, 50, 'no chakra removed yet');
  assert.ok(engine().effect(game, kisame, 'invulnerable'));
  pass(game);
  pass(game);
  fill(game, 1);
  cast(game, kisame, 2, 'all enemies');
  pass(game);
  pass(game);
  kisame.cooldown[3] = 0;
  cast(game, kisame, 3, kisame);
  assert.equal(kisame.hp, 65);
  assert.ok(naruto.hp < 100);
});

test('Shark Form Kisame (S): renamed, with the new skills and passive', () => {
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/samehada-fusion-kisame-(s)');
  assert.equal(fighter.name, 'Kisame Hoshigaki (Shark Form)');
  assert.deepEqual(fighter.skills.map(skill => skill.name), ['Predatory Bite', 'Shark Spines',
    'Super Explosive Water Shockwave', 'Whirlwind Spin', 'Passive: Samehada Fusion', 'Predator Hunting']);
});

test('Shark Form Kisame (S): Predatory Bite marks, and on a marked enemy heals 5 and costs 1 random next turn', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const [naruto] = game.teams[1];
  kisame.hp = 50;
  cast(game, kisame, 0, naruto);
  assert.equal(naruto.hp, 80);
  pass(game);
  cast(game, naruto, 0, kisame); // marked Naruto attacks Kisame: 5 stolen and re-marked
  assert.equal(naruto.hp, 75);
  assert.equal(kisame.hp, 50 - 20 + 5);
  pass(game);
  assert.deepEqual(engine().skillCosts(game, kisame, 0), ['taijutsu']);
  cast(game, kisame, 0, naruto);
  assert.equal(naruto.hp, 75 - 5 - 20, 'passive steal on a marked target + 20 piercing');
  assert.equal(kisame.hp, 35 + 5 + 5);
  pass(game);
  pass(game);
  assert.deepEqual(engine().skillCosts(game, kisame, 0), ['random']);
});

test('Shark Form Kisame (S): marks last 2 turns, so a Bite mark is still there on Kisame\'s next turn', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const [naruto] = game.teams[1];
  kisame.hp = 80;
  cast(game, kisame, 0, naruto);
  pass(game);
  pass(game);
  assert.ok(engine().cast(game, kisame, 0, naruto, { prepaid: true }));
  assert.equal(kisame.hp, 90, '5 stolen by the passive + 5 healed by the bite on a marked enemy');
  assert.equal(naruto.hp, 100 - 20 - 5 - 20, 'second bite + passive steal on the still-marked enemy');
});

test('Shark Form Kisame (S): Shark Spines steals 30 health and a helpful effect and stuns drain skills', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const [naruto] = game.teams[1];
  pass(game);
  cast(game, naruto, 2, naruto); // Shadow Clones (helpful)
  pass(game);
  kisame.hp = 60;
  cast(game, kisame, 1, naruto);
  assert.equal(naruto.hp, 70);
  assert.equal(kisame.hp, 90);
  assert.ok(!engine().effect(game, naruto, 'clones'), 'Shadow Clones stolen');
  assert.ok(engine().effect(game, kisame, 'clones'));
  assert.ok(engine().effect(game, naruto, 'drainSkillBlock'));
});

test('Shark Form Kisame (S): Shark Spines on a marked enemy steals every helpful effect', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const [naruto] = game.teams[1];
  pass(game);
  cast(game, naruto, 2, naruto);
  naruto.shields = 20;
  pass(game);
  mark(game, naruto, kisame);
  cast(game, kisame, 1, naruto);
  assert.equal(naruto.shields, 0);
  assert.ok(!engine().effect(game, naruto, 'clones'));
  assert.ok(naruto.effects.drainSkillBlock.until >= game.turn + 3, 'stunned for 2 turns');
});

function mark(game, target, kisame) {
  target.marks.set(kisame, { samehadaFusion: game.turn + 1 });
}

test('Shark Form Kisame (S): Shockwave deals 5 affliction and delays harmful skills (longer on marked enemies)', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const [naruto, sakura] = game.teams[1];
  mark(game, naruto, kisame);
  cast(game, kisame, 2, 'all enemies');
  assert.equal(naruto.hp, 90, '5 affliction + 5 stolen by the passive from a marked enemy');
  assert.equal(sakura.hp, 95);
  assert.ok(naruto.effects.delayCast.until > sakura.effects.delayCast.until);
  assert.ok((naruto.marks.get(kisame).samehadaFusion) >= game.turn + 1, 'marked again');
});

test('Shark Form Kisame (S): Whirlwind Spin moves harmful effects onto an enemy and gives damage reduction', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const [naruto, sakura] = game.teams[1];
  pass(game);
  pass(game);
  kisame.effects.weakness = { until: game.turn + 3, value: 10, origin: { side: 1, slot: 1, index: 0, harmful: true } };
  kisame.effects.stun = { until: game.turn + 1, value: ['mental'], origin: { side: 1, slot: 1, index: 0, harmful: true } };
  cast(game, kisame, 3, naruto);
  assert.ok(!engine().effect(game, kisame, 'stun') && !engine().effect(game, kisame, 'weakness'));
  assert.deepEqual(engine().effect(game, naruto, 'stun'), ['mental'], 'stun passed to Naruto');
  assert.equal(engine().effect(game, naruto, 'weakness'), 10);
  assert.ok(naruto.effects.weakness.until <= game.turn + 1, 'only for 1 turn');
  assert.ok(engine().effect(game, kisame, 'whirlwindGuard'));
});

test('Shark Form Kisame (S): Whirlwind Spin reduces incoming damage by 35% and cleanses both Kisame and an ally', () => {
  const game = sharkBattle();
  const [kisame, ally] = game.teams[0];
  const [naruto] = game.teams[1];
  pass(game);
  cast(game, naruto, 0, ally);
  pass(game);
  ally.effects.stun = { until: game.turn + 1, value: ['physical'], origin: { side: 1, slot: 0, index: 0, harmful: true } };
  kisame.effects.stun = { until: game.turn + 1, value: ['mental'], origin: { side: 1, slot: 0, index: 0, harmful: true } };
  cast(game, kisame, 3, ally);
  assert.ok(!engine().effect(game, ally, 'stun'));
  assert.ok(!engine().effect(game, kisame, 'stun'), 'Kisame is cleansed too');
  pass(game);
  cast(game, game.teams[1][1], 0, kisame); // KO Punch: 20 damage -> 13 after 35% reduction
  assert.equal(kisame.hp, 87);
});

test('Shark Form Kisame (S): enemy chakra removal on Kisame removes nothing', () => {
  const game = engine().create([
    team('samehada-fusion-kisame-(s)', 'haruno-sakura', 'hyuuga-hinata'),
    team('hyuuga-neji', 'haruno-sakura', 'aburame-shino'),
  ], () => 0.5);
  const [kisame] = game.teams[0];
  const shino = game.teams[1][2];
  pass(game);
  fill(game, 0);
  const before = total(game, 0);
  cast(game, shino, 0, kisame);
  assert.equal(total(game, 0), before);
});

test('Shark Form Kisame (S): new costs and cooldowns for Shark Spines and the Shockwave', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  assert.deepEqual(engine().skillCosts(game, kisame, 1), ['bloodline', 'random']);
  assert.deepEqual(engine().skillCosts(game, kisame, 2), ['random', 'random']);
  const spines = globalThis.shinobiRoster.roster.find(f => f.id === '/chars/samehada-fusion-kisame-(s)').skills[1];
  assert.equal(spines.cooldown, '2');
});

test('Shark Form Kisame (S): the Shockwave swaps to Predator Hunting until it is used, then swaps back', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  const enemies = game.teams[1];
  cast(game, kisame, 2, 'all enemies');
  assert.equal(engine().skillName(kisame, 2, game), 'Predator Hunting');
  pass(game);
  pass(game);
  assert.equal(engine().cooldownRemaining(game, kisame, 2), 0, 'Predator Hunting has its own cooldown');
  assert.deepEqual(engine().skillCosts(game, kisame, 2), ['taijutsu', 'bloodline', 'random']);
  enemies[1].effects.invulnerable = { until: game.turn + 9, value: true };
  kisame.hp = 50;
  cast(game, kisame, 2, kisame);
  const prey = enemies[1]; // random pick: the test's fixed random number (0.5) lands on the middle enemy
  assert.equal(prey.hp, 80, '5 from the Shockwave earlier, then 15 stolen through invulnerability');
  assert.equal(kisame.hp, 65);
  assert.ok(prey.marks.get(kisame).samehadaFusion >= game.turn + 3, 'marked for 2 turns');
  assert.ok(engine().effect(game, kisame, 'stunImmune'));
  assert.equal(engine().skillName(kisame, 2, game), 'Super Explosive Water Shockwave');
  assert.ok(engine().cooldownRemaining(game, kisame, 2) > 0, 'the Shockwave is still cooling down');
  pass(game);
  pass(game);
  pass(game);
  pass(game);
  assert.equal(prey.hp, 50, '15 stolen each turn for 3 turns');
});

test('Shark Form Kisame (S): Predator Hunting picks perfectly at random, marked or not', () => {
  const picks = new Set();
  for (const roll of [0, 0.4, 0.9]) {
    const game = engine().create([
      team('samehada-fusion-kisame-(s)', 'haruno-sakura', 'hyuuga-hinata'),
      team('uzumaki-naruto', 'haruno-sakura', 'aburame-shino'),
    ], () => roll);
    const [kisame] = game.teams[0];
    for (const enemy of game.teams[1]) enemy.marks.set(kisame, { samehadaFusion: game.turn + 3 });
    kisame.predatorHuntingReady = true;
    cast(game, kisame, 2, kisame);
    picks.add(game.teams[1].findIndex(enemy => enemy.hp < 100));
  }
  assert.deepEqual([...picks].sort(), [0, 1, 2], 'every enemy can be picked even when all are already marked');
});

test('Shark Form Kisame (S): Predator Hunting keeps its 5-turn cooldown while the Shockwave is out', () => {
  const game = sharkBattle();
  const [kisame] = game.teams[0];
  cast(game, kisame, 2, 'all enemies');
  pass(game); pass(game);
  cast(game, kisame, 2, kisame); // Predator Hunting
  for (let turn = 0; turn < 3; turn++) { pass(game); pass(game); }
  assert.equal(engine().cooldownRemaining(game, kisame, 2), 0, 'Shockwave ready (3-turn cooldown)');
  cast(game, kisame, 2, 'all enemies');
  assert.equal(engine().skillName(kisame, 2, game), 'Predator Hunting');
  assert.ok(engine().cooldownRemaining(game, kisame, 2) > 0, 'Predator Hunting still on its 5-turn cooldown');
});
