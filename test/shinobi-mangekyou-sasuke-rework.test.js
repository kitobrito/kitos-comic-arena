'use strict';

// Mangekyou Sasuke (S) rework: kito's kit sheet, with Susanoo Squish extending a stun the target already has (no
// cooldown) and Dark Genjutsu's stun lasting into Sasuke's next turn. Dark Genjutsu, Susanoo Unleashed and its alternates, Amaterasu and its spread, Susanoo Flame
// Control, the renamed unlock mission and the news post.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/mangekyou-sasuke-(s)';

function battle() {
  const game = engine.create([[id, '/chars/nara-shikamaru', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/haruno-sakura', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
  const [msasuke, shikamaru, sakura] = game.teams[0];
  const [sasuke, enemySakura, kiba] = game.teams[1];
  return { game, msasuke, shikamaru, sakura, sasuke, enemySakura, kiba };
}
const names = (game, unit) => [0, 1, 2, 3].map(index => engine.skillFor(game, unit, index).name);
const cast = (game, unit, index, target) => assert.ok(engine.cast(game, unit, index, target, { prepaid: true }),
  `${unit.fighter.name} uses ${engine.skillFor(game, unit, index).name}`);
const round = game => { engine.end(game); engine.end(game); };
const targetsOf = (game, unit, index) => engine.options(game, unit, index).map(target => target.fighter?.id ?? target);

test('the kit has the six skills of the sheet with their costs, cooldowns and classes', () => {
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === id);
  assert.deepEqual(fighter.skills.map(skill => skill.name), ['Dark Genjutsu', 'Susanoo Unleashed', 'Amaterasu',
    'Susanoo Flame Control', 'Susanoo Squish', 'Susanoo Arrow']);
  assert.deepEqual(fighter.skills.map(skill => skill.cooldown), ['1', 'None', '1', '2', 'None', 'None']);
  assert.deepEqual(fighter.skills.map(skill => skill.classes), ['Mental, Instant, Ranged.', 'Chakra, Instant.',
    'Affliction, Instant, Ranged.', 'Chakra, Instant, Affliction.', 'Chakra, Instant, Melee.', 'Chakra, Instant, Ranged.']);
  assert.match(fighter.bio, /^After defeating his older brother, Itachi/);
  assert.ok(fighter.images.some(ref => ref.kind === 'pageborda' &&
    globalThis.shinobiRoster.art[ref.asset] === 'art/mangekyou-sasuke-s/portrait.jpg'));
  const { game, msasuke } = battle();
  assert.deepEqual(names(game, msasuke), fighter.skills.slice(0, 4).map(skill => skill.name));
  assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, msasuke, slot)),
    [['genjutsu'], ['bloodline'], ['ninjutsu'], ['random']]);
});

test('his unlock mission is now The Dark Avenger, with the same goal as before', () => {
  const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === id);
  assert.equal(fighter.unlock, 'Mission: The Dark Avenger');
  const mission = globalThis.ShinobiMissions.missions.find(entry => entry.id === '/mission/awakening-of-the-mangekyou-sharingan');
  assert.equal(mission.name, 'The Dark Avenger');
  assert.deepEqual(mission.rules, [{ type: 'wins', goal: 10,
    fighters: ['/chars/uchiha-sasuke', '/chars/cursed-seal-sasuke', '/chars/uchiha-sasuke-(s)'] }]);
});

test('Dark Genjutsu deals 20 piercing damage, stuns all skills and makes affliction damage deal 5 more', () => {
  const { game, msasuke, sasuke } = battle();
  cast(game, msasuke, 0, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['all']);
  assert.equal(engine.effect(game, sasuke, 'afflictionFragile'), true);
  assert.equal(engine.cooldownRemaining(game, msasuke, 0), 2, 'cooldown 1 (counted from the turn it was used)');
  engine.end(game);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['all'], 'stunned through their turn');
  engine.end(game);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['all'], 'and still on into Sasuke\'s next turn');
  assert.equal(engine.effect(game, sasuke, 'afflictionFragile'), undefined, 'the bonus affliction damage lasts 1 turn');
  engine.end(game);
  assert.equal(engine.effect(game, sasuke, 'stun'), undefined, 'gone by their following turn');
});

test('Susanoo Unleashed is invisible, does not stack, and Dark Genjutsu turns it into Susanoo Squish for one turn', () => {
  const { game, msasuke, sasuke } = battle();
  cast(game, msasuke, 1, msasuke);
  assert.deepEqual(engine.statuses(game, msasuke), [], 'no status icon while it waits');
  assert.deepEqual(engine.options(game, msasuke, 1), [], 'it does not stack');
  round(game);
  cast(game, msasuke, 0, sasuke);
  assert.equal(msasuke.barriers.at(-1).points, 40, '40 destructible defense');
  assert.equal(names(game, msasuke)[1], 'Susanoo Unleashed', 'not this turn');
  engine.end(game);
  assert.equal(msasuke.barriers.at(-1).until >= game.turn, true, 'the defense lasts through the enemy turn');
  engine.end(game);
  assert.equal(names(game, msasuke)[1], 'Susanoo Squish');
  assert.deepEqual(engine.skillCosts(game, msasuke, 1), ['random']);
  round(game);
  assert.equal(names(game, msasuke)[1], 'Susanoo Unleashed', 'only for the one turn');
});

test('Amaterasu turns Susanoo Unleashed into Susanoo Arrow', () => {
  const { game, msasuke, kiba } = battle();
  cast(game, msasuke, 1, msasuke);
  round(game);
  cast(game, msasuke, 2, kiba);
  round(game);
  assert.equal(names(game, msasuke)[1], 'Susanoo Arrow');
  assert.deepEqual(engine.skillCosts(game, msasuke, 1), ['bloodline', 'random']);
});

test('Susanoo Squish exposes the enemy, deals 20 and makes a stun they already have last 1 more turn', () => {
  const { game, msasuke, shikamaru, sasuke, kiba } = battle();
  cast(game, msasuke, 1, msasuke);
  round(game);
  cast(game, msasuke, 0, kiba);
  round(game);
  // Shikamaru stuns the enemy team this turn, then Sasuke squishes Uchiha Sasuke.
  cast(game, shikamaru, 2, 'all enemies');
  const until = sasuke.effects.stun.until;
  cast(game, msasuke, 1, sasuke);
  assert.equal(sasuke.hp, 80);
  assert.equal(engine.effect(game, sasuke, 'exposed'), true);
  assert.equal(sasuke.effects.stun.until, until + 2, 'one more turn');
  assert.equal(kiba.effects.stun.until, until, 'the other stunned enemies are unchanged');
  engine.end(game);
  engine.end(game);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['non-mental'], 'still stunned on their next turn');
  assert.equal(engine.effect(game, kiba, 'stun'), undefined);
});

test('right after Dark Genjutsu, Susanoo Squish keeps that enemy stunned through their next turn too', () => {
  const { game, msasuke, sasuke } = battle();
  cast(game, msasuke, 1, msasuke);
  round(game);
  cast(game, msasuke, 0, sasuke);
  round(game);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['all'], 'Dark Genjutsu\'s stun is still on');
  cast(game, msasuke, 1, sasuke);
  assert.equal(engine.effect(game, sasuke, 'exposed'), true);
  engine.end(game);
  assert.deepEqual(engine.effect(game, sasuke, 'stun'), ['all'], 'stunned on their next turn as well');
  engine.end(game);
  engine.end(game);
  assert.equal(engine.effect(game, sasuke, 'stun'), undefined);
});

test('Susanoo Squish adds no stun to an enemy who is not stunned, and has no cooldown', () => {
  const { game, msasuke, sasuke, kiba } = battle();
  cast(game, msasuke, 1, msasuke);
  round(game);
  cast(game, msasuke, 0, sasuke);
  round(game);
  cast(game, msasuke, 1, kiba);
  assert.equal(engine.effect(game, kiba, 'stun'), undefined);
  assert.equal(engine.effect(game, kiba, 'exposed'), true);
  // Like any skill with no cooldown: ready again from Sasuke's next turn.
  round(game);
  assert.equal(engine.cooldownRemaining(game, msasuke, 1, { catalogIndex: 4, cooldownSlot: 4 }), 0, 'no cooldown');
});

test('Amaterasu deals 15, then 5 for 3 turns, and cannot be used on an enemy already burning', () => {
  const { game, msasuke, kiba } = battle();
  cast(game, msasuke, 2, kiba);
  assert.equal(kiba.hp, 85);
  round(game);
  assert.equal(kiba.hp, 80);
  assert.ok(!targetsOf(game, msasuke, 2).includes('/chars/inuzuka-kiba'), 'no stacking');
  round(game);
  assert.equal(kiba.hp, 75);
  round(game);
  assert.equal(kiba.hp, 70);
  round(game);
  assert.equal(kiba.hp, 70, 'over after 3 turns');
  assert.ok(targetsOf(game, msasuke, 2).includes('/chars/inuzuka-kiba'));
});

test('a helpful skill the burning enemy uses on an ally gives that ally a stack of Amaterasu', () => {
  const { game, msasuke, enemySakura, kiba } = battle();
  cast(game, msasuke, 2, enemySakura);
  engine.end(game);
  kiba.hp = 50;
  cast(game, enemySakura, 1, kiba);
  assert.equal(kiba.hp, 70, 'Cure still heals');
  engine.end(game);
  assert.equal(kiba.hp, 65, 'the stack burns on Sasuke\'s turn');
  round(game);
  round(game);
  assert.equal(kiba.hp, 55);
  round(game);
  assert.equal(kiba.hp, 55, 'the stack lasts 3 turns');
});

test('a helpful skill on themselves does not spread Amaterasu', () => {
  const { game, msasuke, enemySakura, kiba } = battle();
  cast(game, msasuke, 2, enemySakura);
  engine.end(game);
  enemySakura.hp = 50;
  cast(game, enemySakura, 1, enemySakura);
  engine.end(game);
  assert.equal(kiba.hp, 100);
});

test('Susanoo Flame Control: 20 damage reduction, a permanent burn on enemies who use non-mental skills on Sasuke', () => {
  const { game, msasuke, sasuke, kiba } = battle();
  cast(game, msasuke, 3, msasuke);
  engine.end(game);
  cast(game, kiba, 0, msasuke);
  assert.equal(msasuke.hp, 90, 'Garouga 30 minus 20');
  assert.equal(kiba.hp, 95, '5 affliction damage at once');
  cast(game, sasuke, 2, msasuke);
  assert.equal(sasuke.hp, 100, 'a mental skill sets nothing off');
  engine.end(game);
  assert.equal(kiba.hp, 90);
  for (let turn = 0; turn < 5; turn++) round(game);
  assert.equal(kiba.hp, 65, 'for the rest of the game');
  // Amaterasu can be stacked on an enemy burning from Susanoo Flame Control.
  cast(game, msasuke, 2, kiba);
  round(game);
  round(game);
  assert.ok(targetsOf(game, msasuke, 2).includes('/chars/inuzuka-kiba'));
});

test('Susanoo Arrow reaches invulnerable enemies and deals affliction damage to burning ones', () => {
  const { game, msasuke, sasuke, kiba } = battle();
  cast(game, msasuke, 1, msasuke);
  engine.end(game);
  cast(game, sasuke, 2, msasuke); // Sharingan: 5 points of damage reduction on Uchiha Sasuke.
  engine.end(game);
  cast(game, msasuke, 2, kiba);
  engine.end(game);
  cast(game, sasuke, 3, sasuke); // Swift Block: invulnerable.
  engine.end(game);
  assert.equal(names(game, msasuke)[1], 'Susanoo Arrow');
  assert.ok(targetsOf(game, msasuke, 1).includes('/chars/uchiha-sasuke'), 'Bypassing');
  cast(game, msasuke, 1, sasuke);
  assert.equal(sasuke.hp, 70, '35 minus 5 damage reduction');
  // Uchiha Sasuke burning from Amaterasu takes affliction damage, which damage reduction does not lower.
  const second = battle();
  cast(second.game, second.msasuke, 1, second.msasuke);
  engine.end(second.game);
  cast(second.game, second.sasuke, 2, second.msasuke);
  engine.end(second.game);
  cast(second.game, second.msasuke, 2, second.sasuke);
  round(second.game);
  const before = second.sasuke.hp;
  cast(second.game, second.msasuke, 1, second.sasuke);
  assert.equal(before - second.sasuke.hp, 35);
});

test('the news post shows his reworked kit as the Characters & Skills page does', async () => {
  const publish = require('../shinobi-mangekyou-sasuke-rework-news.cjs');
  const store = new Map();
  const news = { updateOne: async (filter, update) => store.set(String(filter._id), update.$set) };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  class ObjectId { constructor(value) { this.value = value; } toString() { return this.value; } }
  await publish(news, appState, ObjectId);
  const post = store.get('6a211c110000000000000089');
  assert.ok(post, 'news id ...89');
  assert.match(post.title, /Sasuke Uchiha \(Mangekyou\) rework/);
  const character = post.blocks.find(block => block.type === 'character');
  assert.deepEqual(character, { type: 'character', id, allSkills: true });
  assert.ok(post.paragraphs.some(text => /Susanoo Squish/.test(text) && /1 more turn/.test(text) && /no cooldown/.test(text)));
});
