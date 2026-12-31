'use strict';

const express = require('express');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const path = require('node:path');
const { buildShinobiBattlePage } = require('./shinobi-battle-page.cjs');
const createShinobiBotPlayers = require('./shinobi-bot-players.cjs');
const chatMaxLength = 240;
const chatMinInterval = 900;
const chatHistoryLimit = 50;

const characterCost = 100;
// Characters cost 25 more points for every rank above Genin that their unlock requires.
const characterPriceStep = 25;
const priceForRank = rank => characterCost + characterPriceStep * Math.max(0, rank - 1);
// Characters from a rank above the player's own can still be bought, for 75 more points per rank above.
const rankGapSurcharge = 75;
const startingPoints = 1000;
// Points for every finished match. Ranked pays the most; quick and private games pay the same.
const matchPoints = {
    ranked: { win: 15, loss: 5 },
    quick: { win: 5, loss: 1 },
    private: { win: 5, loss: 1 },
};
// A player who surrenders again straight after surrendering their last match: both players only get this.
const repeatSurrenderPoints = 1;
// Quick and private results are only kept long enough to never pay the same match twice.
const casualMatchMemory = 50;
// How each player's last game against their most recent opponents ended, so two players taking turns
// surrendering to each other only get 1 point each. Older opponents drop off the list.
const opponentMemory = 20;
// Ten ranks, one every 5 levels; the six Kage with the most experience get their own titles.
const ranks = [
    ['Academy Student', 1], ['Genin', 6], ['Chuunin', 11], ['Missing-Nin', 16], ['ANBU', 21],
    ['Jounin', 26], ['Sannin', 31], ['Jinchuuriki', 36], ['Akatsuki', 41], ['Kage', 46],
];
// Levels and experience follow the table and win and loss amounts every arena shares (ladder-levels.cjs, kito Dec 30,
// following Naruto-Arena's rules): level 2 at 200 experience, level 50 at 50,000, a win worth 15 to 600 and a loss
// 0 to 600 by the level gap. Experience keeps counting past level 50 for ladder placement.
const Ladder = require('./ladder-levels.cjs');
const maxLevel = Ladder.MAX_LEVEL;
const costOfLevel = Ladder.experienceToLevelUp;
const maxExperience = Ladder.MAX_EXPERIENCE;
const levelFor = Ladder.levelFor;
const experienceChange = Ladder.experienceChange;
// Totals saved before Dec 30 used Shinobi's old table: they move to the new one at the same level (experienceVersion 2
// marks a new-table total). Accounts from before levels existed count their record as even-level games under the old
// table (+250 a win, -75 a loss).
const experienceOf = ranked => ranked?.experienceVersion === Ladder.EXPERIENCE_VERSION
    ? Ladder.applyChange(ranked.experience, 0)
    : Ladder.convertOldExperience(Number.isFinite(ranked?.experience) ? ranked.experience
        : (ranked?.wins ?? 0) * 250 - (ranked?.losses ?? 0) * 75, 'shinobi');
// Titles (and hats) for the #1 to #6 Kage on the ladder; every other Kage is "Kage" with the Kage hat.
const topKageTitles = ['Ten-Tails Jinchuuriki', 'Hokage', 'Tsuchikage', 'Raikage', 'Mizukage', 'Kazekage'];
const rankIndexFor = level => ranks.findLastIndex(([, minimum]) => level >= minimum);

const { durationMs } = require('./scripts/battle-clock');
const fighterContentFiles = [
    'madara-content.js', 'guy-content.js', 'twin-dragons-guy-content.js', 'darui-content.js', 'kage-content.js',
    'torune-content.js', 'gate-lee-content.js', 'obito-content.js', 'rehabilitated-obito-content.js',
    'goofy-tobi-content.js', 'chiriku-content.js', 'anbu-captains-content.js', 'ten-tailed-obito-content.js',
    'monster-kakuzu-content.js', 'kakashi-shippuden-content.js', 'fukasaku-shima-content.js', 'white-snake-orochimaru-content.js', 'eight-headed-serpent-content.js', 'rinnegan-madara-content.js', 'sharingan-madara-content.js', 'pakura-rework-content.js',
    'balance-pass-content.js', 'neji-rework-content.js', 'reaper-of-death-content.js', 'drunken-lee-rework-content.js', 'hidan-rework-content.js', 'mangekyou-sasuke-rework-content.js', 'akatsuki-sasuke-content.js',
    'puppeteer-chiyo-content.js', 'ten-puppets-chiyo-content.js', 'kazekage-sasori-content.js',
    'true-form-sasori-content.js', 'shukaku-content.js', 'matatabi-content.js', 'isobu-content.js', 'son-goku-content.js', 'kokuo-content.js', 'saiken-content.js', 'chomei-content.js', 'gyuki-content.js', 'kurama-content.js', 'kurama-chakra-mode-ii-naruto-content.js', 'gedo-mazo-content.js', 'juubi-content.js', 'might-guy-8th-gate-content.js', 'kinkaku-kyuubi-content.js', 'kushimaru-rework-content.js', 'battle-faces-content.js',
    'ameyuri-ringo-content.js', 'preta-path-rework-content.js', 'war-chouza-content.js', 'hiashi-rework-content.js',
    'orochimaru-horde-content.js', 'hachibi-bee-defense-content.js', 'retired-fighters.js',
];

module.exports = function shinobiRouter(directory, requireSession, getUsers, bots = null, turnDurationMs = durationMs, getMatches = () => null, requirePageSession = requireSession, getCollection = () => null,
    resolveViewer = async () => null, tournamentLocked = async () => false) {
    for (const module of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...fighterContentFiles, 'character-names.js', 'character-edits.js', 'made-characters.js',
        'combat-kits.js', 'combat.js', 'match-protocol.js', 'missions.js']) {
        require(path.join(directory, module));
    }
    const engine = globalThis.ShinobiCombat;
    const protocol = globalThis.ShinobiMatchProtocol;
    const router = express.Router();
    const accounts = new Map();
    const games = new Map();
    const missionById = new Map(globalThis.shinobiMissions.map(mission => [mission.id, mission]));
    const { missionOnlyCharacters, progressKey } = globalThis.ShinobiMissions;
    const missionProgressById = new Map(missionById);
    const characterUnlocks = new Map();
    const missionRanks = {};
    // The mission tables. Built again when the Character Maker launches or takes out a character with an unlock
    // mission (each table keeps its identity: other parts hold them).
    function indexMissions() {
    for (const table of [missionById, missionProgressById, characterUnlocks]) table.clear();
    for (const key of Object.keys(missionRanks)) delete missionRanks[key];
    for (const mission of globalThis.shinobiMissions) missionById.set(mission.id, mission);
    for (const [key, mission] of missionById) missionProgressById.set(key, mission);
    for (const mission of missionById.values()) {
        const rank = globalThis.ShinobiMissions.rankOf(mission);
        if (mission.progressKey) missionProgressById.set(mission.progressKey, mission);
        if (mission.unlocks.length) missionRanks[mission.id] = ranks[rank][0];
        for (const id of mission.unlocks) {
            // Only the newest characters still need unlocking; everyone owns the rest.
            if (!globalThis.ShinobiMissions.newCharacters.has(id)) continue;
            const unlock = characterUnlocks.get(id);
            if (unlock) {
                unlock.missions.push(progressKey(mission));
                unlock.rank = Math.min(unlock.rank, rank);
            } else {
                characterUnlocks.set(id, { rank, missions: [progressKey(mission)] });
            }
        }
    }
    }
    indexMissions();
    const offers = new Map([...characterUnlocks].filter(([id]) => !missionOnlyCharacters.has(id)));
    // Paired fighters (Fukasaku (S) and Shima (S)) are bought together, for twice a normal character's price.
    for (const [id, offer] of offers) {
        offer.pair = engine.pairOf(id);
        offer.price = priceForRank(offer.rank) * (offer.pair ? 2 : 1);
        if (offer.pair) offer.pairName = globalThis.shinobiRoster.roster.find(fighter => fighter.id === offer.pair)?.name ?? null;
    }

    function getEconomy(arena = {}) {
        const purchased = arena.purchasedCharacters ?? [];
        const ranked = { wins: arena.ranked?.wins ?? 0, losses: arena.ranked?.losses ?? 0 };
        ranked.experience = experienceOf(arena.ranked);
        const level = levelFor(ranked.experience);
        // What each purchase cost. Purchases from before prices varied by rank have no record and cost 100.
        const paid = new Map((arena.purchaseLog ?? []).map(entry => [entry.id, entry.price]));
        const spent = purchased.reduce((sum, id) => sum + (Number.isFinite(paid.get(id)) ? paid.get(id) : characterCost), 0);
        return { points: startingPoints + (arena.earnedPoints ?? 0) - spent,
            purchased, rank: ranks[rankIndexFor(level)][0], rankIndex: rankIndexFor(level), level, ranked };
    }
    // What a character costs this player: the price at its rank, plus 75 for every rank it is above the player's
    // (paired fighters, bought together, cost twice that).
    function priceFor(offer, rankIndex) {
        return (priceForRank(offer.rank) + rankGapSurcharge * Math.max(0, offer.rank - rankIndex)) * (offer.pair ? 2 : 1);
    }
    // Every character this player can buy, with their own price, for the in-game store.
    function offersFor(rankIndex) {
        return Object.fromEntries([...offers].map(([id, offer]) => [id, {
            rank: ranks[offer.rank][0], level: ranks[offer.rank][1], mission: offer.missions[0],
            price: priceFor(offer, rankIndex), basePrice: offer.price, pair: offer.pair, pairName: offer.pairName,
        }]));
    }

    // Everyone with a ranked record, best first: most experience, then most wins, fewest losses, name.
    async function rankedPlayers() {
        const users = getUsers();
        if (typeof users?.find !== 'function') return [];
        const found = await users.find({ $or: [
            { 'shinobiArena.ranked.wins': { $gt: 0 } }, { 'shinobiArena.ranked.losses': { $gt: 0 } },
            { 'shinobiArena.ranked.experience': { $gt: 0 } },
        ] }, { projection: { username: 1, shinobiArena: 1, 'profile.avatarUrl': 1, 'profile.clan': 1 } }).toArray();
        // The stand-in players (computer opponents) sit on the ladder too, by their experience like anyone
        // else. A bot whose name a real account has taken stays off it.
        const taken = new Set(await takenBotNames());
        const everyone = found.concat(botList().filter(bot => !taken.has(bot.usernameLower)));
        const players = everyone.map(user => ({ user, ranked: getEconomy(user.shinobiArena).ranked }))
            .sort((a, b) => b.ranked.experience - a.ranked.experience || b.ranked.wins - a.ranked.wins ||
                a.ranked.losses - b.ranked.losses || a.user.username.localeCompare(b.user.username));
        return players;
    }
    // The six best Kage (by experience) each get their own title and hat.
    async function kageTitles() {
        const kage = (await rankedPlayers()).filter(entry => !entry.user.bot && levelFor(entry.ranked.experience) >= ranks.at(-1)[1]);
        return new Map(kage.slice(0, topKageTitles.length).map((entry, index) => [entry.user.username, topKageTitles[index]]));
    }

    async function playerEconomy(user) {
        const economy = getEconomy(user?.shinobiArena);
        if (economy.rank === 'Kage') economy.rank = (await kageTitles()).get(user.username) ?? 'Kage';
        return economy;
    }

    // What the Naruto-Arena layout shows about a player: avatar, clan and ladder position.
    function publicAvatar(user) {
        const avatar = user?.profile?.avatarUrl;
        return typeof avatar === 'string' && /^(?:https?:\/\/|\/?assets\/|\/shinobi\/catalog\/art\/)/i.test(avatar)
            ? avatar.startsWith('assets/') ? '/' + avatar : avatar : undefined;
    }
    function clanLabel(user) {
        const clan = user?.profile?.clan;
        const label = clan && (clan.abbreviation || clan.name);
        return typeof label === 'string' && label.trim() ? label.trim().slice(0, 24) : undefined;
    }
    function botList() {
        return botPlayers.list();
    }
    // Bot names that a real account also uses (checked every few minutes): those bots stay off the ladder
    // and their profile links open the real player.
    let takenNames = { at: 0, names: [] };
    async function takenBotNames() {
        const users = getUsers();
        if (typeof users?.find !== 'function' || !botList().length) return [];
        if (Date.now() - takenNames.at < 5 * 60_000) return takenNames.names;
        try {
            const found = await users.find({ usernameLower: { $in: botList().map(bot => bot.usernameLower) } },
                { projection: { usernameLower: 1, username: 1 } }).toArray();
            takenNames = { at: Date.now(), names: found.map(user => String(user.usernameLower ?? user.username).toLowerCase()) };
        } catch {
            return takenNames.names;
        }
        return takenNames.names;
    }
    async function ladderRank(ranked, username) {
        if (!ranked || ranked.wins + ranked.losses === 0) return undefined;
        try {
            const index = (await rankedPlayers()).findIndex(entry => entry.user.username === username);
            return index < 0 ? undefined : index + 1;
        } catch {
            return undefined;
        }
    }

    // Admins own every character, mission-only ones included.
    const hasAdminUnlock = user => String(user?.role ?? '').trim().toLowerCase() === 'admin';
    function ownsCharacter(user, id) {
        const unlock = characterUnlocks.get(id);
        const arena = user?.shinobiArena;
        return !unlock || (offers.has(id) && arena?.purchasedCharacters?.includes(id)) ||
            unlock.missions.some(mission => arena?.missions?.completed?.includes(mission));
    }

    const waitingLimit = 60_000;
    const matchLimit = 30 * 60_000;

    function expire() {
        const now = Date.now();
        for (const [username, entry] of accounts) {
            if (!entry.match && now - entry.seen > waitingLimit) accounts.delete(username);
        }
        for (const [id, match] of games) {
            if (now - match.seen <= matchLimit) continue;
            games.delete(id);
            for (const player of match.players) if (accounts.get(player)?.match === id) accounts.delete(player);
        }
    }

    let commands = Promise.resolve();
    function serialize(handler) {
        return (req, res, next) => {
            const command = commands.then(() => {
                expire();
                return handler(req, res);
            });
            commands = command.catch(() => {});
            return command.catch(next);
        };
    }

    function forgetMatch(id) {
        games.delete(id);
        for (const [username, entry] of accounts) {
            if (entry.match === id) accounts.delete(username);
        }
    }

    async function persistMatch(id, match, force = false) {
        const collection = getMatches();
        if (!collection || (!force && match.seen - match.persistedSeen < 30_000)) return;
        const { players, playerRanks, teams, seed, mode, bot, actions, forfeit, seen, turnExpiresAt,
            botPlaysAt, departed, settled, reward = null, createdAt, chat = [] } = match;
        const document = {
            players, playerRanks, teams, seed, mode, bot, actions, forfeit, seen, turnExpiresAt,
            botPlaysAt: botPlaysAt ?? null, departed, chat, settled: Boolean(settled), reward, createdAt,
            expiresAt: new Date(seen + matchLimit),
            storageVersion: (match.storageVersion ?? 0) + 1,
        };
        try {
            if (match.storageVersion === undefined) {
                await collection.insertOne({ _id: id, ...document });
            } else {
                const result = await collection.updateOne(
                    { _id: id, storageVersion: match.storageVersion }, { $set: document },
                );
                if (!result.matchedCount) throw new Error('Shinobi match revision changed during persistence.');
            }
        } catch (error) {
            forgetMatch(id);
            throw error;
        }
        match.storageVersion = document.storageVersion;
        match.persistedSeen = seen;
    }

    async function restoreEntry(username) {
        const existing = accounts.get(username);
        if (existing) return existing;
        const collection = getMatches();
        if (!collection) return existing;
        const saved = await collection.findOne({
            players: username, departed: { $ne: username }, expiresAt: { $gt: new Date() },
        }, { sort: { createdAt: -1 } });
        if (!saved) return existing;
        const side = saved.players.indexOf(username);
        if (side < 0 || (saved.bot && side === 1)) return existing;
        const match = games.get(saved._id) ?? {
            ...saved, game: protocol.rebuild(saved), persistedSeen: saved.seen,
        };
        games.set(saved._id, match);
        const entry = { match: saved._id, side, mode: match.mode, seen: match.seen };
        accounts.set(username, entry);
        return entry;
    }

    function displayedPlayerName(match, side) {
        const username = match.players[side];
        return match.bot && side === 1 ? username.replace(/ \(Bot\)$/i, '') : username;
    }

    function response(entry) {
        if (!entry.match) return { waiting: true, mode: entry.mode, code: entry.code, targetUsername: entry.targetUsername };
        const match = games.get(entry.match);
        return {
            id: entry.match, side: entry.side, players: match.players.map((_, side) => displayedPlayerName(match, side)),
            playerRanks: match.playerRanks, teams: match.teams, seed: match.seed,
            actions: match.actions, forfeit: match.forfeit, winner: match.game.winner, mode: match.mode,
            chat: match.chat ?? [], chatEnabled: !match.bot && match.game.winner === null,
            turnDurationMs, turnExpiresAt: match.game.winner === null ? match.turnExpiresAt : null, serverNow: Date.now(),
            revision: match.actions.length + Number(match.forfeit !== null),
        };
    }

    function checkTeam(team) {
        return engine.validTeam(team);
    }

    async function createMatch(players, playerRanks, teams, mode, bot = false, id = randomUUID()) {
        const seed = randomBytes(4).readUInt32LE(0);
        const createdAt = Date.now();
        const match = { players, playerRanks, teams, seed, mode, bot, actions: [], forfeit: null, departed: [],
            createdAt, seen: createdAt, turnExpiresAt: createdAt + turnDurationMs, game: engine.create(teams, protocol.random(seed)) };
        await persistMatch(id, match, true);
        games.set(id, match);
        return id;
    }

    async function addQueueBot(username, entry) {
        if (!bots || entry.mode === 'private' || Date.now() - entry.queuedAt < bots.queueDelay) return;
        const id = randomUUID();
        const team = engine.randomTeam();
        // The computer opponent plays as one of the stand-in players, with that player's rank.
        const level = botProfile(botAccount(id))?.level;
        const rank = level ? ranks[rankIndexFor(level)][0] : ranks[0][0];
        Object.assign(entry, { match: await createMatch([username, `${bots.name(id)} (Bot)`],
            [entry.rank, rank], [entry.team, team], entry.mode, true, id), side: 0 });
    }
    // The stand-in player behind a computer opponent (the same one every time for a match): their Shinobi
    // account's level, record and avatar, as their profile and the ladder show them.
    function botAccount(id) {
        return bots ? botPlayers.find(bots.name(id)) : null;
    }
    function botProfile(user) {
        if (!user) return undefined;
        const { level, ranked } = getEconomy(user.shinobiArena);
        return { level, ranked: { wins: ranked.wins, losses: ranked.losses }, avatarUrl: publicAvatar(user) };
    }

    function playBotTurn(match) {
        if (!match.bot || match.game.winner !== null || engine.active(match.game) !== 1 ||
            Date.now() < match.botPlaysAt) return;
        const game = match.game;
        const moves = [];
        const candidates = game.teams[1].flatMap(unit => [0, 1, 2, 3].flatMap(skill =>
            engine.options(game, unit, skill).map(target => {
                const { description } = engine.skillFor(game, unit, skill);
                const enemy = target === 'all enemies' || (Array.isArray(target) ? target[0].side : target.side) === 0;
                const allies = target === 'all allies' ? game.teams[1] : [target];
                const foes = Array.isArray(target) ? target : typeof target === 'string' ? [] : [target];
                const damage = Number(description.match(/(\d+)\s+(?:(?:points? of|piercing|affliction)\s+)*damage/i)?.[1] ?? 0);
                const score = enemy
                    ? 18 + damage + (target === 'all enemies' ? 18 : foes.reduce((sum, foe) => sum + (100 - foe.hp) / 5, 0)) +
                        (/stun/i.test(description) ? 10 : 0) -
                        foes.filter(foe => engine.effect(game, foe, 'invulnerable')).length * 50
                    : /heal/i.test(description) ? Math.max(...allies.map(ally => ally.hp ? (100 - ally.hp) / 2 : 0))
                    : 8 + (100 - (target.hp ?? unit.hp)) / 5;
                return { score: score + Math.random() * 8, move: { slot: unit.slot, skill,
                    target: protocol.encodeTarget(target) } };
            })));
        candidates.sort((left, right) => right.score - left.score);
        for (const { score, move } of candidates) {
            if (moves.length === 3) break;
            if (score > 8 && protocol.plan(game, [...moves, move])) moves.push(move);
        }
        const { pool, randomCost } = protocol.plan(game, moves);
        let remaining = randomCost;
        const random = {};
        for (const type of [...engine.chakraTypes].sort((a, b) => pool[b] - pool[a])) {
            random[type] = Math.min(pool[type], remaining);
            remaining -= random[type];
        }
        const action = { type: 'turn', moves, exchanges: [], random };
        applyTurn(match, action);
    }

    function applyTurn(match, action) {
        if (!protocol.apply(match.game, action)) return false;
        match.actions.push(action);
        match.turnExpiresAt = Date.now() + turnDurationMs;
        if (match.bot && engine.active(match.game) === 1 && match.game.winner === null) {
            const delay = bots ? bots.minTurnDelay + Math.floor(Math.random() * (bots.maxTurnDelay - bots.minTurnDelay + 1)) : 0;
            match.botPlaysAt = Math.min(Date.now() + delay, match.turnExpiresAt);
        }
        return true;
    }

    function advanceMatch(match) {
        if (match.game.winner !== null) return;
        playBotTurn(match);
        if (match.game.winner === null && Date.now() >= match.turnExpiresAt) {
            applyTurn(match, { type: 'turn', moves: [], exchanges: [], random: {} });
        }
    }

    // What a finished match pays each side, and each side's surrender streak afterwards. A player's streak
    // counts the matches in a row they ended by surrendering; any match they don't surrender resets it.
    // A surrender pays both players only 1 point when the surrendering player is already on a streak, or when
    // the same two players' last game against each other also ended in a surrender (whoever surrendered it),
    // so taking turns surrendering to each other doesn't pay either.
    function matchReward(match, arenas) {
        const table = matchPoints[match.mode];
        const surrendered = match.forfeit !== null;
        const streaks = [0, 1].map(side => arenas[side]?.surrenderStreak ?? 0);
        const people = match.bot ? [] : match.players;
        const lastAgainst = people.map((_, side) =>
            (arenas[side]?.opponents ?? []).find(entry => entry.username === people[1 - side]));
        const streakRepeated = surrendered && streaks[match.forfeit] >= 1;
        const pairRepeated = surrendered && lastAgainst.some(entry => entry?.surrendered);
        const repeated = streakRepeated || pairRepeated;
        return {
            points: [0, 1].map(side => repeated ? repeatSurrenderPoints : side === match.game.winner ? table.win : table.loss),
            streaks: [0, 1].map(side => side === match.forfeit ? streaks[side] + 1 : 0),
            opponents: people.map((_, side) => [
                ...(arenas[side]?.opponents ?? []).filter(entry => entry.username !== people[1 - side]),
                { username: people[1 - side], surrendered },
            ].slice(-opponentMemory)),
            repeatedSurrender: repeated ? (streakRepeated ? 'streak' : 'pair') : null,
        };
    }

    async function settleMatch(id, match) {
        if (!matchPoints[match.mode] || (match.game.winner !== 0 && match.game.winner !== 1) || match.settled) return;
        const players = match.bot ? match.players.slice(0, 1) : match.players;
        const arenas = await Promise.all(players.map(async username =>
            (await getUsers().findOne({ username }, { projection: { shinobiArena: 1 } }))?.shinobiArena));
        // Worked out once and kept with the match, so a settlement that is retried pays exactly the same.
        if (!match.reward) {
            match.reward = matchReward(match, arenas);
            await persistMatch(id, match, true);
        }
        const { points, streaks, opponents = [] } = match.reward;
        // Bot matches keep no opponent list: the bot never surrenders and has no account.
        const results = side => ({
            'shinobiArena.surrenderStreak': streaks[side],
            ...(opponents[side] ? { 'shinobiArena.opponents': opponents[side] } : {}),
        });
        // Experience depends on both players' levels before the match; against a bot it counts as an even match.
        const before = arenas.map(arena => getEconomy(arena));
        await Promise.all(players.map((username, side) => {
            const won = side === match.game.winner;
            if (match.mode !== 'ranked') {
                return getUsers().updateOne(
                    { username, 'shinobiArena.casualMatches': { $ne: id } },
                    {
                        $push: { 'shinobiArena.casualMatches': { $each: [id], $slice: -casualMatchMemory } },
                        $set: results(side),
                        $inc: { 'shinobiArena.earnedPoints': points[side] },
                    },
                );
            }
            const opponentLevel = (before[1 - side] ?? before[side]).level;
            const experience = Ladder.applyChange(before[side].ranked.experience,
                experienceChange(before[side].level, opponentLevel, won));
            return getUsers().updateOne(
                { username, 'shinobiArena.ranked.matches': { $ne: id } },
                {
                    $addToSet: { 'shinobiArena.ranked.matches': id },
                    $set: { 'shinobiArena.ranked.experience': experience, 'shinobiArena.ranked.experienceVersion': Ladder.EXPERIENCE_VERSION, ...results(side) },
                    $inc: {
                        [won ? 'shinobiArena.ranked.wins' : 'shinobiArena.ranked.losses']: 1,
                        'shinobiArena.earnedPoints': points[side],
                    },
                },
            );
        }));
        match.settled = true;
        await persistMatch(id, match, true);
    }

    // ---- Public data for the Shinobi Arena website pages (characters, missions, ladder, profiles).
    // Same information the selection screen shows, without needing a session.
    for (const module of ['mission-art.js', 'missions.js', 'roles.js', 'effect-tips.js']) require(path.join(directory, module));
    const { roster, art: siteArt } = globalThis.shinobiRoster;
    // Kept as one array (other parts hold it): the Character Maker's launches refresh it in place.
    const siteRoster = roster.filter(fighter => !fighter.retired);
    const refreshSiteRoster = () => siteRoster.splice(0, siteRoster.length, ...roster.filter(fighter => !fighter.retired));
    const siteMissions = globalThis.ShinobiMissions.missions;
    // Art numbers shift when pictures are added, so each URL carries a fingerprint of the picture itself:
    // a phone that cached the old picture under that number fetches the new one.
    const artVersion = asset => createHash('sha1').update(String(siteArt[asset])).digest('hex').slice(0, 10);
    const assetUrl = ref => (ref && siteArt[ref.asset] !== undefined
        ? `/shinobi/catalog/art/${ref.asset}?v=${artVersion(ref.asset)}` : null);
    const portraitOf = fighter => assetUrl(fighter.images.find(ref => ref.kind === 'pageborda') ?? fighter.images[0]);
    // The stand-in players behind the computer opponents, with full accounts (see shinobi-bot-players.cjs).
    const botPlayers = createShinobiBotPlayers({
        accounts: bots?.accounts ?? [], engine, roster: siteRoster, missions: siteMissions, offers, characterUnlocks,
        ranks, rankIndexFor, levelFor, costOfLevel, maxExperience, progressKey, portraitOf,
        rankOf: globalThis.ShinobiMissions.rankOf, defaultAvatar: bots?.defaultAvatar,
    });
    const unlockMissions = new Map();
    function indexUnlockMissions() {
        unlockMissions.clear();
        for (const mission of siteMissions) for (const id of mission.unlocks) {
            if (!unlockMissions.has(id)) unlockMissions.set(id, []);
            unlockMissions.get(id).push(mission.name);
        }
    }
    indexUnlockMissions();
    let rosterJson;
    function siteRosterPayload() {
        rosterJson ??= JSON.stringify({ characters: characterEditor.arrange(siteRoster).map(fighter => ({
            id: fighter.id, slug: fighter.id.replace(/^\/chars\//, ''), name: fighter.name, bio: fighter.bio,
            ...(fighter.previousName ? { previousName: fighter.previousName } : {}),
            unlock: fighter.unlock || '', battleReady: engine.ready.has(fighter.id), role: globalThis.ShinobiRoles.role(fighter), portrait: portraitOf(fighter),
            missions: unlockMissions.get(fighter.id) ?? [], price: offers.get(fighter.id)?.price ?? null,
            rank: characterUnlocks.has(fighter.id) ? ranks[characterUnlocks.get(fighter.id).rank][0] : null,
            skills: fighter.skills.map(skill => ({
                name: skill.name, description: skill.description, classes: skill.classes || '', cooldown: skill.cooldown || '0',
                chakra: skill.chakra || '', image: assetUrl(skill.images.find(ref => ref.kind !== 'page-energy')),
                energy: skill.images.filter(ref => ref.kind === 'page-energy').map(assetUrl).filter(Boolean),
                ...(skill.group ? { group: skill.group } : {}),
            })),
        })) });
        return rosterJson;
    }
    let missionsJson;
    function siteMissionsPayload() {
        const byId = new Map(siteRoster.map(fighter => [fighter.id, fighter]));
        missionsJson ??= JSON.stringify({ missions: siteMissions
            .filter(mission => mission.borderReward || mission.unlocks.some(id => byId.has(id)))
            .map(mission => ({
                id: mission.id, slug: mission.id.replace(/^\/mission\//, ''), name: mission.name, category: mission.category,
                rank: missionRanks[mission.id] ?? null, requirements: mission.requirements ?? [],
                objectives: mission.displayObjectives ?? mission.objectives, rewards: mission.displayRewards ?? mission.rewards ?? [],
                image: mission.borderReward ? `/shinobi/${mission.borderReward}` : globalThis.shinobiMissionArt?.[mission.id] ? `/shinobi/${globalThis.shinobiMissionArt[mission.id]}` : assetUrl(mission.image),
                border: Boolean(mission.borderReward),
                unlocks: mission.unlocks.map(id => byId.get(id)).filter(Boolean)
                    .map(fighter => ({ id: fighter.id, slug: fighter.id.replace(/^\/chars\//, ''), name: fighter.name, portrait: portraitOf(fighter) })),
                price: mission.unlocks.map(id => offers.get(id)?.price).find(Number.isFinite) ?? null,
                // The unlocks are one pair bought together (the price covers both).
                pair: mission.unlocks.length === 2 && offers.get(mission.unlocks[0])?.pair === mission.unlocks[1],
            })) });
        return missionsJson;
    }
    // The website character editor (admins): its saved changes reset the cached website lists.
    const characterEditor = require('./shinobi-editor.cjs')(router, {
        directory, engine, requireSession, getCollection,
        onChange: () => { rosterJson = undefined; missionsJson = undefined; },
    });
    router.loadCharacterEdits = characterEditor.load;
    // The Character Maker (admins): made characters and Reworks, launched straight into the game.
    const characterMaker = require('./shinobi-maker.cjs')(router, {
        directory, engine, requireSession, getCollection,
        onChange: () => {
            refreshSiteRoster();
            // Made characters can bring unlock missions: the mission list and every table built from it follow.
            globalThis.ShinobiMissions.rebuild();
            indexMissions();
            indexUnlockMissions();
            rosterJson = undefined; missionsJson = undefined;
        },
    });
    router.loadMadeCharacters = characterMaker.load;
    router.botPlayers = botPlayers;
    function sitePlayer(user, titles = new Map()) {
        const { ranked, level } = getEconomy(user.shinobiArena);
        let rank = ranks[rankIndexFor(level)][0];
        if (rank === 'Kage') rank = titles.get(user.username) ?? 'Kage';
        return { username: user.username, avatarUrl: publicAvatar(user), clan: clanLabel(user) ?? null, rank, level, ranked };
    }
    router.get('/catalog/roster.json', (_req, res) => {
        res.set('Cache-Control', 'public, max-age=300').type('json').send(siteRosterPayload());
    });
    router.get('/catalog/missions.json', (_req, res) => {
        res.set('Cache-Control', 'public, max-age=300').type('json').send(siteMissionsPayload());
    });
    router.get('/catalog/art/:asset', (req, res) => {
        const value = siteArt[req.params.asset];
        if (typeof value !== 'string') return res.sendStatus(404);
        const data = /^data:([^;,]+);base64,(.*)$/s.exec(value);
        if (!data) return res.redirect(302, `/shinobi/${value.replace(/^\/+/, '')}`);
        // A URL with the picture's own fingerprint never changes content, so browsers may keep it for a year.
        res.set('Cache-Control', req.query.v === artVersion(req.params.asset) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400')
            .type(data[1]).send(Buffer.from(data[2], 'base64'));
    });
    router.get('/catalog/ladder.json', async (req, res) => {
        // The stand-in players take about a hundred places, so the ladder lists 150 to keep real players on it.
        const players = (await rankedPlayers()).slice(0, 150);
        const titles = await kageTitles();
        // Only a signed-in admin is told which places are stand-in players (kito, December 26); everyone else
        // gets the same list with no sign of them.
        const admin = hasAdminUnlock(await Promise.resolve(resolveViewer(req)).catch(() => null));
        res.set('Cache-Control', 'no-store').json({ players: players.map(({ user }) => {
            const player = sitePlayer(user, titles);
            if (admin && user.bot) player.bot = true;
            return player;
        }) });
    });
    router.get('/catalog/player/:username', async (req, res) => {
        const users = getUsers();
        const name = String(req.params.username ?? '').slice(0, 64);
        if (!name || typeof users?.findOne !== 'function') return res.sendStatus(404);
        const user = await users.findOne({ usernameLower: name.toLowerCase() }, {
            projection: { username: 1, shinobiArena: 1, 'profile.avatarUrl': 1, 'profile.clan': 1, createdAt: 1 },
        }) ?? await users.findOne({ username: name }, { projection: { username: 1, shinobiArena: 1, 'profile.avatarUrl': 1, 'profile.clan': 1, createdAt: 1 } })
            ?? botPlayers.find(name);
        if (!user) return res.sendStatus(404);
        const economy = await playerEconomy(user);
        const player = sitePlayer(user);
        player.rank = economy.rank;
        player.ladderRank = await ladderRank(player.ranked, user.username) ?? null;
        const completed = new Set(user.shinobiArena?.missions?.completed ?? []);
        const byId = new Map(siteRoster.map(fighter => [fighter.id, fighter]));
        player.missionsCompleted = siteMissions.filter(mission => completed.has(progressKey(mission))).map(mission => mission.name);
        player.squad = (user.shinobiArena?.team ?? []).map(id => byId.get(id)).filter(Boolean)
            .map(fighter => ({ name: fighter.name, slug: fighter.id.replace(/^\/chars\//, ''), portrait: portraitOf(fighter) }));
        player.unlocked = siteRoster.filter(fighter => hasAdminUnlock(user) || ownsCharacter(user, fighter.id)).length;
        player.rosterSize = siteRoster.length;
        player.joined = user.createdAt ?? null;
        res.set('Cache-Control', 'no-store').json(player);
    });

    router.use('/api', requireSession, (_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    router.get('/account.js', requireSession, async (req, res) => {
        const username = req.authUser.username;
        const user = await getUsers().findOne({ username }, { projection: { username: 1, shinobiArena: 1, role: 1, 'profile.avatarUrl': 1, 'profile.clan': 1 } });
        const unlockAll = hasAdminUnlock(user);
        const economy = await playerEconomy(user);
        const payload = JSON.stringify({
            username, avatarUrl: publicAvatar(user), clan: clanLabel(user), ladderRank: await ladderRank(economy.ranked, username),
            team: user?.shinobiArena?.team, missions: user?.shinobiArena?.missions, unlockAll,
            ...economy, characterCost, rankGapSurcharge, missionRanks,
            offers: offersFor(economy.rankIndex),
        }).replace(/</g, '\\u003c');
        res.set('Cache-Control', 'no-store').type('js').send(`globalThis.shinobiAccount = ${payload};`);
    });
    // The website's character store: the player's points and, for every character that can be bought,
    // its required rank and whether the player already has it.
    router.get('/api/store', async (req, res) => {
        const user = await getUsers().findOne({ username: req.authUser.username },
            { projection: { username: 1, role: 1, shinobiArena: 1 } });
        if (!user) return res.sendStatus(404);
        const economy = await playerEconomy(user);
        const unlockAll = hasAdminUnlock(user);
        res.json({
            username: user.username, points: economy.points, rank: economy.rank, level: economy.level, characterCost,
            rankGapSurcharge,
            characters: Object.fromEntries([...offers].map(([id, offer]) => [id, {
                rank: ranks[offer.rank][0], level: ranks[offer.rank][1], price: priceFor(offer, economy.rankIndex),
                basePrice: offer.price, pair: offer.pair, pairName: offer.pairName, owned: unlockAll || ownsCharacter(user, id),
            }])),
        });
    });

    router.put('/api/profile', async (req, res) => {
        const { field, value } = req.body ?? {};
        if (field === 'team') {
            // The Juubi's whole team holds two Ten-Tails Fissions; any other squad has three different characters.
            if (!engine.wholeSquad(value) && (!Array.isArray(value) || value.length > 3 || new Set(value).size !== value.length ||
                !value.every(id => engine.ready.get(id) && !engine.ready.get(id).retired && !engine.squadOf(id)))) {
                return res.status(400).json({ error: 'Invalid squad.' });
            }
        } else if (field === 'missions') {
            if (!value || !Array.isArray(value.completed) || !Array.isArray(value.trackedMissions ?? []) ||
                (value.equippedBorder !== undefined &&
                    (!missionById.get(value.equippedBorder)?.borderReward || !value.completed.includes(value.equippedBorder))) ||
                !value.progress || typeof value.progress !== 'object' || Array.isArray(value.progress) ||
                !value.completed.every(id => missionProgressById.has(id)) ||
                !(value.trackedMissions ?? []).every(id => missionById.has(id)) ||
                !Object.entries(value.progress).every(([id, counts]) => missionProgressById.has(id) && Array.isArray(counts) &&
                    counts.length <= (missionProgressById.get(id).streakFighters?.length ?? (missionProgressById.get(id).objectives.length || 1)) &&
                    counts.every(count => Number.isInteger(count) && count >= 0 && count <= 100))) {
                return res.status(400).json({ error: 'Invalid mission progress.' });
            }
            const incompleteBorder = value.completed.some(id => {
                const mission = missionProgressById.get(id);
                if (!mission.borderReward) return false;
                return mission.streakFighters.some((_, index) =>
                    (value.progress[id]?.[index] ?? 0) < mission.streakGoal);
            });
            if (incompleteBorder) return res.status(400).json({ error: 'Complete every required streak to unlock this border.' });
            const checkedMissions = value.completed.filter(id => {
                const mission = missionProgressById.get(id);
                return mission.rankGated || mission.progressKey === id;
            });
            if (checkedMissions.length) {
                const user = await getUsers().findOne({ username: req.authUser.username });
                const previous = user?.shinobiArena?.missions?.completed ?? [];
                const level = getEconomy(user?.shinobiArena).level;
                for (const id of checkedMissions) {
                    if (previous.includes(id)) continue;
                    const definition = missionProgressById.get(id);
                    const mission = siteMissions.find(entry => entry.id === definition.id);
                    const requiredLevel = mission.rankGated ? ranks[globalThis.ShinobiMissions.rankOf(mission)][1] : 1;
                    if (level < requiredLevel || mission.rules.some((rule, index) => (value.progress[id]?.[index] ?? 0) < rule.goal)) {
                        return res.status(400).json({ error: 'Reach the required rank and complete the mission objectives.' });
                    }
                }
            }
        } else return res.status(400).json({ error: 'Invalid profile field.' });
        await getUsers().updateOne({ username: req.authUser.username }, { $set: { [`shinobiArena.${field}`]: value } });
        return res.sendStatus(204);
    });

    router.post('/api/characters/purchase', async (req, res) => {
        const id = req.body?.characterId;
        const offer = offers.get(id);
        if (missionOnlyCharacters.has(id)) {
            return res.status(400).json({ error: 'Complete the character’s mission to unlock them.' });
        }
        if (!offer && siteRoster.some(fighter => fighter.id === id)) {
            return res.status(409).json({ error: 'Character is already unlocked.' });
        }
        if (!offer) return res.status(400).json({ error: 'This character is not available for purchase.' });
        const username = req.authUser.username;
        const collection = getUsers();
        const user = await collection.findOne({ username });
        if (!user) return res.sendStatus(404);
        const arena = user.shinobiArena;
        const economy = getEconomy(arena);
        if (ownsCharacter(user, id)) return res.status(409).json({ error: 'Character is already unlocked.' });
        // Any rank can buy; characters from higher ranks cost more (priceFor).
        const price = priceFor(offer, economy.rankIndex);
        if (economy.points < price) return res.status(409).json({ error: `You need ${price} points to buy this character.` });
        const result = await collection.updateOne({
            username,
            'shinobiArena.purchasedCharacters': arena?.purchasedCharacters ?? { $exists: false },
            'shinobiArena.missions.completed': { $nin: offer.missions },
        }, offer.pair ? {
            // One purchase unlocks both of a pair; the partner's log entry is free so the price is only paid once.
            $addToSet: { 'shinobiArena.purchasedCharacters': { $each: [id, offer.pair] } },
            $push: { 'shinobiArena.purchaseLog': { $each: [{ id, price }, { id: offer.pair, price: 0 }] } },
        } : { $addToSet: { 'shinobiArena.purchasedCharacters': id }, $push: { 'shinobiArena.purchaseLog': { id, price } } });
        if (!result.modifiedCount) return res.status(409).json({ error: 'Your unlocks changed. Refresh and try again.' });
        const updated = await collection.findOne({ username });
        const economy2 = await playerEconomy(updated);
        return res.json({ ...economy2, offers: offersFor(economy2.rankIndex) });
    });

    router.post('/api/rank/reset', serialize(async (req, res) => {
        const username = req.authUser.username;
        const collection = getUsers();
        const result = await collection.updateOne({ username }, {
            $set: { 'shinobiArena.ranked.wins': 0, 'shinobiArena.ranked.losses': 0, 'shinobiArena.ranked.experience': 0, 'shinobiArena.ranked.experienceVersion': Ladder.EXPERIENCE_VERSION },
        });
        if (!result.matchedCount) return res.sendStatus(404);
        const waiting = accounts.get(username);
        if (waiting && !waiting.match) waiting.rank = ranks[0][0];
        const user = await collection.findOne({ username });
        const economy = getEconomy(user.shinobiArena);
        // Back to Academy Student: prices for higher-rank characters go up again.
        return res.json({ ...economy, offers: offersFor(economy.rankIndex) });
    }));

    router.post('/api/queue', serialize(async (req, res) => {
        const username = req.authUser.username;
        if (await tournamentLocked(username)) return res.status(409).json({ error: 'Finish your active tournament before joining another queue.' });
        const existing = await restoreEntry(username);
        if (existing?.match && games.get(existing.match).game.winner === null) return res.json(response(existing));
        const team = req.body?.team;
        const mode = req.body?.mode ?? 'quick';
        const code = req.body?.code;
        const targetUsername = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim() : '';
        if (req.body?.targetUsername !== undefined && (!targetUsername || mode !== 'private' || code !== undefined || targetUsername.length > 64 ||
            targetUsername.toLowerCase() === username.toLowerCase())) {
            return res.status(400).json({ error: 'Choose another player’s username for a private game.' });
        }
        if (!checkTeam(team)) return res.status(400).json({ error: Array.isArray(team) && !engine.pairsTogether(team)
            ? 'Fukasaku (S) and Shima (S) must be in the squad together.'
            : Array.isArray(team) && team.some(id => engine.squadOf(id))
                ? 'Juubi - Ten-Tails takes the whole team, with a Ten-Tails Fission on each side.' : 'Choose three different fighters.' });
        if (!['ranked', 'quick', 'private'].includes(mode) ||
            (code !== undefined && (mode !== 'private' || typeof code !== 'string' || !/^[0-9A-F]{8}$/.test(code)))) {
            return res.status(400).json({ error: 'Invalid game mode or room code.' });
        }
        const user = await getUsers().findOne({ username });
        const unlockAll = hasAdminUnlock(user);
        if (!team.every(id => unlockAll || ownsCharacter(user, id))) {
            return res.status(403).json({ error: 'Unlock every character in your squad before joining.' });
        }
        const other = [...accounts.entries()].find(([name, entry]) =>
            name.toLowerCase() !== username.toLowerCase() && !entry.match && entry.mode === mode &&
            (mode !== 'private' || (targetUsername
                ? name.toLowerCase() === targetUsername.toLowerCase() &&
                    entry.targetUsername?.toLowerCase() === username.toLowerCase()
                : code && entry.code === code)));
        if (code && !other) return res.status(404).json({ error: 'Room unavailable. Check the code or ask for a new one.' });
        const entry = { team, mode, rank: (await playerEconomy(user)).rank, seen: Date.now(), queuedAt: Date.now() };
        if (targetUsername) entry.targetUsername = targetUsername;
        if (mode === 'private' && !other && !targetUsername) {
            do {
                entry.code = randomBytes(4).toString('hex').toUpperCase();
            } while ([...accounts.values()].some(waiting => waiting.code === entry.code));
        }
        if (!other) {
            accounts.set(username, entry);
            return res.json(response(entry));
        }
        const [opponent, first] = other;
        const opponentRank = ['Kage', ...topKageTitles].includes(first.rank)
            ? (await playerEconomy(await getUsers().findOne({ username: opponent }))).rank : first.rank;
        const id = await createMatch([opponent, username], [opponentRank, entry.rank], [first.team, team], mode);
        Object.assign(first, { match: id, side: 0 });
        Object.assign(entry, { match: id, side: 1 });
        accounts.set(username, entry);
        return res.json(response(entry));
    }));
    function readQueue(restore) {
        return serialize(async (req, res) => {
            const username = req.authUser.username;
            const entry = await restoreEntry(username);
            if (!entry) return restore ? res.sendStatus(204) : res.status(404).json({ error: 'Matchmaking session expired.' });
            entry.seen = Date.now();
            if (!entry.match) await addQueueBot(username, entry);
            if (entry.match) {
                const match = games.get(entry.match);
                match.seen = entry.seen;
                const before = match.actions.length;
                advanceMatch(match);
                await persistMatch(entry.match, match, match.actions.length !== before);
                await settleMatch(entry.match, match);
                if (restore && match.game.winner !== null) return res.sendStatus(204);
            }
            return res.json(response(entry));
        });
    }
    // The players of your current match, for the battle's top bar and opponent card.
    router.get('/api/match-players', async (req, res) => {
        const entry = await restoreEntry(req.authUser.username);
        const match = entry?.match && games.get(entry.match);
        if (!match) return res.sendStatus(204);
        const players = await Promise.all(match.players.map(async (username, side) => {
            if (match.bot && side === 1) {
                const name = displayedPlayerName(match, side);
                const bot = botPlayers.find(name);
                return { username: name, rank: match.playerRanks?.[side], ...botProfile(bot),
                    ladderRank: bot ? await ladderRank(getEconomy(bot.shinobiArena).ranked, bot.username) : undefined };
            }
            const user = await getUsers().findOne({ username }, { projection: { username: 1, shinobiArena: 1, 'profile.avatarUrl': 1, 'profile.clan': 1 } });
            if (!user) return { username, rank: match.playerRanks?.[side] };
            const economy = await playerEconomy(user);
            return { username, rank: match.playerRanks?.[side] ?? economy.rank, avatarUrl: publicAvatar(user), clan: clanLabel(user),
                level: economy.level, ranked: economy.ranked, ladderRank: await ladderRank(economy.ranked, username) };
        }));
        return res.json({ id: entry.match, players });
    });
    router.get('/api/queue', readQueue(false));
    router.get('/api/resume', readQueue(true));
    router.delete('/api/queue', serialize(async (req, res) => {
        const username = req.authUser.username;
        const entry = await restoreEntry(username);
        if (entry?.match) {
            const match = games.get(entry.match);
            if (match.game.winner === null) {
                match.forfeit = entry.side;
                match.game.winner = 1 - entry.side;
            }
            match.departed.push(username);
            await persistMatch(entry.match, match, true);
            accounts.delete(username);
            await settleMatch(entry.match, match);
        }
        else accounts.delete(username);
        return res.sendStatus(204);
    }));
    router.post('/api/chat', serialize(async (req, res) => {
        const username = req.authUser.username;
        const { match: requestedMatch, text: raw } = req.body ?? {};
        if (typeof requestedMatch !== 'string' || typeof raw !== 'string' || raw.length > chatMaxLength) {
            return res.status(400).json({ error: 'Enter a message of up to 240 characters.' });
        }
        const text = raw.replace(/\s+/g, ' ').trim();
        if (!text) return res.status(400).json({ error: 'Enter a message first.' });
        const entry = await restoreEntry(username);
        const match = games.get(entry?.match);
        if (!match || requestedMatch !== entry.match) return res.status(404).json({ error: 'Match unavailable.' });
        if (match.bot || match.game.winner !== null) return res.status(409).json({ error: 'Chat is closed for this match.' });
        // Arena Chat mutes and bans (arena-chat.cjs) cover this older battle chat too.
        const allowed = router.chatGate?.(username);
        if (allowed && !allowed.ok) return res.status(403).json({ error: allowed.error });

        const chat = match.chat ?? [];
        const now = Date.now();
        if (now - (chat.findLast(message => message.sender === username)?.time ?? 0) < chatMinInterval) {
            return res.status(429).json({ error: 'Slow down before sending another message.' });
        }
        const id = (chat.at(-1)?.id ?? 0) + 1;
        match.chat = [...chat, { id, sender: username, text, time: now }].slice(-chatHistoryLimit);
        await persistMatch(entry.match, match, true);
        return res.json({ id: entry.match, chat: match.chat, chatEnabled: true });
    }));

    router.post('/api/action', serialize(async (req, res) => {
        const entry = await restoreEntry(req.authUser.username);
        const match = games.get(entry?.match);
        if (!match || req.body?.match !== entry.match) return res.status(404).json({ error: 'Match unavailable.' });
        const before = match.actions.length;
        advanceMatch(match);
        if (match.actions.length !== before) {
            await persistMatch(entry.match, match, true);
            await settleMatch(entry.match, match);
        }
        if (match.game.winner !== null || match.actions.length !== req.body.revision || engine.active(match.game) !== entry.side) {
            return res.status(409).json({ error: 'Wait for your turn or refresh the match.' });
        }
        const submitted = req.body.action;
        if (submitted?.type !== 'turn' || !Array.isArray(submitted.moves) || submitted.moves.length > 3 ||
            !Array.isArray(submitted.exchanges) || submitted.exchanges.length > 100) {
            return res.status(400).json({ error: 'Invalid turn.' });
        }
        const action = {
            type: 'turn',
            moves: submitted.moves.map(move => ({
                slot: move?.slot, skill: move?.skill, chakraColor: move?.chakraColor,
                target: protocol.encodeTarget(move?.target),
            })),
            exchanges: submitted.exchanges.map(exchange => ({ from: exchange?.from, to: exchange?.to })),
            random: submitted.random,
        };
        const planned = protocol.plan(match.game, action.moves, action.exchanges);
        if (planned?.paymentSlots.some(slot => !action.moves.find(move => move.slot === slot).chakraColor)) {
            return res.status(400).json({ error: 'Choose the chakra color for your skill in turn confirmation.' });
        }
        if (!applyTurn(match, action)) return res.status(400).json({ error: 'The queued skills or chakra assignment are invalid.' });
        match.seen = Date.now();
        await persistMatch(entry.match, match, true);
        await settleMatch(entry.match, match);
        return res.json(response(entry));
    }));

    // Arena Chat (arena-chat.cjs): the player's live battle against another person, for the private match room.
    router.chatMatchFor = async username => {
        const entry = await restoreEntry(username);
        const match = entry?.match ? games.get(entry.match) : null;
        if (!match || match.game.winner !== null) return null;
        return { matchId: entry.match, members: match.bot ? [username] : match.players.slice(0, 2) };
    };
    router.competitionBusy = async username => {
        const entry = await restoreEntry(username);
        return Boolean(entry && (entry.match ? games.get(entry.match)?.game.winner === null : Date.now() - entry.seen <= waitingLimit));
    };

    const files = ['roles.js', 'style.css', 'dashboard.css', 'selection-stage.css', 'scroll-select.css', 'scroll-battle.css', 'scroll-stage.js',
        'ui-layout.js', 'classic-battle.css', 'classic-select.css', 'classic-select.js', 'arena-select.js', 'arena-select-shinobi.css', 'ui-layout-settings.js', 'glossary.js', 'app.js', 'effect-tips.js', 'match.js',
        'roster-data.js', 'skill-range.js', 'mission-data.js', 'mission-art.js', 'character-names.js', 'missions.js', 'combat-kits.js', 'combat.js', 'match-protocol.js',
        'matchmaking.js', 'profile.js', ...fighterContentFiles];
    router.get(['/', '/home.html'], (_req, res) => res.redirect(301, '/shinobi'));
    router.get('/news.html', (_req, res) => res.redirect(301, '/shinobi-events'));
    for (const file of ['home.css']) {
        router.get('/' + file, (_req, res) => res.sendFile(file, { root: directory }));
    }
    router.get('/index.html', requirePageSession, async (_req, res) => {
        res.set('Cache-Control', 'private, no-store').type('html').send(await buildShinobiBattlePage(directory));
    });
    // ETags come from each file's contents, not its modified time. A deploy rewrites every file's time, which
    // made browsers download all of them again (roster-data.js alone is ~18 MB); now an unchanged file is a 304.
    const etags = new Map();
    const etagOf = file => {
        if (!etags.has(file)) {
            try {
                etags.set(file, `"${createHash('sha1').update(require('node:fs').readFileSync(path.join(directory, file))).digest('base64url')}"`);
            } catch {
                return null;
            }
        }
        return etags.get(file);
    };
    // roster-data.js embeds every picture (~18 MB). The game gets a slim copy where each embedded picture is a
    // link to /catalog/art instead, so a player only downloads the pictures on screen, and keeps them cached.
    let slimRoster;
    function slimRosterData() {
        if (!slimRoster) {
            const text = require('node:fs').readFileSync(path.join(directory, 'roster-data.js'), 'utf8');
            const prefix = 'globalThis.shinobiRoster = ';
            const data = JSON.parse(text.slice(text.indexOf(prefix) + prefix.length).trim().replace(/;$/, ''));
            data.art = data.art.map((value, asset) => (typeof value === 'string' && value.startsWith('data:')
                ? `/shinobi/catalog/art/${asset}?v=${artVersion(asset)}` : value));
            const body = Buffer.from(`${prefix}${JSON.stringify(data)};\n`);
            slimRoster = { body, etag: `"${createHash('sha1').update(body).digest('base64url')}"` };
        }
        return slimRoster;
    }
    router.get('/roster-data.js', requireSession, (req, res) => {
        const { body, etag } = slimRosterData();
        res.set({ 'Cache-Control': 'private, no-cache', ETag: etag });
        if (req.fresh) return res.sendStatus(304);
        res.type('js').send(body);
    });
    for (const file of files.filter(file => file !== 'roster-data.js')) router.get('/' + file, requireSession, (_req, res) => {
        const etag = etagOf(file);
        res.set('Cache-Control', 'private, no-cache');
        if (etag) res.set('ETag', etag);
        res.sendFile(file, { root: directory, lastModified: !etag, cacheControl: false });
    });
    router.use('/art', express.static(path.join(directory, 'art'), { index: false, redirect: false }));
    return router;
};
