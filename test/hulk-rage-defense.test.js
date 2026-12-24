'use strict';

// The Hulk's Anger Management: rage gives destructible defense at the start of each of his turns
// (10 for every 25 rage), lasting through the enemy's next turn. It no longer gives damage reduction.
const test = require('node:test');
const assert = require('node:assert/strict');

const server = require('../server');
const battleLogic = require('../battleLogic');

const noopCollection = {
    updateOne: async () => ({ matchedCount: 1 }),
    updateMany: async () => ({ matchedCount: 0 }),
    findOne: async () => null,
    find: () => ({ toArray: async () => [], sort() { return this; }, limit() { return this; }, project() { return this; } }),
    insertOne: async () => ({}),
    findOneAndUpdate: async () => ({ value: null }),
    countDocuments: async () => 0,
    bulkWrite: async () => ({}),
};
server.setPersistenceCollectionsForTests({ matches: noopCollection, shinobiMatches: noopCollection, users: noopCollection });

const chars = server.getCharactersDataForTests();
const hulkIndex = chars.findIndex((c) => c.id === 'the-hulk');
const wonderWomanIndex = chars.findIndex((c) => c.id === 'wonder-woman');
const dummyIndex = chars.length;
chars.push({ id: 'hulk-test-dummy', characterId: 'hulk-test-dummy', name: 'Dummy', skills: [], universe: 'comic' });

const quietly = async (run) => {
    const saved = { info: console.info, log: console.log, warn: console.warn };
    console.info = () => {};
    console.log = () => {};
    console.warn = () => {};
    try {
        return await run();
    } finally {
        Object.assign(console, saved);
    }
};

const rageStatus = (unit) => unit.state.statuses.find((status) => status.id === 'hulk_anger_management');
const rageDefense = (unit) => {
    const status = unit.state.statuses.find(
        (entry) => entry.id === 'hulk_rage_destructible_defense' && (Number(entry.remainingTurns) || 0) > 0
    );
    return status ? status.metadata.destructibleDefensePoints : 0;
};

const buildHulkMatch = () => {
    const match = server.buildPairedMatchDocument({
        username: 'Alpha',
        team: [hulkIndex, dummyIndex, dummyIndex],
        opponent: { username: 'Beta', team: [wonderWomanIndex, dummyIndex, dummyIndex] },
        mode: 'quick',
        arena: 'comic',
    });
    match.matchStartsAt = new Date(0);
    match.currentTurn = 'Alpha';
    return match;
};

// Ends the current player's turn; Beta's Wonder Woman hits the Hulk with her first skill on her turns
// (25 damage, and the Hulk gains 25 rage from being targeted).
const playTurn = async (match, { attack = true } = {}) => {
    const username = match.currentTurn;
    match.chakraPools[username] = { taijutsu: 20, ninjutsu: 20, bloodline: 20, genjutsu: 20 };
    if (username === 'Beta' && attack) {
        server.queueSkillForActorSlot({
            match,
            username: 'Beta',
            actorSlot: 0,
            skillIndex: 0,
            targetSelection: [{ username: 'Alpha', slot: 0 }],
        });
        server.assignBattleBotRandomChakra({ match, username: 'Beta' });
    }
    await server.finalizeTurn(match, username);
};

test('Anger Management no longer gives damage reduction', () => {
    const hulk = chars[hulkIndex];
    const text = JSON.stringify(hulk.startStatuses);
    assert.doesNotMatch(text, /unpierceableDamageReduction/);
    const passive = hulk.skills.find((skill) => skill.id === 'the-hulk-passive-anger-management');
    assert.doesNotMatch(passive.skilldescription, /damage reduction/);
    assert.match(passive.skilldescription, /10 points of destructible defense for every 25 points of rage/);
});

test('rage gives 10 destructible defense per 25 rage at the start of the Hulk\'s turn, through the enemy turn', async () =>
    quietly(async () => {
        const match = buildHulkMatch();
        const hulk = match.board.Alpha[0];
        await playTurn(match); // Alpha: no rage yet, no defense.
        assert.equal(rageDefense(hulk), 0);
        rageStatus(hulk).metadata.hulkRage = 49;
        await playTurn(match); // Wonder Woman's hit adds 25: the Hulk's turn starts with 74 rage.
        assert.equal(rageStatus(hulk).metadata.hulkRage, 74);
        assert.equal(match.currentTurn, 'Alpha');
        assert.equal(rageDefense(hulk), 20, '74 rage rounds down to two steps of 25');
        await playTurn(match); // The Hulk's turn ends: the defense stays for the enemy turn.
        assert.equal(rageDefense(hulk), 20);
        const hpBefore = hulk.hp;
        rageStatus(hulk).metadata.hulkRage = 75;
        await playTurn(match); // Wonder Woman hits for 25: 20 is absorbed; the new turn starts with 100 rage.
        assert.equal(hpBefore - hulk.hp, 5);
        assert.equal(rageDefense(hulk), 40, 'last turn\'s defense is replaced, not added to');
        assert.equal(
            hulk.state.statuses.filter((status) => status.id === 'hulk_rage_destructible_defense').length,
            1
        );
        await playTurn(match);
        rageStatus(hulk).metadata.hulkRage = 24;
        await playTurn(match, { attack: false }); // Under 25 rage: no defense at all.
        assert.equal(rageDefense(hulk), 0);
    }));

test('a stored override of the Hulk cannot bring back the old damage reduction', () => {
    const canonical = chars.filter((c) => c.id === 'the-hulk');
    const stale = JSON.parse(JSON.stringify(canonical[0]));
    stale.startStatuses[0].metadata.unpierceableDamageReductionFlatPerStatusMetadataKey = 'hulkRage';
    stale.startStatuses[0].metadata.unpierceableDamageReductionFlatPerStatusMetadataAmount = 10;
    stale.skills.find((skill) => skill.id === 'the-hulk-passive-anger-management').skilldescription = 'old text';
    const [corrected] = server.applyRequiredCanonicalSkillCorrections([stale], canonical);
    assert.doesNotMatch(JSON.stringify(corrected.startStatuses), /unpierceableDamageReduction/);
    assert.match(
        corrected.skills.find((skill) => skill.id === 'the-hulk-passive-anger-management').skilldescription,
        /destructible defense/
    );
});

test('battleLogic exposes the turn-start hook used by the passive', () => {
    assert.equal(typeof battleLogic.processTurnStartStatusEffects, 'function');
});

test('the news post shows the new Anger Management text and is published at startup', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { newsPost } = require('../sync_hulk_rage_meter_news');
    const passive = chars[hulkIndex].skills.find((skill) => skill.id === 'the-hulk-passive-anger-management');
    assert.equal(newsPost.arena, 'comic');
    assert.ok(newsPost.changes.some((change) => change.text === passive.skilldescription));
    const serverSource = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.match(serverSource, /await syncHulkRageMeterNews\(db\);/);
});

test('the battle page draws the rage tank under the health bar, for the Hulk only', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'script.js'), 'utf8');
    assert.match(script, /insertBefore\(container, healthContainer\.nextSibling\)/);
    assert.match(script, /if \(!isHulk\) \{\s*card\.querySelector\('\.rage-bar-container'\)\?\.remove\(\);/);
    const css = fs.readFileSync(path.join(__dirname, '..', 'styles', 'style.css'), 'utf8');
    assert.match(css, /@keyframes rage-bubble-rise/);
    assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.rage-surface/);
});
