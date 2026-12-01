'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

process.env.JWT_SECRET = 'shinobi-rock-lee-test-secret';
require('../server');

test('Rock Lee rework: High Speed Taijutsu stacks power Front Lotus and Drop Kick', () => {
    const engine = globalThis.ShinobiCombat;
    const team = (...ids) => ids.map(id => '/chars/' + id);
    const battle = () => engine.create([
        team('rock-lee', 'uzumaki-naruto', 'haruno-sakura'),
        team('uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba'),
    ], () => 0.5);
    const lee = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/rock-lee');
    assert.deepEqual(lee.skills.map(skill => [skill.name, skill.cooldown]),
        [['High Speed Taijutsu', 'None'], ['Front Lotus', '1'], ['Drop Kick', '1'], ['Lee Block', '4']]);

    // Plain Front Lotus: 35. Plain Drop Kick: 15 and 20 destructible defense.
    let game = battle();
    let [rock] = game.teams[0];
    let [target] = game.teams[1];
    assert.equal(engine.cast(game, rock, 1, target, { prepaid: true }), true);
    assert.equal(target.hp, 65);
    assert.equal(engine.cooldownRemaining(game, rock, 1) > 0, true);
    game = battle();
    [rock] = game.teams[0];
    [target] = game.teams[1];
    assert.equal(engine.cast(game, rock, 2, target, { prepaid: true }), true);
    assert.equal(target.hp, 85);
    assert.equal(rock.shields, 20);

    // Two High Speed Taijutsu stacks: each ticks 10 now and later; Front Lotus then deals 35 + 20.
    game = battle();
    [rock] = game.teams[0];
    const [first, second] = game.teams[1];
    assert.equal(engine.cast(game, rock, 0, first, { prepaid: true }), true);
    assert.equal(first.hp, 90);
    engine.end(game);
    engine.end(game);
    assert.equal(engine.cast(game, rock, 0, first, { prepaid: true }), true);
    engine.end(game);
    engine.end(game);
    const before = second.hp;
    assert.equal(engine.cast(game, rock, 1, second, { prepaid: true }), true);
    assert.equal(before - second.hp, 55);
    // Two turns later the first stack has worn off: Drop Kick deals 15 + 10.
    engine.end(game);
    engine.end(game);
    const third = game.teams[1][2];
    const kickBefore = third.hp;
    assert.equal(engine.cast(game, rock, 2, third, { prepaid: true }), true);
    assert.equal(kickBefore - third.hp, 25);
});
