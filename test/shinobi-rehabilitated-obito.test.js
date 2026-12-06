'use strict';

// Rehabilitated Obito (S): Space-Time Rift (an enemy skill replaced until they spend a turn removing it; it gets
// pricier each unused turn and is lost for good after 3), Left-Eye Kamui with Mangekyo Overexertion, Right-Eye
// Kamui, Abandoned and Forgotten (treated as dead for 2 turns) and Kamui Save.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
for (const module of ['roster-data.js', 'skill-range.js', 'mission-data.js', 'madara-content.js', 'guy-content.js', 'twin-dragons-guy-content.js',
    'darui-content.js', 'kage-content.js', 'torune-content.js', 'gate-lee-content.js', 'obito-content.js', 'rehabilitated-obito-content.js',
    'character-edits.js', 'combat-kits.js', 'combat.js', 'mission-art.js', 'missions.js']) {
    require(path.join(arena, module));
}
const engine = globalThis.ShinobiCombat;
const id = slug => '/chars/' + slug;
const full = () => ({ taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 });
function battle() {
    const game = engine.create([['rehabilitated-obito-(s)', 'inuzuka-kiba', 'aburame-shino'].map(id),
        ['temari', 'haku', 'momochi-zabuza'].map(id)], () => 0.5);
    game.chakra = [full(), full()];
    return { game, obito: game.teams[0][0], kiba: game.teams[0][1], temari: game.teams[1][0], haku: game.teams[1][1] };
}
const pass = game => { engine.end(game); game.chakra = [full(), full()]; };
const slotName = (game, unit, index) => engine.skillFor(game, unit, index).name;
// Obito passes, Temari uses Cutting Whirlwind on Kiba, and it is Obito's turn again.
function temariAttacked() {
    const setup = battle();
    pass(setup.game);
    assert.ok(engine.cast(setup.game, setup.temari, 0, setup.kiba));
    pass(setup.game);
    return setup;
}

test('Rehabilitated Obito (S) is unlocked by a Jinchuuriki-rank mission played with Uchiha Obito (S), after his mission', () => {
    const missions = globalThis.ShinobiMissions;
    assert.ok(engine.ready.has(id('rehabilitated-obito-(s)')));
    assert.ok(missions.newCharacters.has(id('rehabilitated-obito-(s)')));
    const redemption = missions.missions.find(entry => entry.id === '/mission/obitos-redemption');
    const mask = missions.missions.find(entry => entry.id === '/mission/the-man-behind-the-mask');
    assert.equal(missions.rankOf(redemption), 7, 'Jinchuuriki');
    assert.ok(missions.rankOf(redemption) > missions.rankOf(mask));
    assert.deepEqual(redemption.displayObjectives, ['Win 6 battles in a row with Uchiha Obito (S).']);
});

test('Left-Eye Kamui deals 20 piercing, rifts the last skill used, and costs Obito 5 health (more on every later use)', () => {
    const { game, obito, temari, kiba } = temariAttacked();
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['bloodline']);
    const start = obito.hp; // Cutting Whirlwind clipped him for 10
    engine.cast(game, obito, 0, temari);
    assert.equal(temari.hp, 80);
    assert.equal(obito.hp, start - 5);
    assert.equal(slotName(game, temari, 0), 'Space-Time Rift');
    pass(game);
    assert.equal(engine.options(game, temari, 0).length, 1, 'the Rift can be used to remove it');
    assert.ok(engine.cast(game, temari, 0, temari));
    assert.equal(slotName(game, temari, 0), 'Cutting Whirlwind', 'removed');
    assert.ok(kiba.hp > 0);
    pass(game);
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['bloodline', 'random'], 'after the first use: +1 random');
    engine.cast(game, obito, 0, temari);
    assert.equal(temari.hp, 50, '30 damage');
    assert.equal(obito.hp, start - 15, '10 self-damage');
    pass(game); pass(game); pass(game); pass(game); // skip a whole turn: the boost stays, and does not grow
    assert.deepEqual(engine.skillCosts(game, obito, 0), ['bloodline', 'random'], 'not only back-to-back; does not stack');
    const before = { temari: temari.hp, obito: obito.hp };
    engine.cast(game, obito, 0, temari);
    assert.equal(before.temari - temari.hp, 30);
    assert.equal(before.obito - obito.hp, 10);
});

test('Space-Time Rift costs 1 more random each unused turn and is permanent after 3 unused turns', () => {
    const { game, obito, temari } = temariAttacked();
    engine.cast(game, obito, 0, temari);
    pass(game); // Temari's turn 1: unused
    assert.deepEqual(engine.skillCosts(game, temari, 0), []);
    pass(game); pass(game); // turn 2
    assert.deepEqual(engine.skillCosts(game, temari, 0), ['random']);
    pass(game); pass(game); // turn 3
    assert.deepEqual(engine.skillCosts(game, temari, 0), ['random', 'random']);
    pass(game); pass(game);
    assert.equal(slotName(game, temari, 0), 'Space-Time Rift');
    assert.equal(engine.options(game, temari, 0).length, 0, 'lost for good: the Rift cannot be used');
    assert.ok(engine.options(game, temari, 1).length, 'her other skills still work');
});

test('Abandoned and Forgotten treats a character with a lost skill as dead for 2 turns', () => {
    const { game, obito, kiba, temari } = temariAttacked();
    assert.equal(engine.options(game, obito, 2).includes(temari), false, 'not before a skill is lost for good');
    engine.cast(game, obito, 0, temari);
    for (let turn = 0; turn < 6; turn++) pass(game);
    obito.acted = -1;
    assert.ok(engine.options(game, obito, 2).includes(temari));
    engine.cast(game, obito, 2, temari);
    pass(game);
    assert.equal(engine.options(game, temari, 1).length, 0, 'cannot act');
    pass(game);
    assert.equal(engine.options(game, kiba, 0).includes(temari), false, 'cannot be targeted');
    assert.equal(game.winner, null);
    pass(game);
    assert.equal(engine.options(game, temari, 1).length, 0, 'cannot act on the second turn');
    pass(game);
    assert.ok(engine.options(game, kiba, 0).includes(temari), 'can be targeted once the banish expires');
    pass(game);
    assert.ok(engine.options(game, temari, 1).length, 'back after 2 turns');
});

test('Right-Eye Kamui counters the first harmful enemy skill on the ally and rifts it', () => {
    const { game, obito, kiba, temari } = battle();
    engine.cast(game, obito, 1, kiba);
    pass(game);
    engine.cast(game, temari, 0, kiba);
    assert.equal(kiba.hp, 100, 'countered');
    assert.equal(slotName(game, temari, 0), 'Space-Time Rift');
});

test('Kamui Save ignores the first enemy skill on the target, costs Obito 5, and gets pricier in a row', () => {
    const { game, obito, kiba, temari, haku } = battle();
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['random']);
    engine.cast(game, obito, 3, kiba);
    assert.equal(obito.hp, 95);
    pass(game);
    engine.cast(game, temari, 0, kiba);
    assert.equal(kiba.hp, 100, 'the first is ignored');
    engine.cast(game, haku, 0, kiba);
    assert.ok(kiba.hp < 100, 'the second gets through');
    pass(game);
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['random', 'random'], 'second use in a row');
    engine.cast(game, obito, 3, obito);
    pass(game); pass(game);
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['random', 'random', 'random'], 'third use in a row');
    pass(game); pass(game);
    assert.deepEqual(engine.skillCosts(game, obito, 3), ['random'], 'back to normal after a turn without it');
});

test('Left-Eye Kamui moves a Space-Time Rift already on the enemy 1 turn forward', () => {
    const { game, obito, temari } = temariAttacked();
    engine.cast(game, obito, 0, temari);
    pass(game); pass(game); // Temari leaves the Rift unused; Obito's turn again
    const before = engine.skillCosts(game, temari, 0).length;
    engine.cast(game, obito, 0, temari);
    assert.equal(engine.skillCosts(game, temari, 0).length, before + 1, 'one more random chakra right away');
    assert.equal(temari.rifts.get(0).permanent, false, 'still escapable');
    pass(game); // Temari's turn: she can still escape now
    assert.ok(engine.options(game, temari, 0).length > 0);
    pass(game); // left unused a second time: without the boost it would still be escapable
    assert.equal(temari.rifts.get(0).permanent, true, 'lost for good a turn early');
});

test('Left-Eye Kamui accelerates the sole active Rift even if another skill was last used', () => {
    const { game, obito, temari } = temariAttacked();
    assert.ok(engine.cast(game, obito, 0, temari));
    pass(game);
    assert.ok(engine.cast(game, temari, 3, temari));
    pass(game);
    assert.ok(engine.cast(game, obito, 0, temari));
    assert.deepEqual([...temari.rifts.keys()], [0]);
    assert.equal(temari.rifts.get(0).unused, 2);
});

test('Right-Eye Kamui counters through an existing Rift without starting a second one', () => {
    const { game, obito, kiba, temari } = temariAttacked();
    assert.ok(engine.cast(game, obito, 0, temari));
    pass(game);
    assert.ok(engine.cast(game, temari, 3, temari));
    pass(game);
    assert.ok(engine.cast(game, obito, 1, kiba));
    pass(game);
    const hp = kiba.hp;
    assert.ok(engine.cast(game, temari, 1, 'all enemies'));
    assert.equal(kiba.hp, hp);
    assert.deepEqual([...temari.rifts.keys()], [0]);
});

test('Permanent Rifts free space for a new Rift but preserve one original skill slot', () => {
    const { game, obito, temari } = battle();
    obito.hp = 1000;
    temari.hp = 1000;
    for (let index = 0; index < 4; index++) {
        temari.lastUsedIndex = index;
        assert.ok(engine.cast(game, obito, 0, temari));
        for (let turn = 0; turn < 6; turn++) pass(game);
        assert.equal(temari.rifts.size, Math.min(index + 1, 3));
    }
    assert.equal(slotName(game, temari, 3), 'Fan Defence Technique');
    pass(game);
    assert.ok(engine.options(game, temari, 3).includes(temari));
});
