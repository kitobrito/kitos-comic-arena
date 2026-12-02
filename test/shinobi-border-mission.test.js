'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('Ohnoki Stone Border requires both independent eight-win streaks and persists the equipped reward', () => {
    const arena = path.resolve(__dirname, '../.shinobi-arena');
    let saved;
    const localStorage = { getItem: () => saved ?? null, setItem: (_key, value) => { saved = value; } };
    const start = () => {
        const context = vm.createContext({ localStorage, ShinobiProfile: {} });
        for (const script of [
            'roster-data.js', 'skill-range.js', 'mission-data.js', 'madara-content.js', 'guy-content.js', 'twin-dragons-guy-content.js',
            'darui-content.js', 'kage-content.js', 'torune-content.js', 'gate-lee-content.js', 'missions.js',
        ]) {
            vm.runInContext(readFileSync(path.join(arena, script), 'utf8'), context);
        }
        return context.ShinobiMissions;
    };

    const missions = start();
    const normal = missions.missions.find(mission => mission.id === '/mission/the-will-of-stone');
    assert.equal(normal.rules[0].goal, 10, 'a Sannin mission needs 10 wins');
    assert.match(normal.displayObjectives[0], /^Win 10 battles/);
    const custom = missions.missions.find(mission => mission.custom && mission.unlocks.length);
    assert.equal(custom.rules[0].goal, [4, 4, 6, 6, 8, 8, 10, 6, 6, 8][missions.rankOf(custom)]);
    assert.match(custom.displayObjectives[0], /^Win \d+ battles( in a row)? with .+\.$/);
    const borders = missions.missions.filter(mission => mission.category === 'Borders');
    assert.equal(borders.length, 28);
    for (const mission of borders) {
        assert.ok(mission.rules.length >= 2);
        assert.ok(mission.rules.every(rule => rule.type === 'streak' && rule.goal >= 8 && rule.goal <= 9));
        const animation = readFileSync(path.join(arena, mission.borderReward));
        assert.equal(animation.toString('ascii', 8, 12), 'WEBP');
        assert.ok(animation.includes(Buffer.from('ANIM')));
    }
    const border = borders.find(mission => mission.id === '/mission/ohnoki-stone-border');
    assert.equal(border.borderReward, 'art/borders/ohnoki.webp');
    const [ohnoki, alliance] = border.streakFighters;
    const battle = (winner, fighter) => ({ winner, startingTeams: [[fighter], []], missionActions: [] });
    const record = (winner, fighter) => missions.record(battle(winner, fighter));
    const streak = () => [missions.count(border, 0), missions.count(border, 1)];

    for (let win = 0; win < 7; win++) record(0, ohnoki);
    record(1, alliance);
    assert.deepEqual(streak(), [7, 0]);
    record(1, ohnoki);
    assert.deepEqual(streak(), [0, 0]);
    for (let win = 0; win < 8; win++) record(0, ohnoki);
    const repeated = battle(0, alliance);
    missions.record(repeated);
    missions.record(repeated);
    assert.deepEqual(streak(), [8, 1]);
    for (let win = 0; win < 6; win++) record(0, alliance);
    missions.toggleBorder(border);
    assert.equal(missions.equippedBorder(), undefined);
    assert.ok(record(0, alliance).some(mission => mission.id === border.id));
    assert.deepEqual(streak(), [8, 8]);
    missions.toggleBorder(border);
    assert.equal(start().equippedBorder().id, border.id);
    const akatsuki = borders.find(mission => mission.id === '/mission/akatsuki-border');
    for (const id of akatsuki.streakFighters.slice(0, 2)) {
        for (let win = 0; win < 8; win++) record(0, id);
    }
    assert.equal(missions.complete(akatsuki), false);
    for (let win = 0; win < 8; win++) record(0, akatsuki.streakFighters[2]);
    assert.equal(missions.complete(akatsuki), true);
    missions.toggleBorder(akatsuki);
    assert.equal(start().equippedBorder().id, akatsuki.id);
    missions.toggleBorder(akatsuki);
    assert.equal(start().equippedBorder(), undefined);
});
