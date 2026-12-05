'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

const arena = path.join(__dirname, '..', '.shinobi-arena');
globalThis.shinobiMissions = [];
require(path.join(arena, 'roster-data.js'));
for (const file of ['madara', 'guy', 'darui', 'kage', 'torune', 'gate-lee', 'obito', 'rehabilitated-obito', 'goofy-tobi', 'chiriku']) require(path.join(arena, `${file}-content.js`));
require(path.join(arena, 'roles.js'));

const { roster } = globalThis.shinobiRoster;
const roleOf = name => globalThis.ShinobiRoles.role(roster.find(fighter => fighter.name === name));

test('Shinobi roles describe what a character actually does', () => {
    const expected = {
        'Kakuzu (S)': 'Assassin', Kimimaro: 'Damage', 'Uchiha Sasuke': 'Spiker', 'Uzumaki Naruto': 'Bruiser', '5th Gate Rock Lee': 'Spiker', Temari: 'AoE', 'Mitarashi Anko': 'Afflicter',
        'Hyuuga Neji': 'Damage', Jiroubou: 'Damage', 'Drunken Lee': 'Damage', Tsunade: 'Healer',
        'Akimichi Chouza (S)': 'Protector', 'Rock Lee': 'Scaler', Haku: 'Damage',
        'Edo Tensei Torune Aburame (S)': 'Afflicter', 'Edo Tensei Susanoo Madara (S)': 'Bruiser',
        'Aburame Shino': 'Protector', 'Nara Shikamaru': 'Controller', 'Umino Iruka': 'Protector', 'Touji Mizuki': 'Assassin',
        'Goofy Tobi (S)': 'Disruptor', 'Chiriku (S)': 'Protector', 'Naraka Path Pein (S)': 'Healer',
        'Edo Tensei Mangetsu (S)': 'Tank', 'Edo Tensei Chukichi (S)': 'Hybrid', 'Human Path Pein (S)': 'Disruptor',
        'Akadou Yoroi': 'Drainer', 'Shinobi Alliance Bee (S)': 'Drainer', 'Edo Tensei Nagato (S)': 'Drainer',
        'Uchiha Obito (S)': 'Damage', 'Rehabilitated Obito (S)': 'Disruptor', 'Namikaze Minato': 'Damage', 'Hyuuga Hinata (S)': 'Piercer',
    };
    for (const [name, role] of Object.entries(expected)) assert.equal(roleOf(name), role, name);
});

test('every Shinobi character gets a listed role and no role swallows the roster', () => {
    const counts = {};
    for (const fighter of roster) {
        const role = globalThis.ShinobiRoles.role(fighter);
        assert.ok(globalThis.ShinobiRoles.names.includes(role), `${fighter.name}: ${role}`);
        counts[role] = (counts[role] ?? 0) + 1;
    }
    assert.ok(Object.keys(counts).length >= 15, JSON.stringify(counts));
    assert.ok(Math.max(...Object.values(counts)) <= roster.length * 0.2, JSON.stringify(counts));
});

test('no Shinobi skill has the Unique class anymore', () => {
    for (const fighter of roster) for (const skill of fighter.skills) {
        assert.doesNotMatch(skill.classes || '', /unique/i, `${fighter.name}: ${skill.name}`);
    }
});

test('an incidental steal does not make a new fighter a Drainer', () => {
    const skill = description => ({ description });
    const fighter = { skills: [skill('Steals 1 random chakra from an enemy.'),
        skill('Deals 25 damage to one enemy.'), skill('Deals 30 damage to one enemy.')] };
    assert.equal(globalThis.ShinobiRoles.role(fighter), 'Damage');
});
