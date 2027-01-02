'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const arena = path.join(__dirname, '../prototypes/final-fantasy-arena');
const E = require(path.join(arena, 'engine.js'));
const { roster } = require(path.join(arena, 'roster.js'));
const { sora, refreshSora } = require(path.join(arena, 'sora.cjs'));
const catalog = require(path.join(arena, 'maker-catalog.js'));
const maker = require(path.join(arena, 'maker.cjs'));

function battle({ mirrored = false } = {}) {
    const teams = [['sora', 'monk', 'thief'], ['warrior', 'white-mage', 'knight']];
    const game = E.create({ roster: [...roster, sora], teams: mirrored ? teams.reverse() : teams,
        firstSide: Number(mirrored), random: () => .01 });
    for (const pool of game.aether) for (const type of E.AETHER) pool[type] = 30;
    const side = game.firstSide;
    const player = game.teams[side][0];
    const enemies = game.teams[1 - side];
    function use(skill, slot = 0) {
        return E.execute(game, [{ slot: 0, skill, target: { side: 1 - side, slot } }],
            E.autoPayment(game.aether[side], E.effectiveSkill(game, player, skill).cost));
    }
    function round() { E.endTurn(game); E.endTurn(game); }
    return { game, side, player, enemies, use, round };
}

test('Sora is in approvals only, with four main slots and eight skills that the Character Maker keeps intact', async () => {
    assert.ok(!roster.some(fighter => fighter.id === 'sora'));
    assert.equal(sora.mission, undefined);
    assert.deepEqual(sora.skills.map(skill => [skill.name, skill.cost, skill.cooldown, skill.classes]), [
        ['Upward Slash', ['strength'], 0, ['Physical', 'Instant']],
        ['Ragnarok', ['random', 'random', 'random'], 2, ['Magical', 'Instant']],
        ['Sora Fire', ['random', 'random'], 0, ['Affliction', 'Instant']],
        ['Sealing The Keyhole', ['intelligence', 'wisdom'], 5, ['Magical', 'Instant']],
    ]);
    const skills = sora.skills.flatMap(skill => [skill, ...(skill.tools || [])]);
    assert.equal(skills.length, 8);
    for (const skill of skills) {
        const problems = [];
        assert.deepEqual(catalog.cleanSkill(catalog.skillToBody(skill), 'Skill', problems, null, skill), skill);
        assert.deepEqual(problems, []);
    }
    const made = [];
    const handler = maker({ resolveUser: async req => req.user, getCollection: name => name === 'ff_made_characters' ? {
        find(query) { return { toArray: async () => made.filter(entry => entry.status === query.status) }; },
        async findOne(query) { return made.find(entry => entry._id === query._id); },
        async insertOne(entry) { made.push(entry); },
    } : null, retryMs: 0 });
    const request = (url, role, body) => new Promise(resolve => {
        handler({ method: body ? 'PUT' : 'GET', url, user: { username: 'kito', role }, body }, {
            setHeader() {},
            end(data) { resolve({ status: this.statusCode, body: JSON.parse(data) }); },
        });
    });
    assert.equal((await request('/approval', 'player')).status, 403);
    const queued = await request('/approval', 'admin');
    assert.equal(queued.body.entries.find(entry => entry.fighter.id === 'sora').status, 'pending');
    assert.deepEqual((await request('/launched.json', 'admin')).body.launched, []);
    const waiting = await request('/approval/sora', 'admin', { revision: 0, action: 'waiting', fighter: sora });
    assert.equal(waiting.status, 200);
    assert.equal(waiting.body.entry.fighter.mission, undefined);
    assert.deepEqual(handler.news(), []);
});

for (const mirrored of [false, true]) test('the same-target melee combo unlocks Keyhole and banishes the actual target for two turns' + (mirrored ? ' on the other side' : ''), () => {
    const { game, player, enemies, use, round } = battle({ mirrored });
    assert.equal(E.usable(game, player, 3).ok, false);
    use(0, 1);
    assert.equal(enemies[1].hp, 85);
    assert.ok(E.statusesOf(game, player, 'reduce').some(s => s.amount === 15 && s.unpierceable));
    round();
    assert.equal(E.skillAt(game, player, 0).name, 'Rising Thrust');
    use(0, 1);
    assert.equal(enemies[1].hp, 60);
    assert.ok(E.statusesOf(game, player, 'defense').some(s => s.amount === 15));
    round();
    assert.equal(E.skillAt(game, player, 0).name, 'Downward Slash');
    use(0, 1);
    assert.equal(enemies[1].hp, 35);
    assert.ok(E.statusesOf(game, enemies[1], 'ignore').some(s => s.what === 'helpful'));
    round();
    assert.equal(E.skillAt(game, player, 0).name, 'Upward Slash');
    assert.deepEqual(E.targets(game, player, 3).candidates, [enemies[1]]);
    const events = use(3, 1);
    assert.equal(events.find(event => event.type === 'cast').cinematic, 'sora-keyhole');
    assert.deepEqual(events.find(event => event.type === 'banish').target, { side: enemies[1].side, slot: 1 });
    assert.equal(enemies[1].alive, false);
    assert.equal(enemies[1].hp, 35);
    assert.equal(E.targets(game, player, 0).candidates.includes(enemies[1]), false);
    round();
    assert.equal(enemies[1].alive, false);
    round();
    assert.equal(enemies[1].alive, true);
    assert.equal(enemies[1].hp, 35);
});

test('breaking the combo with a different target or skipping a turn prevents Keyhole', () => {
    const { game, player, enemies, use, round } = battle();
    use(0); round();
    use(0, 1); round();
    use(0, 1); round();
    assert.equal(enemies[1].hp, 70);
    assert.equal(E.usable(game, player, 3).ok, false);
    use(0); round(); round();
    assert.equal(E.skillAt(game, player, 0).name, 'Upward Slash');
});

test('banishing the last active enemy wins immediately', () => {
    const { game, enemies, side, use, round } = battle();
    use(0); round(); use(0); round(); use(0); round();
    for (const enemy of enemies.slice(1)) { enemy.hp = 0; enemy.alive = false; }
    use(3);
    assert.equal(game.winner, side);
});

test('Ragnarok puts its mark on all three enemies and Upward Slash removes random Aether', () => {
    const { game, player, enemies, use, round } = battle();
    use(1, 1);
    assert.deepEqual(enemies.map(unit => unit.hp), [85, 65, 85]);
    round();
    const before = Object.values(game.aether[enemies[0].side]).reduce((sum, amount) => sum + amount, 0);
    const events = use(0, 2);
    assert.ok(events.some(event => event.type === 'burn'));
    assert.equal(Object.values(game.aether[enemies[0].side]).reduce((sum, amount) => sum + amount, 0), before - 1);
    assert.equal(E.skillAt(game, player, 2).name, 'Sora Fire');
});

test('Fire, Thunder and Blizzard cycle only on cast and trigger distinct Upward Slash follow-ups', () => {
    const fire = battle();
    fire.use(2);
    assert.equal(fire.enemies[0].hp, 80);
    fire.round();
    assert.equal(fire.use(0).filter(event => event.type === 'damage' && event.affliction)[0].amount, 15);
    fire.round();
    assert.equal(E.skillAt(fire.game, fire.player, 2).name, 'Sora Thunder');
    fire.round();
    assert.equal(E.skillAt(fire.game, fire.player, 2).name, 'Sora Thunder');

    const storm = battle();
    storm.use(2, 2); storm.round();
    storm.use(2, 0); storm.round();
    const bolts = storm.use(0, 0);
    assert.equal(bolts.filter(event => event.type === 'status' && event.kind === 'paralyzed').length, 3);
    assert.deepEqual(storm.enemies.map(unit => unit.hp), [60, 80, 60]);

    const snow = battle();
    snow.use(2, 0); snow.round();
    snow.use(2, 0); snow.round();
    snow.use(2, 2);
    assert.ok(E.statusesOf(snow.game, snow.enemies[2], 'stun').some(status => status.against.join() === 'Physical,Magical'));
    snow.round();
    snow.use(0, 2);
    assert.ok(E.statusesOf(snow.game, snow.enemies[2], 'stun').some(status => status.against.join() === 'Tactical,Affliction'));
    assert.equal(E.skillAt(snow.game, snow.player, 2).name, 'Sora Fire');
});

test('every Sora battle strip has the expected frame size and both art settings exist', () => {
    for (const [name, count] of Object.entries(sora.sprite.frames)) {
        const png = fs.readFileSync(path.join(arena, sora.sprite.base + name + '.png'));
        assert.equal(png.readUInt32BE(16), sora.sprite.w * count);
        assert.equal(png.readUInt32BE(20), sora.sprite.h);
    }
    for (const file of ['face', 'full-body', ...catalog.allSkills(sora).map(skill => skill.id.slice(5))]) {
        assert.ok(fs.existsSync(path.join(arena, 'art/smooth', 'sora-' + file + '.jpg')));
    }
    assert.ok(fs.existsSync(path.join(arena, 'art/sprites/sora-keyhole.webp')));
});

test('saved Sora reviews use the recut bundled sprites without changing their balance or custom art', () => {
    const saved = { ...sora, name: 'Sora (Kingdom of Hearts)', hpMax: 105, sprite: { ...sora.sprite, assetVersion: 'sora-1', size: 1.18 } };
    assert.equal(refreshSora(saved).sprite.assetVersion, 'sora-2');
    assert.equal(refreshSora(saved).hpMax, 105);
    assert.equal(refreshSora(saved).name, 'Sora (Kingdom Hearts)');
    assert.equal(refreshSora(saved).sprite.size, 1.3);
    assert.equal(saved.sprite.assetVersion, 'sora-1');
    const custom = { ...saved, sprite: { ...saved.sprite, base: 'art/sprites/custom-' } };
    assert.deepEqual(refreshSora(custom), { ...custom, name: 'Sora (Kingdom Hearts)' });
});

test('the released Sora runs in for all three Keyblade moves using their individual strike frames', () => {
    const saved = structuredClone(sora);
    delete saved.sprite.dashMotion;
    const slot = saved.skills[0];
    for (const skill of [slot, ...slot.tools]) delete skill.fx;
    const released = refreshSora(saved);
    assert.equal(released.sprite.dashMotion, 'walk');
    assert.ok(released.sprite.frames.walk > 1);
    assert.deepEqual([released.skills[0], ...released.skills[0].tools].map(skill => [skill.anim, skill.fx.delivery]),
        [['slash', 'melee'], ['thrust', 'melee'], ['slam', 'melee']]);
    assert.deepEqual(released.skills.slice(1), saved.skills.slice(1));
});
