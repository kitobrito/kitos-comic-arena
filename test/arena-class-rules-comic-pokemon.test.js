'use strict';

// Comic Arena and Pokemon Arena: every battle follows the skill classes (scripts/arena-class-rules.js).
// Played through the server's own turn pipeline with real characters.
const test = require('node:test');
const assert = require('node:assert/strict');

const server = require('../server');
const battleLogic = require('../battleLogic');
const classRules = require('../scripts/arena-class-rules');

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
const dummyIndex = chars.findIndex((c) => c.id === 'class-rules-dummy') >= 0
    ? chars.findIndex((c) => c.id === 'class-rules-dummy')
    : chars.push({ id: 'class-rules-dummy', characterId: 'class-rules-dummy', name: 'Dummy', skills: [], universe: 'comic' }) - 1;
const pokemonDummyIndex = chars.findIndex((c) => c.id === 'class-rules-pokemon-dummy') >= 0
    ? chars.findIndex((c) => c.id === 'class-rules-pokemon-dummy')
    : chars.push({ id: 'class-rules-pokemon-dummy', characterId: 'class-rules-pokemon-dummy', name: 'Dummy', skills: [], universe: 'pokemon' }) - 1;
const indexOf = (name) => {
    const index = chars.findIndex((c) => c.name === name);
    assert.ok(index >= 0, name);
    return index;
};
const skillOf = (characterIndex, name) => {
    const index = chars[characterIndex].skills.findIndex((s) => s.name === name);
    assert.ok(index >= 0, name);
    return index;
};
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
const full = { taijutsu: 20, ninjutsu: 20, bloodline: 20, genjutsu: 20 };

function battle(alpha, beta, arena) {
    const team = (names) => [...names, ...Array(3 - names.length).fill(null)].map((name) => (name ? indexOf(name) : arena === 'pokemon' ? pokemonDummyIndex : dummyIndex));
    const match = server.buildPairedMatchDocument({
        username: 'Alpha',
        team: team(alpha),
        opponent: { username: 'Beta', team: team(beta) },
        mode: 'quick',
        arena,
    });
    match.matchStartsAt = new Date(0);
    match.currentTurn = 'Alpha';
    for (const username of ['Alpha', 'Beta']) {
        match.board[username].forEach((unit) => {
            unit.state.statuses = [];
            unit.hp = 100;
        });
    }
    return match;
}
// Queues one skill (by character slot) and resolves only the skills, not the turn end.
function queue(match, username, slot, skillName, target) {
    const unit = match.board[username][slot];
    const skillIndex = skillOf(unit.rosterIndex, skillName);
    match.chakraPools[username] = { ...full };
    server.queueSkillForActorSlot({ match, username, actorSlot: slot, skillIndex, targetSelection: target ? [target] : [] });
    server.assignBattleBotRandomChakra({ match, username });
}
const statusesOf = (match, username, slot) => match.board[username][slot].state.statuses;
const has = (match, username, slot, id) => statusesOf(match, username, slot).find((status) => status.id === id);
const endTurn = (match) => quietly(() => server.finalizeTurn(match, match.currentTurn));

test('the class table: Action pauses, Control and Channeled end, all three end on death, Instant never stops', () => {
    assert.equal(classRules.actionClassOf('comic', ['Energy', 'Ranged', 'Control']), 'control');
    assert.equal(classRules.actionClassOf('pokemon', ['Normal', 'Physical', 'Control', 'Instant']), 'control');
    assert.equal(classRules.actionClassOf('comic', ['Physical', 'Instant']), 'instant');
    assert.equal(classRules.verdict('action', 'stunned'), 'pause');
    assert.equal(classRules.verdict('action', 'dead'), 'end');
    assert.equal(classRules.verdict('control', 'invulnerable'), 'end');
    assert.equal(classRules.verdict('channeled', 'newSkill'), 'end');
    assert.equal(classRules.verdict('instant', 'dead'), null);
    assert.equal(classRules.haltReason('instant', { userDead: true, userStunned: true, targetInvulnerable: true }), null);
});

test('Comic: a Control skill (Crowbar) ends the moment The Joker is stunned, before the turn ends', async () => {
    const match = battle(['The Joker'], ['Storm'], 'comic');
    queue(match, 'Alpha', 0, 'Crowbar', { username: 'Beta', slot: 0 });
    await endTurn(match);
    assert.ok(has(match, 'Beta', 0, 'the_joker_crowbar_mauling'), 'Crowbar is on Storm');
    assert.equal(has(match, 'Beta', 0, 'the_joker_crowbar_mauling').metadata.ongoingClass, 'control');
    queue(match, 'Beta', 0, 'Lightning Strike', { username: 'Alpha', slot: 0 });
    quietly(() => battleLogic.resolvePendingTurnSkills({ match, actingUsername: 'Beta', characters: chars }));
    assert.ok(has(match, 'Alpha', 0, 'stunned'), 'The Joker is stunned');
    assert.equal(has(match, 'Beta', 0, 'the_joker_crowbar_mauling'), undefined, 'Crowbar ended at once');
});

test('Comic: the classes shown on a skill decide its effects; Repulsor Blast reads Ongoing (called Action before), as it has always played', async () => {
    const match = battle(['Iron Man'], ['Storm'], 'comic');
    queue(match, 'Alpha', 0, 'Repulsor Blast', { username: 'Beta', slot: 0 });
    await endTurn(match);
    assert.equal(has(match, 'Beta', 0, 'iron_man_repulsor_blast_dot').metadata.ongoingClass, 'ongoing');
    const ironMan = chars[indexOf('Iron Man')];
    const skill = ironMan.skills[skillOf(indexOf('Iron Man'), 'Repulsor Blast')];
    const saved = skill.classes;
    skill.classes = ['Energy', 'Ranged', 'Control']; // as if the character editor changed it
    try {
        const other = battle(['Iron Man'], ['Storm'], 'comic');
        queue(other, 'Alpha', 0, 'Repulsor Blast', { username: 'Beta', slot: 0 });
        await endTurn(other);
        assert.equal(has(other, 'Beta', 0, 'iron_man_repulsor_blast_dot').metadata.ongoingClass, 'control');
    } finally {
        skill.classes = saved;
    }
});

test('Comic: an Action skill (Scary Dragon) pauses while Sinestro is stunned and picks up again after', async () => {
    const match = battle(['Sinestro'], ['Storm'], 'comic');
    queue(match, 'Alpha', 0, 'Scary Dragon');
    await endTurn(match);
    const afterCast = match.board.Beta[0].hp;
    assert.ok(afterCast < 100, 'the dragon hit on the turn it was cast');
    queue(match, 'Beta', 0, 'Lightning Strike', { username: 'Alpha', slot: 0 });
    await endTurn(match); // Beta's turn: Sinestro is stunned.
    const dragon = has(match, 'Beta', 0, 'sinestro_scary_dragon');
    assert.ok(dragon, 'Scary Dragon is still on, only paused');
    assert.equal(dragon.halted, true);
    const payload = server.buildMatchPayloadForUser(match, 'Beta');
    assert.equal(payload.board.Beta[0].state.statuses.find((s) => s.id === 'sinestro_scary_dragon').halted, true,
        'the battle page is told it is paused');
    const stunnedTurnHp = match.board.Beta[0].hp;
    await endTurn(match); // Alpha's turn, still stunned: no damage from the dragon.
    assert.equal(match.board.Beta[0].hp, stunnedTurnHp, 'no dragon damage while Sinestro is stunned');
    await endTurn(match); // Beta's turn: the stun has worn off.
    await endTurn(match); // Alpha's turn: the dragon bites again.
    assert.ok(match.board.Beta[0].hp < stunnedTurnHp, 'the dragon resumes once the stun is over');
    assert.ok(!has(match, 'Beta', 0, 'sinestro_scary_dragon')?.halted);
});

test('Comic: an Action effect (Scary Dragon) ends when its user dies', async () => {
    const match = battle(['Sinestro'], ['Storm'], 'comic');
    queue(match, 'Alpha', 0, 'Scary Dragon');
    await endTurn(match);
    match.board.Alpha[0].hp = 0;
    match.board.Alpha[0].alive = false;
    queue(match, 'Beta', 0, 'Lightning Strike', { username: 'Alpha', slot: 1 });
    quietly(() => battleLogic.resolvePendingTurnSkills({ match, actingUsername: 'Beta', characters: chars }));
    assert.equal(has(match, 'Beta', 0, 'sinestro_scary_dragon'), undefined, 'Scary Dragon (Action) ended with Sinestro');
});

test('Pokemon: a helpful Action effect (Dig) is not paused by its own invulnerability', async () => {
    const match = battle(['Ekans'], ['Drowzee'], 'pokemon');
    match.board.Alpha[0].hp = 40;
    queue(match, 'Alpha', 0, 'Dig', { username: 'Alpha', slot: 0 });
    await endTurn(match);
    await endTurn(match);
    await endTurn(match);
    assert.ok(match.board.Alpha[0].hp > 40, `Dig healed Ekans while it was invulnerable (hp ${match.board.Alpha[0].hp})`);
});

test('Pokemon: a stun only for other kinds of skills does not stop a Control effect', () => {
    const match = battle(['Bulbasaur'], ['Drowzee'], 'pokemon');
    const source = { username: 'Alpha', slot: 0 };
    battleLogic.applyStatus({
        targetState: match.board.Beta[0].state, statusId: 'test_control', duration: 3,
        sourceUsername: 'Alpha', sourceSlot: 0, fresh: false,
        metadata: { harmful: true, ongoingClass: 'control', _sourceSkillClasses: ['grass', 'physical', 'control'], _sourceSkillHarmful: true },
    });
    battleLogic.applyStatus({
        targetState: match.board.Alpha[0].state, statusId: 'mental_lock', duration: 3, fresh: false,
        sourceUsername: 'Beta', sourceSlot: 0,
        metadata: { harmful: true, cannotUseSkillClasses: ['mental'] },
    });
    quietly(() => battleLogic.tickStatusesForTurnEnd({ match, endingUsername: 'Beta' }));
    assert.ok(has(match, 'Beta', 0, 'test_control'), 'a mental-only stun leaves a Physical Control effect running');
    battleLogic.applyStatus({
        targetState: match.board.Alpha[0].state, statusId: 'physical_lock', duration: 3, fresh: false,
        sourceUsername: 'Beta', sourceSlot: 0,
        metadata: { harmful: true, cannotUseSkillClasses: ['physical'] },
    });
    quietly(() => battleLogic.tickStatusesForTurnEnd({ match, endingUsername: 'Beta' }));
    assert.equal(has(match, 'Beta', 0, 'test_control'), undefined, 'a physical stun ends it');
    assert.ok(source);
});

test('Comic: a Bypassing Control effect is not cancelled by invulnerability; a plain one is', () => {
    const match = battle(['Iron Man'], ['Storm'], 'comic');
    for (const [id, classes] of [['plain', ['energy', 'control']], ['bypassing', ['energy', 'control', 'bypassing']]]) {
        battleLogic.applyStatus({
            targetState: match.board.Beta[0].state, statusId: id, duration: 3, fresh: false,
            sourceUsername: 'Alpha', sourceSlot: 0,
            metadata: { harmful: true, ongoingClass: 'control', _sourceSkillClasses: classes, _sourceSkillHarmful: true },
        });
    }
    battleLogic.applyStatus({
        targetState: match.board.Beta[0].state, statusId: 'invulnerable_test', duration: 3, fresh: false,
        metadata: { invulnerable: true },
    });
    quietly(() => battleLogic.tickStatusesForTurnEnd({ match, endingUsername: 'Alpha' }));
    assert.equal(has(match, 'Beta', 0, 'plain'), undefined);
    assert.ok(has(match, 'Beta', 0, 'bypassing'));
});

test('Comic: an Invisible skill\'s effects are hidden from the enemy team, not from its own', async () => {
    const match = battle(['Wonder Woman'], ['Storm'], 'comic');
    queue(match, 'Alpha', 0, 'Amazonian Guard', { username: 'Alpha', slot: 0 });
    quietly(() => battleLogic.resolvePendingTurnSkills({ match, actingUsername: 'Alpha', characters: chars }));
    assert.ok(has(match, 'Alpha', 0, 'wonder_woman_amazonian_guard'));
    const own = server.buildMatchPayloadForUser(match, 'Alpha');
    const enemy = server.buildMatchPayloadForUser(match, 'Beta');
    assert.ok(own.board.Alpha[0].state.statuses.some((s) => s.id === 'wonder_woman_amazonian_guard'));
    assert.ok(!enemy.board.Alpha[0].state.statuses.some((s) => s.id === 'wonder_woman_amazonian_guard'));
});

test('the skill class news posts are published at startup for Comic and Pokemon and point at real skills', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { comicNewsPost, pokemonNewsPost } = require('../sync_class_rules_news');
    const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.match(source, /await syncClassRulesNews\(db\);/);
    assert.equal(comicNewsPost.arena, 'comic');
    assert.equal(pokemonNewsPost.arena, 'pokemon');
    for (const post of [comicNewsPost, pokemonNewsPost]) {
        for (const change of post.changes) {
            const character = chars.find((c) => (c.characterId || c.id) === change.characterId);
            assert.ok(character, change.characterId);
            assert.ok(character.skills.some((skill) => skill.id === change.skillId), change.skillId);
        }
    }
    // Every relabeled Comic skill now reads Ongoing (called Action then), matching how its effects play.
    for (const change of comicNewsPost.changes) {
        const character = chars.find((c) => (c.characterId || c.id) === change.characterId);
        const skill = character.skills.find((s) => s.id === change.skillId);
        assert.equal(classRules.actionClassOf('comic', skill.classes), 'ongoing', skill.name);
    }
});

test('Action is now called Ongoing in Comic and Pokemon: same rules, old saved classes still work', () => {
    assert.equal(classRules.actionClassOf('comic', ['Energy', 'Ranged', 'Ongoing']), 'ongoing');
    assert.equal(classRules.actionClassOf('pokemon', ['Fire', 'Special', 'Ongoing']), 'ongoing');
    assert.equal(classRules.actionClassOf('comic', ['Energy', 'Ranged', 'Action']), 'action', 'an old saved class still plays');
    assert.deepEqual(classRules.ruleFor('ongoing').pauses, classRules.ruleFor('action').pauses);
    assert.deepEqual(classRules.ruleFor('ongoing').ends, classRules.ruleFor('action').ends);
    assert.equal(classRules.actionClassOf('pokemon', ['Mental', 'Ranged', 'Channeled']), 'channeled');
    for (const arena of ['comic', 'pokemon']) {
        const texts = classRules.classTexts(arena);
        assert.ok(texts.Ongoing && texts.Channeled, arena);
        assert.equal(texts.Action, undefined, arena);
    }
    assert.deepEqual(classRules.renameActionClass(['Physical', 'Action']), ['Physical', 'Ongoing']);
    assert.equal(classRules.renameActionClass('Energy, Ranged, Action'), 'Energy, Ranged, Ongoing');
    // No Comic or Pokemon skill says Action any more.
    const stillAction = [];
    const walk = (value, depth = 0) => {
        if (!value || typeof value !== 'object' || depth > 12) return;
        if (Array.isArray(value)) return value.forEach((entry) => walk(entry, depth + 1));
        if (Array.isArray(value.classes) && value.classes.includes('Action')) stillAction.push(value.id || value.name);
        if (typeof value.classesHtml === 'string' && /\bAction\b/.test(value.classesHtml)) stillAction.push(value.id || value.name);
        Object.keys(value).forEach((key) => walk(value[key], depth + 1));
    };
    walk(chars);
    walk(require('../characters'));
    assert.deepEqual(stillAction, []);
    const live = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pokemon-wave-2-live.js'), 'utf8');
    assert.doesNotMatch(live, /'Action'/);
});

test('the Character Maker offers Ongoing and Channeled, and reads an old Action class as Ongoing', () => {
    const Catalog = require('../scripts/arena-maker-catalog');
    assert.deepEqual(Catalog.ACTIONS, ['Instant', 'Ongoing', 'Control', 'Channeled']);
    const problems = [];
    const skill = Catalog.cleanSkill({ name: 'Old Wing', skillimage: '/2.png', energy: ['Random'], target: 'single-enemy', cooldown: 2,
        classes: ['Bug', 'Physical', 'Action'], effects: [{ type: 'overTime', duration: 2, amount: 10 }] },
    { arena: 'pokemon', characterId: 'x', skillIndex: 0 }, problems);
    assert.ok(skill.classes.includes('Ongoing'), JSON.stringify(skill.classes));
    assert.ok(!skill.classes.includes('Action'));
});

test('the Game Manuals list the four action types', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    for (const page of ['manual.html', 'pokemon-manual.html']) {
        const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
        for (const name of ['Instant', 'Ongoing', 'Control', 'Channeled']) assert.match(html, new RegExp(`<strong>${name}</strong>`), `${page} ${name}`);
    }
});

test('the Ongoing class news posts are published at startup for Comic and Pokemon and point at real skills that say Ongoing', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { comicNewsPost, pokemonNewsPost } = require('../sync_ongoing_class_news');
    const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.match(source, /await syncOngoingClassNews\(db\);/);
    assert.equal(comicNewsPost.arena, 'comic');
    assert.equal(pokemonNewsPost.arena, 'pokemon');
    for (const post of [comicNewsPost, pokemonNewsPost]) {
        assert.ok(post.paragraphs.some((text) => text.startsWith('Channeled:')));
        for (const change of post.changes) {
            const character = chars.find((c) => (c.characterId || c.id) === change.characterId);
            assert.ok(character, change.characterId);
            const skill = character.skills.find((s) => s.id === change.skillId)
                || JSON.stringify(character).includes(`"id":"${change.skillId}"`);
            assert.ok(skill, change.skillId);
            if (skill.classes) assert.ok(skill.classes.includes('Ongoing'), change.skillId);
        }
    }
});
