'use strict';

// Arena Chat (arena-chat.cjs): lobby channels, private battle rooms, warnings, mutes, bans, appeals and the guards
// that keep a modified client from getting around them.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const WebSocket = require('ws');
const Rules = require('../arena-chat-rules.cjs');
const { createArenaChat, createMemoryStore, dmChannel, dmMembers } = require('../arena-chat.cjs');

function setup() {
    const users = {
        kito: { username: 'kito', role: 'admin', finalFantasyArenaTester: false },
        Admin2: { username: 'Admin2', role: 'admin' },
        Moddy: { username: 'Moddy', role: 'player' },
        Moddy2: { username: 'Moddy2', role: 'player' },
        alice: { username: 'alice', role: 'player' },
        bob: { username: 'bob', role: 'player' },
        carol: { username: 'carol', role: 'player' },
        tester: { username: 'tester', role: 'player', finalFantasyArenaTester: true },
    };
    const clock = { now: Date.UTC(2026, 11, 31, 2, 0, 0) };
    const matches = new Map(); // username -> { arena, matchId, members }
    const store = createMemoryStore();
    store.data.moderators.set('moddy', { key: 'moddy', username: 'Moddy' });
    store.data.moderators.set('moddy2', { key: 'moddy2', username: 'Moddy2' });
    const chat = createArenaChat({
        store,
        now: () => clock.now,
        cookieName: 'comic_session',
        getSessionUser: async token => users[token] || null,
        findUser: async name => Object.values(users).find(user => user.username.toLowerCase() === String(name).toLowerCase()) || null,
        canSeeArena: (user, arena) => arena !== 'fantasy' || user.role === 'admin' || user.finalFantasyArenaTester === true,
        resolveMatch: async (arena, user) => {
            const found = matches.get(user.username);
            return found && found.arena === arena ? { matchId: found.matchId, members: found.members } : null;
        },
        log: { warn() {} },
    });
    const server = http.createServer((req, res) => res.end('ok'));
    server.on('upgrade', (req, socket, head) => { if (!chat.handleUpgrade(req, socket, head)) socket.destroy(); });
    return { users, clock, matches, store, chat, server };
}

async function listen(server) {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
}

function client(port, token, { origin = `http://127.0.0.1:${port}`, arena = 'comic' } = {}) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/chat`, {
        headers: { ...(origin ? { Origin: origin } : {}), ...(token ? { Cookie: `comic_session=${token}` } : {}) },
    });
    const inbox = [];
    const waiters = [];
    ws.on('message', raw => {
        const message = JSON.parse(String(raw));
        inbox.push(message);
        for (const waiter of [...waiters]) {
            if (waiter.match(message)) {
                waiters.splice(waiters.indexOf(waiter), 1);
                waiter.resolve(message);
            }
        }
    });
    const api = {
        ws, inbox,
        opened: new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('unexpected-response', (req, res) => reject(new Error(String(res.statusCode)))); ws.once('error', reject); }),
        send: message => ws.send(JSON.stringify(message)),
        next(type, filter = () => true, ms = 2000) {
            const index = inbox.findIndex(message => message.type === type && filter(message));
            if (index >= 0) return Promise.resolve(inbox.splice(index, 1)[0]);
            return new Promise((resolve, reject) => {
                const waiter = { match: message => message.type === type && filter(message), resolve: message => { inbox.splice(inbox.indexOf(message), 1); resolve(message); } };
                waiters.push(waiter);
                setTimeout(() => { if (waiters.includes(waiter)) { waiters.splice(waiters.indexOf(waiter), 1); reject(new Error(`No ${type} message`)); } }, ms);
            });
        },
        async hello(arenaName = arena) {
            await api.opened;
            api.send({ type: 'hello', arena: arenaName });
            return api.next('welcome');
        },
        close: () => ws.close(),
    };
    return api;
}

const settle = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms));

test('rules: durations, roles and the third warning', () => {
    assert.deepEqual(Rules.DURATIONS.map(duration => duration.id), ['60s', '5m', '10m', '1d', '1w', '3w', '1mo', '90d', 'perm']);
    assert.equal(Rules.sanctionEnd(0, '60s'), 60_000);
    assert.equal(Rules.sanctionEnd(0, '90d'), 90 * 86_400_000);
    assert.equal(Rules.sanctionEnd(0, 'perm'), null);
    assert.equal(Rules.sanctionEnd(0, 'forever'), undefined);
    assert.equal(Rules.canModerate('mod', 'player'), true);
    assert.equal(Rules.canModerate('mod', 'mod'), false);
    assert.equal(Rules.canModerate('mod', 'admin'), false, "mods can't ban admins");
    assert.equal(Rules.canModerate('admin', 'mod'), true, 'admins can ban mods');
    assert.equal(Rules.canModerate('admin', 'admin'), false);
    assert.equal(Rules.canModerate('player', 'player'), false);
    assert.equal(Rules.canModerate('admin', 'player', true), false);
    assert.equal(Rules.canDecideAppeal('mod', 'player', 'admin'), false);
    assert.equal(Rules.canDecideAppeal('admin', 'player', 'mod'), true);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(Rules.punishmentRequired), [false, false, true, false, false, true]);
});

test('rules: message text is cleaned', () => {
    assert.equal(Rules.cleanText('  hi\n\nthere\u202e\u200b  '), 'hi there');
    assert.equal(Rules.cleanText('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>', 'kept as text; the page shows it as text');
    assert.equal(Array.from(Rules.cleanText('😀'.repeat(400))).length, Rules.MAX_MESSAGE_LENGTH);
    assert.equal(Rules.cleanText('e\u0301\u0301\u0301\u0301\u0301'), 'é\u0301\u0301', 'at most two marks on a letter');
    assert.equal(Rules.cleanText('👨‍👩‍👧 ⚔️'), '👨‍👩‍👧 ⚔️');
    assert.equal(Rules.cleanText(42), '');
});

test('rules: flood control', () => {
    const limiter = Rules.createRateLimiter();
    assert.equal(limiter.check('a', 'one', 0).ok, true);
    assert.equal(limiter.check('a', 'two', 100).ok, false, 'too soon');
    assert.equal(limiter.check('a', 'two', 700).ok, true);
    assert.equal(limiter.check('a', 'two', 1400).ok, true);
    assert.equal(limiter.check('a', 'two', 2100).ok, false, 'same line a third time');
    let time = 10_000;
    let sent = 0;
    for (let i = 0; i < 20; i++) { time += 650; if (limiter.check('b', 'm' + i, time).ok) sent++; }
    assert.ok(sent < 20 && sent >= 8, `burst limited (${sent})`);
});

test('connections need a session and this site as their origin', async () => {
    const { server, chat } = setup();
    const port = await listen(server);
    try {
        await assert.rejects(client(port, null).opened, /401/);
        await assert.rejects(client(port, 'nobody').opened, /401/);
        await assert.rejects(client(port, 'alice', { origin: 'https://evil.example' }).opened, /403/);
        await assert.rejects(client(port, 'alice', { origin: null }).opened, /403/);
        const alice = client(port, 'alice');
        const welcome = await alice.hello();
        assert.equal(welcome.me.username, 'alice');
        assert.equal(welcome.me.role, 'player');
        assert.deepEqual(welcome.channels.map(channel => channel.id), ['pokemon', 'comic', 'shinobi'], 'Fantasy Arena stays hidden from players');
        const tester = client(port, 'tester');
        assert.deepEqual((await tester.hello('fantasy')).channels.map(channel => channel.id), ['pokemon', 'fantasy', 'comic', 'shinobi']);
        alice.close(); tester.close();
    } finally { chat.stop(); server.close(); }
});

test('lobby messages reach everyone; names come from the session; text stays text', async () => {
    const { server, chat } = setup();
    const port = await listen(server);
    try {
        const alice = client(port, 'alice');
        const bob = client(port, 'bob', { arena: 'shinobi' });
        await alice.hello(); await bob.hello();
        bob.send({ type: 'history', channel: 'comic' });
        await bob.next('history');
        alice.send({ type: 'send', channel: 'comic', text: 'hello <b>all</b> 😀', nonce: 'n1', username: 'kito', role: 'admin' });
        const got = await bob.next('message');
        assert.equal(got.message.username, 'alice');
        assert.equal(got.message.role, 'player');
        assert.equal(got.message.text, 'hello <b>all</b> 😀');
        const mine = await alice.next('message');
        assert.equal(mine.nonce, 'n1');
        // Players can't read or write Fantasy Arena's private channel, even by asking for it.
        alice.send({ type: 'history', channel: 'fantasy' });
        assert.match((await alice.next('error')).error, /can’t open/);
        alice.send({ type: 'send', channel: 'fantasy', text: 'sneaky' });
        assert.match((await alice.next('error')).error, /can’t send/);
        alice.send({ type: 'send', channel: 'staff', text: 'x' });
        await alice.next('error');
        const presence = await bob.next('presence', message => message.members.length === 2);
        assert.deepEqual(presence.members.map(member => member.username), ['alice', 'bob']);
        alice.close(); bob.close();
    } finally { chat.stop(); server.close(); }
});

test('a battle gets a private room only its two players can read or write', async () => {
    const { server, chat, matches } = setup();
    const port = await listen(server);
    try {
        matches.set('alice', { arena: 'pokemon', matchId: 'm-1', members: ['alice', 'bob'] });
        matches.set('bob', { arena: 'pokemon', matchId: 'm-1', members: ['alice', 'bob'] });
        matches.set('carol', { arena: 'pokemon', matchId: 'm-2', members: ['carol'] }); // against a stand-in player
        const alice = client(port, 'alice'); const bob = client(port, 'bob'); const carol = client(port, 'carol');
        await alice.hello('pokemon'); await bob.hello('pokemon'); await carol.hello('pokemon');
        const room = await alice.next('match');
        assert.equal(room.channel, 'match:pokemon:m-1');
        assert.equal(room.opponent, 'bob');
        assert.ok(!carol.inbox.some(message => message.type === 'match' && message.channel), 'no room against a stand-in player');
        bob.send({ type: 'send', channel: room.channel, text: 'good luck' });
        assert.equal((await alice.next('message')).message.text, 'good luck');
        // The third player knows the room's name but still can't read or write it.
        carol.send({ type: 'history', channel: room.channel });
        assert.match((await carol.next('error')).error, /can’t open/);
        carol.send({ type: 'send', channel: room.channel, text: 'let me in' });
        assert.match((await carol.next('error')).error, /can’t send/);
        await settle();
        assert.ok(!carol.inbox.some(message => message.type === 'message'), 'carol never sees battle messages');
        // An admin isn't in the battle either.
        const kito = client(port, 'kito'); await kito.hello('pokemon');
        kito.send({ type: 'history', channel: room.channel });
        await kito.next('error');
        alice.close(); bob.close(); carol.close(); kito.close();
    } finally { chat.stop(); server.close(); }
});

test('mutes block sending, bans block everything but the appeal; both follow the account everywhere', async () => {
    const { server, chat, clock } = setup();
    const port = await listen(server);
    try {
        const moddy = client(port, 'Moddy'); await moddy.hello();
        const alice = client(port, 'alice'); await alice.hello('shinobi');
        const aliceElsewhere = client(port, 'alice'); await aliceElsewhere.hello('pokemon');
        moddy.send({ type: 'moderate', action: 'mute', username: 'ALICE', duration: '5m', reason: 'Spamming emojis' });
        assert.match((await moddy.next('done')).summary, /alice is muted for 5 minutes/);
        const muted = await alice.next('sanction');
        assert.equal(muted.mute.reason, 'Spamming emojis');
        assert.equal(muted.mute.endsAt, clock.now + 5 * 60_000);
        aliceElsewhere.send({ type: 'send', channel: 'pokemon', text: 'hi' });
        assert.match((await aliceElsewhere.next('error')).error, /muted/);
        assert.deepEqual(chat.checkSend('alice'), { ok: false, error: 'You are muted in chat.' }, 'the older battle chats are covered');
        // It runs out on its own.
        clock.now += 5 * 60_000 + 1;
        await chat.tick();
        assert.equal((await alice.next('sanction')).mute, null);
        assert.equal(chat.checkSend('alice').ok, true);
        alice.send({ type: 'send', channel: 'shinobi', text: 'back' });
        await alice.next('message');

        moddy.send({ type: 'moderate', action: 'ban', username: 'alice', duration: '1d', reason: 'Insults' });
        await moddy.next('done');
        const banned = await alice.next('welcome', message => message.ban);
        assert.equal(banned.ban.reason, 'Insults');
        assert.deepEqual(banned.channels, []);
        alice.send({ type: 'history', channel: 'comic' });
        await alice.next('error');
        alice.send({ type: 'send', channel: 'comic', text: 'let me talk' });
        assert.match((await alice.next('error')).error, /banned/);
        // Banned players drop out of the member list.
        const presence = await moddy.next('presence', message => !message.members.some(member => member.username === 'alice'));
        assert.ok(presence);
        alice.close(); aliceElsewhere.close(); moddy.close();
    } finally { chat.stop(); server.close(); }
});

test('the third warning needs a mute or ban; every duration works', async () => {
    const { server, chat, clock, store } = setup();
    const port = await listen(server);
    try {
        const moddy = client(port, 'Moddy'); await moddy.hello();
        const bob = client(port, 'bob'); await bob.hello();
        moddy.send({ type: 'moderate', action: 'warn', username: 'bob', reason: 'x' });
        assert.match((await moddy.next('error')).error, /reason/);
        for (const number of [1, 2]) {
            moddy.send({ type: 'moderate', action: 'warn', username: 'bob', reason: `Warning ${number} reason` });
            await moddy.next('done');
            assert.equal((await bob.next('warned')).number, number);
        }
        moddy.send({ type: 'moderate', action: 'warn', username: 'bob', reason: 'Third time' });
        const refused = await moddy.next('error');
        assert.equal(refused.needsPunishment, true);
        moddy.send({ type: 'moderate', action: 'warn', username: 'bob', reason: 'Third time', punishment: { type: 'mute', duration: 'forever' } });
        assert.equal((await moddy.next('error')).needsPunishment, true);
        moddy.send({ type: 'moderate', action: 'warn', username: 'bob', reason: 'Third time', punishment: { type: 'mute', duration: '10m' } });
        assert.match((await moddy.next('done')).summary, /warning 3 and muted 10 minutes/);
        assert.equal(store.data.warnings.length, 3);
        assert.equal(store.data.sanctions[0].warningId, store.data.warnings[2]._id);
        const card = await moddy.next('user', message => message.user.warnings?.length === 3);
        assert.equal(card.user.nextWarningNeedsPunishment, false);
        // Every duration from the list, for a ban.
        for (const duration of Rules.DURATIONS) {
            moddy.send({ type: 'moderate', action: 'ban', username: 'bob', duration: duration.id, reason: 'Duration check' });
            await moddy.next('done');
            const latest = store.data.sanctions.at(-1);
            assert.equal(latest.endsAt === null ? null : latest.endsAt.getTime() - latest.at.getTime(), duration.ms);
        }
        assert.equal(store.data.sanctions.filter(sanction => sanction.type === 'ban' && !sanction.liftedAt).length, 1, 'a new ban replaces the old');
        clock.now += 365 * 86_400_000;
        await chat.tick();
        assert.equal(chat.checkSend('bob').ok, false, 'a permanent ban never runs out');
        moddy.send({ type: 'moderate', action: 'warn', username: 'bob', reason: 'nope', duration: 'perm' });
        moddy.send({ type: 'moderate', action: 'mute', username: 'bob', reason: 'Bad length', duration: '2h' });
        assert.match((await moddy.next('error', message => /long/.test(message.error))).error, /Choose how long/);
        bob.close(); moddy.close();
    } finally { chat.stop(); server.close(); }
});

test('who may act on whom', async () => {
    const { server, chat } = setup();
    const port = await listen(server);
    try {
        const alice = client(port, 'alice'); await alice.hello();
        const moddy = client(port, 'Moddy'); await moddy.hello();
        const kito = client(port, 'kito'); await kito.hello();
        alice.send({ type: 'moderate', action: 'ban', username: 'bob', duration: 'perm', reason: 'I am a hacker' });
        assert.match((await alice.next('error')).error, /Only moderators/);
        alice.send({ type: 'modlog' });
        assert.match((await alice.next('error')).error, /Only moderators/);
        alice.send({ type: 'appeals' });
        await alice.next('error');
        moddy.send({ type: 'moderate', action: 'ban', username: 'kito', duration: '1d', reason: 'Mods cannot ban admins' });
        assert.match((await moddy.next('error')).error, /admin/);
        moddy.send({ type: 'moderate', action: 'ban', username: 'Moddy2', duration: '1d', reason: 'Mods cannot ban mods' });
        assert.match((await moddy.next('error')).error, /Only admins/);
        moddy.send({ type: 'moderate', action: 'mute', username: 'Moddy', duration: '1d', reason: 'Myself' });
        await moddy.next('error');
        moddy.send({ type: 'moderate', action: 'add-mod', username: 'alice' });
        assert.match((await moddy.next('error')).error, /Only admins/);
        kito.send({ type: 'moderate', action: 'ban', username: 'Admin2', duration: '1d', reason: 'Admins are equal' });
        assert.match((await kito.next('error')).error, /admin/);
        kito.send({ type: 'moderate', action: 'ban', username: 'Moddy2', duration: '60s', reason: 'Admins can ban mods' });
        assert.match((await kito.next('done')).summary, /Moddy2 is banned/);
        // Admins choose moderators; the new one is told straight away.
        kito.send({ type: 'moderate', action: 'add-mod', username: 'alice' });
        await kito.next('done');
        assert.equal((await alice.next('welcome', message => message.me.role === 'mod')).me.role, 'mod');
        kito.send({ type: 'moderate', action: 'remove-mod', username: 'alice' });
        await kito.next('done');
        assert.equal((await alice.next('welcome', message => message.me.role === 'player')).me.role, 'player');
        // A moderator can't lift an admin's ban.
        kito.send({ type: 'moderate', action: 'ban', username: 'bob', duration: '1w', reason: 'Admin ban' });
        await kito.next('done');
        moddy.send({ type: 'moderate', action: 'unban', username: 'bob' });
        assert.match((await moddy.next('error')).error, /can’t lift/);
        alice.close(); moddy.close(); kito.close();
    } finally { chat.stop(); server.close(); }
});

test('appeals: a banned player appeals once at a time; the right moderator answers', async () => {
    const { server, chat, store, clock } = setup();
    const port = await listen(server);
    try {
        const moddy = client(port, 'Moddy'); await moddy.hello();
        const kito = client(port, 'kito'); await kito.hello();
        const bob = client(port, 'bob'); await bob.hello();
        bob.send({ type: 'appeal', text: 'I am not even banned here' });
        assert.match((await bob.next('error')).error, /Only banned/);
        kito.send({ type: 'moderate', action: 'ban', username: 'bob', duration: '90d', reason: 'Harassment' });
        await kito.next('done');
        await bob.next('welcome', message => message.ban);
        bob.send({ type: 'appeal', text: 'short' });
        assert.match((await bob.next('error')).error, /more/);
        bob.send({ type: 'appeal', text: 'I am sorry, it will not happen again.' });
        const waiting = await bob.next('sanction', message => message.appeal?.latest?.status === 'open');
        assert.equal(waiting.appeal.left, 2);
        bob.send({ type: 'appeal', text: 'Another appeal straight away' });
        assert.match((await bob.next('error')).error, /already waiting/);
        moddy.send({ type: 'appeals' });
        const list = await moddy.next('appeals');
        assert.equal(list.appeals[0].canDecide, false, 'an admin gave the ban');
        moddy.send({ type: 'decide', id: list.appeals[0].id, decision: 'lift' });
        assert.match((await moddy.next('error')).error, /admin/);
        kito.send({ type: 'decide', id: list.appeals[0].id, decision: 'deny', note: 'Not yet' });
        await kito.next('done');
        const denied = await bob.next('sanction', message => message.appeal?.latest?.status === 'denied');
        assert.equal(denied.appeal.latest.note, 'Not yet');
        bob.send({ type: 'appeal', text: 'Please, one more chance today' });
        assert.match((await bob.next('error')).error, /hour/);
        clock.now += 61 * 60_000;
        bob.send({ type: 'appeal', text: 'Please, one more chance today' });
        await bob.next('sanction', message => message.appeal?.latest?.status === 'open');
        kito.send({ type: 'appeals' });
        const again = await kito.next('appeals', message => message.appeals.some(appeal => appeal.status === 'open'));
        kito.send({ type: 'decide', id: again.appeals.find(appeal => appeal.status === 'open').id, decision: 'lift', note: 'Welcome back' });
        await kito.next('done');
        const back = await bob.next('welcome', message => !message.ban);
        assert.ok(back.channels.length >= 3);
        assert.ok(store.data.log.some(entry => entry.action === 'appeal-lifted' && entry.by === 'kito'));
        moddy.send({ type: 'modlog' });
        const log = await moddy.next('modlog');
        assert.deepEqual(log.entries.slice(0, 2).map(entry => entry.action), ['appeal-lifted', 'appeal']);
        bob.close(); moddy.close(); kito.close();
    } finally { chat.stop(); server.close(); }
});

test('floods, huge frames and odd requests are turned away', async () => {
    const { server, chat } = setup();
    const port = await listen(server);
    try {
        const alice = client(port, 'alice'); await alice.hello();
        alice.send({ type: 'send', channel: 'comic', text: 'one' });
        alice.send({ type: 'send', channel: 'comic', text: 'two' });
        await alice.next('message');
        assert.match((await alice.next('error')).error, /Slow down/);
        await settle(700);
        alice.send({ type: 'send', channel: 'comic', text: 'x'.repeat(1300) });
        assert.match((await alice.next('error')).error, /too long/);
        alice.send({ type: 'send', channel: 'comic', text: { evil: true } });
        assert.match((await alice.next('error')).error, /Type a message/);
        alice.send({ type: 'hello', arena: '../admin' });
        await settle();
        // A frame over the size limit closes the socket.
        const closed = new Promise(resolve => alice.ws.once('close', code => resolve(code)));
        alice.ws.send('x'.repeat(10_000));
        assert.equal(await closed, 1009);
        // So does sending too many frames.
        const bob = client(port, 'bob'); await bob.hello();
        const bobClosed = new Promise(resolve => bob.ws.once('close', code => resolve(code)));
        for (let i = 0; i < 60; i++) bob.send({ type: 'ping' });
        assert.equal(await bobClosed, 4008);
        // At most eight windows per account.
        const sockets = [];
        for (let i = 0; i < 8; i++) { const socket = client(port, 'carol'); sockets.push(socket); await socket.opened; }
        await assert.rejects(client(port, 'carol').opened, /429/);
        sockets.forEach(socket => socket.close());
    } finally { chat.stop(); server.close(); }
});

test('a moderator can delete a player message, not an admin one', async () => {
    const { server, chat, store } = setup();
    const port = await listen(server);
    try {
        const moddy = client(port, 'Moddy'); await moddy.hello();
        const alice = client(port, 'alice'); await alice.hello();
        const kito = client(port, 'kito'); await kito.hello();
        alice.send({ type: 'send', channel: 'comic', text: 'rude words' });
        const message = (await moddy.next('message')).message;
        kito.send({ type: 'send', channel: 'comic', text: 'admin note' });
        const adminMessage = (await moddy.next('message', entry => entry.message.username === 'kito')).message;
        alice.send({ type: 'delete', id: message.id, channel: 'comic' });
        assert.match((await alice.next('error')).error, /Only moderators/);
        moddy.send({ type: 'delete', id: adminMessage.id, channel: 'comic' });
        assert.match((await moddy.next('error')).error, /can’t delete/);
        moddy.send({ type: 'delete', id: message.id, channel: 'comic' });
        assert.equal((await alice.next('deleted')).id, message.id);
        assert.ok(store.data.messages.find(entry => entry._id === message.id).deletedAt);
        alice.send({ type: 'history', channel: 'comic' });
        assert.deepEqual((await alice.next('history')).messages.map(entry => entry.text), ['admin note']);
        moddy.close(); alice.close(); kito.close();
    } finally { chat.stop(); server.close(); }
});

test('a signed-out session is closed on the next check', async () => {
    const { server, chat, users, clock } = setup();
    const port = await listen(server);
    try {
        const alice = client(port, 'alice'); await alice.hello();
        const closed = new Promise(resolve => alice.ws.once('close', code => resolve(code)));
        delete users.alice;
        clock.now += 61_000;
        await chat.tick();
        assert.equal(await closed, 4001);
    } finally { chat.stop(); server.close(); }
});

test('direct messages: any two players, nobody else can read them, and the conversation list counts unread', async () => {
    const { server, chat, clock } = setup();
    const port = await listen(server);
    try {
        assert.equal(dmChannel('Bob', 'alice'), 'dm:alice|bob');
        assert.deepEqual(dmMembers('dm:alice|bob'), ['alice', 'bob']);
        assert.equal(dmMembers('dm:bob|alice'), null, 'only the ordered form is a channel');
        assert.equal(dmMembers('dm:alice|alice'), null);
        const alice = client(port, 'alice'); await alice.hello('comic');
        const bob = client(port, 'bob'); await bob.hello('shinobi');
        const carol = client(port, 'carol'); await carol.hello('pokemon');
        assert.deepEqual((await alice.next('dms')).conversations, []);
        alice.send({ type: 'dm-open', username: 'BOB' });
        const opened = await alice.next('dm-opened');
        assert.deepEqual(opened, { type: 'dm-opened', channel: 'dm:alice|bob', with: 'bob', canSend: true, note: '' });
        alice.send({ type: 'send', channel: opened.channel, text: 'hi bob <script>', nonce: 'd1' });
        const got = await bob.next('message');
        assert.equal(got.message.text, 'hi bob <script>');
        assert.equal(got.message.username, 'alice');
        assert.deepEqual(got.dm, { with: 'alice' });
        assert.deepEqual((await alice.next('message')).dm, { with: 'bob' });
        // Carol knows the channel's name but can't read or write it.
        carol.send({ type: 'history', channel: opened.channel });
        assert.match((await carol.next('error')).error, /can’t open/);
        carol.send({ type: 'send', channel: opened.channel, text: 'me too' });
        assert.match((await carol.next('error')).error, /can’t send/);
        carol.send({ type: 'send', channel: 'dm:bob|carol|alice', text: 'x' });
        await carol.next('error');
        alice.send({ type: 'dm-open', username: 'alice' });
        assert.match((await alice.next('error')).error, /yourself/);
        alice.send({ type: 'dm-open', username: 'nobody-here' });
        assert.match((await alice.next('error')).error, /No player/);
        await settle();
        assert.ok(!carol.inbox.some(message => message.type === 'message'), 'carol never sees a direct message');
        // Coming back later: the conversation is listed with one unread message, and reading it clears that.
        bob.close();
        clock.now += 1000;
        const bob2 = client(port, 'bob'); await bob2.hello('comic');
        const list = (await bob2.next('dms')).conversations;
        assert.equal(list.length, 1);
        assert.equal(list[0].with, 'alice');
        assert.equal(list[0].unread, 1);
        bob2.send({ type: 'history', channel: 'dm:alice|bob' });
        assert.equal((await bob2.next('history')).messages[0].text, 'hi bob <script>');
        bob2.send({ type: 'dm-read', channel: 'dm:alice|bob' });
        carol.send({ type: 'dm-read', channel: 'dm:alice|bob' }); // not hers: ignored
        await settle();
        bob2.send({ type: 'dms' });
        assert.equal((await bob2.next('dms')).conversations[0].unread, 0);
        alice.close(); bob2.close(); carol.close();
    } finally { chat.stop(); server.close(); }
});

test('direct messages follow mutes, bans, "buddies only" and the new-conversation limit', async () => {
    const { server, chat, clock, users } = setup();
    for (let i = 0; i < 12; i++) users['p' + i] = { username: 'p' + i, role: 'player' };
    const port = await listen(server);
    try {
        const alice = client(port, 'alice'); await alice.hello();
        const bob = client(port, 'bob'); await bob.hello();
        const moddy = client(port, 'Moddy'); await moddy.hello();
        // Bob takes messages from buddies only: alice can't write, a moderator still can.
        bob.send({ type: 'dm-setting', value: 'buddies' });
        assert.equal((await bob.next('buddies', message => message.dmSetting === 'buddies')).dmSetting, 'buddies');
        bob.send({ type: 'dm-setting', value: 'nobody' });
        await bob.next('error');
        alice.send({ type: 'dm-open', username: 'bob' });
        const closed = await alice.next('dm-opened');
        assert.equal(closed.canSend, false);
        assert.match(closed.note, /only gets messages from buddies/);
        alice.send({ type: 'send', channel: 'dm:alice|bob', text: 'let me in' });
        assert.match((await alice.next('error')).error, /buddies/);
        clock.now += 2000;
        moddy.send({ type: 'send', channel: 'dm:bob|moddy', text: 'About your last message in #comic.' });
        assert.equal((await bob.next('message')).message.username, 'Moddy');
        // Once they are buddies, alice can write.
        alice.send({ type: 'buddy', action: 'request', username: 'bob' });
        await alice.next('done');
        bob.send({ type: 'buddy', action: 'accept', username: 'alice' });
        await bob.next('done');
        clock.now += 2000;
        alice.send({ type: 'send', channel: 'dm:alice|bob', text: 'buddies now' });
        assert.equal((await bob.next('message')).message.text, 'buddies now');
        // A mute covers direct messages; a ban covers them too.
        moddy.send({ type: 'moderate', action: 'mute', username: 'alice', duration: '5m', reason: 'Spam' });
        await alice.next('sanction');
        alice.send({ type: 'send', channel: 'dm:alice|bob', text: 'still here' });
        assert.match((await alice.next('error')).error, /muted/);
        moddy.send({ type: 'moderate', action: 'ban', username: 'alice', duration: '1d', reason: 'Spam' });
        await alice.next('welcome', message => message.ban);
        alice.send({ type: 'dm-open', username: 'bob' });
        assert.match((await alice.next('error')).error, /banned/);
        alice.send({ type: 'history', channel: 'dm:alice|bob' });
        await alice.next('error');
        // Nobody can start conversations with everyone at once.
        const carol = client(port, 'carol'); await carol.hello();
        for (let i = 0; i < 10; i++) {
            clock.now += 2000;
            carol.send({ type: 'send', channel: dmChannel('carol', 'p' + i), text: 'hello ' + i });
            await carol.next('message');
        }
        clock.now += 2000;
        carol.send({ type: 'send', channel: dmChannel('carol', 'p10'), text: 'hello 10' });
        assert.match((await carol.next('error')).error, /a lot of new conversations/);
        clock.now += 2000;
        carol.send({ type: 'send', channel: dmChannel('carol', 'p0'), text: 'still talking' });
        await carol.next('message');
        clock.now += 61 * 60_000;
        carol.send({ type: 'send', channel: dmChannel('carol', 'p10'), text: 'hello 10' });
        await carol.next('message');
        alice.close(); bob.close(); moddy.close(); carol.close();
    } finally { chat.stop(); server.close(); }
});

test('buddy list: requests, accepting, online and offline, and the same records as Fantasy Arena profiles', async () => {
    const { server, chat, store } = setup();
    const port = await listen(server);
    try {
        const alice = client(port, 'alice'); await alice.hello('comic');
        const bob = client(port, 'bob'); await bob.hello('pokemon');
        assert.deepEqual((await alice.next('buddies')).buddies, []);
        alice.send({ type: 'user', username: 'bob' });
        const card = (await alice.next('user')).user;
        assert.equal(card.buddy, 'none');
        assert.deepEqual(card.dm, { channel: 'dm:alice|bob', canSend: true, note: '' });
        alice.send({ type: 'buddy', action: 'request', username: 'Bob' });
        assert.match((await alice.next('done')).summary, /request sent/);
        assert.deepEqual((await bob.next('buddies', message => message.received.length)).received, ['alice']);
        assert.deepEqual((await alice.next('buddies', message => message.sent.length)).sent, ['bob']);
        const link = store.data.buddies[0];
        assert.deepEqual({ pair: link.pair, users: link.users, from: link.from, status: link.status, names: link.names },
            { pair: 'alice|bob', users: ['alice', 'bob'], from: 'alice', status: 'pending', names: { alice: 'alice', bob: 'bob' } });
        bob.send({ type: 'buddy', action: 'accept', username: 'alice' });
        await bob.next('done');
        const mine = await alice.next('buddies', message => message.buddies.length === 1);
        assert.deepEqual(mine.buddies[0], { username: 'bob', online: true, status: 'select', arena: 'pokemon' });
        assert.equal(store.data.buddies[0].status, 'buddies');
        // Bob leaves: alice sees him offline.
        bob.close();
        const after = await alice.next('buddies', message => message.buddies[0] && !message.buddies[0].online);
        assert.deepEqual(after.buddies[0], { username: 'bob', online: false, status: 'offline', arena: null });
        // A player can't add themself, and removing works from either side.
        alice.send({ type: 'buddy', action: 'request', username: 'alice' });
        await alice.next('error');
        alice.send({ type: 'buddy', action: 'remove', username: 'bob' });
        await alice.next('done');
        assert.equal(store.data.buddies.length, 0);
        // A tester's Fantasy Arena whereabouts stay hidden from players who can't open that arena.
        const tester = client(port, 'tester'); await tester.hello('fantasy');
        tester.send({ type: 'buddy', action: 'request', username: 'alice' });
        await tester.next('done');
        alice.send({ type: 'buddy', action: 'accept', username: 'tester' });
        await alice.next('done');
        const hidden = await alice.next('buddies', message => message.buddies.some(buddy => buddy.username === 'tester'));
        assert.deepEqual(hidden.buddies.find(buddy => buddy.username === 'tester'), { username: 'tester', online: true, status: 'select', arena: null });
        alice.close(); tester.close();
    } finally { chat.stop(); server.close(); }
});

test('the news posts tell players about direct messages and buddies', () => {
    for (const lines of [require('../sync_arena_chat_news').paragraphs('the Chat tab in battle'),
        require('../prototypes/final-fantasy-arena/news.js').find(post => post.key === 'ff-arena-arena-chat').paragraphs]) {
        assert.ok(lines.some(line => /Direct messages/.test(line) && /Only the two of you/.test(line)));
        assert.ok(lines.some(line => /Add buddy/.test(line) && /Buddies only/.test(line)));
    }
});

test('the site is wired up: every arena page loads the chat, the server routes /ws/chat and guards the older chats', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
    for (const [file, arena] of [['selection.html', 'auto'], ['ingame.html', 'auto'], ['.shinobi-arena/index.html', 'shinobi'],
        ['prototypes/final-fantasy-arena/index.html', 'fantasy']]) {
        assert.match(read(file), new RegExp(`<script src="/scripts/arena-chat\\.js\\?v=\\d+" data-arena="${arena}" defer></script>`), file);
    }
    const server = read('server.js');
    assert.match(server, /if \(arenaChat\.handleUpgrade\(req, socket, head\)\) return;/);
    assert.match(server, /'\/scripts\/arena-chat\.js'/);
    assert.match(server, /const chatAllowed = arenaChat\.checkSend\(ws\.username\);/);
    assert.match(server, /shinobiRouterInstance\.chatGate = /);
    assert.match(server, /lowerPath === '\/arena-chat\.cjs'/);
    assert.match(read('shinobi-router.cjs'), /const allowed = router\.chatGate\?\.\(username\);/);
    assert.match(read('prototypes/final-fantasy-arena/matchmaking.cjs'), /handler\.chatMatchFor = /);
    // News in every arena.
    assert.equal(require('../sync_arena_chat_news').newsPosts.length, 2);
    assert.match(server, /shinobi-arena-chat-news\.cjs/);
    assert.match(server, /await syncArenaChatNews\(db\)/);
    assert.equal(require('../prototypes/final-fantasy-arena/news.js').find(post => post.key === 'ff-arena-arena-chat').id, '6a211c110000000000000164');
});

test('the page script shows text as text', () => {
    const fs = require('node:fs');
    const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'scripts', 'arena-chat.js'), 'utf8');
    assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
});

test('Fantasy Arena has CHAT buttons in its top bar and both battle menus', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const page = fs.readFileSync(path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena', 'index.html'), 'utf8');
    assert.match(page, /<button type="button" id="open-chat" data-arena-chat-open>CHAT<\/button>/);
    assert.match(page, /<button type="button" class="cl-btn" data-arena-chat-open>CHAT<\/button>/);
    assert.match(page, /<button type="button" class="pb-btn" data-arena-chat-open>Chat<\/button>/);
    const app = fs.readFileSync(path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena', 'app.js'), 'utf8');
    assert.match(app, /class: 'pb-menu-btn', 'aria-label': 'Battle menu', 'data-arena-chat-badge': ''/);
    const client = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'arena-chat.js'), 'utf8');
    assert.match(client, /\[data-arena-chat-open\]/);
});
