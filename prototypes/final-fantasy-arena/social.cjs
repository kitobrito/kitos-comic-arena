'use strict';

/* Fantasy Arena: player profiles, buddy lists and guilds (kito, Dec 31), served at /fantasy-arena/social/.
 *
 * Profiles: anyone who can open the arena can open any other arena player's profile by clicking their name. It shows
 * their rank, level and current stats, their accolades (best win streak, highest level, best ladder position, highest
 * rank), the characters they use most (from every saved battle, winrates.cjs), and their guild. Their most used teams
 * and current team (the team from their latest battle) show only if they choose to show them: both are hidden by
 * default (finalFantasyArena.profilePrivacy). The arena is private for now, so only players who can open it have a
 * profile here, and only they can see one.
 *
 * Buddy lists: a player asks another to be buddies and they accept or say no; either can remove the other. A buddy
 * list is only shown to its owner, with who is online. Kept in buddy_links, one document per pair.
 *
 * Guilds are the site's clans (clan-guilds.cjs): one guild at a time, shared with the Comic and Pokémon clan pages.
 * Any player can join any guild (kito: "Make any player able to join a guild and only able to join one at a time").
 * Guilds name their own roles, as many as they like, each in a tier that sets what it may do, and each either earns
 * the guild experience or not. Half of each Ranked experience gain here goes to the member's guild when their role
 * earns it, as in the Comic and Pokémon ladders. The guild ladder ranks guilds by all their experience. Experience earned
 * here is kept apart (clan.fantasyExperiencePoints) so the public clan ladders don't show it while the arena is private.
 *
 * Everything is checked here, on the server: who can see a profile, the team privacy setting, one guild at a time,
 * what each guild role may do, and that nobody changes another player's own settings.
 *
 * Administrators and invited testers only, like the rest of the arena. No Express: a plain (req, res) handler. */
const { canPlay } = require('./permissions.cjs');
const Guilds = require('../../clan-guilds.cjs');
const Ladder = require('../../ladder-levels.cjs');
const Ranks = require('./ranks.js');

const RESULTS = 'ff_battle_results';
const BUDDIES = 'buddy_links';
const MAX_BUDDIES = 200;
const USAGE_BATTLES = 2000;
const TOP_CHARACTERS = 6;
const TOP_TEAMS = 3;
const GUILD_CACHE_MS = 15_000;
const LADDER_LIMIT = 200;
// The tiers in Fantasy Arena's words.
const WORDS = { ...Guilds.TIER_NAMES, clanLeader: 'Guild Leader' };
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '._-]*$/u;
const ABBREVIATION_RE = /^[\p{L}\p{N}]+$/u;

const escapeRegex = text => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lower = text => String(text || '').trim().toLowerCase();
const sameName = (a, b) => lower(a) === lower(b);
const nameArg = value => (typeof value === 'string' ? value.trim().slice(0, 64) : '');
const hasClan = user => Boolean(user?.profile?.clan && typeof user.profile.clan === 'object' && String(user.profile.clan.name || '').trim());
const avatarOf = url => (typeof url === 'string' && /^(?:https:\/\/|\/?assets\/)/i.test(url.trim())
    ? (url.trim().startsWith('assets/') ? `/${url.trim()}` : url.trim()) : null);
const playerAvatar = user => {
    const version = user?.finalFantasyArena?.avatar?.version;
    return version ? `/fantasy-arena/api/avatars/${encodeURIComponent(user.username)}?v=${encodeURIComponent(version)}`
        : avatarOf(user?.profile?.avatarUrl);
};
function rankedOf(user) {
    const ranked = user?.finalFantasyArena?.ranked || {};
    const stored = Math.max(0, Math.floor(Number(ranked.experience) || 0));
    const experience = ranked.experienceVersion === Ladder.EXPERIENCE_VERSION ? Ladder.applyChange(stored, 0)
        : Ladder.convertOldExperience(stored, 'final-fantasy');
    return { level: Ladder.levelFor(experience), experience };
}
function privacyOf(user) {
    const saved = user?.finalFantasyArena?.profilePrivacy || {};
    return { showTopTeams: saved.showTopTeams === true, showCurrentTeam: saved.showCurrentTeam === true };
}
const customNames = clan => {
    const source = clan?.customRankNames && typeof clan.customRankNames === 'object' ? clan.customRankNames : {};
    return Object.fromEntries(Guilds.TIERS.map(tier => [tier, (Array.isArray(source[tier]) ? source[tier] : [])
        .map(Guilds.cleanRoleName).filter(Boolean).slice(0, Guilds.ROLES_PER_TIER)]));
};
const rankLabelFor = (tier, name) => (name ? `${name} (Based On ${Guilds.TIER_NAMES[tier]})` : Guilds.TIER_NAMES[tier]);
const memberTier = user => Guilds.tierOf(user?.profile?.clan?.rankKey);
const memberRole = user => {
    const tier = memberTier(user);
    const name = Guilds.cleanRoleName(user?.profile?.clan?.customRankName);
    return { tier, name: customNames(user?.profile?.clan)[tier].includes(name) ? name : '' };
};

module.exports = function createFinalFantasySocial({ resolveUser, getUsers = () => null, getCollection = () => null, matchmaking = null,
    playerHistory = null, clanLevelFor = null, now = () => Date.now() } = {}) {
    const users = () => getUsers();
    const levelOfGuild = experience => {
        if (clanLevelFor) {
            const state = clanLevelFor(experience);
            return { level: state.level, into: state.experienceIntoLevel, forNext: state.experienceForNextLevel, toNext: state.experienceToNextLevel };
        }
        const progress = Ladder.progressFor(experience);
        return { level: Ladder.levelFor(experience), into: experience - progress.levelStart, forNext: progress.nextLevelAt ? progress.nextLevelAt - progress.levelStart : 0,
            toNext: progress.toNextLevel || 0 };
    };

    async function findPlayer(name) {
        const wanted = nameArg(name);
        if (!wanted) return null;
        const store = users();
        return await store?.findOne?.({ username: wanted }) || await store?.findOne?.({ usernameLower: wanted.toLowerCase() })
            || await store?.findOne?.({ username: { $regex: `^${escapeRegex(wanted)}$`, $options: 'i' } }) || null;
    }
    const fresh = async user => (await users()?.findOne?.({ username: user.username })) || user;

    // ---------------------------------------------------------------- guilds
    let guildCache = null;
    const forgetGuilds = () => { guildCache = null; };

    async function clanMembers(name) {
        const cursor = users()?.find?.({ 'profile.clan.name': { $regex: `^${escapeRegex(String(name).trim())}$`, $options: 'i' } },
            { projection: { username: 1, role: 1, finalFantasyArenaTester: 1, profile: 1, 'finalFantasyArena.ranked': 1, 'finalFantasyArena.avatar.version': 1 } });
        return cursor?.toArray ? (await cursor.toArray()).filter(hasClan) : [];
    }

    async function guildLadder() {
        if (guildCache && now() - guildCache.at < GUILD_CACHE_MS) return guildCache.guilds;
        let found = [];
        try {
            const cursor = users()?.find?.({ 'profile.clan.name': { $exists: true, $nin: ['', null] } },
                { projection: { username: 1, role: 1, finalFantasyArenaTester: 1, 'profile.clan': 1 } });
            found = cursor?.toArray ? await cursor.toArray() : [];
        } catch { found = []; }
        const byName = new Map();
        for (const user of found.filter(hasClan)) {
            const clan = user.profile.clan;
            const key = lower(clan.name);
            const entry = byName.get(key) || { name: String(clan.name).trim(), abbreviation: '', about: '', avatarUrl: null, createdBy: '', createdAt: null,
                experience: 0, fantasyExperience: 0, members: 0, arenaMembers: 0, leader: null };
            entry.members += 1;
            if (canPlay(user)) entry.arenaMembers += 1;
            entry.experience = Math.max(entry.experience, Math.max(0, Number(clan.experiencePoints) || 0));
            entry.fantasyExperience = Math.max(entry.fantasyExperience, Math.max(0, Number(clan.fantasyExperiencePoints) || 0));
            const isLeader = Guilds.tierOf(clan.rankKey) === 'clanLeader';
            if (isLeader && !entry.leader) entry.leader = user.username;
            if (isLeader || !entry.abbreviation) {
                entry.name = String(clan.name).trim();
                entry.abbreviation = String(clan.abbreviation || '').trim();
                entry.about = String(clan.bio || '').slice(0, 1000);
                entry.avatarUrl = avatarOf(clan.avatarUrl);
                entry.createdBy = String(clan.createdBy || '');
                entry.createdAt = clan.createdAt || null;
            }
            byName.set(key, entry);
        }
        const guilds = [...byName.values()].map(entry => ({ ...entry, total: entry.experience + entry.fantasyExperience }))
            .sort((a, b) => b.total - a.total || b.members - a.members || a.name.localeCompare(b.name));
        guilds.forEach((guild, index) => {
            guild.position = index + 1;
            const level = levelOfGuild(guild.total);
            guild.level = level.level;
            guild.progress = level;
        });
        guildCache = { at: now(), guilds };
        return guilds;
    }
    const guildRow = guild => ({ name: guild.name, abbreviation: guild.abbreviation, avatarUrl: guild.avatarUrl, position: guild.position,
        level: guild.level, experience: guild.total, members: guild.members });

    function guildOfUser(user) {
        if (!hasClan(user)) return null;
        const clan = user.profile.clan;
        const role = memberRole(user);
        return { name: String(clan.name).trim(), abbreviation: String(clan.abbreviation || '').trim(), tier: role.tier, role: Guilds.roleLabel(role.tier, role.name, WORDS),
            earnsExp: Guilds.roleEarns(clan.roleExp, role.tier, role.name) };
    }

    async function guilds(user) {
        const list = await guildLadder();
        const me = await fresh(user);
        const mine = guildOfUser(me);
        const entry = mine ? list.find(guild => sameName(guild.name, mine.name)) : null;
        return { status: 200, body: { guilds: list.slice(0, LADDER_LIMIT).map(guildRow), total: list.length,
            mine: mine ? { ...mine, ...(entry ? guildRow(entry) : {}) } : null } };
    }

    async function guild(user, name) {
        const wanted = nameArg(name);
        const members = wanted ? await clanMembers(wanted) : [];
        if (!members.length) return { status: 404, body: { error: 'That guild doesn\'t exist.' } };
        const entry = (await guildLadder()).find(row => sameName(row.name, wanted)) || null;
        const leader = members.find(member => memberTier(member) === 'clanLeader') || members[0];
        const clan = { ...leader.profile.clan, customRankNames: customNames(leader.profile.clan) };
        const me = await fresh(user);
        const mine = members.find(member => sameName(member.username, me.username)) || null;
        const myTier = mine ? memberTier(mine) : null;
        const ladder = entry || { name: String(clan.name).trim(), total: 0, position: null, members: members.length };
        const progress = levelOfGuild(ladder.total || 0);
        const roleList = Guilds.rolesOf(clan, WORDS).map(role => ({ ...role,
            editable: Boolean(mine) && Guilds.mayEditRolesIn(myTier, role.tier),
            assignable: Boolean(mine) && Guilds.mayGiveTier(myTier, role.tier),
            members: members.filter(member => { const own = memberRole(member); return own.tier === role.tier && own.name === role.name; }).length }));
        const order = member => Guilds.tierLevel(memberTier(member));
        const memberRows = members.slice().sort((a, b) => order(a) - order(b) || String(a.username).localeCompare(String(b.username)))
            .map(member => {
                const role = memberRole(member);
                const ranked = rankedOf(member);
                const arena = canPlay(member);
                return { name: member.username, tier: role.tier, roleName: role.name, role: Guilds.roleLabel(role.tier, role.name, WORDS),
                    earnsExp: Guilds.roleEarns(clan.roleExp, role.tier, role.name), joinedAt: member.profile.clan.joinedAt || null,
                    arena: arena ? { level: ranked.level, rank: Ranks.forLevel(ranked.level).name, avatarUrl: playerAvatar(member),
                        online: Boolean(matchmaking?.isOnline?.(member.username)) } : null,
                    manageable: Boolean(mine) && !sameName(member.username, me.username) && Guilds.mayManage(myTier, role.tier) };
            });
        return { status: 200, body: {
            guild: { name: String(clan.name).trim(), abbreviation: String(clan.abbreviation || '').trim(), about: String(clan.bio || '').slice(0, 1000),
                avatarUrl: avatarOf(clan.avatarUrl), createdBy: String(clan.createdBy || ''), createdAt: clan.createdAt || null,
                position: ladder.position || null, level: progress.level, experience: ladder.total || 0, progress, members: members.length },
            members: memberRows, roles: roleList,
            you: { member: Boolean(mine), inOtherGuild: !mine && hasClan(me), tier: myTier,
                role: mine ? Guilds.roleLabel(myTier, memberRole(mine).name, WORDS) : null,
                canEditRoles: Boolean(mine) && Guilds.TIERS.some(tier => Guilds.mayEditRolesIn(myTier, tier)),
                canManageMembers: Boolean(mine) && Guilds.can(myTier, 'assignRanks') },
            words: WORDS,
        } };
    }

    function newClan({ name, abbreviation, about, creator, shared = null, tier = 'member' }) {
        const at = new Date(now());
        const base = shared || { name, abbreviation, avatarUrl: '', bio: about, experiencePoints: 0, fantasyExperiencePoints: 0,
            createdBy: creator, createdAt: at, customRankNames: customNames({}), roleExp: {} };
        return { name: base.name, abbreviation: base.abbreviation, rankKey: tier, customRankName: '', rank: Guilds.TIER_NAMES[tier],
            avatarUrl: base.avatarUrl || '', joinedAt: at, bio: base.bio || '', experiencePoints: Math.max(0, Number(base.experiencePoints) || 0),
            fantasyExperiencePoints: Math.max(0, Number(base.fantasyExperiencePoints) || 0), createdBy: base.createdBy || '',
            createdAt: base.createdAt || at, customRankNames: customNames(base), roleExp: Guilds.normalizeRoleExp(base.roleExp, customNames(base)) };
    }
    // Only a player with no guild gets one: checked in the write itself, so two quick clicks can't put them in two.
    const noGuild = username => ({ username, $or: [{ 'profile.clan': { $exists: false } }, { 'profile.clan': null }, { 'profile.clan.name': { $in: ['', null] } }] });

    async function createGuild(user, body) {
        const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
        const abbreviation = typeof body?.abbreviation === 'string' ? body.abbreviation.trim() : '';
        const about = typeof body?.about === 'string' ? body.about.trim().slice(0, 1000) : '';
        if (name.length < 3 || name.length > 35 || !NAME_RE.test(name)) return { status: 400, body: { error: 'A guild name is 3 to 35 letters, numbers or spaces.' } };
        if (abbreviation.length < 2 || abbreviation.length > 4 || !ABBREVIATION_RE.test(abbreviation)) {
            return { status: 400, body: { error: 'A guild tag is 2 to 4 letters or numbers.' } };
        }
        const me = await fresh(user);
        if (hasClan(me)) return { status: 409, body: { error: 'Leave your guild before you start a new one.' } };
        const taken = await users()?.findOne?.({ $or: [
            { 'profile.clan.name': { $regex: `^${escapeRegex(name)}$`, $options: 'i' } },
            { 'profile.clan.abbreviation': { $regex: `^${escapeRegex(abbreviation)}$`, $options: 'i' } },
        ] });
        if (taken) return { status: 409, body: { error: 'Another guild already has that name or tag.' } };
        const result = await users()?.updateOne?.(noGuild(me.username),
            { $set: { 'profile.clan': newClan({ name, abbreviation, about, creator: me.username, tier: 'clanLeader' }) } });
        if (!result || result.matchedCount === 0) return { status: 409, body: { error: 'Leave your guild before you start a new one.' } };
        forgetGuilds();
        return { status: 201, body: { name } };
    }

    async function joinGuild(user, body) {
        const members = await clanMembers(nameArg(body?.name));
        if (!members.length) return { status: 404, body: { error: 'That guild doesn\'t exist.' } };
        const me = await fresh(user);
        if (hasClan(me)) {
            return { status: 409, body: { error: sameName(me.profile.clan.name, members[0].profile.clan.name)
                ? 'You are already in this guild.' : 'You can be in one guild at a time. Leave your guild first.' } };
        }
        const leader = members.find(member => memberTier(member) === 'clanLeader') || members[0];
        const result = await users()?.updateOne?.(noGuild(me.username), { $set: { 'profile.clan': newClan({ shared: leader.profile.clan, tier: 'member' }) } });
        if (!result || result.matchedCount === 0) return { status: 409, body: { error: 'You can be in one guild at a time. Leave your guild first.' } };
        forgetGuilds();
        return { status: 200, body: { name: String(leader.profile.clan.name).trim() } };
    }

    async function leaveGuild(user) {
        const me = await fresh(user);
        if (!hasClan(me)) return { status: 400, body: { error: 'You are not in a guild.' } };
        if (memberTier(me) === 'clanLeader') {
            const others = (await clanMembers(me.profile.clan.name)).filter(member => !sameName(member.username, me.username));
            if (others.length && !others.some(member => memberTier(member) === 'clanLeader')) {
                return { status: 409, body: { error: 'Make another member Guild Leader before you leave.' } };
            }
        }
        await users()?.updateOne?.({ username: me.username }, { $set: { 'profile.clan': null } });
        forgetGuilds();
        return { status: 200, body: { left: true } };
    }

    // The acting member, fresh from the database, with their guild's members.
    async function actingMember(user) {
        const me = await fresh(user);
        if (!hasClan(me)) return { error: { status: 400, body: { error: 'You are not in a guild.' } } };
        const members = await clanMembers(me.profile.clan.name);
        const self = members.find(member => sameName(member.username, me.username)) || me;
        return { me: self, tier: memberTier(self), members, clan: { ...self.profile.clan, customRankNames: customNames(self.profile.clan) } };
    }
    const ids = members => members.map(member => member._id).filter(id => id !== undefined);

    async function saveRole(user, body) {
        const acting = await actingMember(user);
        if (acting.error) return acting.error;
        const tier = Guilds.TIERS.includes(body?.tier) ? body.tier : null;
        if (!tier) return { status: 400, body: { error: 'Pick what the role can do.' } };
        if (!Guilds.mayEditRolesIn(acting.tier, tier)) return { status: 403, body: { error: 'Your role can\'t change roles at that level.' } };
        if (typeof body?.earnsExp !== 'boolean') return { status: 400, body: { error: 'Choose whether the role earns EXP for the guild.' } };
        const names = acting.clan.customRankNames;
        const roleExp = Guilds.normalizeRoleExp(acting.clan.roleExp, names);
        const name = Guilds.cleanRoleName(body?.name);
        const previous = Guilds.cleanRoleName(body?.previousName);
        let renamed = null;
        if (!name && !previous) {
            roleExp[tier] = body.earnsExp; // the tier's own role (Member, Captain, ...)
        } else {
            if (!name) return { status: 400, body: { error: 'Give the role a name.' } };
            const list = names[tier].slice();
            const index = previous ? list.indexOf(previous) : -1;
            if (previous && index === -1) return { status: 404, body: { error: 'That role no longer exists.' } };
            if ([...Object.values(WORDS), ...Object.values(Guilds.TIER_NAMES)].some(word => sameName(word, name))) {
                return { status: 409, body: { error: 'That name is already one of the guild\'s standard roles.' } };
            }
            if (list.some((entry, at) => at !== index && sameName(entry, name))) {
                return { status: 409, body: { error: 'The guild already has a role with that name at that level.' } };
            }
            if (index === -1) {
                if (list.length >= Guilds.ROLES_PER_TIER) return { status: 409, body: { error: `A level can hold ${Guilds.ROLES_PER_TIER} roles.` } };
                list.push(name);
            } else {
                list[index] = name;
                if (previous !== name) renamed = previous;
                delete roleExp[Guilds.roleKey(tier, previous)];
            }
            names[tier] = list;
            roleExp[Guilds.roleKey(tier, name)] = body.earnsExp;
        }
        const store = users();
        const clean = Guilds.normalizeRoleExp(roleExp, names);
        await store?.updateMany?.({ _id: { $in: ids(acting.members) } }, { $set: { 'profile.clan.customRankNames': names, 'profile.clan.roleExp': clean } });
        if (renamed) {
            const holders = acting.members.filter(member => { const own = memberRole(member); return own.tier === tier && own.name === renamed; });
            if (holders.length) await store?.updateMany?.({ _id: { $in: ids(holders) } },
                { $set: { 'profile.clan.customRankName': name, 'profile.clan.rank': rankLabelFor(tier, name) } });
        }
        return { status: 200, body: { saved: true } };
    }

    async function deleteRole(user, body) {
        const acting = await actingMember(user);
        if (acting.error) return acting.error;
        const tier = Guilds.TIERS.includes(body?.tier) ? body.tier : null;
        const name = Guilds.cleanRoleName(body?.name);
        if (!tier || !name) return { status: 400, body: { error: 'Pick a role to delete.' } };
        if (!Guilds.mayEditRolesIn(acting.tier, tier)) return { status: 403, body: { error: 'Your role can\'t change roles at that level.' } };
        const names = acting.clan.customRankNames;
        if (!names[tier].includes(name)) return { status: 404, body: { error: 'That role no longer exists.' } };
        names[tier] = names[tier].filter(entry => entry !== name);
        const roleExp = Guilds.normalizeRoleExp(acting.clan.roleExp, names);
        const store = users();
        await store?.updateMany?.({ _id: { $in: ids(acting.members) } }, { $set: { 'profile.clan.customRankNames': names, 'profile.clan.roleExp': roleExp } });
        const holders = acting.members.filter(member => { const own = memberRole(member); return own.tier === tier && own.name === name; });
        if (holders.length) await store?.updateMany?.({ _id: { $in: ids(holders) } },
            { $set: { 'profile.clan.customRankName': '', 'profile.clan.rank': rankLabelFor(tier, '') } });
        return { status: 200, body: { deleted: true } };
    }

    async function setMemberRole(user, body) {
        const acting = await actingMember(user);
        if (acting.error) return acting.error;
        const target = acting.members.find(member => sameName(member.username, body?.username));
        if (!target) return { status: 404, body: { error: 'That player isn\'t in your guild.' } };
        if (sameName(target.username, acting.me.username)) return { status: 400, body: { error: 'Ask another guild leader to change your own role.' } };
        const tier = Guilds.TIERS.includes(body?.tier) ? body.tier : null;
        const name = Guilds.cleanRoleName(body?.role);
        if (!tier) return { status: 400, body: { error: 'Pick a role.' } };
        if (!Guilds.mayManage(acting.tier, memberTier(target)) || !Guilds.mayGiveTier(acting.tier, tier)) {
            return { status: 403, body: { error: 'Your role can\'t give that role to that member.' } };
        }
        if (name && !acting.clan.customRankNames[tier].includes(name)) return { status: 404, body: { error: 'That role no longer exists.' } };
        const store = users();
        if (tier === 'clanLeader') {
            // Handing on the leadership: the old Guild Leader becomes a Leader.
            const leaders = acting.members.filter(member => memberTier(member) === 'clanLeader');
            if (leaders.length) await store?.updateMany?.({ _id: { $in: ids(leaders) } },
                { $set: { 'profile.clan.rankKey': 'leader', 'profile.clan.customRankName': '', 'profile.clan.rank': rankLabelFor('leader', '') } });
        }
        await store?.updateOne?.({ _id: target._id, 'profile.clan.name': target.profile.clan.name },
            { $set: { 'profile.clan.rankKey': tier, 'profile.clan.customRankName': name, 'profile.clan.rank': rankLabelFor(tier, name) } });
        return { status: 200, body: { saved: true } };
    }

    async function removeMember(user, body) {
        const acting = await actingMember(user);
        if (acting.error) return acting.error;
        const target = acting.members.find(member => sameName(member.username, body?.username));
        if (!target) return { status: 404, body: { error: 'That player isn\'t in your guild.' } };
        if (sameName(target.username, acting.me.username)) return { status: 400, body: { error: 'Use Leave guild to leave.' } };
        if (!Guilds.mayManage(acting.tier, memberTier(target))) return { status: 403, body: { error: 'Your role can\'t remove that member.' } };
        await users()?.updateOne?.({ _id: target._id, 'profile.clan.name': target.profile.clan.name }, { $set: { 'profile.clan': null } });
        forgetGuilds();
        return { status: 200, body: { removed: true } };
    }

    /** matchmaking.cjs: a Ranked experience gain; the guild gets its share when the member's role earns it. */
    async function addGuildExperience(username, gain) {
        const user = await users()?.findOne?.({ username });
        if (!hasClan(user) || !Guilds.memberEarns(user.profile.clan)) return 0;
        const share = Guilds.clanShareOf(gain);
        if (share <= 0) return 0;
        const members = await clanMembers(user.profile.clan.name);
        await users()?.updateMany?.({ _id: { $in: ids(members) } }, { $inc: { 'profile.clan.fantasyExperiencePoints': share } });
        forgetGuilds();
        return share;
    }

    // ---------------------------------------------------------------- buddies
    const links = () => getCollection(BUDDIES);
    const pairOf = (a, b) => [lower(a), lower(b)].sort().join('|');
    let indexed = false;
    async function ensureIndex() {
        if (indexed) return;
        indexed = true;
        try { await links()?.createIndex?.({ pair: 1 }, { unique: true }); await links()?.createIndex?.({ users: 1 }); } catch { /* reads still work */ }
    }
    async function buddyStatus(me, other) {
        if (sameName(me, other)) return 'self';
        const link = await links()?.findOne?.({ pair: pairOf(me, other) });
        if (!link) return 'none';
        if (link.status === 'buddies') return 'buddies';
        return link.from === lower(me) ? 'sent' : 'received';
    }

    async function buddies(user) {
        const me = lower(user.username);
        const found = await links()?.find?.({ users: me })?.toArray?.() || [];
        const otherOf = link => link.names?.[link.users.find(name => name !== me)] || link.users.find(name => name !== me);
        const accepted = found.filter(link => link.status === 'buddies').map(otherOf);
        const cards = new Map();
        if (accepted.length) {
            const cursor = users()?.find?.({ username: { $in: accepted } },
                { projection: { username: 1, role: 1, finalFantasyArenaTester: 1, 'finalFantasyArena.ranked': 1, 'finalFantasyArena.avatar.version': 1, 'profile.avatarUrl': 1, 'profile.clan': 1 } });
            for (const other of cursor?.toArray ? await cursor.toArray() : []) cards.set(lower(other.username), other);
        }
        const buddyRows = accepted.map(name => {
            const other = cards.get(lower(name));
            if (!other || !canPlay(other)) return { name, missing: true };
            const ranked = rankedOf(other);
            const rank = Ranks.forLevel(ranked.level);
            const guild = guildOfUser(other);
            return { name: other.username, avatarUrl: playerAvatar(other), level: ranked.level, rank: rank.name, hat: rank.hat,
                online: Boolean(matchmaking?.isOnline?.(other.username)), inBattle: Boolean(matchmaking?.inBattle?.(other.username)),
                guild: guild ? guild.abbreviation || guild.name : null };
        }).filter(row => !row.missing)
            .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
        const pending = which => found.filter(link => link.status !== 'buddies' && (link.from === me) === (which === 'sent')).map(link => ({ name: otherOf(link), at: link.at || null }));
        return { status: 200, body: { buddies: buddyRows, received: pending('received'), sent: pending('sent'), limit: MAX_BUDDIES } };
    }

    async function requestBuddy(user, body) {
        await ensureIndex();
        const target = await findPlayer(body?.name);
        if (!target || !canPlay(target)) return { status: 404, body: { error: 'No Fantasy Arena player has that name.' } };
        if (sameName(target.username, user.username)) return { status: 400, body: { error: 'You can\'t add yourself.' } };
        const store = links();
        if (!store?.findOne) return { status: 503, body: { error: 'Buddy lists are unavailable right now.' } };
        const pair = pairOf(user.username, target.username);
        const link = await store.findOne({ pair });
        if (link?.status === 'buddies') return { status: 200, body: { status: 'buddies' } };
        if (link && link.from !== lower(user.username)) return acceptBuddy(user, { name: target.username });
        if (link) return { status: 200, body: { status: 'sent' } };
        const count = await store.countDocuments?.({ users: lower(user.username) }) ?? 0;
        if (count >= MAX_BUDDIES) return { status: 409, body: { error: `A buddy list holds ${MAX_BUDDIES} players.` } };
        try {
            await store.insertOne({ pair, users: [lower(user.username), lower(target.username)], names: { [lower(user.username)]: user.username,
                [lower(target.username)]: target.username }, from: lower(user.username), status: 'pending', at: new Date(now()) });
        } catch (error) {
            if (error?.code !== 11000) throw error; // the same request sent twice at once
        }
        return { status: 200, body: { status: 'sent' } };
    }

    async function acceptBuddy(user, body) {
        const name = nameArg(body?.name);
        const store = links();
        const link = name ? await store?.findOne?.({ pair: pairOf(user.username, name) }) : null;
        if (!link || link.status === 'buddies' || link.from === lower(user.username)) return { status: 404, body: { error: 'That buddy request has ended.' } };
        await store.updateOne({ pair: link.pair, status: 'pending' }, { $set: { status: 'buddies', since: new Date(now()) } });
        return { status: 200, body: { status: 'buddies' } };
    }

    // Saying no to a request, taking back your own, or removing a buddy.
    async function removeBuddy(user, body) {
        const name = nameArg(body?.name);
        if (!name) return { status: 400, body: { error: 'Pick a player.' } };
        await links()?.deleteOne?.({ pair: pairOf(user.username, name) });
        return { status: 200, body: { status: 'none' } };
    }

    // ---------------------------------------------------------------- profiles
    async function usageOf(name) {
        const store = getCollection(RESULTS);
        if (!store?.find) return null;
        const cursor = store.find({ sides: { $elemMatch: { name, bot: { $ne: true } } }, winner: { $in: [0, 1] } },
            { projection: { _id: 0, endedAt: 1, winner: 1, mode: 1, sides: 1 } });
        const results = await (cursor.sort ? cursor.sort({ endedAt: -1 }) : cursor).limit?.(USAGE_BATTLES).toArray?.()
            ?? await cursor.toArray();
        const characters = new Map();
        const teams = new Map();
        let current = null;
        for (const result of results) {
            const side = (result.sides || []).findIndex(entry => entry?.name === name && !entry.bot);
            const team = side >= 0 && Array.isArray(result.sides[side].team) ? result.sides[side].team.map(String).slice(0, 3) : null;
            if (!team || team.length !== 3) continue;
            const won = result.winner === side;
            if (!current) current = { team, mode: result.mode, at: result.endedAt || null };
            for (const id of new Set(team)) {
                const row = characters.get(id) || { id, battles: 0, wins: 0 };
                row.battles += 1;
                if (won) row.wins += 1;
                characters.set(id, row);
            }
            const key = team.slice().sort().join('|');
            const row = teams.get(key) || { team, battles: 0, wins: 0, lastAt: result.endedAt || null };
            row.battles += 1;
            if (won) row.wins += 1;
            teams.set(key, row);
        }
        return {
            battles: results.length,
            characters: [...characters.values()].sort((a, b) => b.battles - a.battles || b.wins - a.wins || a.id.localeCompare(b.id)).slice(0, TOP_CHARACTERS),
            teams: [...teams.values()].sort((a, b) => b.battles - a.battles || b.wins - a.wins).slice(0, TOP_TEAMS)
                .map(({ team, battles, wins }) => ({ team, battles, wins })),
            current,
        };
    }

    async function profile(user, name) {
        const target = await findPlayer(name || user.username);
        // Fantasy Arena is private: only players who can open it have a profile here.
        if (!target || !canPlay(target)) return { status: 404, body: { error: 'No Fantasy Arena player has that name.' } };
        const self = sameName(target.username, user.username);
        const [card, usage, history, buddy] = await Promise.all([
            matchmaking?.cardOf ? matchmaking.cardOf(target) : null,
            usageOf(target.username),
            playerHistory ? playerHistory(target.username).catch(() => null) : null,
            self ? 'self' : buddyStatus(user.username, target.username),
        ]);
        const privacy = privacyOf(target);
        const showTop = self || privacy.showTopTeams;
        const showCurrent = self || privacy.showCurrentTeam;
        const ranked = rankedOf(target);
        return { status: 200, body: {
            player: card || { name: target.username, avatarUrl: playerAvatar(target), level: ranked.level, experience: ranked.experience,
                rank: Ranks.forLevel(ranked.level).name, hat: Ranks.forLevel(ranked.level).hat, wins: 0, losses: 0, streak: 0, bestStreak: 0,
                peak: { level: ranked.level, position: null, top: false, rank: Ranks.forLevel(ranked.level).name } },
            self,
            records: history?.records || null,
            characters: usage?.characters || [],
            battles: usage?.battles || 0,
            teams: {
                top: showTop ? usage?.teams || [] : null,
                current: showCurrent ? usage?.current || null : null,
                hidden: { top: !privacy.showTopTeams, current: !privacy.showCurrentTeam },
            },
            ...(self ? { privacy } : {}),
            guild: guildOfUser(target),
            buddy,
        } };
    }

    async function savePrivacy(user, body) {
        const update = {};
        for (const key of ['showTopTeams', 'showCurrentTeam']) {
            if (body?.[key] === undefined) continue;
            if (typeof body[key] !== 'boolean') return { status: 400, body: { error: 'Choose show or hide.' } };
            update[`finalFantasyArena.profilePrivacy.${key}`] = body[key];
        }
        if (!Object.keys(update).length) return { status: 400, body: { error: 'Choose show or hide.' } };
        // Only ever your own account.
        await users()?.updateOne?.({ username: user.username }, { $set: update });
        return { status: 200, body: { privacy: privacyOf(await fresh(user)) } };
    }

    // ---------------------------------------------------------------- the handler
    function readBody(req) {
        if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
        return new Promise(resolve => {
            let text = '';
            req.on('data', chunk => { text += chunk; if (text.length > 8_000) req.destroy(); });
            req.on('end', () => { try { resolve(JSON.parse(text || '{}')); } catch { resolve({}); } });
            req.on('error', () => resolve({}));
        });
    }
    let queue = Promise.resolve();
    // Writes run one at a time, so two quick clicks can't both pass a check before either is saved.
    const serial = work => { const run = queue.then(work); queue = run.catch(() => {}); return run; };

    async function handler(req, res) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
        try {
            const user = await resolveUser(req);
            if (!canPlay(user)) return send(user ? 403 : 401, { error: 'Sign in with an account that can open Fantasy Arena.' });
            const url = new URL(req.url, 'http://localhost');
            const path = url.pathname.replace(/\/+$/, '');
            if (req.method === 'GET') {
                if (path === '/player') { const result = await profile(user, url.searchParams.get('name')); return send(result.status, result.body); }
                if (path === '/buddies') { const result = await buddies(user); return send(result.status, result.body); }
                if (path === '/guilds') { const result = await guilds(user); return send(result.status, result.body); }
                if (path === '/guild') { const result = await guild(user, url.searchParams.get('name')); return send(result.status, result.body); }
                return send(404, { error: 'Not found.' });
            }
            if (req.method !== 'POST') return send(405, { error: 'Not allowed.' });
            // Pages send JSON; a form on another site can't.
            if (!/^application\/json\b/i.test(String(req.headers?.['content-type'] || ''))) return send(415, { error: 'Send JSON.' });
            const body = await readBody(req);
            const routes = {
                '/privacy': savePrivacy,
                '/buddies/request': requestBuddy, '/buddies/accept': acceptBuddy, '/buddies/remove': removeBuddy,
                '/guild/create': createGuild, '/guild/join': joinGuild, '/guild/leave': leaveGuild,
                '/guild/role': saveRole, '/guild/role/delete': deleteRole, '/guild/member': setMemberRole, '/guild/remove': removeMember,
            };
            const route = routes[path];
            if (!route) return send(404, { error: 'Not found.' });
            const result = await serial(() => route(user, body));
            return send(result.status, result.body);
        } catch (error) {
            console.error('Fantasy Arena social error:', error?.message || error);
            return send(503, { error: 'That didn\'t work just now. Try again in a moment.' });
        }
    }
    handler.addGuildExperience = (username, gain) => serial(() => addGuildExperience(username, gain));
    handler.forgetGuilds = forgetGuilds;
    return handler;
};
module.exports.WORDS = WORDS;
module.exports.BUDDIES = BUDDIES;
