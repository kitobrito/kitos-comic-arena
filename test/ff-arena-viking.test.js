'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const dir = '../prototypes/final-fantasy-arena/';
const engine = require(dir + 'engine');
const { roster } = require(dir + 'roster');
const viking = require(dir + 'viking.cjs');
const catalog = require(dir + 'maker-catalog');

function battle() {
    const attack = (id, amount, type = 'damage') => ({
        id, name: id, target: 'enemy', cost: [], cooldown: 0, classes: ['Magical', 'Instant'],
        effects: [type === 'afflict' ? { type, amount, once: true } : { type, amount }],
    });
    const attacker = {
        id: 'viking-test-enemy', name: 'Test Enemy', skills: [
            attack('strike', 21), attack('affliction', 20, 'afflict'), attack('heavy-strike', 99),
        ],
    };
    const game = engine.create({
        teams: [['viking', 'monk', 'white-mage'], [attacker.id, 'warrior', 'white-wizard']],
        roster: [...roster, viking, attacker], random: () => 0.3,
    });
    for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 20;
    function cast(skill, slot = 0, targetSlot = 0) {
        const side = engine.active(game);
        const unit = game.teams[side][slot];
        const cost = engine.effectiveSkill(game, unit, skill).cost;
        return engine.execute(game, [{ slot, skill, target: { side: side === 0 && skill === 3 ? 0 : 1 - side, slot: targetSlot } }],
            engine.autoPayment(game.aether[side], cost));
    }
    return { game, cast, pass: () => engine.endTurn(game), him: game.teams[0][0], foe: game.teams[1][0] };
}

test('Viking is an approval candidate and his skill forms and animation strips round-trip', () => {
    assert.ok(!roster.some(fighter => fighter.id === 'viking'));
    assert.ok(require(dir + 'approval-roster.cjs').candidates.includes(viking));
    assert.equal(viking.name, 'Viking (FF3)');
    for (const skill of viking.skills) {
        const problems = [];
        assert.deepEqual(catalog.cleanSkill(catalog.skillToBody(skill), 'skill', problems, viking.passive, skill), skill);
        assert.deepEqual(problems, []);
    }
    for (const [anim, frames] of Object.entries(viking.sprite.frames)) {
        const file = fs.readFileSync(require.resolve(dir + viking.sprite.base + anim + '.png'));
        const { w, h } = viking.sprite.overlays[anim] || viking.sprite;
        assert.equal(file.readUInt32BE(16), w * frames);
        assert.equal(file.readUInt32BE(20), h);
    }
});

test('Ignore Pain splits actual odd damage and affliction damage, with no extra damage from rounding', () => {
    const { game, him, cast, pass } = battle();
    pass();
    cast(0);
    assert.equal(him.hp, 89);
    assert.deepEqual(engine.statusesOf(game, him, 'pain').map(stack => stack.amount), [10]);
    pass();
    pass();
    assert.equal(him.hp, 79);
    cast(1);
    assert.equal(him.hp, 69);
    pass();
    pass();
    assert.equal(him.hp, 59);
    assert.equal(engine.statusesOf(game, him, 'pain').length, 0);
});

test('Bloodlust removes oldest Pain before it comes due, and Axe Throw heals 10', () => {
    const { game, him, foe, cast, pass } = battle();
    pass();
    cast(0);
    cast(1);
    pass();
    cast(0);
    assert.equal(foe.hp, 65);
    assert.deepEqual(engine.statusesOf(game, him, 'pain').map(stack => stack.amount), [10]);
    pass();
    assert.equal(him.hp, 69);
    pass();
    cast(2);
    assert.equal(him.hp, 79);
    assert.equal(foe.hp, 45);
});

test('Berserker Rage works while stunned, divides damage into thirds and boosts Axe Throw', () => {
    const { game, him, foe, cast, pass } = battle();
    him.statuses.push({ kind: 'stun', harmful: true, casterSide: 1, casterSlot: 0, until: 5 });
    assert.equal(engine.usable(game, him, 2).ok, false);
    assert.equal(engine.usable(game, him, 3).ok, true);
    cast(3);
    assert.equal(engine.stunned(game, him), false);
    pass();
    cast(0);
    cast(1);
    assert.equal(him.hp, 86);
    pass();
    him.hp = 66;
    cast(2);
    assert.equal(foe.hp, 75);
    assert.equal(him.hp, 86);
    pass();
    assert.equal(him.hp, 72);
    pass();
    assert.equal(engine.stunned(game, him), true);
    pass();
    assert.equal(him.hp, 59, 'the remaining thirds persist after Rage ends');
});

test('Rage prevents lethal installments and upgrades Bloodlust and Thor’s Hammer', () => {
    const bloodlust = battle();
    bloodlust.him.hp = 1;
    bloodlust.cast(3);
    bloodlust.pass();
    bloodlust.cast(2);
    bloodlust.cast(0);
    assert.equal(bloodlust.him.hp, 1);
    bloodlust.pass();
    bloodlust.cast(0);
    assert.equal(bloodlust.foe.hp, 60);
    assert.equal(engine.statusesOf(bloodlust.game, bloodlust.him, 'pain').length, 0);
    bloodlust.pass();
    assert.equal(bloodlust.him.hp, 1);

    for (const rage of [false, true]) {
        const { game, him, foe, cast, pass } = battle();
        if (rage) { cast(3); pass(); pass(); }
        foe.statuses.push({ kind: 'invulnerable', casterSide: 1, casterSlot: 0, until: game.turn + 2 });
        cast(1);
        const [stun] = engine.statusesOf(game, foe, 'stun');
        assert.equal(stun.only, rage ? undefined : 'harmful');
        assert.equal(foe.hp, rage ? 60 : 65);
        pass(); pass();
        assert.equal(engine.cooldownLeft(game, him, 1), 1);
    }
});
