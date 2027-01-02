'use strict';

/* Fantasy Arena: Ranked and Quick games against other players (served at /fantasy-arena/api/).
 *
 * Works like Shinobi Arena's queue (shinobi-router.cjs): a player picks a mode and a team and joins the queue.
 * Two players waiting for the same mode are matched. If nobody else is waiting by the time the shared bot wait
 * runs out (the same setting every arena uses), a stand-in player from the site's shared bot list takes the
 * other seat, with that name, picture, level and record, as in the other arenas.
 *
 * The server keeps every battle: its teams, a random seed, who goes first, and every turn. Both browsers
 * rebuild the same battle from those (engine.replay), so the server only stores turns and checks each one
 * before taking it. A turn that runs out of time passes with nothing used. Ranked wins and losses go on the
 * player's account (finalFantasyArena.ranked: wins, losses, experience, streak, bestStreak) with the experience rules
 * every arena shares (ladder-levels.cjs); GET /ladder gives the home page's top tens;
 * quick games keep no record. Battles live in this server's memory: a restart (each deploy) ends them. Each finished
 * battle's teams and winner are saved for the character win rates page (saveResult, winrates.cjs).
 *
 * Private battles (kito, Dec 29): a player searches for another player by name (GET /players?q=), sends them an
 * invite with their team (POST /invite), and the other player sees it on their page and accepts with their own team
 * (POST /accept) or says no (POST /decline). Two players who invite each other start right away. Private battles never
 * get a stand-in player and, like Quick games, change no ranked record or experience. Only players who can open the
 * arena (administrators and invited testers) can be found or invited.
 *
 * Administrators and invited testers only. No Express: a plain (req, res) handler, so it runs
 * in tests and before the site's body parser. */
const { randomUUID, randomBytes } = require('node:crypto');
const E = require('./engine.js');
const { roster } = require('./roster.js');
const { canPlay, isPublic } = require('./permissions.cjs');
const AstosTrial = require('./astos-trial.cjs');
const BarrettSummons = require('./barrett-summons.cjs');
const Missions = require('./missions.js');
const AccountMissions = require('./account-missions.cjs');
const { launchState } = require('./launch.cjs');
const createCharacterUnlocks = require('./character-unlocks.cjs');

const MODES = ['ranked', 'quick'];
const TURN_MS = 60_000;
// Extra time the server waits past the 60 second clock before passing a turn, so a browser that sends its
// turn as its own clock runs out still gets it in.
const TURN_GRACE_MS = 6_000;
// A player who stops checking in while queued leaves the queue; one who stops checking in during a battle
// (closed the page) loses it after this long.
const QUEUE_IDLE_MS = 45_000;
const BATTLE_IDLE_MS = 5 * 60_000;
// Finished battles are forgotten after this long (the player has seen the result by then).
const FINISHED_MS = 10 * 60_000;
// A private battle invite nobody has answered ends after this long. A player counts as online when their page
// has checked in within ONLINE_MS (it checks every few seconds while open).
const INVITE_MS = 3 * 60_000;
const ONLINE_MS = 30_000;
const SEARCH_LIMIT = 10;

// Levels and experience: the same table and win and loss amounts as every other arena (ladder-levels.cjs, kito Dec 30,
// following Naruto-Arena's rules). Totals saved before then (Shinobi Arena's old table) are moved to the new table at
// the same level the first time they're read; experienceVersion 2 marks a total saved under the new table.
const Ladder = require('../../ladder-levels.cjs');
const Ranks = require('./ranks.js');
const levelFor = Ladder.levelFor;
const experienceChange = Ladder.experienceChange;
function rankedOf(user) {
    const ranked = user?.finalFantasyArena?.ranked || {};
    const wins = Math.max(0, Math.floor(Number(ranked.wins) || 0));
    const losses = Math.max(0, Math.floor(Number(ranked.losses) || 0));
    const stored = Math.max(0, Math.floor(Number(ranked.experience) || 0));
    const experience = ranked.experienceVersion === Ladder.EXPERIENCE_VERSION ? Ladder.applyChange(stored, 0)
        : Ladder.convertOldExperience(stored, 'final-fantasy');
    // The current streak: wins in a row as a positive number, losses in a row as a negative one (as in the other
    // arenas). Players from before Dec 30 start counting from their next Ranked game.
    const streak = Math.trunc(Number(ranked.streak) || 0);
    const bestStreak = Math.max(0, Math.floor(Number(ranked.bestStreak) || 0), streak);
    return { wins, losses, experience, level: levelFor(experience), streak, bestStreak };
}

// When the player last reset their stats (or the arena reset everyone's), so each browser can clear its practice record too.
function resetAtOf(user) {
    const at = user?.finalFantasyArena?.statsResetAt;
    const time = at ? new Date(at).getTime() : 0;
    return Number.isFinite(time) && time > 0 ? new Date(time).toISOString() : null;
}

const avatarOf = url => (typeof url === 'string' && /^(?:https?:\/\/|\/?assets\/)/i.test(url)
    ? (url.startsWith('assets/') ? `/${url}` : url) : null);

const AVATAR_LIMIT = 18_000;
const playerAvatar = user => {
    const version = user?.finalFantasyArena?.avatar?.version;
    return version ? `/fantasy-arena/api/avatars/${encodeURIComponent(user.username)}?v=${encodeURIComponent(version)}`
        : avatarOf(user?.profile?.avatarUrl);
};

module.exports = function createFinalFantasyMatchmaking({ resolveUser, getUsers = () => null, bots = null, now = () => Date.now(), turnMs = TURN_MS, saveResult = null, getPlayerHistory = null, onRankedExperience = null,
    competitiveStore = () => null, competitiveBusy = async () => false, withTransaction } = {}) {
    const unlocks = createCharacterUnlocks({ getUsers, now, withTransaction, levelOf: user => rankedOf(user).level });
    // Read each time: characters launched from the character maker join the roster while the server runs.
    const fighterIds = () => roster.map(fighter => fighter.id);
    const botAccounts = (bots?.accounts || []).filter(account => /^[A-Za-z0-9_]{3,16}$/.test(String(account?.username || '')));
    const waiting = new Map(); // username -> { mode, team, queuedAt, seen, profile }
    const matches = new Map(); // id -> match
    const current = new Map(); // username -> match id
    const invites = new Map(); // inviter's username -> { to, team, sentAt, seen, profile }
    const notices = new Map(); // username -> a line to show them once (an invite was declined or ran out)
    const seenAt = new Map(); // username -> when their page last checked in
    const sameName = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    const isOnlineNow = name => now() - (seenAt.get(name) || 0) <= ONLINE_MS;
    const inBattle = name => { const match = matches.get(current.get(name)); return Boolean(match && !match.competitionClosed && match.game.winner === null); };

    function profileOf(user) {
        const ranked = rankedOf(user);
        return { name: user.username, avatarUrl: playerAvatar(user), level: ranked.level, wins: ranked.wins, losses: ranked.losses, bot: false, barrettSummon: BarrettSummons.progress(user).summon };
    }
    // The Ranked ladder: every real player with a Ranked game or experience, most experience first (then most wins, fewest losses,
    // name). Read again at most every 15 seconds, and straight after a Ranked battle ends.
    let ladderCache = null;
    async function ladder() {
        if (ladderCache && now() - ladderCache.at < 15_000) return ladderCache.players;
        let found = [];
        try {
            const cursor = getUsers()?.find?.({ $or: [{ 'finalFantasyArena.ranked.wins': { $gt: 0 } }, { 'finalFantasyArena.ranked.losses': { $gt: 0 } },
                { 'finalFantasyArena.ranked.experience': { $gt: 0 } }] },
                { projection: { username: 1, role: 1, finalFantasyArenaTester: 1, 'finalFantasyArena.ranked': 1, 'finalFantasyArena.avatar.version': 1,
                    'finalFantasyArena.peak': 1, 'profile.avatarUrl': 1 } });
            found = cursor?.toArray ? await cursor.toArray() : [];
        } catch { found = []; }
        const players = found.filter(canPlay).map(user => ({ name: user.username, avatarUrl: playerAvatar(user), ...rankedOf(user),
            peak: user.finalFantasyArena?.peak || null }))
            .sort((a, b) => b.experience - a.experience || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));
        players.forEach((player, index) => {
            player.position = index + 1;
            const rank = Ranks.forLevel(player.level, Ladder.earnsTopRank(player.level, player.position));
            player.rank = rank.name;
            player.hat = rank.hat;
            player.top = rank.top;
            notePeak(player);
        });
        ladderCache = { at: now(), players };
        return players;
    }
    // The profile's accolades (kito, Dec 31): the highest level, the best ladder position and whether they were ever the
    // arena's number one, kept on the account (finalFantasyArena.peak) and raised whenever the ladder is read.
    function peakOf(stored, level = 1) {
        const peak = stored && typeof stored === 'object' ? stored : {};
        const position = Math.floor(Number(peak.position) || 0);
        return { level: Math.max(1, Math.floor(Number(peak.level) || 0), level), position: position > 0 ? position : null, top: peak.top === true };
    }
    function notePeak(player) {
        const before = peakOf(player.peak, 0);
        const after = { level: Math.max(before.level, player.level), position: before.position ? Math.min(before.position, player.position) : player.position,
            top: before.top || player.top === true };
        player.peak = after;
        if (after.level === before.level && after.position === before.position && after.top === before.top) return;
        Promise.resolve(getUsers()?.updateOne?.({ username: player.name }, { $set: { 'finalFantasyArena.peak': after } })).catch(() => {});
    }
    const ladderEntry = async name => (await ladder()).find(player => sameName(player.name, name)) || null;
    // The arena's number one: the real player highest on the ladder, once they're level 46 or higher (kito, Dec 30,
    // following Naruto-Arena). Their battles show the Crystal Sovereign rank hat.
    async function isTopPlayer(user) {
        return Boolean((await ladderEntry(user?.username))?.top);
    }
    // What character select's player card shows: rank, level and experience, record and streak.
    async function meOf(user, account) {
        const fresh = account || await getUsers()?.findOne?.({ username: user.username }) || user;
        const ranked = rankedOf(fresh);
        const entry = await ladderEntry(user.username);
        const rank = Ranks.forLevel(ranked.level, Boolean(entry?.top));
        const progress = Ladder.progressFor(ranked.experience);
        return { name: user.username, avatarUrl: playerAvatar(fresh), ...ranked, rank: rank.name, hat: rank.hat, top: rank.top, position: entry?.position || null,
            levelStart: progress.levelStart, nextLevelAt: progress.nextLevelAt, toNextLevel: progress.toNextLevel, percent: progress.percent,
            // When the player last reset their stats (Reset my stats), so the browser clears its practice record too.
            ...(resetAtOf(fresh) ? { statsResetAt: resetAtOf(fresh) } : {}) };
    }
    // The home page's lists: the ladder's top ten, the longest current win streaks and the longest streaks ever.
    async function leaders() {
        const players = await ladder();
        const row = player => ({ name: player.name, avatarUrl: player.avatarUrl, level: player.level, rank: player.rank, hat: player.hat,
            wins: player.wins, losses: player.losses, streak: player.streak, bestStreak: player.bestStreak, position: player.position });
        const byValue = key => players.filter(player => player[key] > 0).slice()
            .sort((a, b) => b[key] - a[key] || a.position - b.position).slice(0, 10).map(row);
        return { ladder: players.slice(0, 10).map(row), streaks: byValue('streak'), bestStreaks: byValue('bestStreak'), players: players.length };
    }
    function botProfile(account) {
        return { name: account.username, avatarUrl: avatarOf(account.avatarUrl), level: Ranks.botLevel(account.level),
            wins: Math.max(0, Number(account.wins) || 0), losses: Math.max(0, Number(account.losses) || 0), bot: true };
    }
    function randomTeam() {
        const pool = fighterIds().filter(id => id !== AstosTrial.FIGHTER);
        const team = [];
        while (team.length < 3) team.push(pool.splice(randomBytes(4).readUInt32LE(0) % pool.length, 1)[0]);
        return team;
    }
    const validTeam = team => Array.isArray(team) && team.length === 3 && new Set(team).size === 3 && team.every(id => fighterIds().includes(id));
    async function lockedFighter(user, team, freshAccount) {
        if (!launchState.released() && !team.includes(AstosTrial.FIGHTER)) return null;
        const account = freshAccount || await getUsers()?.findOne?.({ username: user.username }) || user;
        if (!launchState.released()) return AstosTrial.cleared(account) ? null : roster.find(fighter => fighter.id === AstosTrial.FIGHTER);
        return roster.find(fighter => team.includes(fighter.id) && !AccountMissions.canUse(account, fighter, rankedOf(account).level));
    }
    const lockedTeam = fighter => ({ status: 403, body: { error: fighter.id === AstosTrial.FIGHTER
        ? 'Defeat Astos in The Dark Elf trial before adding him to your team.'
        : `Unlock ${fighter.name} before adding them to your team.` } });


    function createMatch(mode, players, teams, competition = null) {
        const id = competition?.id ?? randomUUID();
        const match = {
            id, mode, players, teams, barrettSummons: players.map((player, side) =>
                teams[side].includes(BarrettSummons.FIGHTER) ? player.barrettSummon : null),
            seed: randomBytes(4).readUInt32LE(0), firstSide: randomBytes(1)[0] % 2,
            actions: [], createdAt: now(), turnStartedAt: now(), seen: players.map(() => now()), botPlaysAt: 0, result: null, finishedAt: 0,
        };
        // The characters as they are now (with the editor's changes, editor.cjs): a change saved mid-battle waits
        // for the next battle, so the server and both browsers keep replaying the same one.
        match.roster = JSON.parse(JSON.stringify(mode === AstosTrial.MODE ? AstosTrial.encounterRoster(roster) : roster));
        if (competition) match.competition = competition;
        match.game = E.replay(match);
        matches.set(id, match);
        players.forEach(player => { if (!player.bot) current.set(player.name, id); });
        scheduleBot(match);
        return match;
    }

    function scheduleBot(match) {
        const side = E.active(match.game);
        if (!match.players[side]?.bot || match.game.winner !== null) return;
        if (['practice', AstosTrial.MODE].includes(match.mode)) {
            match.botPlaysAt = match.turnStartedAt + 900;
            return;
        }
        const min = bots?.minTurnDelay ?? 15_000;
        const max = Math.max(min, bots?.maxTurnDelay ?? 40_000);
        match.botPlaysAt = Math.min(Math.max(now(), match.turnStartedAt) + min + Math.floor(Math.random() * (max - min + 1)), match.turnStartedAt + turnMs);
    }

    function record(match, action) {
        const events = E.applyTurn(match.game, action);
        const cinematic = events.findIndex(event => event.type === 'cast' && E.summonPresentation(event.cinematic));
        match.turnStartedAt = now();
        if (cinematic !== -1) {
            const { lead, duration } = E.summonPresentation(events[cinematic].cinematic);
            const earlierCasts = events.slice(0, cinematic).filter(event => event.type === 'cast').length;
            action.presentationAt = match.turnStartedAt + lead + Math.min(earlierCasts, 3) * 3500;
            action.presentationDuration = duration;
            match.turnStartedAt = action.presentationAt + duration;
        }
        match.actions.push(action);
        scheduleBot(match);
    }

    // Moves a battle on: the stand-in player's turn when it's due, a turn whose time ran out, a player who left.
    function advance(match) {
        if (match.game.winner === null && !match.competitionClosed) {
            const side = E.active(match.game);
            if (match.players[side].bot && now() >= match.botPlaysAt) {
                const { plan, payment } = match.mode === AstosTrial.MODE ? AstosTrial.plan(match.game) : E.botPlan(match.game, side);
                record(match, { exchanges: [], plan, payment });
            } else if (match.mode !== 'practice' && now() >= match.turnStartedAt + turnMs + TURN_GRACE_MS) {
                record(match, { exchanges: [], plan: [], payment: [], ...(match.competition ? { automatic: true } : {}) });
            }
            if (match.competition) {
                const offline = match.seen.map(time => now() - time > match.competition.graceMs);
                const expired = now() >= match.competition.deadline;
                if (match.game.winner === null && (offline.some(Boolean) || expired)) {
                    const loser = offline[0] === offline[1] ? null : offline.indexOf(true);
                    if (loser !== null) record(match, { surrender: loser, reason: 'disconnect' });
                    else match.competitionClosed = offline.every(Boolean) ? 'Both players disconnected.' : 'The battle reached its deadline.';
                }
            } else {
                match.players.forEach((player, index) => {
                    if (!player.bot && match.game.winner === null && now() - match.seen[index] > BATTLE_IDLE_MS) record(match, { surrender: index });
                });
            }
        }
        return settle(match);
    }

    async function settleUnlockPoints(match) {
        if (!MODES.includes(match.mode) || match.competition || match.result.unlockPoints) return;
        try {
            match.result.unlockPoints = await unlocks.award(match);
        } catch (error) {
            console.error('Fantasy Arena could not record Character Unlock Points:', error.message);
        }
    }

    async function settleMissions(match) {
        if (!launchState.released() || match.result.missionsRecorded || !MODES.includes(match.mode)) return;
        const users = getUsers();
        if (!users) return;
        try {
            for (const [side, player] of match.players.entries()) {
                if (!player.bot) await AccountMissions.record(users, player.name, match, side, account => rankedOf(account).level);
            }
            match.result.missionsRecorded = true;
        } catch (error) {
            console.error('Fantasy Arena could not save mission progress:', error.message);
        }
    }

    async function settleTrial(match) {
        if (match.result.trialRecorded || (!AstosTrial.qualifyingModes.has(match.mode) && match.mode !== AstosTrial.MODE)) return;
        const users = getUsers();
        if (!users) return;
        try {
            for (const [side, player] of match.players.entries()) {
                if (player.bot) continue;
                const account = await users.findOne({ username: player.name });
                await AstosTrial.record(users, account, match, side, rankedOf(account).level);
            }
            match.result.trialRecorded = true;
        } catch (error) {
            console.error('Fantasy Arena could not save Astos trial progress:', error.message);
        }
    }

    async function settleBarrettSummons(match) {
        if (match.result.barrettSummonsRecorded || !BarrettSummons.modes.has(match.mode)) return;
        const users = getUsers();
        if (!users) return;
        try {
            for (const [side, player] of match.players.entries()) {
                if (player.bot || !match.teams[side].includes(BarrettSummons.FIGHTER)) continue;
                const account = await users.findOne({ username: player.name });
                await BarrettSummons.record(users, account, match, side);
            }
            match.result.barrettSummonsRecorded = true;
        } catch (error) {
            console.error('Fantasy Arena could not save Barrett’s summon missions:', error.message);
        }
    }

    // A finished ranked battle: each real player's record and experience change once.
    async function settle(match) {
        if (match.game.winner === null) return;
        if (match.result) {
            await settleTrial(match);
            await settleBarrettSummons(match);
            await settleMissions(match);
            return settleUnlockPoints(match);
        }
        match.finishedAt = now();
        match.result = { winner: match.game.winner, changes: match.players.map(() => null) };
        if (match.competition) return;
        await settleTrial(match);
        await settleBarrettSummons(match);
        await settleMissions(match);
        if (match.mode === AstosTrial.MODE) return;
        // Every finished Ranked, Quick and Private battle goes to the character win rates (winrates.cjs), with
        // whether each side was a stand-in player.
        try {
            await saveResult?.({ mode: match.mode, winner: match.game.winner, endedAt: new Date(now()),
                sides: match.players.map((player, side) => ({ name: player.name, bot: Boolean(player.bot), team: match.teams[side].slice() })) });
        } catch { /* the battle still ends; only its win rate entry is missing */ }
        await settleUnlockPoints(match);
        if (match.mode !== 'ranked') return;
        const users = getUsers();
        await Promise.all(match.players.map(async (player, side) => {
            if (player.bot) return;
            const won = match.game.winner === side;
            const change = experienceChange(player.level, match.players[1 - side].level, won);
            const before = rankedOf(await users?.findOne?.({ username: player.name }));
            const streak = won ? Math.max(0, before.streak) + 1 : Math.min(0, before.streak) - 1;
            const after = { wins: before.wins + (won ? 1 : 0), losses: before.losses + (won ? 0 : 1),
                experience: Ladder.applyChange(before.experience, change), experienceVersion: Ladder.EXPERIENCE_VERSION,
                streak, bestStreak: Math.max(before.bestStreak, streak) };
            try {
                await users?.updateOne?.({ username: player.name }, { $set: { 'finalFantasyArena.ranked': after } });
            } catch { /* the result still shows; the record catches up next time */ }
            match.result.changes[side] = { experience: after.experience - before.experience, before: before.level, after: levelFor(after.experience),
                wins: after.wins, losses: after.losses, streak: after.streak };
            // Their guild's share of a gain, when their guild role earns it (social.cjs, kito Dec 31).
            if (after.experience > before.experience && onRankedExperience) {
                try {
                    const guild = await onRankedExperience(player.name, after.experience - before.experience);
                    if (guild > 0) match.result.changes[side].guildExperience = guild;
                } catch { /* the battle's result stands; the guild misses this share */ }
            }
        }));
        ladderCache = null;
    }

    function tidy() {
        for (const [name, entry] of waiting) if (now() - entry.seen > QUEUE_IDLE_MS) waiting.delete(name);
        for (const [name, invite] of invites) {
            if (now() - invite.seen > QUEUE_IDLE_MS) invites.delete(name);
            else if (now() - invite.sentAt > INVITE_MS) {
                invites.delete(name);
                notices.set(name, `${invite.to} didn't answer your invite.`);
            }
        }
        for (const [name, at] of seenAt) if (now() - at > FINISHED_MS) seenAt.delete(name);
        for (const [id, match] of matches) {
            if (!match.finishedAt || now() - match.finishedAt < FINISHED_MS) continue;
            matches.delete(id);
            for (const [name, matchId] of current) if (matchId === id) current.delete(name);
        }
    }

    // A waiting player whose bot wait has run out gets a stand-in player.
    function fillWithBot(name) {
        const entry = waiting.get(name);
        if (!entry || !botAccounts.length || now() - entry.queuedAt < (bots?.queueDelay ?? 20_000)) return;
        const account = botAccounts[randomBytes(4).readUInt32LE(0) % botAccounts.length];
        waiting.delete(name);
        createMatch(entry.mode, [entry.profile, botProfile(account)], [entry.team, randomTeam()]);
    }

    function view(name, match, withRoster = false) {
        const side = match.players.findIndex(player => !player.bot && player.name === name);
        return {
            id: match.id, mode: match.mode, side,
            ...(match.competition ? { competition: match.competition } : {}),
            // Who is a stand-in stays hidden, as in the other arenas.
            players: match.players.map(({ bot, barrettSummon, fatChocobo, ...player }) => player),
            barrettSummons: match.barrettSummons,
            fatChocobo: match.fatChocobo ?? match.barrettSummons?.map(summon => summon === 'fat-chocobo'),
            teams: match.teams, seed: match.seed, firstSide: match.firstSide, actions: match.actions, serverTime: now(),
            // The characters as they were when the match began, sent only when asked, so a page
            // opened before a character launched or was reworked can still replay the battle.
            ...(withRoster ? { roster: match.roster } : {}),
            winner: match.game.winner,
            turnEndsIn: match.mode === 'practice' ? null : match.game.winner === null ? Math.max(0, match.turnStartedAt + turnMs - now()) : 0,
            result: match.result && { winner: match.result.winner, change: match.result.changes[side],
                ...(match.result.unlockPoints ? { unlockPoints: match.result.unlockPoints[side] } : {}) },
        };
    }

    async function state(user, withRoster = false, readOnly = false) {
        const name = user.username;
        if (competitiveStore() && !inBattle(name)) await restoreCompetitive(name);
        fillWithBot(name);
        const entry = waiting.get(name);
        if (entry) entry.seen = now();
        const sent = invites.get(name);
        if (sent) sent.seen = now();
        const match = matches.get(current.get(name));
        if (match) {
            const side = match.players.findIndex(player => !player.bot && player.name === name);
            if (side >= 0) match.seen[side] = now();
            await advance(match);
            if (match.competition) await saveCompetitive(match);
        }
        const account = readOnly && !match?.result ? user
            : await getUsers()?.findOne?.({ username: user.username }) || user;
        const me = await meOf(user, account);
        return {
            me, unlocks: unlocks.publicWallet(account, me.level, now()),
            ...(launchState.released() ? { missions: AccountMissions.progressOf(account) } : {}),
            fatChocobo: BarrettSummons.progress(account),
            titan: BarrettSummons.titanProgress(account),
            astosTrial: AstosTrial.progress(account, roster.find(fighter => fighter.id === AstosTrial.FIGHTER)?.mission),
            queue: entry ? { mode: entry.mode, waited: now() - entry.queuedAt } : null,
            // Your own invite while you wait for an answer, and the invites other players have sent you.
            invite: sent ? { to: sent.to, waited: now() - sent.sentAt } : null,
            invites: [...invites.entries()].filter(([from, invite]) => sameName(invite.to, name) && from !== name)
                .map(([from, invite]) => ({ from, avatarUrl: invite.profile.avatarUrl, level: invite.profile.level,
                    wins: invite.profile.wins, losses: invite.profile.losses, waited: now() - invite.sentAt })),
            notice: takeNotice(name),
            match: match && !match.competitionClosed ? view(name, match, withRoster) : null,
        };
    }
    function takeNotice(name) {
        const text = notices.get(name) || null;
        notices.delete(name);
        return text;
    }

    async function startSolo(user, body) {
        const name = user.username;
        if (await competitiveBusy(name)) return competitionBlocked();
        if (inBattle(name)) return { status: 409, body: { error: 'You are already in a battle.' } };
        if (!validTeam(body?.team)) return { status: 400, body: { error: 'Pick three different characters.' } };
        const account = await getUsers()?.findOne?.({ username: name });
        if (!account) return { status: 503, body: { error: 'Practice is unavailable right now.' } };
        const locked = await lockedFighter(user, body.team, account);
        if (locked) return lockedTeam(locked);
        const mode = body.mode;
        if (!['practice', AstosTrial.MODE].includes(mode)) return { status: 400, body: { error: 'Pick Practice or the Astos trial.' } };
        if (mode === AstosTrial.MODE) {
            const mission = roster.find(fighter => fighter.id === AstosTrial.FIGHTER)?.mission;
            if (!Missions.rankEligible(mission, rankedOf(account).level) || !AstosTrial.progress(account, mission).ready) {
                return { status: 403, body: { error: 'Complete the qualifying win streak before entering the Astos trial.' } };
            }
        }
        waiting.delete(name);
        invites.delete(name);
        const opponent = { name: mode === AstosTrial.MODE ? 'Astos and the Piscodemons' : 'Computer',
            avatarUrl: 'art/avatar-computer.png', level: 1, wins: 0, losses: 0, bot: true };
        createMatch(mode, [profileOf(account), opponent], [body.team.slice(), mode === AstosTrial.MODE ? AstosTrial.TEAM : randomTeam()]);
        return { status: 200, body: await state(user) };
    }

    async function join(user, body) {
        const name = user.username;
        if (await competitiveBusy(name)) return competitionBlocked();
        const existing = matches.get(current.get(name));
        if (existing && existing.game.winner === null) return { status: 409, body: { error: 'You are already in a battle.' } };
        if (!MODES.includes(body?.mode)) return { status: 400, body: { error: 'Pick Ranked or Quick.' } };
        if (!validTeam(body?.team)) return { status: 400, body: { error: 'Pick three different characters.' } };
        const locked = await lockedFighter(user, body.team);
        if (locked) return lockedTeam(locked);
        current.delete(name);
        waiting.delete(name);
        invites.delete(name);
        const profile = await freshProfile(user);
        const other = [...waiting.entries()].find(([otherName, entry]) => otherName !== name && entry.mode === body.mode);
        if (other) {
            const [otherName, entry] = other;
            waiting.delete(otherName);
            createMatch(body.mode, [entry.profile, profile], [entry.team, body.team.slice()]);
        } else {
            waiting.set(name, { mode: body.mode, team: body.team.slice(), queuedAt: now(), seen: now(), profile });
        }
        return { status: 200, body: await state(user) };
    }

    async function freshProfile(user) {
        const fresh = await getUsers()?.findOne?.({ username: user.username }) || user;
        const profile = profileOf(fresh);
        if (await isTopPlayer(fresh)) profile.top = true;
        return profile;
    }

    // ---- Private battles ----
    const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Players you can invite: anyone who can open the arena (an administrator or an invited tester), found by part of
    // their name. With no name typed, the players who are on the arena right now.
    async function players(user, query) {
        const name = user.username;
        const text = String(query || '').trim().slice(0, 32);
        const users = getUsers();
        let found = [];
        if (users?.find) {
            const filter = isPublic() ? {} : { $or: [{ role: { $regex: '^\\s*admin\\s*$', $options: 'i' } }, { finalFantasyArenaTester: true }] };
            if (text) filter.username = { $regex: escapeRegex(text), $options: 'i' };
            else filter.username = { $in: [...seenAt.keys()].filter(isOnlineNow) };
            try {
                const cursor = users.find(filter, { projection: { username: 1, role: 1, finalFantasyArenaTester: 1, profile: 1, finalFantasyArena: 1 } });
                found = await (cursor.limit ? cursor.limit(50) : cursor).toArray();
            } catch { found = []; }
        }
        const list = found.filter(other => canPlay(other) && other.username && !sameName(other.username, name)).map(other => {
            const profile = profileOf(other);
            return { name: profile.name, avatarUrl: profile.avatarUrl, level: profile.level, wins: profile.wins, losses: profile.losses,
                online: isOnlineNow(other.username), inBattle: inBattle(other.username) };
        });
        const lower = text.toLowerCase();
        list.sort((a, b) => (b.name.toLowerCase() === lower) - (a.name.toLowerCase() === lower) || b.online - a.online
            || (b.name.toLowerCase().startsWith(lower)) - (a.name.toLowerCase().startsWith(lower)) || a.name.localeCompare(b.name));
        return { status: 200, body: { players: list.slice(0, SEARCH_LIMIT) } };
    }

    async function startPrivate(inviterName, invite, guestProfile, guestTeam) {
        invites.delete(inviterName);
        invites.delete(guestProfile.name);
        waiting.delete(inviterName);
        waiting.delete(guestProfile.name);
        current.delete(inviterName);
        current.delete(guestProfile.name);
        return createMatch('private', [invite.profile, guestProfile], [invite.team, guestTeam.slice()]);
    }

    async function invite(user, body) {
        const name = user.username;
        if (await competitiveBusy(name)) return competitionBlocked();
        if (inBattle(name)) return { status: 409, body: { error: 'You are already in a battle.' } };
        if (!validTeam(body?.team)) return { status: 400, body: { error: 'Pick three different characters.' } };
        const locked = await lockedFighter(user, body.team);
        if (locked) return lockedTeam(locked);
        const wanted = typeof body?.to === 'string' ? body.to.trim() : '';
        if (!wanted || wanted.length > 64 || sameName(wanted, name)) return { status: 400, body: { error: 'Pick another player to invite.' } };
        // Names are found whatever their capitals (AceHunterIce, acehunterice).
        const target = await getUsers()?.findOne?.({ username: wanted })
            || await getUsers()?.findOne?.({ username: { $regex: `^${escapeRegex(wanted)}$`, $options: 'i' } });
        if (!target || !canPlay(target)) return { status: 404, body: { error: `${wanted} can't play Fantasy Arena yet.` } };
        const to = target.username;
        if (await competitiveBusy(to)) return competitionBlocked();
        if (inBattle(to)) return { status: 409, body: { error: `${to} is in a battle right now. Try again when it's over.` } };
        waiting.delete(name);
        const profile = await freshProfile(user);
        // They already invited you: the battle starts now.
        const theirs = invites.get(to);
        if (theirs && sameName(theirs.to, name)) {
            await startPrivate(to, theirs, profile, body.team);
            return { status: 200, body: await state(user) };
        }
        current.delete(name);
        invites.set(name, { to, team: body.team.slice(), sentAt: now(), seen: now(), profile });
        return { status: 200, body: await state(user) };
    }

    async function accept(user, body) {
        const name = user.username;
        if (await competitiveBusy(name) || await competitiveBusy(body?.from)) return competitionBlocked();
        const from = typeof body?.from === 'string' ? body.from : '';
        const theirs = invites.get(from);
        if (!theirs || !sameName(theirs.to, name)) return { status: 404, body: { error: 'That invite has ended.', state: await state(user) } };
        if (inBattle(name)) return { status: 409, body: { error: 'You are already in a battle.' } };
        if (!validTeam(body?.team)) return { status: 400, body: { error: 'Pick three different characters to accept.' } };
        const locked = await lockedFighter(user, body.team);
        if (locked) return lockedTeam(locked);
        await startPrivate(from, theirs, await freshProfile(user), body.team);
        return { status: 200, body: await state(user) };
    }

    async function decline(user, body) {
        const from = typeof body?.from === 'string' ? body.from : '';
        const theirs = invites.get(from);
        if (theirs && sameName(theirs.to, user.username)) {
            invites.delete(from);
            notices.set(from, `${user.username} said no to a private battle.`);
        }
        return { status: 200, body: await state(user) };
    }

    const cleanTarget = target => (target && Number.isInteger(target.side) && Number.isInteger(target.slot) ? { side: target.side, slot: target.slot } : undefined);
    function cleanTurn(action) {
        if (!action || !Array.isArray(action.plan) || action.plan.length > 3 || !Array.isArray(action.payment) || action.payment.length > 20 ||
            !Array.isArray(action.exchanges || []) || (action.exchanges || []).length > 30) return null;
        return {
            exchanges: (action.exchanges || []).map(pair => [String(pair?.[0]), String(pair?.[1])]),
            plan: action.plan.map(entry => ({ slot: Number(entry?.slot), skill: Number(entry?.skill), target: cleanTarget(entry?.target), ...(cleanTarget(entry?.target2) ? { target2: cleanTarget(entry?.target2) } : {}) })),
            payment: action.payment.map(String),
        };
    }

    async function turn(user, body) {
        const name = user.username;
        if (competitiveStore() && !inBattle(name)) await restoreCompetitive(name);
        const match = matches.get(current.get(name));
        if (!match || match.id !== body?.match) return { status: 404, body: { error: 'That battle is over.' } };
        await advance(match);
        const side = match.players.findIndex(player => !player.bot && player.name === name);
        if (match.competitionClosed || match.game.winner !== null || E.active(match.game) !== side || match.actions.length !== body.revision) {
            return { status: 409, body: { error: 'The turn has moved on.', state: await state(user) } };
        }
        if (now() < match.turnStartedAt) return { status: 409, body: { error: 'The turn is still resolving.', state: await state(user) } };
        const action = cleanTurn(body.action);
        if (!action) return { status: 400, body: { error: 'That turn is not valid.' } };
        try {
            // Try it on a copy first, so a bad turn changes nothing.
            E.applyTurn(E.replay(match), action);
        } catch (error) {
            return { status: 400, body: { error: error.message || 'That turn is not valid.', state: await state(user) } };
        }
        record(match, match.competition ? { ...action, actor: side } : action);
        await settle(match);
        return { status: 200, body: await state(user) };
    }

    async function surrender(user, body) {
        if (competitiveStore() && !inBattle(user.username)) await restoreCompetitive(user.username);
        const match = matches.get(current.get(user.username));
        if (!match || match.id !== body?.match) return { status: 404, body: { error: 'That battle is over.' } };
        const side = match.players.findIndex(player => !player.bot && player.name === user.username);
        if (match.game.winner === null && !match.competitionClosed) record(match, { surrender: side });
        await settle(match);
        return { status: 200, body: await state(user) };
    }

    async function leave(user) {
        waiting.delete(user.username);
        invites.delete(user.username);
        const match = matches.get(current.get(user.username));
        if (match && match.game.winner !== null) current.delete(user.username);
        return { status: 200, body: await state(user) };
    }

    async function updateAvatar(user, body) {
        const image = body?.image;
        const users = getUsers();
        if (!users?.updateOne) return { status: 503, body: { error: 'Your avatar could not be saved right now.' } };
        let avatar = null;
        if (image !== null) {
            const prefix = 'data:image/jpeg;base64,';
            if (typeof image !== 'string' || image.length > AVATAR_LIMIT || !image.startsWith(prefix)) {
                return { status: 400, body: { error: 'Choose a valid avatar image.' } };
            }
            const encoded = image.slice(prefix.length);
            const bytes = Buffer.from(encoded, 'base64');
            if (bytes.length < 4 || bytes.toString('base64') !== encoded ||
                bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
                return { status: 400, body: { error: 'Choose a valid avatar image.' } };
            }
            avatar = { encoded, version: randomUUID() };
        }
        const update = avatar ? { $set: { 'finalFantasyArena.avatar': avatar } } : { $unset: { 'finalFantasyArena.avatar': '' } };
        let result;
        try {
            result = await users.updateOne({ username: user.username }, update, { timeoutMS: 8000 });
        } catch {
            return { status: 503, body: { error: 'Your avatar could not be saved right now. Try again.' } };
        }
        if (result?.matchedCount === 0) return { status: 404, body: { error: 'Player not found.' } };
        ladderCache = null;
        return { status: 200, body: { avatarUrl: playerAvatar({ ...user, finalFantasyArena: { avatar } }) } };
    }

    // Reset my stats (kito, Dec 30: "players should be able to reset their accounts stats whenever"). Only the
    // Ranked win/loss record, the win streak and the best streak go back to 0. Experience, level, missions and unlocked characters stay.
    // Not while queued, inviting or in a battle, so nobody sees an old record that is about to change.
    async function resetStats(user, body) {
        const name = user.username;
        if (body?.confirm !== true) return { status: 400, body: { error: 'Confirm the reset first.' } };
        if (inBattle(name)) return { status: 409, body: { error: 'Finish your battle first.' } };
        if (waiting.has(name) || invites.has(name)) return { status: 409, body: { error: 'Leave the queue or cancel your invite first.' } };
        const users = getUsers();
        if (!users?.updateOne) return { status: 503, body: { error: 'Your stats can\'t be reset right now.' } };
        await users.updateOne({ username: name }, { $set: { 'finalFantasyArena.ranked.wins': 0, 'finalFantasyArena.ranked.losses': 0,
            'finalFantasyArena.ranked.streak': 0, 'finalFantasyArena.ranked.bestStreak': 0, 'finalFantasyArena.statsResetAt': new Date(now()) } });
        return { status: 200, body: await state(user) };
    }

    let queue = Promise.resolve();
    const serial = work => { const run = queue.then(work); queue = run.catch(() => {}); return run; };

    const competitionBlocked = () => ({ status: 409, body: { error: 'Your tournament is active. Return to Tournaments to play.' } });

    function recoverCompetitive(saved) {
        const { _id, version, open, ...match } = saved;
        match.game = E.replay(match);
        match.storageVersion = version;
        matches.set(match.id, match);
        if (open) match.players.forEach(player => current.set(player.name, match.id));
        return match;
    }

    async function restoreCompetitive(name) {
        const saved = await competitiveStore().findOne({ players: { $elemMatch: { name } }, open: true });
        if (!saved) return;
        if (!matches.has(saved.id)) recoverCompetitive(saved);
        else current.set(name, saved.id);
    }

    async function saveCompetitive(match) {
        const { game, storageVersion, ...fields } = match;
        const store = competitiveStore();
        const snapshot = { ...fields, open: game.winner === null && !match.competitionClosed, version: (storageVersion ?? 0) + 1 };
        try {
            if (storageVersion === undefined) await store.insertOne({ _id: match.id, ...snapshot });
            else if (!(await store.replaceOne({ _id: match.id, version: storageVersion }, { _id: match.id, ...snapshot })).modifiedCount) {
                throw new Error('The tournament battle changed. Refresh and try again.');
            }
            match.storageVersion = snapshot.version;
        } catch (error) {
            matches.delete(match.id);
            match.players.forEach(player => { if (current.get(player.name) === match.id) current.delete(player.name); });
            throw error;
        }
    }

    async function syncCompetitive(competition) {
        const store = competitiveStore();
        let match = matches.get(competition.id);
        if (!match) {
            const saved = await store.findOne({ _id: competition.id });
            if (saved) match = recoverCompetitive(saved);
            else {
                // Previously locked tournament teams can reference a fighter removed since registration.
                // Send these matchups to review; existing battles keep their saved roster and finish normally.
                if (!competition.teams.every(validTeam)) {
                    return { id: competition.id, ended: true, void: true, reason: 'A locked team contains an unavailable character.' };
                }
                if (competition.players.some(inBattle)) return null;
                const users = await Promise.all(competition.players.map(username => getUsers().findOne({ username })));
                if (!users.every(canPlay)) return null;
                for (const [side, team] of competition.teams.entries()) {
                    if (await lockedFighter(users[side], team, users[side])) {
                        return { id: competition.id, ended: true, void: true, reason: 'A locked team contains a character the player has not unlocked.' };
                    }
                }
                match = createMatch('tournament', users.map(profileOf), competition.teams, competition);
                match.players.forEach(player => { waiting.delete(player.name); invites.delete(player.name); });
                await saveCompetitive(match);
            }
        }
        const actionsBefore = match.actions.length;
        await advance(match);
        if (actionsBefore !== match.actions.length || match.competitionClosed && !match.finishedAt) {
            if (match.competitionClosed) match.finishedAt = now();
            await saveCompetitive(match);
        }
        if (match.competitionClosed) return { id: match.id, ended: true, void: true, reason: match.competitionClosed };
        if (match.game.winner === null) return { id: match.id, ended: false };
        const last = match.actions.at(-1);
        return { id: match.id, ended: true, winner: match.players[match.game.winner]?.name ?? null,
            legitimate: last?.surrender === undefined && [0, 1].every(side => match.actions.some(action => action.actor === side && action.plan.length)),
            reason: last?.reason ?? (last?.surrender === undefined ? 'combat' : 'surrender') };
    }

    async function cancelCompetitive(event) {
        for (const entry of event.rounds.flat().filter(entry => entry.matchId)) {
            const match = matches.get(entry.matchId) ?? await competitiveStore().findOne({ _id: entry.matchId, open: true }).then(saved => saved && recoverCompetitive(saved));
            if (!match || match.game.winner !== null || match.competitionClosed) continue;
            match.competitionClosed = 'The tournament was cancelled.';
            match.finishedAt = now();
            await saveCompetitive(match);
        }
    }

    async function playerProfile(user) {
        const [me, history] = await Promise.all([meOf(user), getPlayerHistory?.(user.username)]);
        const ranked = await ladder();
        const closest = (a, b) => Math.abs(a.level - me.level) - Math.abs(b.level - me.level)
            || Math.abs(a.experience - me.experience) - Math.abs(b.experience - me.experience)
            || a.name.localeCompare(b.name);
        const similar = ranked.filter(player => !sameName(player.name, me.name)).sort(closest).slice(0, 6);
        // Give newcomers peers even if few accounts have played Ranked.
        if (similar.length < 6 || me.level === 1) {
            const names = [me.name, ...similar.map(player => player.name)];
            const newcomers = await getUsers()?.find?.({
                username: { $nin: names }, 'finalFantasyArena.ranked.experience': { $not: { $gt: 0 } },
                ...(!isPublic() && { $or: [{ role: 'admin' }, { finalFantasyArenaTester: true }] }),
            }, { projection: { username: 1, role: 1, finalFantasyArenaTester: 1, 'finalFantasyArena.ranked': 1,
                'finalFantasyArena.avatar.version': 1, 'profile.avatarUrl': 1 } }).sort({ username: 1 }).limit(6).toArray();
            for (const peer of newcomers || []) {
                if (!canPlay(peer) || names.some(name => sameName(name, peer.username))) continue;
                const entry = rankedOf(peer);
                similar.push({ name: peer.username, avatarUrl: playerAvatar(peer), ...entry,
                    rank: Ranks.forLevel(entry.level).name });
            }
        }
        return { status: 200, body: { me, history: history ?? null, similar: similar.sort(closest).slice(0, 6).map(player => ({
            name: player.name, avatarUrl: player.avatarUrl, level: player.level, rank: player.rank, online: isOnlineNow(player.name),
        })) } };
    }

    function readBody(req) {
        if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
        return new Promise(resolve => {
            let text = '';
            let tooLarge = false;
            req.on('data', chunk => {
                if (tooLarge) return;
                text += chunk;
                if (text.length > 20_000) { tooLarge = true; text = ''; }
            });
            req.on('end', () => { try { resolve(JSON.parse(text || '{}')); } catch { resolve({}); } });
            req.on('error', () => resolve({}));
        });
    }

    async function handler(req, res) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
        try {
            const user = await resolveUser(req);
            if (!canPlay(user)) return send(user ? 403 : 401, { error: 'Sign in with an account that can play Fantasy Arena.' });
            const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
            if (req.method === 'GET' && path === '/profile') {
                seenAt.set(user.username, now());
                const profile = await playerProfile(user);
                return send(profile.status, profile.body);
            }
            const avatarPath = /^\/avatars\/([^/]+)$/.exec(path);
            if (avatarPath && ['GET', 'HEAD'].includes(req.method)) {
                res.setHeader('Vary', 'Cookie');
                const target = await getUsers()?.findOne?.({ username: decodeURIComponent(avatarPath[1]) },
                    { projection: { role: 1, finalFantasyArenaTester: 1, 'finalFantasyArena.avatar': 1 } });
                const avatar = target?.finalFantasyArena?.avatar;
                if (!canPlay(target) || !avatar?.encoded) return send(404, { error: 'Avatar not found.' });
                const requestedVersion = new URL(req.url, 'http://localhost').searchParams.get('v');
                if (requestedVersion === avatar.version) res.setHeader('Cache-Control', 'private, max-age=86400');
                res.setHeader('Content-Type', 'image/jpeg');
                res.setHeader('X-Content-Type-Options', 'nosniff');
                res.end(req.method === 'HEAD' ? undefined : Buffer.from(avatar.encoded, 'base64'));
                return;
            }
            const body = req.method === 'POST' ? await readBody(req) : {};
            if (req.method === 'POST' && path === '/avatar') {
                const updated = await updateAvatar(user, body);
                return send(updated.status, updated.body);
            }
            const result = await serial(async () => {
                seenAt.set(user.username, now());
                tidy();
                if (req.method === 'GET' && path === '/state') return { status: 200, body: await state(user, new URL(req.url, 'http://localhost').searchParams.get('roster') === '1', true) };
                if (req.method === 'POST' && path === '/queue') return join(user, body);
                if (req.method === 'POST' && path === '/solo') return startSolo(user, body);
                if (req.method === 'POST' && path === '/unlock-character') {
                    if (req.headers?.['sec-fetch-site'] === 'cross-site') return { status: 403, body: { error: 'Unlock characters from Fantasy Arena.' } };
                    return unlocks.buy(user, roster.find(fighter => fighter.id === body?.id));
                }
                if (req.method === 'POST' && path === '/barrett-summon') {
                    if (req.headers?.['sec-fetch-site'] === 'cross-site') return { status: 403, body: { error: 'Select your summon from Fantasy Arena.' } };
                    const equipped = await BarrettSummons.equip(getUsers(), user, body?.summon);
                    if (equipped.status === 200) {
                        const selected = equipped.body.fatChocobo.summon;
                        const queued = waiting.get(user.username);
                        const invite = invites.get(user.username);
                        if (queued) queued.profile.barrettSummon = selected;
                        if (invite) invite.profile.barrettSummon = selected;
                    }
                    return equipped;
                }
                if (req.method === 'POST' && path === '/turn') return turn(user, body);
                if (req.method === 'POST' && path === '/surrender') return surrender(user, body);
                if (req.method === 'POST' && path === '/leave') return leave(user);
                if (req.method === 'GET' && path === '/ladder') return { status: 200, body: { ...(await leaders()), me: await meOf(user) } };
                if (req.method === 'GET' && path === '/players') return players(user, new URL(req.url, 'http://localhost').searchParams.get('q'));
                if (req.method === 'POST' && path === '/invite') return invite(user, body);
                if (req.method === 'POST' && path === '/accept') return accept(user, body);
                if (req.method === 'POST' && path === '/decline') return decline(user, body);
                if (req.method === 'POST' && path === '/reset-stats') return resetStats(user, body);
                return { status: 404, body: { error: 'Not found.' } };
            });
            return send(result.status, result.body);
        } catch (error) {
            return send(503, { error: 'Matchmaking is unavailable right now.' });
        }
    }
    handler.levelFor = levelFor;
    handler.competition = {
        busy: name => serial(() => inBattle(name) || waiting.has(name) || invites.has(name)),
        sync: competition => serial(() => syncCompetitive(competition)),
        cancel: event => serial(() => cancelCompetitive(event)),
    };
    // Player profiles (social.cjs): another player's card (rank, level, record, accolades) and whether they're online.
    handler.cardOf = async user => {
        const card = await meOf(user);
        delete card.statsResetAt;
        const entry = await ladderEntry(user.username);
        const fresh = await getUsers()?.findOne?.({ username: user.username }, { projection: { 'finalFantasyArena.peak': 1 } });
        card.peak = peakOf(entry?.peak || fresh?.finalFantasyArena?.peak, card.level);
        if (entry?.position) card.peak.position = card.peak.position ? Math.min(card.peak.position, entry.position) : entry.position;
        if (card.top) card.peak.top = true;
        card.peak.rank = Ranks.forLevel(card.peak.level, card.peak.top).name;
        card.online = isOnlineNow(user.username);
        card.inBattle = inBattle(user.username);
        return card;
    };
    handler.isOnline = name => isOnlineNow(name);
    handler.inBattle = name => inBattle(name);
    handler.forgetLadder = () => { ladderCache = null; };
    // Arena Chat (arena-chat.cjs): the player's live battle and its human players, for the private match room.
    // Battles against stand-in players have one human, so they get no room.
    handler.chatMatchFor = username => {
        const id = [...current.entries()].find(([name]) => sameName(name, username))?.[1];
        const match = matches.get(id);
        if (!match || match.competitionClosed || match.game.winner !== null) return null;
        return { matchId: match.id, members: match.players.filter(player => !player.bot).map(player => player.name) };
    };
    return handler;
};
module.exports.levelFor = levelFor;
module.exports.experienceChange = experienceChange;
module.exports.tournamentProfile = user => ({ name: user.username, level: rankedOf(user).level, avatar: playerAvatar(user) });

module.exports.purchasedCharacters = user => {
    const purchased = createCharacterUnlocks.publicWallet(user, rankedOf(user).level, Date.now()).purchased;
    return AstosTrial.cleared(user) ? [...new Set([...purchased, AstosTrial.FIGHTER])] : purchased;
};
