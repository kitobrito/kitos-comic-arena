'use strict';

// Arena Chat (kito, Dec 31; plan in GitHub issue #612): one chat server shared by Pokémon, Fantasy, Comic and Shinobi
// Arena. Players on character select and in battle join it through the Chat button (scripts/arena-chat.js). It has a
// channel per arena, a private room for the two human players of a battle, and moderation: warnings, mutes, bans and
// ban appeals. Everything is decided here on the server: who is talking comes from the session cookie, who can read or
// write a room is checked on every request, and mutes and bans are kept in the database so they last through reloads
// and restarts.

const { randomUUID } = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const Rules = require('./arena-chat-rules.cjs');

const PATH = '/ws/chat';
const HISTORY_LIMIT = 80;
const MATCH_GRACE_MS = 3 * 60_000; // a finished battle's room stays open a few minutes for "gg"
const MATCH_RECHECK_MS = 5_000;
const MATCH_POLL_MS = 15_000;
const SESSION_RECHECK_MS = 60_000;
const SANCTION_RELOAD_MS = 30_000;
const MAX_SOCKETS_PER_ACCOUNT = 8;
const MAX_SOCKETS = 3000;
const FRAME_WINDOW_MS = 10_000;
const MAX_FRAMES_PER_WINDOW = 40;
const MAX_FRAME_BYTES = 4096;
const APPEALS_PER_BAN = 3;
const MAX_BUDDIES = 200; // the same limit as Fantasy Arena's profiles (prototypes/final-fantasy-arena/social.cjs)
const NEW_DMS_PER_HOUR = 10; // new conversations a player can start in an hour, so nobody can message everyone at once
const DM_SCAN = 400; // recent direct messages read to build a player's conversation list
const BUDDY_RELOAD_MS = 60_000;
const DM_SETTINGS = ['all', 'buddies'];

const keyOf = name => String(name || '').trim().toLowerCase();
const toMs = value => (value === null || value === undefined ? null : new Date(value).getTime());
// A direct conversation between two accounts: dm:<key>|<key>, the two keys in order.
const pairOf = (a, b) => [keyOf(a), keyOf(b)].sort().join('|');
const dmChannel = (a, b) => `dm:${pairOf(a, b)}`;
function dmMembers(channel) {
    if (typeof channel !== 'string' || !channel.startsWith('dm:')) return null;
    const keys = channel.slice(3).split('|');
    if (keys.length !== 2 || !keys[0] || !keys[1] || keys[0] === keys[1] || `dm:${[...keys].sort().join('|')}` !== channel) return null;
    return keys;
}

// Where chat data lives. The Mongo version is used by the server; the memory version by tests and when the database
// is down (nothing is lost on purpose: it is only a fallback).
function createMemoryStore() {
    const data = { moderators: new Map(), sanctions: [], warnings: [], log: [], appeals: [], messages: [], buddies: [], settings: new Map(), reads: new Map() };
    return {
        data,
        async moderators() { return [...data.moderators.values()]; },
        async addModerator(doc) { data.moderators.set(doc.key, doc); },
        async removeModerator(key) { data.moderators.delete(key); },
        async activeSanctions(nowMs) { return data.sanctions.filter(sanction => Rules.sanctionActive(sanction, nowMs)); },
        async sanctionsFor(key) { return data.sanctions.filter(sanction => sanction.key === key); },
        async insertSanction(doc) { data.sanctions.push({ ...doc }); },
        async liftSanction(id, liftedBy, liftedAt, liftReason) {
            const found = data.sanctions.find(sanction => sanction._id === id);
            if (found && !found.liftedAt) Object.assign(found, { liftedBy, liftedAt, liftReason });
        },
        async warningsFor(key) { return data.warnings.filter(warning => warning.key === key); },
        async insertWarning(doc) { data.warnings.push({ ...doc }); },
        async insertLog(doc) { data.log.push({ ...doc }); },
        async recentLog(limit) { return data.log.slice(-limit).reverse(); },
        async insertAppeal(doc) { data.appeals.push({ ...doc }); },
        async appeal(id) { return data.appeals.find(appeal => appeal._id === id) || null; },
        async appeals(limit) { return data.appeals.slice(-limit).reverse(); },
        async appealsFor(key) { return data.appeals.filter(appeal => appeal.key === key); },
        async updateAppeal(id, set) { Object.assign(data.appeals.find(appeal => appeal._id === id) || {}, set); },
        async insertMessage(doc) { data.messages.push({ ...doc }); },
        async recentMessages(channel, limit) {
            return data.messages.filter(message => message.channel === channel && !message.deletedAt).slice(-limit);
        },
        async deleteMessage(id, deletedBy, deletedAt) {
            const found = data.messages.find(message => message._id === id);
            if (found) Object.assign(found, { deletedBy, deletedAt });
        },
        async recentDms(key, limit) {
            return data.messages.filter(message => Array.isArray(message.members) && message.members.includes(key) && !message.deletedAt).slice(-limit).reverse();
        },
        async dmReads(key) { return new Map(data.reads.get(key) || []); },
        async markDmRead(key, channel, at) {
            const reads = data.reads.get(key) || new Map();
            reads.set(channel, at);
            data.reads.set(key, reads);
        },
        async dmSetting(key) { return data.settings.get(key)?.dms || 'all'; },
        async setDmSetting(key, value) { data.settings.set(key, { ...(data.settings.get(key) || {}), dms: value }); },
        async buddyLinks(key) { return data.buddies.filter(link => link.users.includes(key)); },
        async buddyLink(pair) { return data.buddies.find(link => link.pair === pair) || null; },
        async insertBuddyLink(doc) {
            if (data.buddies.some(link => link.pair === doc.pair)) { const error = new Error('duplicate'); error.code = 11000; throw error; }
            data.buddies.push({ ...doc });
        },
        async acceptBuddyLink(pair, since) {
            const found = data.buddies.find(link => link.pair === pair && link.status === 'pending');
            if (found) Object.assign(found, { status: 'buddies', since });
        },
        async removeBuddyLink(pair) { data.buddies = data.buddies.filter(link => link.pair !== pair); },
    };
}

function createMongoStore(getCollection) {
    const col = name => {
        const collection = getCollection(name);
        if (!collection) throw new Error('Chat storage is unavailable.');
        return collection;
    };
    return {
        async ensureIndexes() {
            await col('chat_messages').createIndex({ channel: 1, at: -1 });
            await col('chat_messages').createIndex({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
            await col('chat_sanctions').createIndex({ key: 1, type: 1 });
            await col('chat_warnings').createIndex({ key: 1, at: 1 });
            await col('chat_appeals').createIndex({ key: 1, at: -1 });
            await col('chat_mod_log').createIndex({ at: -1 });
            await col('chat_messages').createIndex({ members: 1, at: -1 });
            await col('chat_dm_reads').createIndex({ key: 1, channel: 1 }, { unique: true });
            await col('chat_settings').createIndex({ key: 1 }, { unique: true });
            // Buddy lists are shared with Fantasy Arena's profiles (social.cjs), which makes the same indexes.
            await col('buddy_links').createIndex({ pair: 1 }, { unique: true });
            await col('buddy_links').createIndex({ users: 1 });
        },
        async moderators() { return col('chat_moderators').find({}).toArray(); },
        async addModerator(doc) { await col('chat_moderators').updateOne({ key: doc.key }, { $set: doc }, { upsert: true }); },
        async removeModerator(key) { await col('chat_moderators').deleteOne({ key }); },
        async activeSanctions(nowMs) {
            return col('chat_sanctions').find({ liftedAt: null, $or: [{ endsAt: null }, { endsAt: { $gt: new Date(nowMs) } }] }).toArray();
        },
        async sanctionsFor(key) { return col('chat_sanctions').find({ key }).sort({ at: -1 }).limit(50).toArray(); },
        async insertSanction(doc) { await col('chat_sanctions').insertOne({ ...doc }); },
        async liftSanction(id, liftedBy, liftedAt, liftReason) {
            await col('chat_sanctions').updateOne({ _id: id, liftedAt: null }, { $set: { liftedBy, liftedAt, liftReason } });
        },
        async warningsFor(key) { return col('chat_warnings').find({ key }).sort({ at: 1 }).toArray(); },
        async insertWarning(doc) { await col('chat_warnings').insertOne({ ...doc }); },
        async insertLog(doc) { await col('chat_mod_log').insertOne({ ...doc }); },
        async recentLog(limit) { return col('chat_mod_log').find({}).sort({ at: -1 }).limit(limit).toArray(); },
        async insertAppeal(doc) { await col('chat_appeals').insertOne({ ...doc }); },
        async appeal(id) { return col('chat_appeals').findOne({ _id: id }); },
        async appeals(limit) { return col('chat_appeals').find({}).sort({ at: -1 }).limit(limit).toArray(); },
        async appealsFor(key) { return col('chat_appeals').find({ key }).sort({ at: -1 }).limit(20).toArray(); },
        async updateAppeal(id, set) { await col('chat_appeals').updateOne({ _id: id }, { $set: set }); },
        async insertMessage(doc) { await col('chat_messages').insertOne({ ...doc, createdAt: doc.at }); },
        async recentDms(key, limit) { return col('chat_messages').find({ members: key, deletedAt: null }).sort({ at: -1 }).limit(limit).toArray(); },
        async dmReads(key) {
            const found = await col('chat_dm_reads').find({ key }).toArray();
            return new Map(found.map(doc => [doc.channel, doc.at]));
        },
        async markDmRead(key, channel, at) { await col('chat_dm_reads').updateOne({ key, channel }, { $set: { key, channel, at } }, { upsert: true }); },
        async dmSetting(key) { return (await col('chat_settings').findOne({ key }))?.dms || 'all'; },
        async setDmSetting(key, value) { await col('chat_settings').updateOne({ key }, { $set: { key, dms: value } }, { upsert: true }); },
        async buddyLinks(key) { return col('buddy_links').find({ users: key }).limit(MAX_BUDDIES * 2).toArray(); },
        async buddyLink(pair) { return col('buddy_links').findOne({ pair }); },
        async insertBuddyLink(doc) { await col('buddy_links').insertOne({ ...doc }); },
        async acceptBuddyLink(pair, since) { await col('buddy_links').updateOne({ pair, status: 'pending' }, { $set: { status: 'buddies', since } }); },
        async removeBuddyLink(pair) { await col('buddy_links').deleteOne({ pair }); },
        async recentMessages(channel, limit) {
            const found = await col('chat_messages').find({ channel, deletedAt: null }).sort({ at: -1 }).limit(limit).toArray();
            return found.reverse();
        },
        async deleteMessage(id, deletedBy, deletedAt) {
            await col('chat_messages').updateOne({ _id: id }, { $set: { deletedBy, deletedAt } });
        },
    };
}

// getSessionUser(token) -> the signed-in account, or null. findUser(name) -> an account by name (any letter case).
// resolveMatch(arena, user) -> { matchId, members: [usernames of the human players] } for the user's live battle in
// that arena, or null. canSeeArena(user, arena) -> whether the user may see that arena's channel (Fantasy Arena is
// still private to admins and testers).
function createArenaChat({
    store, getSessionUser, findUser, resolveMatch = async () => null, canSeeArena = () => true,
    cookieName = 'comic_session', now = () => Date.now(), log = console,
} = {}) {
    const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: false });
    const connections = new Set();
    const sanctions = new Map(); // account key -> { mute, ban }
    let moderatorKeys = new Set();
    const history = new Map(); // channel -> messages (lobby and match rooms)
    const historyLoads = new Map();
    const rate = Rules.createRateLimiter();
    const lastSeenRooms = new Map(); // account key -> Map(room id -> { members, until }) after a battle ends
    const timers = [];
    let presenceTimer = null;
    const newDms = new Map(); // account key -> times it started a new conversation in the last hour

    // ---- roles and sanctions -------------------------------------------------------------------------------
    const roleOf = user => (String(user?.role || '').trim().toLowerCase() === 'admin' ? 'admin'
        : moderatorKeys.has(keyOf(user?.username)) ? 'mod' : 'player');

    async function reloadModerators() {
        moderatorKeys = new Set((await store.moderators()).map(doc => doc.key));
    }

    async function reloadSanctions() {
        const active = await store.activeSanctions(now());
        sanctions.clear();
        for (const sanction of active) rememberSanction(sanction);
    }

    function rememberSanction(sanction) {
        const entry = sanctions.get(sanction.key) || {};
        const current = entry[sanction.type];
        if (!current || toMs(current.at) <= toMs(sanction.at)) entry[sanction.type] = sanction;
        sanctions.set(sanction.key, entry);
    }

    function activeOf(key, type) {
        const sanction = sanctions.get(key)?.[type];
        return sanction && Rules.sanctionActive(sanction, now()) ? sanction : null;
    }

    const publicSanction = sanction => sanction && {
        id: sanction._id, type: sanction.type, reason: sanction.reason, by: sanction.by,
        at: toMs(sanction.at), endsAt: toMs(sanction.endsAt), permanent: sanction.endsAt === null,
    };

    // For the older match chats (Comic and Pokémon battles, Shinobi's battle chat): a mute or ban covers them too.
    function checkSend(username) {
        const key = keyOf(username);
        if (activeOf(key, 'ban')) return { ok: false, error: 'You are banned from chat.' };
        if (activeOf(key, 'mute')) return { ok: false, error: 'You are muted in chat.' };
        return { ok: true };
    }

    // ---- sockets --------------------------------------------------------------------------------------------
    const send = (conn, type, payload = {}) => {
        if (conn.ws.readyState !== WebSocket.OPEN) return;
        try { conn.ws.send(JSON.stringify({ type, ...payload })); } catch { /* the close handler tidies up */ }
    };
    const fail = (conn, error, extra = {}) => send(conn, 'error', { error, ...extra });

    function sameOrigin(req) {
        const origin = req.headers.origin;
        if (!origin) return false;
        try {
            const originHost = new URL(origin).host.toLowerCase();
            const hosts = [req.headers.host, String(req.headers['x-forwarded-host'] || '').split(',')[0]]
                .map(value => String(value || '').trim().toLowerCase()).filter(Boolean);
            return hosts.includes(originHost);
        } catch { return false; }
    }

    const cookieValue = (header, name) => {
        for (const part of String(header || '').split(';')) {
            const index = part.indexOf('=');
            if (index > 0 && part.slice(0, index).trim() === name) {
                try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
            }
        }
        return null;
    };

    // Returns true when the request was for the chat (handled or refused here).
    function handleUpgrade(req, socket, head) {
        let pathname = '';
        try { pathname = new URL(req.url || '', 'http://localhost').pathname; } catch { /* not ours */ }
        if (pathname !== PATH) return false;
        const refuse = status => {
            try { socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch { /* gone */ }
            socket.destroy();
        };
        if (!sameOrigin(req)) { refuse('403 Forbidden'); return true; }
        if (connections.size >= MAX_SOCKETS) { refuse('503 Service Unavailable'); return true; }
        const token = cookieValue(req.headers.cookie, cookieName);
        Promise.resolve(token ? getSessionUser(token) : null).then(user => {
            if (!user?.username) return refuse('401 Unauthorized');
            const key = keyOf(user.username);
            if ([...connections].filter(conn => conn.key === key).length >= MAX_SOCKETS_PER_ACCOUNT) return refuse('429 Too Many Requests');
            wss.handleUpgrade(req, socket, head, ws => accept(ws, user, token));
        }).catch(() => refuse('500 Internal Server Error'));
        return true;
    }

    function accept(ws, user, token) {
        const conn = {
            ws, token, user, key: keyOf(user.username), username: user.username, arena: null, status: 'select',
            room: null, frames: [], checkedSessionAt: now(), matchCheckedAt: 0, lastRefreshAt: 0, sentState: '',
            buddyLinks: [], buddiesLoadedAt: 0, sentBuddies: '', dmSetting: 'all',
        };
        connections.add(conn);
        ws.on('message', (raw, isBinary) => {
            const time = now();
            conn.frames = conn.frames.filter(at => time - at < FRAME_WINDOW_MS);
            conn.frames.push(time);
            if (conn.frames.length > MAX_FRAMES_PER_WINDOW) return ws.close(4008, 'Too many requests');
            if (isBinary) return;
            let message;
            try { message = JSON.parse(String(raw)); } catch { return; }
            if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;
            handle(conn, message).catch(error => {
                log.warn?.('Arena Chat request failed:', error?.message || error);
                fail(conn, 'Something went wrong. Try again.');
            });
        });
        const close = () => {
            if (!connections.delete(conn)) return;
            schedulePresence();
        };
        ws.on('close', close);
        ws.on('error', close);
    }

    // ---- what each account may see --------------------------------------------------------------------------
    const lobbyFor = user => Rules.CHANNELS.filter(channel => canSeeArena(user, channel.id));
    const canReadLobby = (conn, channel) => Rules.isArena(channel) && canSeeArena(conn.user, channel);
    const isBanned = conn => Boolean(activeOf(conn.key, 'ban'));
    const isStaff = conn => Rules.rankOf(roleOf(conn.user)) >= Rules.ROLE_RANK.mod;

    async function refreshMatch(conn, force = false) {
        if (!conn.arena) return;
        const time = now();
        if (!force && time - conn.matchCheckedAt < MATCH_RECHECK_MS) return;
        conn.matchCheckedAt = time;
        let found = null;
        try { found = await resolveMatch(conn.arena, conn.user); } catch { found = null; }
        const humans = Array.isArray(found?.members) ? [...new Set(found.members.map(String))] : [];
        const previous = conn.room;
        const previousStatus = conn.status;
        if (found?.matchId && humans.length === 2 && humans.some(name => keyOf(name) === conn.key)) {
            const id = `match:${conn.arena}:${found.matchId}`;
            conn.room = { id, members: humans, verifiedAt: time, opponent: humans.find(name => keyOf(name) !== conn.key) };
            const seen = lastSeenRooms.get(conn.key) || new Map();
            seen.set(id, { members: humans, until: time + MATCH_GRACE_MS, opponent: conn.room.opponent });
            lastSeenRooms.set(conn.key, seen);
        } else {
            // A battle that just ended keeps its room for a few minutes; one that was never verified has none.
            const recent = [...(lastSeenRooms.get(conn.key)?.entries() || [])].find(([, entry]) => entry.until > time);
            conn.room = recent ? { id: recent[0], members: recent[1].members, verifiedAt: time, opponent: recent[1].opponent, ended: true } : null;
        }
        conn.status = found?.matchId ? 'battle' : 'select';
        if (previous?.id !== conn.room?.id || previous?.ended !== conn.room?.ended) {
            send(conn, 'match', conn.room ? { channel: conn.room.id, opponent: conn.room.opponent, ended: Boolean(conn.room.ended) } : { channel: null });
            schedulePresence();
        } else if (previousStatus !== conn.status) schedulePresence();
    }

    async function canUseRoom(conn, channel) {
        if (!conn.room || conn.room.id !== channel) return false;
        if (now() - conn.room.verifiedAt > MATCH_RECHECK_MS) await refreshMatch(conn, true);
        return Boolean(conn.room && conn.room.id === channel && conn.room.members.some(name => keyOf(name) === conn.key));
    }

    async function historyOf(channel) {
        if (history.has(channel)) return history.get(channel);
        if (!historyLoads.has(channel)) {
            historyLoads.set(channel, store.recentMessages(channel, HISTORY_LIMIT).then(found => {
                const list = found.map(publicMessage);
                if (!history.has(channel)) history.set(channel, list);
                return history.get(channel);
            }).catch(() => {
                if (!history.has(channel)) history.set(channel, []);
                return history.get(channel);
            }).finally(() => historyLoads.delete(channel)));
        }
        return historyLoads.get(channel);
    }

    const publicMessage = doc => ({ id: doc._id, channel: doc.channel, username: doc.username, role: doc.role, text: doc.text, at: toMs(doc.at) });

    // ---- presence -------------------------------------------------------------------------------------------
    function schedulePresence() {
        if (presenceTimer) return;
        presenceTimer = setTimeout(() => { presenceTimer = null; broadcastPresence(); }, 400);
        presenceTimer.unref?.();
    }

    function presenceList() {
        const members = new Map();
        for (const conn of connections) {
            if (!conn.arena || isBanned(conn)) continue;
            const entry = members.get(conn.key) || { username: conn.username, role: roleOf(conn.user), arenas: new Set(), battle: false };
            entry.arenas.add(conn.arena);
            entry.battle = entry.battle || conn.status === 'battle';
            members.set(conn.key, entry);
        }
        return [...members.values()];
    }

    function broadcastPresence() {
        const list = presenceList();
        for (const conn of connections) {
            if (!conn.arena) continue;
            if (isBanned(conn)) continue;
            const visible = list.map(entry => {
                const arenas = [...entry.arenas].filter(arena => canSeeArena(conn.user, arena));
                return { username: entry.username, role: entry.role, arena: arenas[0] || null, status: entry.battle ? 'battle' : 'select' };
            });
            send(conn, 'presence', { members: visible.sort((a, b) => a.username.localeCompare(b.username)) });
            sendBuddies(conn);
        }
    }

    // ---- buddies (the same list as Fantasy Arena's profiles: buddy_links, one document per pair) ------------
    async function loadBuddies(conn) {
        try {
            conn.buddyLinks = await store.buddyLinks(conn.key);
            conn.dmSetting = await store.dmSetting(conn.key);
        } catch { /* keep what we had */ }
        conn.buddiesLoadedAt = now();
    }

    // Online means signed in with the chat open on any arena's page (a banned player shows as offline).
    function onlineOf(key) {
        let found = null;
        for (const conn of connections) {
            if (conn.key !== key || !conn.arena || isBanned(conn)) continue;
            if (!found) found = { arenas: new Set(), battle: false };
            found.arenas.add(conn.arena);
            found.battle = found.battle || conn.status === 'battle';
        }
        return found;
    }

    function buddiesOf(conn) {
        const nameOf = link => {
            const other = link.users.find(key => key !== conn.key) || '';
            return { key: other, username: link.names?.[other] || other };
        };
        const buddies = [];
        const received = [];
        const sent = [];
        for (const link of conn.buddyLinks) {
            const other = nameOf(link);
            if (!other.key) continue;
            if (link.status === 'buddies') {
                const online = onlineOf(other.key);
                const arenas = online ? [...online.arenas].filter(arena => canSeeArena(conn.user, arena)) : [];
                buddies.push({ username: other.username, online: Boolean(online), status: online ? (online.battle ? 'battle' : 'select') : 'offline',
                    arena: arenas[0] || null });
            } else if (link.from === conn.key) sent.push(other.username);
            else received.push(other.username);
        }
        buddies.sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
        return { buddies, received: received.sort(), sent: sent.sort(), dmSetting: conn.dmSetting, limit: MAX_BUDDIES };
    }

    function sendBuddies(conn, force = false) {
        if (!conn.arena || isBanned(conn)) return;
        const payload = buddiesOf(conn);
        const text = JSON.stringify(payload);
        if (!force && text === conn.sentBuddies) return;
        conn.sentBuddies = text;
        send(conn, 'buddies', payload);
    }

    async function refreshBuddiesFor(keys) {
        for (const conn of connections) {
            if (!keys.includes(conn.key)) continue;
            await loadBuddies(conn);
            sendBuddies(conn);
        }
    }

    async function buddyStatus(key, otherKey) {
        if (key === otherKey) return 'self';
        const link = await store.buddyLink(pairOf(key, otherKey));
        if (!link) return 'none';
        if (link.status === 'buddies') return 'buddies';
        return link.from === key ? 'sent' : 'received';
    }

    async function buddyAction(conn, message) {
        if (isBanned(conn)) return fail(conn, 'You are banned from chat.');
        const target = await targetOf(message.username);
        if (!target) return fail(conn, 'No player has that name.');
        if (target.key === conn.key) return fail(conn, 'You can’t add yourself.');
        const pair = pairOf(conn.key, target.key);
        const link = await store.buddyLink(pair);
        const at = new Date(now());
        let summary = '';
        if (message.action === 'request' || message.action === 'accept') {
            if (link?.status === 'buddies') summary = `${target.username} is already your buddy.`;
            else if (link && link.from !== conn.key) {
                await store.acceptBuddyLink(pair, at);
                summary = `You and ${target.username} are buddies now.`;
            } else if (message.action === 'accept') return fail(conn, 'That buddy request has ended.');
            else if (link) summary = `Your buddy request to ${target.username} is waiting.`;
            else {
                const count = (await store.buddyLinks(conn.key)).length;
                if (count >= MAX_BUDDIES) return fail(conn, `A buddy list holds ${MAX_BUDDIES} players.`);
                try {
                    await store.insertBuddyLink({ pair, users: [conn.key, target.key], names: { [conn.key]: conn.username, [target.key]: target.username },
                        from: conn.key, status: 'pending', at });
                } catch (error) {
                    if (error?.code !== 11000) throw error; // the same request sent twice at once
                }
                summary = `Buddy request sent to ${target.username}.`;
            }
        } else if (message.action === 'remove') {
            if (!link) return fail(conn, `${target.username} isn’t on your buddy list.`);
            await store.removeBuddyLink(pair);
            summary = link.status === 'buddies' ? `${target.username} is off your buddy list.`
                : link.from === conn.key ? `Buddy request to ${target.username} taken back.` : `You said no to ${target.username}.`;
        } else return fail(conn, 'Unknown action.');
        send(conn, 'done', { action: 'buddy', username: target.username, summary });
        await refreshBuddiesFor([conn.key, target.key]);
        if (message.card) await userCard(conn, { username: target.username });
    }

    async function setDmSetting(conn, message) {
        if (!DM_SETTINGS.includes(message.value)) return fail(conn, 'Choose who can message you.');
        await store.setDmSetting(conn.key, message.value);
        for (const other of connections) if (other.key === conn.key) { other.dmSetting = message.value; sendBuddies(other, true); }
        send(conn, 'done', { action: 'dm-setting', summary: message.value === 'all' ? 'Anyone can message you now.' : 'Only your buddies can message you now.' });
    }

    // ---- direct messages ----------------------------------------------------------------------------------------
    // Whether `from` may start or continue a conversation with `to`. Moderators and admins can always write, so a
    // player who only takes messages from buddies can still be reached about moderation.
    async function dmBlockedReason(fromConn, target) {
        const setting = await store.dmSetting(target.key);
        if (setting !== 'buddies') return null;
        if ((await buddyStatus(fromConn.key, target.key)) === 'buddies') return null;
        if (Rules.rankOf(await actorRole(fromConn)) >= Rules.ROLE_RANK.mod) return null;
        return `${target.username} only gets messages from buddies.`;
    }

    async function conversationsOf(conn) {
        const [found, reads] = await Promise.all([store.recentDms(conn.key, DM_SCAN), store.dmReads(conn.key)]);
        const byChannel = new Map();
        for (const doc of found) { // newest first
            const members = dmMembers(doc.channel);
            if (!members || !members.includes(conn.key)) continue;
            let entry = byChannel.get(doc.channel);
            if (!entry) {
                const other = members.find(key => key !== conn.key);
                entry = { channel: doc.channel, with: doc.names?.[other] || (keyOf(doc.username) === other ? doc.username : other),
                    lastAt: toMs(doc.at), unread: 0 };
                byChannel.set(doc.channel, entry);
            }
            const read = toMs(reads.get(doc.channel)) || 0;
            if (keyOf(doc.username) !== conn.key && toMs(doc.at) > read) entry.unread += 1;
        }
        return [...byChannel.values()].sort((a, b) => b.lastAt - a.lastAt).slice(0, 50);
    }

    async function sendConversations(conn) {
        if (isBanned(conn)) return;
        send(conn, 'dms', { conversations: await conversationsOf(conn).catch(() => []) });
    }

    async function openDm(conn, message) {
        if (isBanned(conn)) return fail(conn, 'You are banned from chat.');
        const target = await targetOf(message.username);
        if (!target) return fail(conn, 'No player has that name.', { dm: true });
        if (target.key === conn.key) return fail(conn, 'You can’t message yourself.', { dm: true });
        const blocked = await dmBlockedReason(conn, target);
        send(conn, 'dm-opened', { channel: dmChannel(conn.key, target.key), with: target.username, canSend: !blocked, note: blocked || '' });
    }

    async function markDmRead(conn, message) {
        const members = dmMembers(message.channel);
        if (!members || !members.includes(conn.key) || isBanned(conn)) return;
        await store.markDmRead(conn.key, message.channel, new Date(now()));
    }

    // ---- state the client shows -----------------------------------------------------------------------------
    async function stateOf(conn) {
        const ban = activeOf(conn.key, 'ban');
        const mute = activeOf(conn.key, 'mute');
        let appeal = null;
        if (ban) {
            const appeals = (await store.appealsFor(conn.key)).filter(entry => entry.sanctionId === ban._id);
            const latest = appeals.sort((a, b) => toMs(b.at) - toMs(a.at))[0];
            appeal = { count: appeals.length, left: Math.max(0, APPEALS_PER_BAN - appeals.length),
                latest: latest ? { status: latest.status, at: toMs(latest.at), note: latest.status === 'open' ? '' : latest.note || '' } : null };
        }
        return { ban: publicSanction(ban), mute: publicSanction(mute), appeal };
    }

    async function sendWelcome(conn) {
        const role = roleOf(conn.user);
        const state = await stateOf(conn);
        conn.sentState = JSON.stringify(state);
        send(conn, 'welcome', {
            me: { username: conn.username, role },
            channels: state.ban ? [] : lobbyFor(conn.user).map(({ id, name, label }) => ({ id, name, label })),
            durations: Rules.DURATIONS.map(({ id, label }) => ({ id, label })),
            emojis: Rules.EMOJIS,
            limits: { message: Rules.MAX_MESSAGE_LENGTH, reason: Rules.MAX_REASON_LENGTH, appeal: Rules.MAX_APPEAL_LENGTH,
                warningsPerPunishment: Rules.WARNINGS_PER_PUNISHMENT },
            ...state,
        });
        if (!state.ban && conn.room) send(conn, 'match', { channel: conn.room.id, opponent: conn.room.opponent, ended: Boolean(conn.room.ended) });
        if (!state.ban) {
            sendBuddies(conn, true);
            await sendConversations(conn);
        }
    }

    async function pushState(key) {
        for (const conn of connections) {
            if (conn.key !== key) continue;
            const state = await stateOf(conn);
            const text = JSON.stringify(state);
            if (text === conn.sentState) continue;
            const banChanged = Boolean(JSON.parse(conn.sentState || '{}').ban) !== Boolean(state.ban);
            conn.sentState = text;
            if (banChanged) await sendWelcome(conn);
            else send(conn, 'sanction', state);
        }
        schedulePresence();
    }

    // ---- requests ---------------------------------------------------------------------------------------------
    async function handle(conn, message) {
        switch (message.type) {
        case 'hello': {
            const arena = Rules.isArena(message.arena) ? message.arena : null;
            if (!arena) return fail(conn, 'Unknown arena.');
            conn.arena = arena;
            await refreshMatch(conn, true);
            await loadBuddies(conn);
            await sendWelcome(conn);
            schedulePresence();
            return;
        }
        case 'refresh': {
            if (now() - conn.lastRefreshAt < 2_000) return;
            conn.lastRefreshAt = now();
            return refreshMatch(conn, true);
        }
        case 'ping': return send(conn, 'pong', { at: now() });
        case 'history': return sendHistory(conn, message.channel);
        case 'send': return sendMessage(conn, message);
        case 'delete': return deleteMessage(conn, message);
        case 'user': return userCard(conn, message);
        case 'moderate': return moderate(conn, message);
        case 'appeal': return submitAppeal(conn, message);
        case 'appeals': return listAppeals(conn);
        case 'decide': return decideAppeal(conn, message);
        case 'modlog': return modLog(conn);
        case 'buddy': return buddyAction(conn, message);
        case 'dm-open': return openDm(conn, message);
        case 'dm-read': return markDmRead(conn, message);
        case 'dms': return sendConversations(conn);
        case 'dm-setting': return setDmSetting(conn, message);
        default: return undefined;
        }
    }

    async function readable(conn, channel) {
        if (typeof channel !== 'string' || isBanned(conn)) return false;
        if (canReadLobby(conn, channel)) return true;
        if (channel.startsWith('dm:')) return Boolean(dmMembers(channel)?.includes(conn.key));
        return channel.startsWith('match:') && canUseRoom(conn, channel);
    }

    async function sendHistory(conn, channel) {
        if (!await readable(conn, channel)) return fail(conn, 'You can’t open that channel.', { channel });
        send(conn, 'history', { channel, messages: (await historyOf(channel)).slice(-HISTORY_LIMIT) });
    }

    async function sendMessage(conn, message) {
        const channel = message.channel;
        const nonce = typeof message.nonce === 'string' ? message.nonce.slice(0, 40) : undefined;
        if (isBanned(conn)) return fail(conn, 'You are banned from chat.', { nonce });
        const mute = activeOf(conn.key, 'mute');
        if (mute) return fail(conn, mute.endsAt === null ? 'You are muted permanently.' : 'You are muted.', { nonce, mute: publicSanction(mute) });
        if (!await readable(conn, channel)) return fail(conn, 'You can’t send to that channel.', { nonce, channel });
        if (typeof message.text !== 'string') return fail(conn, 'Type a message first.', { nonce });
        if (message.text.length > Rules.MAX_MESSAGE_LENGTH * 4) return fail(conn, 'That message is too long.', { nonce });
        const text = Rules.cleanText(message.text);
        if (!text) return fail(conn, 'Type a message first.', { nonce });
        const members = dmMembers(channel);
        let peer = null;
        let firstInConversation = false;
        if (members) {
            peer = await targetOf(members.find(key => key !== conn.key));
            if (!peer) return fail(conn, 'That player is gone.', { nonce, channel });
            const blocked = await dmBlockedReason(conn, peer);
            if (blocked) return fail(conn, blocked, { nonce, channel });
            firstInConversation = !(await historyOf(channel)).length;
            if (firstInConversation) {
                const started = (newDms.get(conn.key) || []).filter(at => now() - at < 60 * 60_000);
                if (started.length >= NEW_DMS_PER_HOUR) return fail(conn, 'You have started a lot of new conversations. Try again in a while.', { nonce, channel });
            }
        }
        const allowed = rate.check(conn.key, text, now());
        if (!allowed.ok) return fail(conn, allowed.error, { nonce });
        if (firstInConversation) newDms.set(conn.key, [...(newDms.get(conn.key) || []).filter(at => now() - at < 60 * 60_000), now()]);
        const doc = { _id: randomUUID(), channel, username: conn.username, key: conn.key, role: roleOf(conn.user), text, at: new Date(now()) };
        if (members) Object.assign(doc, { members, names: { [conn.key]: conn.username, [peer.key]: peer.username } });
        const list = await historyOf(channel);
        list.push(publicMessage(doc));
        if (list.length > HISTORY_LIMIT) list.splice(0, list.length - HISTORY_LIMIT);
        store.insertMessage(doc).catch(error => log.warn?.('Arena Chat could not save a message:', error?.message || error));
        const out = publicMessage(doc);
        for (const other of connections) {
            if (isBanned(other)) continue;
            const reads = members ? members.includes(other.key)
                : channel.startsWith('match:')
                    ? other.room?.id === channel && other.room.members.some(name => keyOf(name) === other.key)
                    : canReadLobby(other, channel);
            if (!reads) continue;
            send(other, 'message', { message: out, nonce: other === conn ? nonce : undefined,
                ...(members ? { dm: { with: other.key === conn.key ? peer.username : conn.username } } : {}) });
        }
    }

    // Fresh role for whoever is acting: the session's copy could be minutes old.
    async function actorRole(conn) {
        const fresh = await findUser(conn.username);
        if (fresh) conn.user = { ...conn.user, role: fresh.role };
        await reloadModerators();
        return roleOf(conn.user);
    }

    async function deleteMessage(conn, message) {
        const role = await actorRole(conn);
        if (Rules.rankOf(role) < Rules.ROLE_RANK.mod) return fail(conn, 'Only moderators can delete messages.');
        if (!Rules.isArena(message.channel)) return fail(conn, 'Messages can only be deleted from the arena channels.');
        const list = await historyOf(message.channel);
        const found = list.find(entry => entry.id === message.id);
        if (!found) return fail(conn, 'That message is gone.');
        const authorRole = roleOf(await findUser(found.username) || { username: found.username });
        if (keyOf(found.username) !== conn.key && !Rules.canModerate(role, authorRole)) return fail(conn, 'You can’t delete that message.');
        list.splice(list.indexOf(found), 1);
        const at = new Date(now());
        await store.deleteMessage(found.id, conn.username, at);
        await store.insertLog({ _id: randomUUID(), action: 'delete', by: conn.username, byRole: role, target: found.username,
            reason: `Deleted: “${found.text.slice(0, 120)}”`, channel: found.channel, at });
        for (const other of connections) if (canReadLobby(other, found.channel)) send(other, 'deleted', { id: found.id, channel: found.channel });
    }

    async function targetOf(name) {
        if (typeof name !== 'string' || !name.trim() || name.length > 40) return null;
        const user = await findUser(name.trim());
        return user?.username ? { user, key: keyOf(user.username), username: user.username, role: roleOf(user) } : null;
    }

    const cleanReason = value => Rules.cleanText(typeof value === 'string' ? value : '', Rules.MAX_REASON_LENGTH);

    async function addSanction({ target, type, duration, reason, by, byRole, warningId = null }) {
        const at = new Date(now());
        const endsAtMs = Rules.sanctionEnd(at.getTime(), duration);
        const previous = activeOf(target.key, type);
        if (previous) {
            await store.liftSanction(previous._id, by, at, 'Replaced by a new ' + type);
            previous.liftedAt = at;
        }
        const doc = { _id: randomUUID(), key: target.key, username: target.username, type, duration,
            endsAt: endsAtMs === null ? null : new Date(endsAtMs), reason, by, byRole, at, liftedAt: null, warningId };
        await store.insertSanction(doc);
        rememberSanction(doc);
        return doc;
    }

    async function moderate(conn, message) {
        const role = await actorRole(conn);
        if (Rules.rankOf(role) < Rules.ROLE_RANK.mod) return fail(conn, 'Only moderators can do that.');
        const action = message.action;
        const target = await targetOf(message.username);
        if (!target) return fail(conn, 'No player has that name.');
        const self = target.key === conn.key;
        const reason = cleanReason(message.reason);
        const at = new Date(now());
        const done = async (summary, logEntry) => {
            await store.insertLog({ _id: randomUUID(), by: conn.username, byRole: role, target: target.username, at, ...logEntry });
            send(conn, 'done', { action, username: target.username, summary });
            await pushState(target.key);
            await userCard(conn, { username: target.username });
            for (const staff of connections) if (staff !== conn && isStaff(staff)) send(staff, 'staff-changed', {});
        };

        if (action === 'add-mod' || action === 'remove-mod') {
            if (role !== 'admin') return fail(conn, 'Only admins can choose moderators.');
            if (target.role === 'admin') return fail(conn, 'Admins are already above moderators.');
            if (action === 'add-mod') {
                if (target.role === 'mod') return fail(conn, `${target.username} is already a moderator.`);
                await store.addModerator({ key: target.key, username: target.username, addedBy: conn.username, at });
            } else {
                if (target.role !== 'mod') return fail(conn, `${target.username} isn’t a moderator.`);
                await store.removeModerator(target.key);
            }
            await reloadModerators();
            for (const other of connections) if (other.key === target.key) await sendWelcome(other);
            return done(action === 'add-mod' ? `${target.username} is now a moderator.` : `${target.username} is no longer a moderator.`, { action });
        }

        if (action === 'unmute' || action === 'unban') {
            const type = action === 'unmute' ? 'mute' : 'ban';
            const active = activeOf(target.key, type);
            if (!active) return fail(conn, `${target.username} isn’t ${type === 'mute' ? 'muted' : 'banned'}.`);
            if (!Rules.canLift(role, target.role, active.byRole, self)) return fail(conn, 'You can’t lift that one.');
            await store.liftSanction(active._id, conn.username, at, reason);
            active.liftedAt = at;
            return done(`${target.username} is ${type === 'mute' ? 'unmuted' : 'unbanned'}.`, { action, reason });
        }

        if (!Rules.canModerate(role, target.role, self)) {
            return fail(conn, target.role === 'admin' ? 'Nobody can warn, mute or ban an admin.'
                : target.role === 'mod' ? 'Only admins can warn, mute or ban a moderator.' : 'You can’t do that to yourself.');
        }
        if (reason.length < 3) return fail(conn, 'Write a reason first.');

        if (action === 'warn') {
            const before = (await store.warningsFor(target.key)).length;
            let punishment = null;
            if (Rules.punishmentRequired(before)) {
                const type = message.punishment?.type;
                const duration = message.punishment?.duration;
                if (!['mute', 'ban'].includes(type) || !Rules.durationById(duration)) {
                    return fail(conn, `This is ${target.username}’s warning ${before + 1}: choose a mute or a ban and how long.`, { needsPunishment: true });
                }
                punishment = { type, duration };
            }
            const warning = { _id: randomUUID(), key: target.key, username: target.username, reason, by: conn.username, byRole: role, at, number: before + 1 };
            await store.insertWarning(warning);
            let sanction = null;
            if (punishment) {
                sanction = await addSanction({ target, type: punishment.type, duration: punishment.duration,
                    reason: `Warning ${before + 1}: ${reason}`, by: conn.username, byRole: role, warningId: warning._id });
            }
            for (const other of connections) {
                if (other.key === target.key) send(other, 'warned', { reason, number: before + 1, by: conn.username });
            }
            const label = punishment ? ` and ${punishment.type === 'mute' ? 'muted' : 'banned'} ${Rules.durationById(punishment.duration).label.toLowerCase()}` : '';
            return done(`${target.username} got warning ${before + 1}${label}.`, {
                action: 'warn', reason, number: before + 1, punishment: punishment && { ...punishment, sanctionId: sanction._id },
            });
        }

        if (action === 'mute' || action === 'ban') {
            if (!Rules.durationById(message.duration)) return fail(conn, 'Choose how long.');
            await addSanction({ target, type: action, duration: message.duration, reason, by: conn.username, byRole: role });
            const label = Rules.durationById(message.duration).label.toLowerCase();
            return done(`${target.username} is ${action === 'mute' ? 'muted' : 'banned'} ${message.duration === 'perm' ? 'permanently' : 'for ' + label}.`,
                { action, reason, duration: message.duration });
        }
        return fail(conn, 'Unknown action.');
    }

    async function userCard(conn, message) {
        const target = await targetOf(message.username);
        if (!target) return fail(conn, 'No player has that name.');
        const role = roleOf(conn.user);
        const card = { username: target.username, role: target.role };
        if (target.key !== conn.key && !isBanned(conn)) {
            const blocked = await dmBlockedReason(conn, target);
            Object.assign(card, { buddy: await buddyStatus(conn.key, target.key), dm: { channel: dmChannel(conn.key, target.key), canSend: !blocked, note: blocked || '' } });
        } else if (target.key === conn.key) card.buddy = 'self';
        if (Rules.rankOf(role) >= Rules.ROLE_RANK.mod) {
            const self = target.key === conn.key;
            const warnings = await store.warningsFor(target.key);
            const mute = activeOf(target.key, 'mute');
            const ban = activeOf(target.key, 'ban');
            Object.assign(card, {
                warnings: warnings.map(entry => ({ reason: entry.reason, by: entry.by, at: toMs(entry.at), number: entry.number })),
                nextWarningNeedsPunishment: Rules.punishmentRequired(warnings.length),
                mute: publicSanction(mute), ban: publicSanction(ban),
                can: {
                    moderate: Rules.canModerate(role, target.role, self),
                    unmute: Boolean(mute) && Rules.canLift(role, target.role, mute.byRole, self),
                    unban: Boolean(ban) && Rules.canLift(role, target.role, ban.byRole, self),
                    appoint: role === 'admin' && target.role !== 'admin',
                },
            });
        }
        send(conn, 'user', { user: card });
    }

    async function submitAppeal(conn, message) {
        const ban = activeOf(conn.key, 'ban');
        if (!ban) return fail(conn, 'Only banned players can send an appeal.');
        const text = Rules.cleanText(typeof message.text === 'string' ? message.text : '', Rules.MAX_APPEAL_LENGTH);
        if (text.length < 10) return fail(conn, 'Write a little more about why the ban should end.');
        const appeals = (await store.appealsFor(conn.key)).filter(entry => entry.sanctionId === ban._id);
        if (appeals.some(entry => entry.status === 'open')) return fail(conn, 'Your appeal is already waiting for a moderator.');
        if (appeals.length >= APPEALS_PER_BAN) return fail(conn, 'You have sent every appeal allowed for this ban.');
        const last = appeals.sort((a, b) => toMs(b.at) - toMs(a.at))[0];
        if (last && now() - toMs(last.decidedAt || last.at) < 60 * 60_000) return fail(conn, 'You can send another appeal an hour after the last answer.');
        const doc = { _id: randomUUID(), key: conn.key, username: conn.username, sanctionId: ban._id, banBy: ban.by, banByRole: ban.byRole,
            banReason: ban.reason, banEndsAt: ban.endsAt, text, at: new Date(now()), status: 'open' };
        await store.insertAppeal(doc);
        await store.insertLog({ _id: randomUUID(), action: 'appeal', by: conn.username, byRole: roleOf(conn.user), target: conn.username, reason: text.slice(0, 120), at: doc.at });
        await pushState(conn.key);
        for (const staff of connections) if (isStaff(staff)) send(staff, 'staff-changed', { appeals: true });
    }

    async function listAppeals(conn) {
        const role = roleOf(conn.user);
        if (Rules.rankOf(role) < Rules.ROLE_RANK.mod) return fail(conn, 'Only moderators can read appeals.');
        const appeals = await store.appeals(60);
        const list = [];
        for (const appeal of appeals) {
            const appellant = await targetOf(appeal.username);
            list.push({ id: appeal._id, username: appeal.username, text: appeal.text, at: toMs(appeal.at), status: appeal.status,
                banBy: appeal.banBy, banReason: appeal.banReason, banEndsAt: toMs(appeal.banEndsAt), decidedBy: appeal.decidedBy || null,
                note: appeal.note || '', canDecide: appeal.status === 'open'
                    && Rules.canDecideAppeal(role, appellant?.role || 'player', appeal.banByRole, keyOf(appeal.username) === conn.key) });
        }
        send(conn, 'appeals', { appeals: list });
    }

    async function decideAppeal(conn, message) {
        const role = await actorRole(conn);
        const appeal = typeof message.id === 'string' ? await store.appeal(message.id) : null;
        if (!appeal || appeal.status !== 'open') return fail(conn, 'That appeal is already answered.');
        const appellant = await targetOf(appeal.username);
        if (!Rules.canDecideAppeal(role, appellant?.role || 'player', appeal.banByRole, appeal.key === conn.key)) {
            return fail(conn, appeal.banByRole === 'admin' ? 'Only an admin can answer an appeal of an admin’s ban.' : 'You can’t answer that appeal.');
        }
        if (!['lift', 'deny'].includes(message.decision)) return fail(conn, 'Choose to lift the ban or keep it.');
        const note = cleanReason(message.note);
        const at = new Date(now());
        if (message.decision === 'lift') {
            const ban = activeOf(appeal.key, 'ban');
            if (ban && ban._id === appeal.sanctionId) {
                await store.liftSanction(ban._id, conn.username, at, 'Appeal accepted' + (note ? ': ' + note : ''));
                ban.liftedAt = at;
            }
        }
        await store.updateAppeal(appeal._id, { status: message.decision === 'lift' ? 'lifted' : 'denied', decidedBy: conn.username, decidedAt: at, note });
        await store.insertLog({ _id: randomUUID(), action: message.decision === 'lift' ? 'appeal-lifted' : 'appeal-denied', by: conn.username,
            byRole: role, target: appeal.username, reason: note, at });
        await pushState(appeal.key);
        send(conn, 'done', { action: 'decide', summary: message.decision === 'lift' ? `${appeal.username}’s ban is lifted.` : `${appeal.username}’s ban stays.` });
        for (const staff of connections) if (isStaff(staff)) send(staff, 'staff-changed', { appeals: true });
        await listAppeals(conn);
    }

    async function modLog(conn) {
        if (Rules.rankOf(roleOf(conn.user)) < Rules.ROLE_RANK.mod) return fail(conn, 'Only moderators can read the log.');
        const entries = await store.recentLog(80);
        send(conn, 'modlog', { entries: entries.map(entry => ({ action: entry.action, by: entry.by, byRole: entry.byRole, target: entry.target,
            reason: entry.reason || '', duration: entry.duration || entry.punishment?.duration || null,
            punishment: entry.punishment?.type || null, number: entry.number || null, at: toMs(entry.at) })) });
    }

    // ---- timers -----------------------------------------------------------------------------------------------
    async function tick() {
        const time = now();
        for (const conn of [...connections]) {
            if (time - conn.checkedSessionAt >= SESSION_RECHECK_MS) {
                conn.checkedSessionAt = time;
                const user = await Promise.resolve(getSessionUser(conn.token)).catch(() => undefined);
                if (user === null || (user && keyOf(user.username) !== conn.key)) { conn.ws.close(4001, 'Signed out'); continue; }
                if (user) {
                    const before = roleOf(conn.user);
                    conn.user = user;
                    if (before !== roleOf(user)) await sendWelcome(conn);
                }
            }
            if (conn.arena && time - conn.matchCheckedAt >= MATCH_POLL_MS) await refreshMatch(conn, true);
            // Buddy changes made on Fantasy Arena's profile pages show up here within a minute.
            if (conn.arena && time - conn.buddiesLoadedAt >= BUDDY_RELOAD_MS) { await loadBuddies(conn); sendBuddies(conn); }
            // Mutes and bans that ran out.
            const state = JSON.stringify(await stateOf(conn));
            if (conn.arena && state !== conn.sentState) await pushState(conn.key);
        }
        for (const [key, rooms] of lastSeenRooms) {
            for (const [id, entry] of rooms) if (entry.until <= time) rooms.delete(id);
            if (!rooms.size) lastSeenRooms.delete(key);
        }
        // Forget the messages of battle rooms nobody can open any more (they stay in the database for moderators).
        const open = new Set();
        for (const conn of connections) if (conn.room) open.add(conn.room.id);
        for (const rooms of lastSeenRooms.values()) for (const id of rooms.keys()) open.add(id);
        for (const channel of history.keys()) if (channel.startsWith('match:') && !open.has(channel)) history.delete(channel);
        // Direct conversations are only kept in memory while one of the two is connected.
        const connected = new Set([...connections].map(conn => conn.key));
        for (const channel of history.keys()) {
            const members = dmMembers(channel);
            if (members && !members.some(key => connected.has(key))) history.delete(channel);
        }
        for (const [key, times] of newDms) {
            const recent = times.filter(at => time - at < 60 * 60_000);
            if (recent.length) newDms.set(key, recent); else newDms.delete(key);
        }
    }

    let ticking = false;
    function every(ms, task) {
        const timer = setInterval(() => {
            Promise.resolve().then(task).catch(error => log.warn?.('Arena Chat timer failed:', error?.message || error));
        }, ms);
        timer.unref?.();
        timers.push(timer);
    }

    async function start() {
        await store.ensureIndexes?.().catch(error => log.warn?.('Arena Chat indexes:', error?.message || error));
        await reloadModerators().catch(() => {});
        await reloadSanctions().catch(() => {});
        every(5_000, async () => {
            if (ticking) return;
            ticking = true;
            try { await tick(); } finally { ticking = false; }
        });
        every(SANCTION_RELOAD_MS, async () => { await reloadSanctions(); await reloadModerators(); });
    }

    function stop() {
        timers.splice(0).forEach(clearInterval);
        for (const conn of connections) conn.ws.terminate();
        connections.clear();
    }

    return { handleUpgrade, checkSend, start, stop, tick, path: PATH, _connections: connections, _reloadSanctions: reloadSanctions };
}

module.exports = { createArenaChat, createMemoryStore, createMongoStore, PATH, dmChannel, dmMembers };
