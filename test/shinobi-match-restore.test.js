'use strict';

// A match saved to the database comes back with a missing chakra color stored as null; it must still replay.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const protocol = globalThis.ShinobiMatchProtocol;
const engine = globalThis.ShinobiCombat;

test('a saved match whose moves have chakraColor: null (as the database stores it) can be rebuilt', () => {
    const teams = [['/chars/uzumaki-naruto', '/chars/haruno-sakura', '/chars/inuzuka-kiba'],
        ['/chars/uchiha-sasuke', '/chars/hyuuga-neji', '/chars/aburame-shino']];
    const seed = 12345;
    const game = protocol.rebuild({ teams, seed, forfeit: null, actions: [] });
    const unit = game.teams[0].find(fighter => [0, 1, 2, 3].some(index =>
        engine.options(game, fighter, index).length && engine.skillCosts(game, fighter, index).every(type => game.chakra[0][type] > 0)));
    assert.ok(unit, 'someone can act on turn 1');
    const skill = [0, 1, 2, 3].find(index => engine.options(game, unit, index).length &&
        engine.skillCosts(game, unit, index).every(type => type !== 'random' && game.chakra[0][type] > 0));
    assert.notEqual(skill, undefined);
    const target = engine.options(game, unit, skill)[0];
    const move = { slot: unit.slot, skill, chakraColor: null, target: { side: target.side, slot: target.slot } };
    const rebuilt = protocol.rebuild({ teams, seed, forfeit: null,
        actions: [{ type: 'turn', moves: [move], exchanges: [], random: {} }] });
    assert.equal(engine.active(rebuilt), 1, 'the turn replayed');
});
