'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/edo-tensei-sharingan-madara-(s)';

// `random` is 0.99 by default so dodge chances never fire unless a test asks for it.
function battle(random = () => 0.99, enemies = ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura']) {
    const game = engine.create([[id, '/chars/uzumaki-naruto', '/chars/hyuuga-hinata'], enemies], random);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[madara, naruto, hinata], [sasuke, kiba, sakura]] = game.teams;
    return { game, madara, naruto, hinata, sasuke, kiba, sakura };
}
const nextRound = game => { engine.end(game); engine.end(game); };
const enemiesHp = ({ sasuke, kiba, sakura }) => [sasuke.hp, kiba.hp, sakura.hp];

test('Edo Tensei Sharingan Madara (S) comes first of the Edo Tensei Madaras, with a Sannin mission', () => {
    const roster = globalThis.shinobiRoster.roster;
    const index = roster.findIndex(fighter => fighter.id === id);
    assert.equal(roster[index + 1].id, '/chars/et-mokuton-madara-(s)');
    const fighter = roster[index];
    assert.deepEqual(fighter.skills.map(skill => skill.name),
        ['One Shinobi Army', 'Spinning Staff Smash', 'Majestic Destroyer Flame', 'Battlefield Genjutsu', 'Battlefield Assassinate']);
    assert.ok(engine.ready.has(id));
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/the-ghost-of-the-uchiha');
    assert.deepEqual(mission.unlocks, [id]);
    assert.equal(missions.rankOf(mission), 6, 'Sannin');
    assert.equal(missions.owned(id), false, 'locked behind the mission');
    const art = globalThis.shinobiRoster.art;
    for (const image of fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image])
        .filter(entry => entry.kind !== 'page-energy')) assert.ok(fs.existsSync(path.join(directory, art[image.asset])));
    const { game, madara } = battle();
    assert.deepEqual([0, 1, 2, 3].map(slot => engine.skillCosts(game, madara, slot)),
        [['random', 'random', 'random'], ['taijutsu'], ['ninjutsu'], ['random']]);
});

test('One Shinobi Army: 10 damage to all enemies now and every turn, 5 unpierceable reduction, then Battlefield Assassinate', () => {
    const b = battle();
    const { game, madara, sasuke } = b;
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    assert.deepEqual(enemiesHp(b), [90, 90, 90]);
    assert.equal(engine.skillFor(game, madara, 0).name, 'Battlefield Assassinate');
    engine.end(game);
    // 5 unpierceable reduction: Sasuke's Chidori-free Lion Combo (30) does 25.
    assert.ok(engine.cast(game, sasuke, 0, madara));
    assert.equal(madara.hp, 75);
    engine.end(game);
    assert.deepEqual(enemiesHp(b), [80, 80, 80], 'hits again at the start of his next turn');
    nextRound(game);
    assert.deepEqual(enemiesHp(b), [70, 70, 70]);
});

test('One Shinobi Army grows by 5 each time an ally dies (twice at most), for good', () => {
    const b = battle();
    const { game, madara, naruto, hinata } = b;
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    engine.end(game);
    naruto.hp = 0;
    engine.end(game);
    assert.deepEqual(enemiesHp(b), [75, 75, 75], '15 damage after one ally fell');
    naruto.hp = 50; // revived: the bonus stays
    nextRound(game);
    assert.deepEqual(enemiesHp(b), [60, 60, 60]);
    naruto.hp = 0;
    hinata.hp = 0;
    nextRound(game);
    assert.deepEqual(enemiesHp(b), [40, 40, 40], '20 damage after both fell');
    // Reduction is 5 + 10 = 15.
    const { sasuke } = b;
    engine.end(game);
    const before = madara.hp;
    assert.ok(engine.cast(game, sasuke, 0, madara));
    assert.equal(before - madara.hp, 15);
});

test('One Shinobi Army gives a 10% chance to dodge new enemy skills; Spinning Staff Smash adds 30%', () => {
    let roll = 0.95;
    const b = battle(() => roll);
    const { game, madara, sasuke, kiba } = b;
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    engine.end(game);
    roll = 0.05;
    assert.ok(engine.cast(game, sasuke, 0, madara));
    assert.equal(madara.hp, 100, 'dodged at 5%');
    assert.ok(game.log.some(line => /dodged Lion Combo/.test(line)));
    roll = 0.2;
    assert.ok(engine.cast(game, kiba, 0, madara));
    assert.ok(madara.hp < 100, 'not dodged at 20% without Spinning Staff Smash');
    engine.end(game);
    assert.ok(engine.cast(game, madara, 1, madara));
    engine.end(game);
    const hp = madara.hp;
    roll = 0.35;
    assert.ok(engine.cast(game, sasuke, 0, madara));
    assert.equal(madara.hp, hp, 'dodged at 35% with both (40%)');
});

test('Spinning Staff Smash: ignores stuns, One Shinobi Army pierces, and 15 piercing to all enemies at the end of the 2nd turn', () => {
    const b = battle();
    const { game, madara, sakura } = b;
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    nextRound(game);
    // Sakura gives herself 10 reduction (Inner Sakura).
    assert.deepEqual(enemiesHp(b), [80, 80, 80]);
    assert.ok(engine.cast(game, madara, 1, madara));
    engine.end(game);
    assert.ok(engine.cast(game, sakura, 2, sakura));
    engine.end(game);
    assert.equal(sakura.hp, 70, 'One Shinobi Army pierced Inner Sakura’s reduction');
    assert.ok(engine.options(game, madara, 0).length, 'can act');
    // End of his 2nd turn (this one): 15 piercing to all enemies.
    const before = enemiesHp(b);
    engine.end(game);
    assert.deepEqual(enemiesHp(b), before.map(hp => hp - 15));
});

test('Spinning Staff Smash: a stun used on Madara does nothing', () => {
    const { game, madara, sakura } = battle();
    assert.ok(engine.cast(game, madara, 1, madara));
    engine.end(game);
    assert.ok(engine.cast(game, sakura, 0, madara));
    engine.end(game);
    assert.ok(engine.options(game, madara, 0).length, 'physical skills still usable');
    // Without it, the same punch stuns his physical skills.
    const control = battle();
    engine.end(control.game);
    assert.ok(engine.cast(control.game, control.sakura, 0, control.madara));
    engine.end(control.game);
    assert.equal(engine.options(control.game, control.madara, 0).length, 0);
});

test('Majestic Destroyer Flame: 15 affliction to all enemies; +10 damage and +1 random chakra per dead ally', () => {
    const b = battle();
    const { game, madara, naruto, hinata, sakura } = b;
    sakura.effects.hardGuard = { until: game.turn + 5, value: 20 };
    assert.ok(engine.cast(game, madara, 2, 'all enemies'));
    assert.deepEqual(enemiesHp(b), [85, 85, 85], 'affliction ignores reduction');
    const two = battle();
    two.naruto.hp = 0;
    two.hinata.hp = 0;
    assert.deepEqual(engine.skillCosts(two.game, two.madara, 2), ['ninjutsu', 'random', 'random']);
    assert.ok(engine.cast(two.game, two.madara, 2, 'all enemies'));
    assert.deepEqual(enemiesHp(two), [65, 65, 65]);
    assert.ok(naruto && hinata);
});

test('Battlefield Genjutsu: the enemy can’t target Madara until they use 2 new skills on his allies', () => {
    const { game, madara, naruto, sasuke } = battle();
    assert.ok(engine.cast(game, madara, 3, sasuke));
    engine.end(game);
    assert.ok(!engine.options(game, sasuke, 0).includes(madara), 'Madara can’t be targeted');
    assert.ok(engine.options(game, sasuke, 0).includes(naruto));
    assert.ok(engine.cast(game, sasuke, 0, naruto));
    engine.end(game);
    // Can't be used again on him while it lasts.
    assert.ok(!engine.options(game, madara, 3).includes(sasuke));
    engine.end(game);
    assert.ok(!engine.options(game, sasuke, 0).includes(madara), 'still after 1 skill');
    assert.ok(engine.cast(game, sasuke, 0, naruto));
    engine.end(game);
    engine.end(game);
    assert.ok(engine.options(game, sasuke, 0).includes(madara), 'free after 2 skills on his allies');
});

test('Battlefield Genjutsu ends when both of Madara’s allies die; it stops area skills hitting him', () => {
    const { game, madara, naruto, hinata, kiba } = battle();
    assert.ok(engine.cast(game, madara, 3, kiba));
    engine.end(game);
    // Double Headed Wolf hits all enemies except Madara.
    assert.ok(engine.cast(game, kiba, 1, 'all enemies'));
    assert.equal(madara.hp, 100);
    assert.ok(naruto.hp < 100);
    engine.end(game);
    naruto.hp = 0;
    hinata.hp = 0;
    engine.end(game);
    assert.ok(engine.options(game, kiba, 0).includes(madara), 'free once both allies are dead');
});

test('Battlefield Assassinate: 25 damage, executes at 10 health or less; +5 damage and +10 threshold per dead ally', () => {
    const b = battle();
    const { game, madara, kiba } = b;
    assert.ok(engine.cast(game, madara, 0, 'all enemies'));
    nextRound(game);
    // Kiba: 100 - 10 - 10 = 80. Set him so 25 damage leaves him at 10.
    kiba.hp = 35;
    assert.ok(engine.cast(game, madara, 0, kiba));
    assert.equal(kiba.hp, 0, 'executed at 10');
    const two = battle();
    assert.ok(engine.cast(two.game, two.madara, 0, 'all enemies'));
    nextRound(two.game);
    two.naruto.hp = 0;
    two.hinata.hp = 0;
    two.kiba.hp = 60;
    // 35 damage (One Shinobi Army's hits aside), threshold 30: 60 - 35 = 25 → executed.
    assert.ok(engine.cast(two.game, two.madara, 0, two.kiba));
    assert.equal(two.kiba.hp, 0);
    const safe = battle();
    assert.ok(engine.cast(safe.game, safe.madara, 0, 'all enemies'));
    nextRound(safe.game);
    safe.kiba.hp = 40;
    assert.ok(engine.cast(safe.game, safe.madara, 0, safe.kiba));
    assert.equal(safe.kiba.hp, 15, 'not executed above 10');
});
