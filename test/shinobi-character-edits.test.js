'use strict';

// The website character editor: saved edits change names, text, costs, cooldowns and the numbers skills use
// in real battles, and resetting puts the character back exactly as the code wrote it.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const arena = path.resolve(__dirname, '../.shinobi-arena');
for (const module of ['roster-data.js', 'skill-range.js', 'mission-data.js', 'madara-content.js', 'guy-content.js', 'twin-dragons-guy-content.js',
    'darui-content.js', 'kage-content.js', 'torune-content.js', 'gate-lee-content.js', 'character-edits.js', 'combat-kits.js', 'combat.js']) {
    require(path.join(arena, module));
}
const engine = globalThis.ShinobiCombat;
const edits = globalThis.ShinobiCharacterEdits;
const id = slug => '/chars/' + slug;
const starters = ['uzumaki-naruto', 'haruno-sakura', 'uchiha-sasuke', 'inuzuka-kiba', 'aburame-shino', 'hyuuga-hinata', 'nara-shikamaru'];
function battle(first) {
    const others = starters.filter(slug => slug !== first);
    const game = engine.create([[first, others[0], others[1]].map(id), others.slice(2, 5).map(id)], () => 0.5);
    game.chakra[0] = { taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 };
    return game;
}
const enemyOf = game => game.teams[1][0];
const naruto = () => globalThis.shinobiRoster.roster.find(fighter => fighter.id === id('uzumaki-naruto'));

test('edited damage, cooldown, cost and text reach real battles, and reset restores the code', (t) => {
    t.after(() => edits.apply([]));
    edits.apply([{ id: id('uzumaki-naruto'), name: 'Naruto (edited)', skills: { 1: {
        name: 'Big Rasengan', description: 'Deals 60 damage.', cooldown: '3', cost: ['ninjutsu'],
        numbers: [{ kind: 'damage', from: 45, to: 60 }],
    } } }]);
    assert.equal(naruto().name, 'Naruto (edited)');
    assert.equal(naruto().skills[1].name, 'Big Rasengan');
    const game = battle('uzumaki-naruto');
    const unit = game.teams[0][0];
    assert.deepEqual(engine.skillCosts(game, unit, 1), ['ninjutsu']);
    engine.cast(game, unit, 2, engine.options(game, unit, 2)[0]); // Shadow Clones unlocks Rasengan
    engine.end(game); engine.end(game);
    game.chakra[0] = { taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 };
    const target = enemyOf(game);
    engine.cast(game, unit, 1, target);
    assert.equal(target.hp, 40, 'Rasengan deals 60 instead of 45');
    assert.equal(engine.cooldownRemaining(game, unit, 1), 4, 'cooldown 3 (counted from the turn it was used)');

    edits.apply([]);
    assert.equal(naruto().name, 'Uzumaki Naruto');
    assert.equal(naruto().skills[1].name, 'Rasengan');
    const again = battle('uzumaki-naruto');
    const me = again.teams[0][0];
    assert.deepEqual(engine.skillCosts(again, me, 1), ['ninjutsu', 'random']);
    engine.cast(again, me, 2, engine.options(again, me, 2)[0]);
    engine.end(again); engine.end(again);
    again.chakra[0] = { taijutsu: 9, bloodline: 9, ninjutsu: 9, genjutsu: 9 };
    engine.cast(again, me, 1, enemyOf(again));
    assert.equal(enemyOf(again).hp, 55, 'back to 45 damage');
});

test('edited healing, damage reduction and destructible defense numbers apply only to that skill', (t) => {
    t.after(() => edits.apply([]));
    edits.apply([
        { id: id('haruno-sakura'), skills: { 1: { numbers: [{ kind: 'heal', from: 20, to: 35 }] } } },
        { id: id('inuzuka-kiba'), skills: { 1: { numbers: [{ kind: 'reduction', from: 10, to: 25 }] } } },
        { id: id('aburame-shino'), skills: { 2: { numbers: [{ kind: 'defense', from: 25, to: 40 }] } } },
    ]);
    const healing = battle('haruno-sakura');
    const sakura = healing.teams[0][0];
    const ally = healing.teams[0][1];
    ally.hp = 50;
    engine.cast(healing, sakura, 1, ally);
    assert.equal(ally.hp, 85, 'Cure heals 35 instead of 20');

    const wolf = battle('inuzuka-kiba');
    const kiba = wolf.teams[0][0];
    engine.cast(wolf, kiba, 1, 'all enemies');
    assert.equal(engine.effect(wolf, kiba, 'hardGuard'), 25, 'Double Headed Wolf grants 25 reduction instead of 10');
    assert.equal(enemyOf(wolf).hp, 85, 'its damage (not edited) is unchanged');

    const wall = battle('aburame-shino');
    const shino = wall.teams[0][0];
    engine.cast(wall, shino, 2, engine.options(wall, shino, 2)[0]);
    assert.deepEqual(wall.teams[0].map(unit => unit.shields), [40, 40, 40], 'Bug Wall grants 40 defense instead of 25');
    shino.shields += 25; // not during a skill: untouched
    assert.equal(shino.shields, 65);
});

test('the editor finds the numbers in descriptions and rewrites them', () => {
    assert.deepEqual(edits.detect('Sakura heals herself or an ally for 20 health. During this, it heals 10 additional health.'),
        [{ kind: 'heal', value: 20 }, { kind: 'heal', value: 10 }]);
    assert.deepEqual(edits.detect('Kisame gains 5 points of unpierceable damage reduction and deals 10 piercing damage.'),
        [{ kind: 'reduction', value: 5 }, { kind: 'damage', value: 10 }]);
    assert.deepEqual(edits.detect('granting them 25 points of permanent destructible defense.'), [{ kind: 'defense', value: 25 }]);
    assert.equal(edits.rewrite('Deals 20 damage and 20 more piercing damage, gains 20 health.', 'damage', 20, 25),
        'Deals 25 damage and 20 more piercing damage, gains 20 health.');
});

test('an edited field gives way when the code later changes that same field; other edited fields stay', (t) => {
    t.after(() => edits.apply([]));
    const codeText = naruto().skills[1].description;
    const codeName = naruto().skills[1].name;
    // Saved while the code said codeText and codeName.
    const saved = edits.stamp({ id: id('uzumaki-naruto'), skills: { 1: { name: 'Big Rasengan', description: 'My wording.', cooldown: '3' } } });
    assert.equal(saved.from.skills[1].description, codeText);
    edits.apply([saved]);
    assert.equal(naruto().skills[1].description, 'My wording.', 'code unchanged since: the edit shows');
    // The code's description changes afterwards (simulated by recording an older code text in the edit).
    const older = { ...saved, from: { skills: { 1: { ...saved.from.skills[1], description: 'An older code description.' } } } };
    edits.apply([older]);
    assert.equal(naruto().skills[1].description, codeText, 'newer code text wins');
    assert.equal(naruto().skills[1].name, 'Big Rasengan', 'the name was not changed in code, so the edit stays');
    assert.equal(naruto().skills[1].cooldown, '3');
    assert.notEqual(codeName, 'Big Rasengan');
    // Edits saved before this rule (no record of the code's text) are kept as they are.
    edits.apply([{ id: id('uzumaki-naruto'), skills: { 1: { description: 'Legacy wording.' } } }]);
    assert.equal(naruto().skills[1].description, 'Legacy wording.');
});
