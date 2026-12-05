'use strict';

// Uchiha Obito (S): Wood Style Absorb, Kamui Transport (invulnerable to all skills through Obito's next turn),
// Wild Wave Blast Dance (only on invulnerable enemies) and Uchiha Style Barrier (3 punishing triggers),
// unlocked by the Sannin-rank mission "The Man Behind the Mask".
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
for (const module of ['roster-data.js', 'skill-range.js', 'mission-data.js', 'madara-content.js', 'guy-content.js', 'twin-dragons-guy-content.js',
    'darui-content.js', 'kage-content.js', 'torune-content.js', 'gate-lee-content.js', 'obito-content.js', 'goofy-tobi-content.js', 'character-edits.js',
    'combat-kits.js', 'combat.js', 'mission-art.js', 'missions.js']) {
    require(path.join(arena, module));
}
const engine = globalThis.ShinobiCombat;
const id = slug => '/chars/' + slug;
const full = () => ({ taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 });
function battle() {
    const game = engine.create([['uchiha-obito-(s)', 'inuzuka-kiba', 'aburame-shino'].map(id),
        ['temari', 'haku', 'momochi-zabuza'].map(id)], () => 0.5);
    game.chakra = [full(), full()];
    return { game, obito: game.teams[0][0], kiba: game.teams[0][1], temari: game.teams[1][0], haku: game.teams[1][1] };
}
const pass = game => { engine.end(game); game.chakra = [full(), full()]; };
const total = chakra => Object.values(chakra).reduce((sum, count) => sum + count, 0);

test('Obito (S) is a playable new character unlocked by a Sannin-rank mission', () => {
    assert.ok(engine.ready.has(id('uchiha-obito-(s)')));
    const missions = globalThis.ShinobiMissions;
    assert.ok(missions.newCharacters.has(id('uchiha-obito-(s)')));
    const mission = missions.missions.find(entry => entry.id === '/mission/the-man-behind-the-mask');
    assert.equal(missions.rankOf(mission), 6, 'Sannin');
    assert.deepEqual(mission.displayObjectives, ['Win 10 battles with Uchiha Obito, Serious Tobi (S) or Hatake Kakashi.']);
});

test('Wood Style Absorb steals 20 health, and 1 chakra if the enemy uses a new skill during the mark', () => {
    const { game, obito, kiba, temari } = battle();
    obito.hp = 70;
    engine.cast(game, obito, 0, temari);
    assert.equal(temari.hp, 80);
    assert.equal(obito.hp, 90, 'heals what it steals');
    pass(game);
    const before = [total(game.chakra[0]), total(game.chakra[1])];
    assert.ok(engine.cast(game, temari, 0, kiba));
    assert.deepEqual([total(game.chakra[0]), total(game.chakra[1])], [before[0] + 1, before[1] - 2], 'Obito steals 1 (Temari also paid 1 for her skill)');

    const quiet = battle();
    engine.cast(quiet.game, quiet.obito, 0, quiet.temari);
    pass(quiet.game); // Temari does nothing during the mark
    pass(quiet.game);
    pass(quiet.game);
    const enemy = total(quiet.game.chakra[1]);
    const mine = total(quiet.game.chakra[0]);
    assert.ok(engine.cast(quiet.game, quiet.temari, 0, quiet.kiba));
    assert.deepEqual([total(quiet.game.chakra[0]), total(quiet.game.chakra[1])], [mine, enemy - 1], 'no steal after the mark ends');
});

test('Kamui Transport hits through invulnerability and seals the enemy off until the end of Obito’s next turn', () => {
    const { game, obito, kiba, temari } = battle();
    engine.cast(game, obito, 1, temari);
    assert.equal(temari.hp, 70);
    assert.ok(engine.effect(game, temari, 'invulnerable'));
    assert.ok(engine.effect(game, temari, 'friendlyGuard'), 'their allies cannot help them either');
    pass(game); pass(game); // Obito's next turn
    assert.ok(engine.effect(game, temari, 'invulnerable'), 'still invulnerable on Obito’s next turn');
    engine.cast(game, kiba, 0, temari);
    assert.equal(temari.hp, 70, 'Obito’s teammates cannot hit them either');
    assert.ok(engine.options(game, obito, 2).includes(temari), 'Wild Wave can target them');
    engine.cast(game, obito, 2, temari);
    assert.equal(temari.hp, 35, 'Wild Wave: 35 affliction through invulnerability');
    pass(game);
    assert.equal(engine.effect(game, temari, 'invulnerable'), undefined, 'gone on their next turn');
});

test('Kamui deals 40 piercing to an already-invulnerable enemy; Wild Wave needs an invulnerable target', () => {
    const { game, obito, temari } = battle();
    assert.equal(engine.options(game, obito, 2).includes(temari), false, 'Wild Wave: not on a normal enemy');
    pass(game);
    engine.cast(game, temari, 3, temari); // Fan Defence: invulnerable
    pass(game);
    assert.ok(engine.options(game, obito, 2).includes(temari));
    engine.cast(game, obito, 1, temari);
    assert.equal(temari.hp, 60, '40 piercing through her own invulnerability');
});

test('Uchiha Style Barrier punishes the next 3 harmful skills on the ally, and cannot be reused while active', () => {
    const { game, obito, kiba, temari, haku } = battle();
    engine.cast(game, obito, 3, kiba);
    assert.equal(engine.statuses(game, temari).length, 0);
    pass(game);
    engine.cast(game, temari, 0, kiba);
    engine.cast(game, haku, 0, kiba);
    assert.equal(temari.hp, 75);
    assert.equal(haku.hp, 75);
    pass(game);
    obito.acted = -1;
    assert.equal(engine.options(game, obito, 3).length, 0, 'not while active (and on cooldown)');
    pass(game);
    engine.cast(game, temari, 0, kiba);
    assert.equal(temari.hp, 50, 'third trigger');
    pass(game); pass(game);
    engine.cast(game, temari, 0, kiba);
    assert.equal(temari.hp, 50, 'spent after 3');
});
