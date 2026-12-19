'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const directory = path.resolve(__dirname, '../.shinobi-arena');
require('../shinobi-router.cjs')(directory, (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const id = '/chars/eight-headed-serpent-(s)';
const orochimaruS = '/chars/orochimaru-(s)';

function battle(allies = ['/chars/uzumaki-naruto', '/chars/haruno-sakura']) {
    const game = engine.create([[id, ...allies], ['/chars/uchiha-sasuke', '/chars/inuzuka-kiba', '/chars/haruno-sakura']], () => 0);
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
    const [[serpent, first, second], [sasuke, kiba, sakura]] = game.teams;
    return { game, serpent, first, second, sasuke, kiba, sakura };
}
const nextRound = game => { engine.end(game); engine.end(game); };
const chakraTotal = (game, side) => Object.values(game.chakra[side]).reduce((sum, count) => sum + count, 0);
const stunned = (game, unit) => engine.effect(game, unit, 'stun') ?? [];
const usable = (game, unit, index) => engine.options(game, unit, index).length > 0;
const skillName = (game, unit, index) => engine.skillFor(game, unit, index).name;
// On the enemy's turn, finish `unit` off with one of the enemy's damaging skills.
function finishOff(game, attacker, unit) {
    unit.hp = 1;
    for (const index of [0, 1, 2, 3]) {
        if (engine.options(game, attacker, index).includes(unit) && engine.cast(game, attacker, index, unit) && unit.hp !== 1) return;
    }
    assert.fail('no skill finished them off');
}
// Has the Serpent sacrificed itself into `host`, then has the enemy kill `host` so the Serpent comes back.
function bringBack(game, serpent, host, attacker, serpentHealth = 100) {
    serpent.hp = serpentHealth;
    assert.ok(engine.cast(game, serpent, 0, host));
    engine.end(game);
    finishOff(game, attacker, host);
    engine.end(game);
    return host;
}

test('Eight-Headed Serpent (S) is in the roster after White Snake Orochimaru (S), with a Jinchuuriki mission', () => {
    const roster = globalThis.shinobiRoster.roster;
    const index = roster.findIndex(fighter => fighter.id === id);
    assert.equal(roster[index - 1].id, '/chars/white-snake-orochimaru-(s)');
    const fighter = roster[index];
    assert.deepEqual(fighter.skills.map(skill => skill.name), ['Eight-Headed Serpent Unleashed', 'Serpent Strangle',
        'Giant Serpent Strike', 'Orochimaru’s Resurrection', 'Giant Serpent Regeneration', 'Resurrected Kusanagi']);
    assert.ok(engine.ready.has(id));
    const missions = globalThis.ShinobiMissions;
    const mission = missions.missions.find(entry => entry.id === '/mission/the-eight-headed-serpent');
    assert.deepEqual(mission.unlocks, [id]);
    assert.deepEqual(mission.requirements, ['Rank: At least Jinchuuriki']);
    assert.equal(missions.rankOf(mission), 7);
    assert.match(mission.objectives[0], /Orochimaru \(S\)/);
    assert.equal(missions.owned(id), false);
    const art = globalThis.shinobiRoster.art;
    const orochimaru = roster.find(entry => entry.id === orochimaruS);
    const pictures = fighter.images.concat(fighter.skills.flatMap(skill => skill.images), [mission.image],
        orochimaru.images.filter(image => image.kind === 'serpent-resurrection'));
    assert.equal(pictures.filter(image => image.kind === 'serpent-resurrection').length, 1);
    for (const image of pictures.filter(entry => entry.kind !== 'page-energy')) {
        assert.ok(fs.existsSync(path.join(directory, art[image.asset])), art[image.asset]);
    }
});

test('Before it comes back, the Serpent can only use Eight-Headed Serpent Unleashed (on another ally)', () => {
    const { game, serpent, first, second } = battle([orochimaruS, '/chars/haruno-sakura']);
    assert.deepEqual(engine.options(game, serpent, 0), [first, second], 'not itself');
    for (const index of [1, 2, 3]) assert.equal(usable(game, serpent, index), false, skillName(game, serpent, index));
    assert.equal(skillName(game, serpent, 3), 'Resurrected Kusanagi', 'Orochimaru (S) is alive');
    assert.deepEqual([0, 1, 2, 3].map(index => engine.skillCosts(game, serpent, index)),
        [[], ['taijutsu', 'genjutsu'], ['genjutsu', 'genjutsu'], ['taijutsu', 'bloodline']]);
});

test('In battle the Serpent shows only its first skill until it comes back out of the ally, then all four', () => {
    const { game, serpent, first, sasuke } = battle();
    assert.equal(engine.slotCount(game, serpent), 1);
    bringBack(game, serpent, first, sasuke);
    assert.equal(first.fighter.id, id);
    assert.equal(engine.slotCount(game, first), 4);
    assert.deepEqual([0, 1, 2, 3].map(index => skillName(game, first, index)),
        ['Giant Serpent Regeneration', 'Serpent Strangle', 'Giant Serpent Strike', 'Orochimaru’s Resurrection']);
});

test('Unleashed: the Serpent dies and hides (invisibly) in an ally, who turns into the Serpent when they would die', () => {
    const { game, serpent, first, sasuke } = battle();
    serpent.hp = 70;
    assert.ok(engine.cast(game, serpent, 0, first));
    assert.equal(serpent.hp, 0, 'the Serpent sacrifices itself');
    assert.deepEqual(engine.statuses(game, first), [], 'invisible');
    engine.end(game);
    finishOff(game, sasuke, first);
    assert.equal(first.fighter.id, id, 'the ally became the Serpent');
    assert.equal(first.hp, 70, 'with the health the Serpent had');
    assert.ok(game.log.some(line => /became Orochimaru \(Eight-Headed Serpent\)/.test(line)));
    engine.end(game);
    assert.equal(skillName(game, first, 0), 'Giant Serpent Regeneration');
    for (const index of [0, 1, 2]) assert.ok(usable(game, first, index), skillName(game, first, index));
});

test('The sacrificed Serpent can’t be revived by any other skill', () => {
    const { game, serpent, first, second } = battle(['/chars/naraka-path-pein-(s)', '/chars/haruno-sakura']);
    assert.ok(engine.cast(game, serpent, 0, second));
    nextRound(game);
    assert.ok(!engine.options(game, first, 2).includes(serpent), 'Naraka Path can’t revive it');
    // Orochimaru's Resurrection on the returned Serpent can't target it either.
    const second2 = battle();
    const host = bringBack(second2.game, second2.serpent, second2.first, second2.sasuke);
    assert.ok(!engine.options(second2.game, host, 3).includes(second2.serpent));
    assert.equal(engine.options(second2.game, host, 3).length, 0, 'nobody else is dead');
});

test('Serpent Strangle stuns non-mental skills for 2 turns, stealing 1 random chakra at the end of the 2nd turn', () => {
    const { game, serpent, first, sasuke, kiba } = battle();
    const host = bringBack(game, serpent, first, sasuke);
    assert.ok(engine.cast(game, host, 1, kiba));
    assert.deepEqual(stunned(game, kiba), ['non-mental']);
    engine.end(game);
    assert.deepEqual(stunned(game, kiba), ['non-mental'], 'turn 1');
    engine.end(game);
    // The Serpent's 2nd turn: when it ends, the chakra is stolen before the enemy's turn begins.
    // (The Serpent's team only gains chakra at the start of its own turns, so this +1 is the steal.)
    const serpentChakra = chakraTotal(game, 0);
    engine.end(game);
    assert.equal(chakraTotal(game, 0), serpentChakra + 1, 'stole 1 chakra at the end of the 2nd turn');
    assert.deepEqual(stunned(game, kiba), ['non-mental'], 'still stunned on this enemy turn');
    engine.end(game);
    assert.equal(stunned(game, kiba).length, 0);
});

test('Serpent Strangle ends early if the Serpent is stunned', () => {
    const { game, serpent, first, sasuke, kiba } = battle();
    const host = bringBack(game, serpent, first, sasuke);
    assert.ok(engine.cast(game, host, 1, kiba));
    engine.end(game);
    host.effects.stun = { until: game.turn + 1, value: ['all'] };
    engine.end(game);
    const serpentChakra = chakraTotal(game, 0);
    engine.end(game);
    assert.equal(stunned(game, kiba).length, 0, 'no second turn of stun');
    assert.equal(chakraTotal(game, 0), serpentChakra, 'no chakra stolen');
});

test('Giant Serpent Strike destroys defense, deals 20 + 5 affliction for 3 turns, removing 1 chakra at the end of the 3rd turn', () => {
    const { game, serpent, first, sasuke, kiba } = battle();
    const host = bringBack(game, serpent, first, sasuke);
    kiba.shields = 30;
    assert.ok(engine.cast(game, host, 2, kiba));
    assert.equal(kiba.shields, 0);
    assert.equal(kiba.hp, 75);
    // Chakra the enemy gets at the start of their turn (the turn after the 3rd one also loses 1).
    const enemyTurnStart = () => { const before = chakraTotal(game, 1); engine.end(game); return chakraTotal(game, 1) - before; };
    const normal = enemyTurnStart();
    engine.end(game);
    assert.equal(kiba.hp, 70);
    assert.equal(enemyTurnStart(), normal, 'nothing removed yet');
    engine.end(game);
    assert.equal(kiba.hp, 65);
    assert.equal(enemyTurnStart(), normal - 1, 'lost 1 chakra at the end of the 3rd turn');
    engine.end(game);
    assert.equal(kiba.hp, 65, 'only 3 turns of affliction');
});

test('Orochimaru’s Resurrection brings a dead ally back as Orochimaru (S) with 30 health; then it becomes Resurrected Kusanagi', () => {
    const { game, serpent, first, second, sasuke, kiba } = battle();
    const host = bringBack(game, serpent, first, sasuke);
    engine.end(game);
    finishOff(game, sasuke, second);
    engine.end(game);
    assert.deepEqual(engine.options(game, host, 3), [second]);
    assert.ok(engine.cast(game, host, 3, second));
    assert.equal(second.fighter.id, orochimaruS);
    assert.equal(second.hp, 30);
    assert.equal(second.portraitKind, 'serpent-resurrection');
    assert.equal(skillName(game, host, 3), 'Resurrected Kusanagi');
    nextRound(game);
    assert.equal(engine.skillFor(game, second, 0).name, globalThis.shinobiRoster.roster.find(f => f.id === orochimaruS).skills[0].name);
    kiba.shields = 20;
    const enemyChakra = chakraTotal(game, 1);
    assert.ok(engine.cast(game, host, 3, kiba));
    assert.deepEqual([kiba.shields, kiba.hp, chakraTotal(game, 1)], [0, 60, enemyChakra - 1]);
});

test('The ally brought back by Orochimaru’s Resurrection is invulnerable (Untargetable) for 1 turn: through the enemy’s next turn', () => {
    const { game, serpent, first, second, sasuke, kiba } = battle();
    const host = bringBack(game, serpent, first, sasuke);
    engine.end(game);
    finishOff(game, sasuke, second);
    engine.end(game);
    assert.ok(engine.cast(game, host, 3, second));
    assert.equal(second.fighter.id, orochimaruS);
    assert.ok(engine.effect(game, second, 'invulnerable'));
    assert.match(globalThis.shinobiRoster.roster.find(f => f.id === id).skills[3].description, /He is invulnerable for 1 turn\./);
    engine.end(game);
    // Enemy turn: no enemy skill can be used on him, and their area skills pass over him.
    assert.ok(engine.effect(game, second, 'invulnerable'));
    for (const enemy of [sasuke, kiba]) {
        for (const index of [0, 1, 2, 3]) assert.ok(!engine.options(game, enemy, index).includes(second), `${enemy.fighter.name} ${index}`);
    }
    engine.end(game);
    // His team's next turn: it has ended.
    assert.equal(engine.effect(game, second, 'invulnerable'), undefined);
    engine.end(game);
    assert.ok([0, 1, 2, 3].some(index => engine.options(game, sasuke, index).includes(second)), 'targetable again');
});

test('Giant Serpent Regeneration heals 15 a turn for 3 turns; healing past 100 becomes permanent defense; 1 chakra at the end of the 3rd turn', () => {
    const { game, serpent, first, sasuke } = battle();
    const host = bringBack(game, serpent, first, sasuke, 90);
    assert.equal(host.hp, 90);
    assert.ok(engine.cast(game, host, 0, host));
    assert.deepEqual([host.hp, host.shields], [100, 5]);
    nextRound(game);
    assert.deepEqual([host.hp, host.shields], [100, 20]);
    nextRound(game);
    assert.deepEqual([host.hp, host.shields], [100, 35]);
    // End of the 3rd turn: the Serpent's team gains 1 chakra as the enemy's turn begins.
    const chakra = chakraTotal(game, 0);
    engine.end(game);
    assert.equal(chakraTotal(game, 0), chakra + 1);
    engine.end(game);
    assert.equal(host.shields, 35, 'permanent, and no more healing');
});

test('While the Serpent hides in an ally, the team gains 1 extra random chakra each turn; it stops once the Serpent is back', () => {
    // Two identical games; in the second the hidden Serpent gives no bonus, so the difference is the bonus.
    const games = [battle(), battle()];
    for (const { game, serpent, first } of games) assert.ok(engine.cast(game, serpent, 0, first));
    delete games[1].first.revivesAs.bonusChakra;
    const ownTurnGain = ({ game }) => { engine.end(game); const before = chakraTotal(game, 0); engine.end(game); return chakraTotal(game, 0) - before; };
    for (let turn = 0; turn < 2; turn++) {
        assert.equal(ownTurnGain(games[0]) - ownTurnGain(games[1]), 1, `turn ${turn + 1}`);
    }
    for (const { game, first, sasuke } of games) {
        engine.end(game);
        finishOff(game, sasuke, first);
        assert.equal(first.fighter.id, id);
    }
    for (const { game } of games) engine.end(game);
    const after = games.map(({ game }) => { engine.end(game); const before = chakraTotal(game, 0); engine.end(game); return chakraTotal(game, 0) - before; });
    assert.equal(after[0], after[1], 'no bonus after the Serpent comes back');
});

test('The Orochimaru’s Resurrection news post shows the changed skill, uses its own id and is published at startup', async () => {
    const saved = [];
    const queries = [];
    const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
    const appState = { findOne: async () => null, updateOne: async () => {} };
    await require('../shinobi-orochimaru-revive-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
    assert.equal(queries[0]._id.id, '6a211c110000000000000088');
    assert.deepEqual(saved[0].blocks.filter(block => block.type === 'character'),
        [{ type: 'character', id, skills: ['Orochimaru’s Resurrection'] }]);
    const text = saved[0].paragraphs.join(' ');
    assert.match(text, /Untargetable \(invulnerable in Classic terms\) for 1 turn/);
    assert.match(text, /shows only Eight-Headed Serpent Unleashed/);
    assert.ok(!/ [-–—] /.test(text), 'no dashes');
    const root = path.join(__dirname, '..');
    assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("require('./shinobi-orochimaru-revive-news.cjs')"));
    const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-orochimaru-revive-news.cjs')
        .filter(file => fs.readFileSync(path.join(root, file), 'utf8').includes('6a211c110000000000000088'));
    assert.deepEqual(others, []);
});
