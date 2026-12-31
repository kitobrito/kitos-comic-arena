'use strict';

// Arena Chat rules (arena-chat.cjs uses these; kept apart so the tests can check them directly).
// kito, Dec 31: one Discord-style chat for Pokémon, Fantasy, Comic and Shinobi Arena. Moderators warn, mute and ban;
// "Admins are advanced mods", "Admins can ban mods", "Mods can't ban admins". Every third warning must come with a
// mute or a ban. Sanctions cover chat only, in every arena.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// The durations kito listed, for mutes and bans alike. A month is 30 days.
const DURATIONS = [
    { id: '60s', label: '60 seconds', ms: 60 * SECOND },
    { id: '5m', label: '5 minutes', ms: 5 * MINUTE },
    { id: '10m', label: '10 minutes', ms: 10 * MINUTE },
    { id: '1d', label: '1 day', ms: DAY },
    { id: '1w', label: '1 week', ms: 7 * DAY },
    { id: '3w', label: '3 weeks', ms: 21 * DAY },
    { id: '1mo', label: '1 month', ms: 30 * DAY },
    { id: '90d', label: '90 days', ms: 90 * DAY },
    { id: 'perm', label: 'Permanently', ms: null },
];
const durationById = id => DURATIONS.find(duration => duration.id === id) || null;

// The four lobby channels, in the order kito named them.
const CHANNELS = [
    { id: 'pokemon', name: 'pokemon-arena', label: 'Pokémon Arena' },
    { id: 'fantasy', name: 'fantasy-arena', label: 'Fantasy Arena' },
    { id: 'comic', name: 'comic-arena', label: 'Comic Arena' },
    { id: 'shinobi', name: 'shinobi-arena', label: 'Shinobi Arena' },
];
const ARENAS = CHANNELS.map(channel => channel.id);
const isArena = value => ARENAS.includes(value);

const WARNINGS_PER_PUNISHMENT = 3;
const MAX_MESSAGE_LENGTH = 300;
const MAX_REASON_LENGTH = 300;
const MAX_APPEAL_LENGTH = 1000;

const ROLE_RANK = { player: 0, mod: 1, admin: 2 };
const rankOf = role => ROLE_RANK[role] ?? 0;

// Who may warn, mute or ban whom: moderators act on players, admins on players and moderators. Nobody acts on an
// equal or higher role, or on themselves.
function canModerate(actorRole, targetRole, sameAccount = false) {
    if (sameAccount) return false;
    const actor = rankOf(actorRole);
    return actor >= ROLE_RANK.mod && actor > rankOf(targetRole);
}

// An appeal is decided by someone who could have given that ban, and never by a lower role than the one who gave it
// (a moderator can't overturn an admin's ban).
function canDecideAppeal(actorRole, appellantRole, issuerRole, sameAccount = false) {
    return canModerate(actorRole, appellantRole, sameAccount) && rankOf(actorRole) >= rankOf(issuerRole);
}

// The same rule for lifting a mute or ban early.
const canLift = canDecideAppeal;

// The number of warnings a player has, after this one, decides if a mute or ban must come with it.
const punishmentRequired = warningsBefore => (warningsBefore + 1) % WARNINGS_PER_PUNISHMENT === 0;

const sanctionEnd = (startMs, durationId) => {
    const duration = durationById(durationId);
    if (!duration) return undefined;
    return duration.ms === null ? null : startMs + duration.ms;
};

const sanctionActive = (sanction, nowMs) => Boolean(sanction) && !sanction.liftedAt
    && (sanction.endsAt === null || sanction.endsAt === undefined || new Date(sanction.endsAt).getTime() > nowMs);

// Message text: one line, no control or direction-changing characters, no stacks of accent marks, at most
// MAX_MESSAGE_LENGTH characters. Emoji joiners and variation selectors stay, so emoji keep their look.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]/g;
function cleanText(value, maxLength = MAX_MESSAGE_LENGTH) {
    if (typeof value !== 'string') return '';
    let text = value.length > maxLength * 8 ? value.slice(0, maxLength * 8) : value;
    text = text.normalize('NFC').replace(CONTROL, '').replace(/\s+/g, ' ')
        .replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
    const characters = Array.from(text);
    return characters.length > maxLength ? characters.slice(0, maxLength).join('').trim() : text;
}

// Per-account flood control: a short gap between messages, a small burst allowance, and no repeating the same line.
function createRateLimiter({ minGapMs = 600, burst = 5, refillMs = 1500, repeatWindowMs = 30_000, repeatLimit = 2 } = {}) {
    const accounts = new Map();
    function check(key, text, nowMs) {
        let state = accounts.get(key);
        if (!state) {
            state = { tokens: burst, updated: nowMs, last: -Infinity, recent: [] };
            accounts.set(key, state);
        }
        state.tokens = Math.min(burst, state.tokens + (nowMs - state.updated) / refillMs);
        state.updated = nowMs;
        if (nowMs - state.last < minGapMs || state.tokens < 1) return { ok: false, error: 'Slow down before sending another message.' };
        state.recent = state.recent.filter(entry => nowMs - entry.at < repeatWindowMs);
        const lower = text.toLowerCase();
        if (state.recent.filter(entry => entry.text === lower).length >= repeatLimit) {
            return { ok: false, error: 'You already sent that message.' };
        }
        state.tokens -= 1;
        state.last = nowMs;
        state.recent.push({ text: lower, at: nowMs });
        if (state.recent.length > 10) state.recent.shift();
        if (accounts.size > 20_000) accounts.clear();
        return { ok: true };
    }
    return { check };
}

// A basic set of emoji for the picker.
const EMOJIS = ['😀', '😂', '🤣', '😊', '😍', '😎', '🤔', '😮', '😢', '😭', '😡', '😴', '👍', '👎', '👏', '🙏',
    '💪', '👋', '🔥', '⚔️', '🛡️', '✨', '⭐', '💯', '❤️', '💔', '🎉', '🏆', '💀', '👀'];

module.exports = {
    DURATIONS, durationById, CHANNELS, ARENAS, isArena, WARNINGS_PER_PUNISHMENT, MAX_MESSAGE_LENGTH,
    MAX_REASON_LENGTH, MAX_APPEAL_LENGTH, ROLE_RANK, rankOf, canModerate, canDecideAppeal, canLift,
    punishmentRequired, sanctionEnd, sanctionActive, cleanText, createRateLimiter, EMOJIS,
};
