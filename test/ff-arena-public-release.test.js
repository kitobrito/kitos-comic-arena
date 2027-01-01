'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dir = '../prototypes/final-fantasy-arena/';
const { launchState } = require(dir + 'launch.cjs');
const Release = require(dir + 'public-release.cjs');
const Missions = require(dir + 'account-missions.cjs');
const Unlocks = require(dir + 'character-unlocks.cjs');
const { roster } = require(dir + 'roster.js');
const date = new Date('2027-01-01T20:00:00Z');

function stores(author = { username: Release.AUTHOR, role: 'admin' }) {
    const writes = [];
    let launch;
    const session = { withTransaction: async operation => operation() };
    const record = collection => async (...args) => { writes.push({ collection, args }); };
    return {
        writes, session, now: () => date,
        users: { findOne: async () => author, updateMany: record('users') },
        appState: {
            findOne: async () => launch,
            async updateOne(...args) { await record('launch')(...args); launch = { ...args[1].$set, revision: 1 }; },
        },
        madeCharacters: { findOne: async () => null, updateOne: record('sora') },
        news: { updateOne: record('news') },
    };
}

test('the launch archives and resets only Fantasy progress, adds Sora, and publishes once as the requested admin', async () => {
    const options = stores();
    assert.equal(await Release.launchPublicRelease(options), true);
    assert.deepEqual(options.writes.map(write => write.collection), ['users', 'sora', 'news', 'launch']);
    const [, pipeline, writeOptions] = options.writes[0].args;
    assert.equal(writeOptions.session, options.session);
    assert.equal(pipeline[0].$set.fantasyArenaPlaytestBackup.ranked, '$finalFantasyArena.ranked');
    assert.ok(pipeline[1].$unset.every(path => /^finalFantasyArena\./.test(path)));
    assert.ok(!pipeline[1].$unset.includes('finalFantasyArena.avatar'));
    assert.equal(pipeline[2].$set['finalFantasyArena.characterUnlocks'].points, 100);
    assert.equal(options.writes[1].args[1].$set.fighter.name, 'Sora (Kingdom of Hearts)');
    assert.equal(options.writes[1].args[1].$set.status, 'live');
    const post = options.writes[2].args[1].$setOnInsert;
    assert.equal(post.author, Release.AUTHOR);
    assert.equal(post.sections[0].character, 'sora');
    assert.match(post.paragraphs.join(' '), /Only Ranked and Quick.*100 Character Unlock Points/);
    assert.equal(await Release.launchPublicRelease(options), false);
    assert.equal(options.writes.length, 4);
    await launchState.refresh(options.appState);
    assert.equal(launchState.status().live, true);
    const { publicWallet } = Unlocks({ getUsers: () => null });
    assert.equal(publicWallet({ username: 'new-account' }, 1, +date).points, 100);
    assert.equal(publicWallet({ finalFantasyArena: { characterUnlocks: { points: 0 } } }, 1, +date).points, 0);
});

test('the release makes no changes if the named account cannot author the announcement', async () => {
    const options = stores({ username: Release.AUTHOR, role: 'player' });
    await assert.rejects(Release.launchPublicRelease(options), /administrator account/);
    assert.deepEqual(options.writes, []);
});

test('account missions count qualifying Quick and Ranked wins once, and gate entry until unlocked', async () => {
    const account = { finalFantasyArena: {} };
    const users = { findOne: async () => account, async updateOne(filter, update) {
        assert.deepEqual(filter['finalFantasyArena.missions.revision'], account.finalFantasyArena.missions?.revision ?? { $exists: false });
        account.finalFantasyArena.missions = update.$set['finalFantasyArena.missions'];
        return { matchedCount: 1 };
    } };
    const ninja = roster.find(fighter => fighter.id === 'ninja');
    const plan = { roster, teams: [['thief', 'warrior', 'white-mage']], game: { winner: 0 } };
    assert.equal(Missions.canUse(account, ninja, 1), false);
    await Missions.record(users, 'new', { ...plan, mode: 'practice', id: 'practice' }, 0, () => 1);
    assert.equal(Missions.progressOf(account).revision, 0);
    for (let i = 0; i < 5; i++) {
        const match = { ...plan, mode: i % 2 ? 'ranked' : 'quick', id: 'match-' + i };
        await Missions.record(users, 'new', match, 0, () => 1);
        await Missions.record(users, 'new', match, 0, () => 1);
    }
    assert.equal(Missions.progressOf(account).revision, 5);
    assert.equal(Missions.canUse(account, ninja, 1), true);
});

test('a live Garland record from before his mission is locked in matchmaking and shown with the correct mission', async () => {
    const garland = require(dir + 'garland.cjs');
    const fighter = { ...garland, hpMax: 107, missionOptional: true };
    fighter.passive = { ...garland.passive, chaos: { max: 6, heal: 2, reduction: 5 },
        description: 'At the end of every turn, Garland gains 1 Chaos stack, up to 6, and heals 2 HP per stack. Each stack also grants 5 damage reduction. His third skill becomes Earthquake at 0–1 stacks, Cyclone at 2–3, Blaze at 4–5 and Soul of Chaos at 6.' };
    delete fighter.mission;
    delete fighter.unlock;
    const legacy = { _id: 'approval-garland', kind: 'new', status: 'live', fighter, launchedAt: date.toISOString() };
    const store = { find: () => ({ toArray: async () => [legacy] }) };
    const account = { username: 'new', role: 'player' };
    const resolveUser = async () => account;
    const editor = require(dir + 'editor.cjs')({ resolveUser, retryMs: 0 });
    const maker = require(dir + 'maker.cjs')({ resolveUser, editor, retryMs: 0, getCollection: () => store });
    await maker.refresh();
    try {
        const live = roster.find(entry => entry.id === 'garland');
        assert.deepEqual(live.mission, garland.mission);
        assert.equal(live.hpMax, 107);
        assert.deepEqual(live.passive, garland.passive);
        assert.equal(legacy.fighter.passive.chaos.reduction, 5);
        assert.equal(legacy.fighter.mission, undefined);
        assert.match(maker.news()[0].paragraphs[0], /The Former Knight of Cornelia.*Tiamat/);
        const matchmaking = require(dir + 'matchmaking.cjs')({ resolveUser, getUsers: () => ({ findOne: async () => account }) });
        const request = { method: 'POST', url: '/queue', body: { mode: 'quick', team: ['garland', 'warrior', 'thief'] } };
        const response = { setHeader() {}, end(body) { this.body = JSON.parse(body); } };
        await matchmaking(request, response);
        assert.equal(response.statusCode, 403);
        assert.match(response.body.error, /Unlock Garland/);
        account.finalFantasyArena = { missions: { done: ['garland'] } };
        assert.equal(Missions.canUse(account, live, 16), true);
    } finally {
        editor.setLaunched([], []);
    }
});
