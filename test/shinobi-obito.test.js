'use strict';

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

test('Obito’s new chakra costs, cooldowns and existing skill art are used in battle', () => {
    const { game, obito } = battle();
    const art = globalThis.shinobiRoster.art;
    const expected = [
        ['Wood Style Absorb', ['taijutsu'], '1', 'wood-style-absorb.png'],
        ['Kamui Transport', ['genjutsu', 'random'], '3', 'kamui-transport.png'],
        ['Blast Wave Wild Dance', ['ninjutsu'], '1', 'wild-wave-blast-dance.png'],
        ['Uchiha Style Barrier', ['bloodline', 'random'], '3', 'uchiha-style-barrier.png'],
    ];
    for (const [index, [name, costs, cooldown, file]] of expected.entries()) {
        const skill = engine.skillFor(game, obito, index);
        assert.equal(skill.name, name);
        assert.deepEqual(engine.skillCosts(game, obito, index), costs);
        assert.equal(skill.cooldown, cooldown);
        assert.equal(art[skill.images[0].asset], 'art/obito-s/' + file);
    }
});

test('Wood Style Absorb steals 20 HP and takes chakra immediately only from invulnerable enemies', () => {
    for (const invulnerable of [false, true]) {
        const { game, obito, temari } = battle();
        obito.hp = 70;
        if (invulnerable) temari.effects.invulnerable = { until: game.turn + 1, value: true };
        const before = game.chakra.map(total);
        assert.ok(engine.cast(game, obito, 0, temari));
        assert.equal(temari.hp, 80);
        assert.equal(obito.hp, 90);
        assert.deepEqual(game.chakra.map(total), [before[0] - 1 + Number(invulnerable), before[1] - Number(invulnerable)]);
    }
});

test('Kamui Transport pierces invulnerability and protects the target from every fighter except Obito for two turns', () => {
    const { game, obito, kiba, temari } = battle();
    temari.effects.invulnerable = { until: game.turn, value: true };
    assert.ok(engine.cast(game, obito, 1, temari));
    assert.equal(temari.hp, 75);
    assert.equal(engine.effect(game, temari, 'obitoKamuiTransport'), obito);
    assert.equal(engine.cast(game, kiba, 0, temari), false, "another fighter's attack can't be used on the target");
    assert.equal(temari.hp, 75, 'an attack from another fighter has no effect');
    pass(game);
    assert.ok(engine.cast(game, temari, 3, temari));
    assert.equal(engine.effect(game, temari, 'invulnerable'), undefined, 'a self skill cannot affect the transported target');
    pass(game);
    assert.ok(engine.cast(game, obito, 2, temari));
    assert.equal(temari.hp, 40, 'Obito can hit the target and deals the invulnerability bonus');
    pass(game);
    assert.equal(engine.effect(game, temari, 'obitoKamuiTransport'), obito);
    pass(game);
    assert.equal(engine.effect(game, temari, 'obitoKamuiTransport'), undefined);
});

test('Blast Wave Wild Dance deals 20 normally and 35 through invulnerability', () => {
    for (const invulnerable of [false, true]) {
        const { game, obito, temari } = battle();
        if (invulnerable) temari.effects.classGuard = { until: game.turn, value: ['affliction'] };
        if (invulnerable) temari.effects.invulnerable = { until: game.turn, value: true };
        assert.ok(engine.cast(game, obito, 2, temari));
        assert.equal(temari.hp, invulnerable ? 65 : 80);
    }
});

test('Uchiha Style Barrier lets the triggering attack land, retaliates once, then makes the ally invulnerable', () => {
    const { game, obito, kiba, temari, haku } = battle();
    assert.ok(engine.cast(game, obito, 3, kiba));
    assert.ok(engine.effect(game, kiba, 'obitoStyleBarrier'));
    pass(game);
    assert.ok(engine.cast(game, temari, 0, kiba));
    assert.ok(kiba.hp < 100, 'the triggering skill lands before the guard');
    assert.equal(temari.hp, 80);
    assert.ok(engine.effect(game, kiba, 'invulnerable'));
    assert.equal(engine.effect(game, kiba, 'obitoStyleBarrier'), undefined);
    assert.equal(engine.cast(game, haku, 0, kiba), false, "the now invulnerable ally can't be targeted");
    assert.equal(haku.hp, 100, 'the spent barrier does not retaliate again');
    pass(game); pass(game);
    assert.equal(engine.effect(game, kiba, 'invulnerable'), undefined);
});

test('An unused Uchiha Style Barrier expires after two turns', () => {
    const { game, obito, kiba, temari } = battle();
    assert.ok(engine.cast(game, obito, 3, kiba));
    for (let turn = 0; turn < 5; turn++) pass(game);
    assert.ok(engine.cast(game, temari, 0, kiba));
    assert.equal(temari.hp, 100);
    assert.equal(engine.effect(game, kiba, 'invulnerable'), undefined);
});
