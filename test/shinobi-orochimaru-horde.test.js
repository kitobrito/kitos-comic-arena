'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
for (const file of ['roster-data', 'skill-range', 'orochimaru-horde-content', 'effect-tips', 'combat-kits', 'combat']) {
  require('../.shinobi-arena/' + file);
}
const combat = globalThis.ShinobiCombat;
const battle = () => combat.create([
  ['/chars/orochimaru-(s)', '/chars/uzumaki-naruto', '/chars/inuzuka-kiba'],
  ['/chars/haruno-sakura', '/chars/uchiha-sasuke', '/chars/yamanaka-ino'],
], () => 0);
const cast = (game, unit, index, target) => assert.ok(combat.cast(game, unit, index, target, { prepaid: true }));

for (const [skill, index, helpful] of [['helpful Cure', 1, true], ['harmful KO Punch', 0, false]]) {
  test(`Snake Horde answers a new ${skill} with Wave of Swords`, () => {
    const game = battle();
    const [orochimaru, naruto] = game.teams[0];
    const [sakura, sasuke] = game.teams[1];
    cast(game, orochimaru, 1, sakura);
    assert.equal(sakura.hp, 80);
    combat.end(game);
    cast(game, sasuke, 0, naruto);
    assert.equal(sasuke.hp, 100, 'an unmarked enemy does not trigger it');
    cast(game, sakura, index, helpful ? sakura : naruto);
    assert.equal(sakura.hp, 75, 'the first affliction hit lands before the triggering skill, and Cure cannot heal it');
    assert.equal(naruto.hp, helpful ? 70 : 50, 'the triggering skill still resolves normally');
    const wave = combat.statuses(game, sakura).find(status => status.name === 'Wave of Swords');
    assert.deepEqual(wave, { side: 0, slot: 0, index: 5, name: 'Wave of Swords', harmful: true, until: 6 });
    assert.ok(game.battleCasts.some(cast => cast.side === 0 && cast.slot === 0 && cast.classes.includes('ranged')));
    assert.ok(game.log.some(line => line.includes('Orochimaru (S) used Wave of Swords on Haruno Sakura.')));
    for (const hp of [70, 65, 65]) {
      combat.end(game);
      combat.end(game);
      assert.equal(sakura.hp, hp);
    }
    assert.equal(combat.effect(game, sakura, 'healBlock'), undefined);
    assert.ok(!combat.statuses(game, sakura).some(status => status.name === 'Wave of Swords'));
  });
}

test('passing the affected turn lets Snake Horde expire without triggering Wave of Swords', () => {
  const game = battle();
  const [orochimaru, naruto] = game.teams[0];
  const [sakura] = game.teams[1];
  cast(game, orochimaru, 1, sakura);
  combat.end(game);
  combat.end(game);
  combat.end(game);
  cast(game, sakura, 0, naruto);
  assert.equal(sakura.hp, 80);
  assert.ok(!combat.statuses(game, sakura).some(status => status.name === 'Wave of Swords'));
});

test('Shadow Snake Ultimate applies the same Wave of Swords trigger', () => {
  const game = battle();
  const [orochimaru, naruto] = game.teams[0];
  const [, , ino] = game.teams[1];
  cast(game, orochimaru, 2, ino);
  assert.equal(ino.hp, 70);
  combat.end(game);
  cast(game, ino, 0, naruto);
  assert.equal(ino.hp, 65);
  assert.ok(combat.statuses(game, ino).some(status => status.name === 'Wave of Swords'));
});
