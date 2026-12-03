'use strict';

// Uchiha Itachi rework: Mangekyou Sharingan (30% reflect), Amaterasu (stacking, unremovable), Tsukuyomi
// (half damage, +1 random cost, 25 damage per new skill) and Exploding Shadow Clone (self counter / enemy bomb).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
for (const module of ['roster-data.js', 'skill-range.js', 'mission-data.js', 'madara-content.js', 'guy-content.js', 'twin-dragons-guy-content.js',
    'darui-content.js', 'kage-content.js', 'torune-content.js', 'gate-lee-content.js', 'character-edits.js', 'combat-kits.js', 'combat.js']) {
    require(path.join(arena, module));
}
const engine = globalThis.ShinobiCombat;
const id = slug => '/chars/' + slug;
const full = { taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 };
function battle() {
    const game = engine.create([['uchiha-itachi', 'inuzuka-kiba', 'aburame-shino'].map(id),
        ['temari', 'haku', 'momochi-zabuza'].map(id)], () => 0.5);
    game.chakra = [{ ...full }, { ...full }];
    return { game, itachi: game.teams[0][0], kiba: game.teams[0][1], naruto: game.teams[1][0], sakura: game.teams[1][1] };
}
const pass = game => { engine.end(game); game.chakra = [{ ...full }, { ...full }]; };
// Temari's Cutting Whirlwind: 20 piercing damage to one enemy, no cooldown. (Fighters below: "naruto" is Temari,
// "sakura" is Haku, whose Flying Water Needles deal 35.)
const combo = (game, temari, target) => assert.ok(engine.cast(game, temari, 0, target), 'Cutting Whirlwind was used');

test('Mangekyou Sharingan reflects 30% of enemy damage for Itachi and the chosen ally, unseen, and cheapens his skills', () => {
    const { game, itachi, kiba, naruto } = battle();
    assert.deepEqual(engine.skillCosts(game, itachi, 1), ['ninjutsu', 'ninjutsu']);
    assert.deepEqual(engine.skillCosts(game, itachi, 2), ['genjutsu', 'genjutsu']);
    engine.cast(game, itachi, 0, kiba);
    assert.deepEqual(engine.skillCosts(game, itachi, 1), ['ninjutsu']);
    assert.deepEqual(engine.skillCosts(game, itachi, 2), ['genjutsu']);
    assert.equal(engine.statuses(game, kiba).length, 0, 'invisible');
    assert.equal(engine.statuses(game, itachi).length, 0, 'invisible');
    pass(game);
    combo(game, naruto, kiba);
    // Cutting Whirlwind hits Kiba for 20 and also clips Itachi and Shino for 10 each.
    assert.equal(kiba.hp, 80);
    assert.equal(itachi.hp, 90);
    assert.equal(naruto.hp, 91, '30% of 20 (Kiba) + 30% of 10 (Itachi) reflected; Shino is not protected');
    pass(game); pass(game);
    const before = naruto.hp;
    combo(game, naruto, itachi);
    assert.ok(naruto.hp < before, 'still reflecting on the second turn');
    pass(game); pass(game);
    const after = naruto.hp;
    combo(game, naruto, kiba);
    assert.equal(naruto.hp, after, 'over after 2 turns');
});

test('Amaterasu burns for 2 turns, grows permanently each turn the enemy uses a new skill, and cannot be removed', () => {
    const { game, itachi, kiba, naruto } = battle();
    engine.cast(game, itachi, 1, naruto);
    assert.equal(naruto.hp, 80);
    assert.ok(engine.statuses(game, naruto).length, 'shown on the enemy');
    pass(game);
    combo(game, naruto, kiba); // a new skill: +10 a turn, permanently
    pass(game);
    assert.equal(naruto.hp, 50, '20 (second turn) + 10 (stack)');
    pass(game); // Naruto does nothing
    pass(game);
    assert.equal(naruto.hp, 40, 'only the permanent 10 remains');
    naruto.effects = {}; naruto.marks.clear(); naruto.traps = [];
    pass(game); pass(game);
    assert.equal(naruto.hp, 30, 'still burning after a cleanse');
});

test('Tsukuyomi halves damage, adds 1 genjutsu to costs and deals 25 each turn the enemy does NOT use a new skill', () => {
    const { game, itachi, kiba, naruto } = battle();
    const base = engine.skillCosts(game, naruto, 0);
    engine.cast(game, itachi, 2, naruto);
    pass(game);
    assert.deepEqual(engine.skillCosts(game, naruto, 0), [...base, 'genjutsu'], '1 extra genjutsu, not random');
    combo(game, naruto, kiba); // used a new skill: no Tsukuyomi damage this turn
    assert.equal(kiba.hp, 90, 'half of 20');
    pass(game);
    assert.equal(naruto.hp, 100, 'no damage after a turn with a new skill');
    pass(game); // Temari does nothing on her second affected turn
    pass(game);
    assert.equal(naruto.hp, 75, '25 damage after a turn without a new skill');
    pass(game); pass(game);
    assert.equal(naruto.hp, 75, 'over after 2 turns');
    pass(game);
    assert.deepEqual(engine.skillCosts(game, naruto, 0), base, 'cost back to normal');
});

test('Tsukuyomi stops when it is removed', () => {
    const { game, itachi, naruto } = battle();
    engine.cast(game, itachi, 2, naruto);
    pass(game);
    delete naruto.effects.halfPower; delete naruto.effects.genjutsuTax; // cleansed
    pass(game);
    assert.equal(naruto.hp, 100);
});

test('Exploding Shadow Clone on Itachi ignores the first enemy skill and punishes that enemy; all of them during Mangekyou', () => {
    const { game, itachi, naruto, sakura } = battle();
    engine.cast(game, itachi, 3, itachi);
    assert.equal(engine.statuses(game, itachi).length, 0, 'invisible');
    pass(game);
    combo(game, naruto, itachi);
    assert.equal(itachi.hp, 100, 'ignored');
    assert.equal(naruto.hp, 80, '20 piercing');
    assert.ok(engine.effect(game, naruto, 'stun'), 'stunned');
    engine.cast(game, sakura, 0, itachi);
    assert.ok(itachi.hp < 100, 'only the first skill is ignored');
    pass(game);
    assert.equal(engine.options(game, naruto, 0).length, 0, 'still stunned on his next turn');

    const second = battle();
    engine.cast(second.game, second.itachi, 0, second.itachi);
    second.itachi.acted = -1;
    second.game.chakra[0] = { ...full };
    engine.cast(second.game, second.itachi, 3, second.itachi);
    pass(second.game);
    combo(second.game, second.naruto, second.itachi);
    engine.cast(second.game, second.sakura, 0, second.itachi);
    assert.equal(second.itachi.hp, 100, 'every skill ignored during Mangekyou');
    assert.equal(second.naruto.hp, 80, 'the first attacker is hit');
    assert.equal(second.sakura.hp, 100, 'only one enemy is damaged');
});

test('Exploding Shadow Clone on an enemy explodes a turn later (instantly during Mangekyou) with a shorter cooldown', () => {
    const { game, itachi, naruto } = battle();
    engine.cast(game, itachi, 3, naruto);
    assert.equal(naruto.hp, 100);
    assert.equal(engine.statuses(game, naruto).length, 0, 'invisible');
    assert.equal(engine.cooldownRemaining(game, itachi, 3), 3, 'cooldown 4 shortened by 2 (counted from the turn used)');
    pass(game); pass(game);
    assert.equal(naruto.hp, 80);
    pass(game);
    assert.equal(engine.options(game, naruto, 0).length, 0, 'stunned');

    const second = battle();
    engine.cast(second.game, second.itachi, 0, second.itachi);
    second.itachi.acted = -1;
    second.game.chakra[0] = { ...full };
    engine.cast(second.game, second.itachi, 3, second.naruto);
    assert.equal(second.naruto.hp, 80, 'instant during Mangekyou');
    pass(second.game);
    assert.equal(engine.options(second.game, second.naruto, 0).length, 0, 'stunned on his turn');
});

test('reworked Itachi has to be unlocked with his mission (or bought) again', () => {
    for (const module of ['mission-art.js', 'missions.js']) require(path.join(arena, module));
    const missions = globalThis.ShinobiMissions;
    assert.ok(missions.newCharacters.has(id('uchiha-itachi')));
    assert.ok(missions.missions.some(mission => mission.unlocks.includes(id('uchiha-itachi'))), 'he has a mission');
});
