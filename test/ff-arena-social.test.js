'use strict';

// Fantasy Arena: player profiles, buddy lists and guilds (kito, Dec 31).
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { collection } = require('./helpers/fake-mongo');
const Guilds = require('../clan-guilds.cjs');
const createSocial = require('../prototypes/final-fantasy-arena/social.cjs');
const createMatchmaking = require('../prototypes/final-fantasy-arena/matchmaking.cjs');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const tester = (username, extra = {}) => ({ username, usernameLower: username.toLowerCase(), finalFantasyArenaTester: true, ...extra });
const ranked = (experience, wins = 0, losses = 0) => ({ ranked: { experience, experienceVersion: 2, wins, losses, streak: 0, bestStreak: 0 } });
const clan = (name, abbreviation, rankKey, extra = {}) => ({ clan: { name, abbreviation, rankKey, customRankName: '', bio: '', experiencePoints: 0,
    customRankNames: {}, roleExp: {}, createdBy: 'ace', ...extra } });

function setup(accounts, battles = []) {
    const users = collection(accounts);
    const results = collection(battles);
    const buddies = collection([], { unique: ['pair'] });
    const collections = { ff_battle_results: results, buddy_links: buddies };
    const resolveUser = async req => users.findOne({ username: req.user });
    const matchmaking = createMatchmaking({ resolveUser, getUsers: () => users });
    const social = createSocial({ resolveUser, getUsers: () => users, getCollection: name => collections[name], matchmaking });
    const call = async (user, method, url, body) => {
        const req = Object.assign(new EventEmitter(), { user, method, url, headers: { 'content-type': 'application/json' }, body });
        const res = { statusCode: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(text) { this.body = JSON.parse(text); } };
        await social(req, res);
        return res;
    };
    return { users, results, buddies, social, call, get: (user, url) => call(user, 'GET', url), post: (user, url, body = {}) => call(user, 'POST', url, body) };
}
const battle = (name, team, won, mode = 'ranked', at = '2026-12-30T10:00:00Z') =>
    ({ mode, winner: won ? 0 : 1, endedAt: new Date(at), sides: [{ name, bot: false, team }, { name: 'Bot', bot: true, team: ['thief', 'ninja', 'master'] }] });

test('role EXP: each role earns its guild experience or not, Trial still earns nothing unless the guild says so', () => {
    const roleExp = { member: false, 'captain:raid lead': false, 'trial:recruit': true };
    assert.equal(Guilds.roleEarns(roleExp, 'member', ''), false);
    assert.equal(Guilds.roleEarns(roleExp, 'captain', 'Raid Lead'), false);
    assert.equal(Guilds.roleEarns(roleExp, 'captain', ''), true);
    assert.equal(Guilds.roleEarns(roleExp, 'trial', 'Recruit'), true);
    assert.equal(Guilds.roleEarns({}, 'trial', ''), false, 'old rule: Trial members earn nothing');
    assert.equal(Guilds.roleEarns({}, 'member', 'Anything'), true);
    assert.deepEqual(Guilds.normalizeRoleExp({ member: false, 'captain:gone': true, junk: 1 }, { captain: [] }), { member: false });
    assert.equal(Guilds.clanShareOf(301), 150);
    assert.equal(Guilds.mayManage('captain', 'captain'), false, 'nobody manages their own level');
    assert.equal(Guilds.mayManage('leader', 'member'), true);
    assert.equal(Guilds.mayGiveTier('clanLeader', 'clanLeader'), true, 'the leader can hand on the leadership');
    assert.equal(Guilds.mayGiveTier('leader', 'leader'), false);
    assert.equal(Guilds.mayManage('lieutenant', 'trial'), false, 'lieutenants can\'t give roles');
});

test('server.js keeps the new clan fields and uses the role EXP rule', () => {
    const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.match(server, /fantasyExperiencePoints: Math\.max\(0, Number\(source\.clan\.fantasyExperiencePoints\)/);
    assert.match(server, /roleExp: ClanGuilds\.normalizeRoleExp\(source\.clan\.roleExp, customRankNames\)/);
    assert.match(server, /ClanGuilds\.memberEarns\(/);
    assert.match(server, /app\.use\('\/fantasy-arena\/social', finalFantasySocial\)/);
    assert.ok(server.indexOf("app.use('/fantasy-arena/social'") < server.indexOf("app.use('/fantasy-arena', require('./prototypes/final-fantasy-arena/access.cjs')"),
        'mounted before the arena\'s file handler');
});

test('profiles: any arena player can open another\'s; players who can\'t open the arena have none', async () => {
    const { get } = setup([tester('ace', { finalFantasyArena: ranked(900, 3, 1) }), tester('bea'), { username: 'outsider', profile: {} }]);
    const res = await get('bea', '/player?name=ACE');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.player.name, 'ace');
    assert.equal(res.body.player.level, 3);
    assert.deepEqual([res.body.player.wins, res.body.player.losses], [3, 1]);
    assert.equal(res.body.self, false);
    assert.equal(res.body.buddy, 'none');
    assert.equal((await get('bea', '/player?name=outsider')).statusCode, 404, 'Fantasy Arena is private');
    assert.equal((await get('outsider', '/player?name=ace')).statusCode, 403);
    assert.equal((await get(null, '/player?name=ace')).statusCode, 401);
});

test('profiles: most used characters, and teams hidden until the player shows them', async () => {
    const a = ['warrior', 'black-mage', 'white-mage'];
    const b = ['thief', 'red-mage', 'warrior'];
    const { get, post } = setup([tester('ace'), tester('bea')], [
        battle('ace', a, true, 'ranked', '2026-12-30T10:00:00Z'), battle('ace', a, false, 'quick', '2026-12-30T11:00:00Z'),
        battle('ace', b, true, 'practice', '2026-12-30T12:00:00Z'), battle('bea', b, true),
    ]);
    let res = await get('bea', '/player?name=ace');
    assert.equal(res.body.characters[0].id, 'warrior');
    assert.deepEqual(res.body.characters[0], { id: 'warrior', battles: 3, wins: 2 });
    assert.equal(res.body.teams.top, null, 'top teams hidden by default');
    assert.equal(res.body.teams.current, null, 'current team hidden by default');
    assert.deepEqual(res.body.teams.hidden, { top: true, current: true });
    const own = await get('ace', '/player');
    assert.equal(own.body.self, true);
    assert.deepEqual(own.body.privacy, { showTopTeams: false, showCurrentTeam: false });
    assert.deepEqual(own.body.teams.current.team, b, 'you always see your own: the team from your latest battle');
    assert.deepEqual(own.body.teams.top[0], { team: a, battles: 2, wins: 1 });

    assert.equal((await post('ace', '/privacy', { showCurrentTeam: 'yes' })).statusCode, 400);
    assert.equal((await post('ace', '/privacy', { showCurrentTeam: true })).body.privacy.showCurrentTeam, true);
    res = await get('bea', '/player?name=ace');
    assert.deepEqual(res.body.teams.current.team, b);
    assert.equal(res.body.teams.top, null, 'only what the player chose to show');
    await post('ace', '/privacy', { showTopTeams: true, showCurrentTeam: false });
    res = await get('bea', '/player?name=ace');
    assert.equal(res.body.teams.current, null);
    assert.equal(res.body.teams.top.length, 2);
    assert.equal(res.body.privacy, undefined, 'another player\'s settings are not sent');
});

test('privacy saves only ever change your own account, and only by JSON', async () => {
    const { users, call } = setup([tester('ace'), tester('bea')]);
    await call('bea', 'POST', '/privacy?name=ace', { showTopTeams: true, name: 'ace', username: 'ace' });
    assert.equal((await users.findOne({ username: 'ace' })).finalFantasyArena, undefined);
    assert.equal((await users.findOne({ username: 'bea' })).finalFantasyArena.profilePrivacy.showTopTeams, true);
    const social = setup([tester('ace')]);
    const req = Object.assign(new EventEmitter(), { user: 'ace', method: 'POST', url: '/privacy', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: {} });
    const res = { setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await social.social(req, res);
    assert.equal(res.statusCode, 415);
});

test('accolades: the highest level, best ladder position and highest rank stay after the player drops', async () => {
    const { get, users } = setup([tester('ace', { finalFantasyArena: ranked(46_000, 90, 20) }), tester('bea', { finalFantasyArena: ranked(9_000, 10, 4) })]);
    let res = await get('bea', '/player?name=ace');
    assert.equal(res.body.player.peak.level, 47);
    assert.equal(res.body.player.peak.position, 1);
    assert.equal(res.body.player.peak.rank, 'Crystal Sovereign');
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual((await users.findOne({ username: 'ace' })).finalFantasyArena.peak, { level: 47, position: 1, top: true });
    await users.updateOne({ username: 'ace' }, { $set: { 'finalFantasyArena.ranked.experience': 200 } });
    const fresh = setup(users.rows.map(row => ({ ...row })));
    res = await fresh.get('bea', '/player?name=ace');
    assert.equal(res.body.player.level, 2);
    assert.equal(res.body.player.peak.level, 47);
    assert.equal(res.body.player.peak.rank, 'Crystal Sovereign');
    assert.equal(res.body.player.peak.position, 1);
});

test('buddies: ask, accept, see each other online, remove', async () => {
    const { get, post, buddies } = setup([tester('ace'), tester('Bea'), { username: 'outsider' }]);
    assert.equal((await post('ace', '/buddies/request', { name: 'outsider' })).statusCode, 404, 'only arena players');
    assert.equal((await post('ace', '/buddies/request', { name: 'ace' })).statusCode, 400);
    assert.equal((await post('ace', '/buddies/request', { name: 'bea' })).body.status, 'sent');
    assert.equal((await post('ace', '/buddies/request', { name: 'bea' })).body.status, 'sent', 'asking twice changes nothing');
    assert.equal(buddies.rows.length, 1);
    assert.equal((await get('Bea', '/player?name=ace')).body.buddy, 'received');
    assert.equal((await get('ace', '/player?name=Bea')).body.buddy, 'sent');
    assert.deepEqual((await get('Bea', '/buddies')).body.received.map(row => row.name), ['ace']);
    assert.equal((await post('ace', '/buddies/accept', { name: 'Bea' })).statusCode, 404, 'you can\'t accept your own request');
    assert.equal((await post('Bea', '/buddies/accept', { name: 'ace' })).body.status, 'buddies');
    const list = await get('ace', '/buddies');
    assert.deepEqual(list.body.buddies.map(row => [row.name, row.online]), [['Bea', false]]);
    assert.equal((await get('Bea', '/player?name=ace')).body.buddy, 'buddies');
    await post('Bea', '/buddies/remove', { name: 'ace' });
    assert.equal(buddies.rows.length, 0);
    // Two players asking each other become buddies.
    await post('ace', '/buddies/request', { name: 'Bea' });
    assert.equal((await post('Bea', '/buddies/request', { name: 'ace' })).body.status, 'buddies');
});

test('guilds: create, one at a time, join any guild, leaders can\'t leave a guild with no leader', async () => {
    const { get, post, users } = setup([tester('ace'), tester('bea'), tester('cid'), { username: 'comicfan', profile: clan('Old Clan', 'OLD', 'clanLeader') }]);
    assert.equal((await post('ace', '/guild/create', { name: 'x', abbreviation: 'X' })).statusCode, 400);
    assert.equal((await post('ace', '/guild/create', { name: 'old clan', abbreviation: 'NEW' })).statusCode, 409, 'names are unique site-wide');
    assert.equal((await post('ace', '/guild/create', { name: 'Light Warriors', abbreviation: 'LW', about: 'Crystals!' })).statusCode, 201);
    assert.equal((await post('ace', '/guild/create', { name: 'Second Guild', abbreviation: 'SG' })).statusCode, 409, 'one guild at a time');
    assert.equal((await post('ace', '/guild/join', { name: 'Old Clan' })).statusCode, 409, 'one guild at a time');
    assert.equal((await post('bea', '/guild/join', { name: 'light warriors' })).statusCode, 200);
    assert.equal((await post('bea', '/guild/join', { name: 'Old Clan' })).statusCode, 409);
    assert.equal((await post('cid', '/guild/join', { name: 'Old Clan' })).statusCode, 200, 'the Comic and Pokémon clans are guilds too');
    const bea = await users.findOne({ username: 'bea' });
    assert.deepEqual([bea.profile.clan.name, bea.profile.clan.abbreviation, bea.profile.clan.rankKey], ['Light Warriors', 'LW', 'member']);
    const page = await get('cid', '/guild?name=Light%20Warriors');
    assert.equal(page.body.guild.members, 2);
    assert.deepEqual(page.body.members.map(row => [row.name, row.role]), [['ace', 'Guild Leader'], ['bea', 'Member']]);
    assert.equal(page.body.you.member, false);
    assert.equal(page.body.you.inOtherGuild, true);
    const ladder = await get('cid', '/guilds');
    assert.deepEqual(ladder.body.guilds.map(row => row.name).sort(), ['Light Warriors', 'Old Clan']);
    assert.equal(ladder.body.mine.name, 'Old Clan');
    assert.equal((await post('ace', '/guild/leave')).statusCode, 409, 'hand on the leadership first');
    assert.equal((await post('bea', '/guild/leave')).statusCode, 200);
    assert.equal((await users.findOne({ username: 'bea' })).profile.clan, null);
    assert.equal((await post('ace', '/guild/leave')).statusCode, 200, 'the last member can leave');
    assert.equal((await get('cid', '/guild?name=Light%20Warriors')).statusCode, 404);
});

test('guild roles: as many as the guild likes, each earning EXP or not, managed only from above', async () => {
    const { get, post, users } = setup([tester('ace'), tester('bea'), tester('cid'), tester('dan')]);
    await post('ace', '/guild/create', { name: 'Light Warriors', abbreviation: 'LW' });
    for (const name of ['bea', 'cid', 'dan']) await post(name, '/guild/join', { name: 'Light Warriors' });
    // Only members with a high enough role.
    assert.equal((await post('bea', '/guild/role', { tier: 'member', name: 'Raider', earnsExp: true })).statusCode, 403);
    assert.equal((await post('ace', '/guild/role', { tier: 'member', name: 'Raider' })).statusCode, 400, 'EXP setting required');
    assert.equal((await post('ace', '/guild/role', { tier: 'member', name: 'Raider', earnsExp: true })).statusCode, 200);
    assert.equal((await post('ace', '/guild/role', { tier: 'member', name: 'raider', earnsExp: false })).statusCode, 409);
    assert.equal((await post('ace', '/guild/role', { tier: 'member', name: 'Guild Leader', earnsExp: false })).statusCode, 409);
    assert.equal((await post('ace', '/guild/role', { tier: 'member', name: 'Benchwarmer', earnsExp: false })).statusCode, 200);
    assert.equal((await post('ace', '/guild/role', { tier: 'captain', name: 'Officer', earnsExp: true })).statusCode, 200);
    // Every member's copy of the guild has the roles.
    for (const name of ['ace', 'bea', 'cid', 'dan']) {
        const member = await users.findOne({ username: name });
        assert.deepEqual(member.profile.clan.customRankNames.member, ['Raider', 'Benchwarmer'], name);
        assert.equal(member.profile.clan.roleExp['member:benchwarmer'], false, name);
    }
    assert.equal((await post('ace', '/guild/member', { username: 'bea', tier: 'captain', role: 'Officer' })).statusCode, 200);
    assert.equal((await post('ace', '/guild/member', { username: 'cid', tier: 'member', role: 'Benchwarmer' })).statusCode, 200);
    assert.equal((await post('ace', '/guild/member', { username: 'dan', tier: 'member', role: 'Nope' })).statusCode, 404);
    // A Captain can give roles below Captain, to members below Captain, and nothing else.
    assert.equal((await post('bea', '/guild/member', { username: 'dan', tier: 'member', role: 'Raider' })).statusCode, 200);
    assert.equal((await post('bea', '/guild/member', { username: 'dan', tier: 'captain', role: '' })).statusCode, 403);
    assert.equal((await post('bea', '/guild/member', { username: 'ace', tier: 'trial', role: '' })).statusCode, 403);
    assert.equal((await post('bea', '/guild/member', { username: 'bea', tier: 'leader', role: '' })).statusCode, 400);
    assert.equal((await post('bea', '/guild/role', { tier: 'captain', name: 'Officer', previousName: 'Officer', earnsExp: false })).statusCode, 403);
    assert.equal((await post('dan', '/guild/remove', { username: 'cid' })).statusCode, 403);
    const page = await get('dan', '/guild?name=Light%20Warriors');
    const role = name => page.body.members.find(row => row.name === name);
    assert.deepEqual([role('bea').role, role('bea').earnsExp], ['Officer', true]);
    assert.deepEqual([role('cid').role, role('cid').earnsExp], ['Benchwarmer', false]);
    assert.deepEqual([role('dan').role, role('dan').earnsExp], ['Raider', true]);
    assert.equal(page.body.roles.find(row => row.label === 'Benchwarmer').members, 1);
    // Renaming keeps the members in it; deleting puts them back in the level's own role.
    assert.equal((await post('ace', '/guild/role', { tier: 'member', name: 'Bench', previousName: 'Benchwarmer', earnsExp: false })).statusCode, 200);
    assert.equal((await users.findOne({ username: 'cid' })).profile.clan.customRankName, 'Bench');
    assert.equal(Guilds.memberEarns((await users.findOne({ username: 'cid' })).profile.clan), false);
    assert.equal((await post('ace', '/guild/role/delete', { tier: 'member', name: 'Bench' })).statusCode, 200);
    assert.equal((await users.findOne({ username: 'cid' })).profile.clan.customRankName, '');
    assert.equal(Guilds.memberEarns((await users.findOne({ username: 'cid' })).profile.clan), true);
    // The level's own role can be set too.
    await post('ace', '/guild/role', { tier: 'member', name: '', earnsExp: false });
    assert.equal(Guilds.memberEarns((await users.findOne({ username: 'cid' })).profile.clan), false);
    // Removing and handing on the leadership.
    assert.equal((await post('bea', '/guild/remove', { username: 'cid' })).statusCode, 200);
    assert.equal((await users.findOne({ username: 'cid' })).profile.clan, null);
    assert.equal((await post('ace', '/guild/member', { username: 'bea', tier: 'clanLeader', role: '' })).statusCode, 200);
    assert.equal((await users.findOne({ username: 'ace' })).profile.clan.rankKey, 'leader');
    assert.equal((await users.findOne({ username: 'bea' })).profile.clan.rankKey, 'clanLeader');
});

test('guild EXP: half of a Ranked gain, only from roles that earn it, kept apart from the public clan ladders', async () => {
    const { social, users, get, post } = setup([tester('ace'), tester('bea'), { username: 'comicfan' }]);
    await post('ace', '/guild/create', { name: 'Light Warriors', abbreviation: 'LW' });
    await post('bea', '/guild/join', { name: 'Light Warriors' });
    await users.updateOne({ username: 'comicfan' }, { $set: { profile: { clan: { ...(await users.findOne({ username: 'bea' })).profile.clan, experiencePoints: 500 } } } });
    await users.updateMany({}, { $set: { 'profile.clan.experiencePoints': 500 } });
    assert.equal(await social.addGuildExperience('ace', 301), 150);
    await post('ace', '/guild/role', { tier: 'member', name: '', earnsExp: false });
    assert.equal(await social.addGuildExperience('bea', 400), 0, 'Member doesn\'t earn EXP now');
    for (const name of ['ace', 'bea', 'comicfan']) {
        const member = await users.findOne({ username: name });
        assert.equal(member.profile.clan.fantasyExperiencePoints, 150, name);
        assert.equal(member.profile.clan.experiencePoints, 500, name);
    }
    const ladder = await get('ace', '/guilds');
    assert.equal(ladder.body.guilds[0].experience, 650, 'the guild ladder counts both');
    assert.equal(ladder.body.mine.position, 1);
});

test('a Ranked win gives the winner\'s guild its share', async () => {
    let given = null;
    const users = collection([tester('ace', { finalFantasyArena: ranked(0) }), tester('bea', { finalFantasyArena: ranked(0) })]);
    const mm = createMatchmaking({ resolveUser: async req => users.findOne({ username: req.user }), getUsers: () => users,
        onRankedExperience: async (name, gain) => { given = [name, gain]; return Math.floor(gain / 2); } });
    const call = async (user, method, url, body) => {
        const req = Object.assign(new EventEmitter(), { user, method, url, body });
        const res = { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } };
        await mm(req, res);
        return res;
    };
    await call('ace', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'thief', 'monk'] });
    const state = (await call('bea', 'POST', '/queue', { mode: 'ranked', team: ['warrior', 'thief', 'monk'] })).body;
    await call('bea', 'POST', '/surrender', { match: state.match.id });
    const after = (await call('ace', 'GET', '/state')).body;
    assert.equal(given[0], 'ace');
    assert.ok(given[1] > 0);
    assert.equal(after.match.result.change.guildExperience, Math.floor(given[1] / 2));
});

test('the pages: names link to profiles, the guild page, buddies on the home page', () => {
    const home = fs.readFileSync(path.join(dir, 'home.js'), 'utf8');
    assert.match(home, /\/fantasy\/profile\?player=/);
    const homeHtml = fs.readFileSync(path.join(dir, 'home.html'), 'utf8');
    for (const id of ['ff-buddies', 'ff-top-guilds']) assert.match(homeHtml, new RegExp(`id="${id}"`), id);
    assert.match(homeHtml, /href="\/fantasy\/guilds"/);
    const profile = fs.readFileSync(path.join(dir, 'profile.html'), 'utf8');
    for (const id of ['profile-accolades', 'profile-characters', 'profile-teams', 'profile-buddies', 'profile-guild', 'profile-buddy-action']) {
        assert.match(profile, new RegExp(`id="${id}"`), id);
    }
    const guilds = fs.readFileSync(path.join(dir, 'guilds.html'), 'utf8');
    for (const id of ['guild-ladder', 'guild-create', 'guild-view', 'guild-members', 'guild-roles']) assert.match(guilds, new RegExp(`id="${id}"`), id);
    const news = require('../prototypes/final-fantasy-arena/news.js');
    const post = news.find(entry => entry.key === 'ff-arena-profiles-buddies-guilds');
    assert.ok(post, 'news post');
    assert.equal(new Set(news.map(entry => entry.id)).size, news.length, 'news ids are unique');
    for (const section of post.sections || []) if (section.image) assert.ok(fs.existsSync(path.join(dir, section.image.src)), section.image.src);
});
