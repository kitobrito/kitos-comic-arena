'use strict';

// Comic Arena and Pokemon Arena battle audit: whole matches played through the server's own turn
// pipeline (queueSkillForActorSlot + finalizeTurn, the same code the routes and the battle bot use),
// plus each skill whose behaviour did not match its description.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = require('../server');
const battleLogic = require('../battleLogic');

const ROOT = path.join(__dirname, '..');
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
const arenaOf = (character) =>
    String(character?.arena || character?.universe || '').toLowerCase().includes('pokemon') ? 'pokemon' : 'comic';
// A blank target: no skills, no passives, no typing, 100 health.
const dummyIndex = chars.length;
chars.push({ id: 'audit-dummy', characterId: 'audit-dummy', name: 'Dummy', skills: [], universe: 'comic' });

const seeded = (seed) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
};
const withRandom = async (seed, run) => {
    const original = Math.random;
    Math.random = seeded(seed);
    try {
        return await run();
    } finally {
        Math.random = original;
    }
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
const indexOfCharacter = (nameOrId) => chars.findIndex((c) => c.name === nameOrId || c.id === nameOrId);
const findSkill = (characterIndex, skillNameOrId) =>
    chars[characterIndex].skills.findIndex((s) => s.name === skillNameOrId || s.id === skillNameOrId);
const fighterHp = (match, username) => match.board[username].map((unit) => unit.hp);

const buildMatch = (alphaTeam, betaTeam, arena) => {
    const match = server.buildPairedMatchDocument({
        username: 'Alpha',
        team: alphaTeam,
        opponent: { username: 'Beta', team: betaTeam },
        mode: 'quick',
        arena,
    });
    match.matchStartsAt = new Date(0);
    return match;
};

// Casts one skill from Alpha's first fighter on blank dummies, then lets the turns run, and returns
// the enemy team's health after each turn ends (Alpha, Beta, Alpha, ...). A turn's entry includes the
// start of the next player's turn, as in a real match.
const castOnDummies = (characterName, skillName, { turns = 4, setup, unlockSkill = false } = {}) =>
    quietly(() =>
        withRandom(4242, async () => {
            const ci = indexOfCharacter(characterName);
            assert.ok(ci >= 0, characterName);
            const k = findSkill(ci, skillName);
            assert.ok(k >= 0, `${characterName} / ${skillName}`);
            const skill = chars[ci].skills[k];
            const saved = { actorCondition: skill.actorCondition, condition: skill.condition };
            if (unlockSkill) {
                // Evolved-form skills: skip the "has evolved" check, the damage is what is being tested.
                delete skill.actorCondition;
                delete skill.condition;
            }
            try {
                const match = buildMatch([ci, ci, ci], [ci, ci, ci], arenaOf(chars[ci]));
                match.currentTurn = 'Alpha';
                match.board.Beta.forEach((unit) => {
                    unit.rosterIndex = dummyIndex;
                    unit.state.statuses = [];
                    unit.hp = 100;
                });
                match.board.Alpha.slice(1).forEach((unit) => {
                    unit.rosterIndex = dummyIndex;
                    unit.state.statuses = [];
                });
                setup?.(match);
                match.chakraPools.Alpha = { taijutsu: 20, ninjutsu: 20, bloodline: 20, genjutsu: 20 };
                const options = battleLogic.computeTargetOptions({
                    match,
                    actingUsername: 'Alpha',
                    actorSlot: 0,
                    skillIndex: k,
                    characters: chars,
                });
                assert.ok(options.targets.length, `${skillName} has targets`);
                const targetSelection = options.mode === 'single' || options.mode === 'self'
                    ? [{ username: 'Beta', slot: 0 }]
                    : options.targets.map(({ username, slot }) => ({ username, slot }));
                server.queueSkillForActorSlot({ match, username: 'Alpha', actorSlot: 0, skillIndex: k, targetSelection });
                server.assignBattleBotRandomChakra({ match, username: 'Alpha' });
                const after = [];
                for (let turn = 0; turn < turns && match.status !== 'ended'; turn += 1) {
                    await server.finalizeTurn(match, match.currentTurn);
                    after.push(fighterHp(match, 'Beta'));
                }
                return { after, match };
            } finally {
                if (unlockSkill) Object.assign(skill, saved);
            }
        })
    );

const randomMatch = async (arena, seed, maxTurns = 160) => {
    const pool = chars
        .map((character, index) => ({ character, index }))
        .filter(({ character, index }) => index < dummyIndex && arenaOf(character) === arena)
        .filter(({ character }) => !(character.hidden || character.hiddenFromSelection));
    const pickTeam = () => {
        const team = [];
        while (team.length < 3) {
            const index = pool[Math.floor(Math.random() * pool.length)].index;
            if (!team.includes(index)) team.push(index);
        }
        return team;
    };
    const match = buildMatch(pickTeam(), pickTeam(), arena);
    const label = ['Alpha', 'Beta']
        .map((username) => match.players.find((p) => p.username === username).team.map((i) => chars[i].name).join(', '))
        .join(' vs ');
    for (let turn = 0; turn < maxTurns && match.status !== 'ended'; turn += 1) {
        const username = match.currentTurn;
        const pending = server.getPendingTurn(match, username);
        if (server.hasPendingTurnStartChoice(pending)) {
            const choices = pending.turnStartChoice.options;
            server.resolveTurnStartChoiceForUser({
                match,
                username,
                choiceKey: choices[Math.floor(Math.random() * choices.length)].key,
            });
        }
        match.board[username].forEach((unit, slot) => {
            if (!unit || unit.alive === false || battleLogic.isUnitBanished(unit) || Math.random() < 0.15) return;
            const character = chars[unit.rosterIndex];
            const skillIndex = Math.floor(Math.random() * character.skills.length);
            const options = battleLogic.computeTargetOptions({
                match,
                actingUsername: username,
                actorSlot: slot,
                skillIndex,
                characters: chars,
            });
            if (!options.targetType || !options.targets.length) return;
            const targetSelection = options.mode === 'single' || options.mode === 'self'
                ? [options.targets[Math.floor(Math.random() * options.targets.length)]].map(({ username: u, slot: s }) => ({ username: u, slot: s }))
                : options.targets.map(({ username: u, slot: s }) => ({ username: u, slot: s }));
            try {
                server.queueSkillForActorSlot({ match, username, actorSlot: slot, skillIndex, targetSelection });
            } catch (error) {
                // Cooldowns, energy and stuns are ordinary refusals; anything else is a bug.
                if (!(error instanceof Error) || error instanceof TypeError || error instanceof RangeError) throw error;
            }
        });
        server.assignBattleBotRandomChakra({ match, username });
        await server.finalizeTurn(match, username);
        for (const player of ['Alpha', 'Beta']) {
            match.board[player].forEach((unit) => {
                assert.ok(Number.isInteger(unit.hp) && unit.hp >= 0, `${label}: health ${unit.hp} on turn ${turn}`);
            });
        }
        if (match.status !== 'ended') {
            for (const player of ['Alpha', 'Beta']) {
                const standing = match.board[player].filter(
                    (unit) => unit.alive !== false && unit.hp > 0 && !battleLogic.isUnitBanished(unit)
                );
                assert.ok(standing.length > 0, `${label}: ${player} has no fighters left but the match goes on (turn ${turn})`);
            }
        }
    }
    if (match.status === 'ended') {
        Object.values(match.pendingTurns).forEach((pending) => {
            assert.deepEqual(pending.queueOrder, [], `${label}: a finished match keeps no queued skills`);
        });
    }
    return match;
};

test('random Comic Arena and Pokemon Arena battles run to the end without errors or broken health', async () => {
    await quietly(async () => {
        for (const arena of ['comic', 'pokemon']) {
            await withRandom(arena === 'comic' ? 101 : 202, async () => {
                for (let game = 0; game < 60; game += 1) {
                    await randomMatch(arena, game);
                }
            });
        }
    });
});

test('a fighter falling during their own turn on the deciding turn no longer freezes the match', async () => {
    await quietly(() =>
        withRandom(7, async () => {
            const walker = indexOfCharacter('Walker');
            const match = buildMatch([walker, walker, walker], [walker, walker, walker], 'comic');
            match.currentTurn = 'Alpha';
            match.board.Alpha.slice(1).forEach((unit) => {
                unit.hp = 0;
                unit.alive = false;
            });
            const lastFighter = match.board.Alpha[0];
            lastFighter.hp = 10;
            // An enemy burn that goes off at the end of Alpha's turn and knocks out their last fighter.
            lastFighter.state.statuses.push({
                id: 'audit_burn',
                remainingTurns: 2,
                sourceUsername: 'Beta',
                sourceSlot: 0,
                metadata: { harmful: true, turnEndDamage: 50, afflictionDamage: true },
            });
            match.chakraPools.Alpha = { taijutsu: 9, ninjutsu: 9, bloodline: 9, genjutsu: 9 };
            const skillIndex = findSkill(walker, 'Surprise Chomp');
            server.queueSkillForActorSlot({
                match,
                username: 'Alpha',
                actorSlot: 0,
                skillIndex,
                targetSelection: [{ username: 'Beta', slot: 0 }],
            });
            server.assignBattleBotRandomChakra({ match, username: 'Alpha' });
            await server.finalizeTurn(match, 'Alpha');
            assert.equal(match.status, 'ended');
            assert.equal(match.winner, 'Beta');
            assert.deepEqual(match.pendingTurns.Alpha.queueOrder, []);
        })
    );
});

test('start-of-turn damage that knocks out the last fighter ends the match at once', async () => {
    await quietly(() =>
        withRandom(9, async () => {
            const squirtle = indexOfCharacter('Squirtle');
            const match = buildMatch([squirtle, squirtle, squirtle], [squirtle, squirtle, squirtle], 'pokemon');
            match.currentTurn = 'Alpha';
            match.board.Beta.slice(1).forEach((unit) => {
                unit.hp = 0;
                unit.alive = false;
            });
            match.board.Beta[0].hp = 5;
            match.board.Beta[0].state.statuses.push({
                id: 'audit_poison',
                remainingTurns: 3,
                sourceUsername: 'Alpha',
                sourceSlot: 0,
                metadata: { harmful: true, turnStartDamage: 10, fixedTurnStartDamage: true },
            });
            await server.finalizeTurn(match, 'Alpha');
            assert.equal(match.board.Beta[0].hp, 0);
            assert.equal(match.status, 'ended');
            assert.equal(match.winner, 'Alpha');
            assert.equal(match.currentTurn, null);
        })
    );
});

test('healing always leaves a whole number of health', () => {
    const unit = { hp: 50, alive: true, state: { statuses: [] } };
    unit.state.statuses.push({ id: 'audit_less_healing', remainingTurns: 3, metadata: { healReceivedMultiplier: 0.75 } });
    battleLogic.applyHealToUnit(unit, 15);
    assert.equal(unit.hp, 61);
    battleLogic.applyHealToUnit(unit, 5);
    assert.ok(Number.isInteger(unit.hp));
});

test('Ankh of Protection on Carnage no longer loops forever when his skill costs him health', async () => {
    await quietly(() =>
        withRandom(11, async () => {
            const carnage = indexOfCharacter('Carnage');
            const fate = indexOfCharacter('Doctor Fate');
            const ankh = chars[fate].skills.find((s) => s.id === 'doctor-fate-ankh-of-protection');
            const ankhStatus = ankh.effects.find((e) => e.type === 'apply_status');
            const match = buildMatch([carnage, fate, fate], [fate, fate, fate], 'comic');
            match.currentTurn = 'Alpha';
            battleLogic.applyStatus({
                targetState: match.board.Alpha[0].state,
                targetUnit: match.board.Alpha[0],
                statusId: ankhStatus.statusId,
                duration: ankhStatus.duration,
                sourceSkillId: ankh.id,
                sourceUsername: 'Alpha',
                sourceSlot: 1,
                metadata: ankhStatus.metadata,
            });
            match.chakraPools.Alpha = { taijutsu: 9, ninjutsu: 9, bloodline: 9, genjutsu: 9 };
            const skillIndex = findSkill(carnage, 'Wide-Area Cutting');
            server.queueSkillForActorSlot({
                match,
                username: 'Alpha',
                actorSlot: 0,
                skillIndex,
                targetSelection: [0, 1, 2].map((slot) => ({ username: 'Beta', slot })),
            });
            server.assignBattleBotRandomChakra({ match, username: 'Alpha' });
            await server.finalizeTurn(match, 'Alpha');
            assert.ok(match.board.Alpha[0].alive !== false && match.board.Alpha[0].hp > 0, 'Carnage survives');
            assert.ok(match.board.Beta.every((unit) => unit.hp < 100), 'the enemy team was hit');
        })
    );
});

test('two-wave and four-wave skills land every wave', async () => {
    const stampede = await castOnDummies('Tauros', 'STAMPEDE!', { turns: 4 });
    assert.deepEqual(stampede.after.slice(0, 2), [[80, 80, 80], [60, 60, 60]]);
    assert.deepEqual(stampede.after[3], [60, 60, 60], 'and only two');

    const earthquake = await castOnDummies('Tauros', 'Earthquake', { turns: 6 });
    assert.deepEqual(earthquake.after.map((hp) => hp[0]), [90, 70, 70, 40, 40, 0]);

    const rockSlide = await castOnDummies('lance-aerodactyl', 'Rock Slide', { turns: 4 });
    assert.deepEqual(rockSlide.after.map((hp) => hp[0]), [85, 70, 70, 70]);
});

test('next-turn hits from one-turn marks land', async () => {
    const waterGun = await castOnDummies('Squirtle', 'Water Gun', { turns: 3 });
    assert.deepEqual(waterGun.after.map((hp) => hp[0]), [70, 70, 70]);

    const hydroPump = await castOnDummies('Squirtle', 'wartortle-hydro-pump', { turns: 3, unlockSkill: true });
    assert.deepEqual(hydroPump.after.map((hp) => hp[0]), [50, 50, 50]);

    const focusBlast = await castOnDummies('Scraggy', 'Focus Blast', {
        turns: 3,
        setup: (match) => {
            const tracker = match.board.Alpha[0].state.statuses.find((s) => s.id === 'scraggy_focus_energy_tracker');
            tracker.metadata.scraggyFocusEnergyStacks = 1;
        },
    });
    assert.deepEqual(focusBlast.after.map((hp) => hp[0]), [60, 60, 60]);
});

test('follow-up hits wait for the turn their skill text names', async () => {
    const slap = await castOnDummies('Clefairy', 'Double Slap', { turns: 3 });
    assert.deepEqual(slap.after.map((hp) => hp[0]), [85, 70, 70], "15 now, 15 as Clefairy's next turn begins");

    for (const [character, skill, expected] of [
        ['Rage Infected', 'Eye Gouge', [75, 75, 70, 70]],
        ['Rick Grimes', 'Throat Slit', [80, 80, 75, 75]],
        ['Xenomorph Drone', 'Cystic Acid Spit', [80, 80, 65, 65]],
    ]) {
        const result = await castOnDummies(character, skill, { turns: 4 });
        assert.deepEqual(result.after.map((hp) => hp[0]), expected, `${character} / ${skill}`);
    }
});

test('damage over time deals exactly the hits its text promises', async () => {
    const bubble = await castOnDummies('Squirtle', 'Bubble', { turns: 12 });
    assert.equal(bubble.after.at(-1)[0], 50, 'Bubble: 10 damage for 5 turns');

    const bubblebeam = await castOnDummies('Squirtle', 'wartortle-bubblebeam', { turns: 12, unlockSkill: true });
    assert.deepEqual(bubblebeam.after.at(-1), [50, 50, 50], 'Bubblebeam: 10 damage to all enemies for 5 turns');

    const draco = await castOnDummies('Dragonite', 'Draco Meteor', { turns: 6 });
    assert.deepEqual(draco.after.map((hp) => hp[0]), [85, 85, 70, 70, 70, 70]);

    const flames = await castOnDummies('Doctor Strange', 'Flames of the Faltine', { turns: 6 });
    assert.deepEqual(flames.after.map((hp) => hp[0]), [85, 85, 70, 70, 70, 70]);

    const ride = await castOnDummies('Ghost Rider', 'Infernal Ride', { turns: 6 });
    assert.deepEqual(ride.after.map((hp) => hp[0]), [95, 95, 90, 90, 90, 90], 'the chased enemy takes 5 each turn for 2 turns');
    assert.deepEqual(ride.after.at(-1).slice(1), [95, 95], 'the other enemies take 5 once');

    const shotgun = await castOnDummies('Lieutenant Seraphina Vale', 'Pump Shotgun', { turns: 10 });
    assert.equal(shotgun.after.at(-1)[0], 68, '20 damage and 4 bleed ticks of 3');
});

test('"other enemies" damage hits the other enemies, not the target again', async () => {
    const gleam = await castOnDummies('Mr. Mime', 'Dazzling Gleam', { turns: 1 });
    assert.deepEqual(gleam.after[0], [70, 90, 90]);

    const hydroPump = await castOnDummies('Magikarp', 'gyarados-hydro-pump', { turns: 1, unlockSkill: true });
    assert.deepEqual(hydroPump.after[0], [55, 85, 85]);

    const fireBlast = await castOnDummies('Flareon', 'Fire Blast', { turns: 4 });
    assert.deepEqual(fireBlast.after[0], [70, 95, 95]);
    assert.deepEqual(fireBlast.after[3], [60, 90, 90], 'then 10 a turn on the target and 5 on the others');
});

test('skill text matches the damage the skill deals', async () => {
    const headSmash = await castOnDummies('Invincible', 'Head Smash', { turns: 1 });
    assert.equal(headSmash.after[0][0], 80);
    assert.match(chars[indexOfCharacter('Invincible')].skills.find((s) => s.name === 'Head Smash').skilldescription, /^Deals 20 piercing damage/);

    const manipulation = await castOnDummies('Doctor Octopus', 'Tentacle Manipulation', { turns: 1 });
    assert.deepEqual(manipulation.after[0], [76, 76, 76]);
    assert.match(chars[indexOfCharacter('Doctor Octopus')].skills.find((s) => s.name === 'Tentacle Manipulation').skilldescription, /^Deals 24 damage to all enemies/);
});

test('the audit news posts are published at startup for both arenas and point at real skills', () => {
    const serverSource = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
    for (const [file, fn, arena] of [
        ['sync_comic_battle_audit_news', 'syncComicBattleAuditNews', 'comic'],
        ['sync_pokemon_battle_audit_news', 'syncPokemonBattleAuditNews', 'pokemon'],
    ]) {
        assert.match(serverSource, new RegExp(`require\\('./${file}'\\)`));
        assert.match(serverSource, new RegExp(`await ${fn}\\(db\\)`));
        const { newsPost } = require(path.join(ROOT, file));
        assert.equal(newsPost.arena, arena);
        assert.ok(newsPost.blocks.length > 3);
        assert.ok(newsPost.changes.length > 3);
        newsPost.changes.forEach((change) => {
            const character = chars.find((c) => c.id === change.characterId);
            assert.ok(character, change.characterId);
            assert.equal(arenaOf(character), arena, change.characterId);
            const skills = character.skills.flatMap((s) => [s, s.evolvesTo].filter(Boolean));
            assert.ok(skills.some((s) => s.id === change.skillId), `${change.characterId} / ${change.skillId}`);
            assert.equal(change.changeType, 'fix');
        });
    }
});
