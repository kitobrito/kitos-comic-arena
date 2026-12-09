'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/edo-tensei-rinnegan-madara-(s)';

function battle(enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura']) {
    const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/hyuuga-hinata'], enemies], () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[madara, naruto], [sasuke, kiba, sakura]] = game.teams;
    return { game, madara, naruto, sasuke, kiba, sakura };
}
const nextRound = game => { engine.end(game); engine.end(game); };
const stunned = (game, unit) => engine.effect(game, unit, 'stun') ?? [];
const chakraTotal = (game, side) => Object.values(game.chakra[side]).reduce((sum, count) => sum + count, 0);
// The first skill of `unit` that can target `target` and changes `check()` when used.
function useOn(game, unit, target, filter = () => true) {
    for (const index of [0, 1, 2, 3]) {
        if (!filter(index) || !engine.options(game, unit, index).includes(target)) continue;
        if (engine.cast(game, unit, index, target)) return index;
    }
    return undefined;
}

test('Edo Tensei Rinnegan Madara (S) is in the roster after Edo Tensei Susanoo Madara (S), with a Jinchuuriki mission', () => {
    const roster = globalThis.shinobiRoster.roster;
    const index = roster.findIndex(fighter => fighter.id === id);
    assert.equal(roster[index - 1].id, '/chars/edo-tensei-susanoo-madara-(s)');
    const fighter = roster[index];
    assert.deepEqual(fighter.skills.map(skill => skill.name),
        ['Madara Preta Path', 'Madara Human Path', 'Heaven Concealed', 'Edo Tensei Rinnegan', 'The Second Meteor']);
    assert.ok(engine.ready.has(id));
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/the-rinnegan-awakened');
    assert.deepEqual(mission.unlocks, [id]);
    assert.equal(missions.rankOf(mission), 7);
    assert.equal(missions.owned(id), false);
    const art = globalThis.shinobiRoster.art;
    for (const image of fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image])
        .filter(entry => entry.kind !== 'page-energy')) assert.ok(fs.existsSync(path.join(directory, art[image.asset])));
    const { game, madara } = battle();
    assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, madara, slot)),
        [['ninjutsu', 'random'], ['genjutsu'], ['taijutsu', 'random'], ['random']]);
});

test('Madara Preta Path: 30 damage, then he ignores enemy skills costing bloodline or ninjutsu for 1 turn', () => {
    const { game, madara, naruto, sasuke, kiba } = battle();
    assert.ok(engine.cast(game, madara, 0, kiba));
    assert.equal(kiba.hp, 70);
    engine.end(game);
    // Kiba's Double Headed Wolf costs bloodline: Madara ignores it (his allies still get hit).
    assert.deepEqual(engine.skillCosts(game, kiba, 1), ['taijutsu', 'bloodline']);
    const wolfTarget = engine.options(game, kiba, 1)[0];
    assert.ok(engine.cast(game, kiba, 1, wolfTarget === 'all enemies' ? 'all enemies' : madara));
    assert.equal(madara.hp, 100, 'ignored');
    if (wolfTarget === 'all enemies') assert.ok(naruto.hp < 100, 'the others are still hit');
    assert.ok(game.log.some(line => /ignored Double Headed Wolf/.test(line)));
    // Sasuke's Lion Combo (taijutsu) still lands.
    assert.ok(engine.cast(game, sasuke, 0, madara));
    assert.ok(madara.hp < 100);
    // Next enemy turn it is over.
    const hp = madara.hp;
    nextRound(game);
    engine.end(game);
    engine.end(game);
    const target = engine.options(game, kiba, 1)[0];
    if (engine.cast(game, kiba, 1, target === 'all enemies' ? 'all enemies' : madara)) assert.ok(madara.hp < hp, 'no longer ignored');
});

test('Madara Human Path nullifies the enemy’s non-damage effects and heals Madara for the damage they deal', () => {
    const { game, madara, naruto, kiba } = battle();
    madara.hp = 50;
    assert.ok(engine.cast(game, madara, 1, kiba));
    assert.equal(kiba.hp, 90, '10 affliction damage');
    engine.end(game);
    const before = naruto.hp;
    const used = useOn(game, kiba, naruto);
    assert.notEqual(used, undefined);
    const dealt = before - naruto.hp;
    assert.ok(dealt > 0);
    assert.equal(madara.hp, 50 + dealt, 'healed by the damage');
    assert.equal(Object.values(naruto.effects).filter(entry => entry.origin?.harmful).length, 0, 'no effects landed');
});

test('Edo Tensei Rinnegan removes (doesn’t steal) a bloodline, genjutsu or ninjutsu chakra and gives 35% reduction that piercing can’t pass', () => {
    const { game, madara, kiba } = battle();
    game.chakra[1] = { taijutsu: 3, bloodline: 0, ninjutsu: 1, genjutsu: 0 };
    const ours = chakraTotal(game, 0);
    assert.ok(engine.cast(game, madara, 3, kiba));
    assert.equal(game.chakra[1].ninjutsu, 0, 'removed the ninjutsu chakra, not taijutsu');
    assert.equal(chakraTotal(game, 0), ours - 1, 'Madara only paid for the skill; he gained nothing');
    assert.equal(game.chakra[1].taijutsu, 3);
    assert.ok(engine.effect(game, madara, 'rinneganGuard'));
});

test('Heaven Concealed lands at the end of the 10th turn: 65 piercing damage and a full stun, through invulnerability', () => {
    const { game, madara, kiba } = battle();
    assert.ok(engine.cast(game, madara, 2, kiba));
    assert.ok(engine.effect(game, kiba, 'heavenConcealed'));
    for (let turn = 1; turn < 10; turn++) nextRound(game);
    // Madara's 10th turn: he does nothing; the meteor lands as it ends.
    kiba.effects.invulnerable = { until: game.turn + 5, value: true };
    assert.equal(kiba.hp, 100);
    engine.end(game);
    assert.equal(kiba.hp, 35);
    assert.deepEqual(stunned(game, kiba), ['all'], 'stunned on the enemy’s turn that begins');
    assert.ok(!engine.effect(game, kiba, 'heavenConcealed'));
});

test('The Second Meteor: each new skill Madara uses brings the meteor and the cooldown 1 turn closer', () => {
    const { game, madara, kiba, sasuke } = battle();
    assert.ok(engine.cast(game, madara, 2, kiba));
    const cooldown = engine.cooldownRemaining(game, madara, 2);
    nextRound(game);
    assert.equal(engine.cooldownRemaining(game, madara, 2), cooldown - 1);
    // Use a skill on each of his next 4 turns: 4 turns sooner.
    for (let turn = 0; turn < 4; turn++) {
        assert.ok(engine.cast(game, madara, 0, sasuke) || engine.cast(game, madara, 3, sasuke) || engine.cast(game, madara, 1, sasuke));
        nextRound(game);
    }
    assert.equal(engine.cooldownRemaining(game, madara, 2), cooldown - 5 - 4);
    // Turns used so far: 6 (the cast turn + 5). 10 - 4 = 6 turns of mark left to count: it lands at the end of turn 6.
    assert.equal(kiba.hp, 100);
    engine.end(game);
    assert.equal(kiba.hp, 35, 'landed 4 turns early');
});

test('Madara Human Path: a non-damage skill the enemy uses does nothing (Dynamic Air Marking)', () => {
    const { game, madara, naruto, kiba } = battle();
    assert.ok(engine.cast(game, madara, 1, kiba));
    engine.end(game);
    assert.ok(engine.cast(game, kiba, 2, naruto));
    assert.equal(naruto.marks.get(kiba)?.air, undefined, 'the mark was nullified');
    // Without Human Path the same skill marks him.
    const control = battle();
    engine.end(control.game);
    assert.ok(engine.cast(control.game, control.kiba, 2, control.naruto));
    assert.notEqual(control.naruto.marks.get(control.kiba)?.air, undefined);
});

test('Madara Human Path’s 10 damage is affliction: it goes through damage reduction', () => {
    const { game, madara, kiba } = battle();
    kiba.effects.reduceDamage = { until: game.turn + 5, value: 15 };
    kiba.effects.hardGuard = { until: game.turn + 5, value: 15 };
    assert.ok(engine.cast(game, madara, 1, kiba));
    assert.equal(kiba.hp, 90);
});
