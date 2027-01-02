'use strict';

/* Fantasy Arena character maker, server side (served at /fantasy-arena/maker/). kito, Dec 25.
 *
 * Administrators build characters on the site (maker.html) from the effects, targets, classes and conditions in
 * maker-catalog.js, which also checks everything saved here. A character moves through:
 *   draft  ->  art (the waiting area: sent to kito, who adds the face, full body, skill pictures and animations)  ->  live
 * A Rework starts from a live character and goes the same way; the live version stays as it is until the Rework is
 * launched, and Roll back puts the version before it back. Launched characters are laid on the roster by the editor
 * (editor.cjs -> character-edits.js), so they reach new battles, character select, the homepage and Characters & Skills
 * without a deploy. Each launch adds its own news post (kito's rule: anything added or changed gets a news post).
 *
 * Only `owners` (kito, unless FF_MAKER_OWNERS names others; '*' = every administrator; see maker-owners.cjs) can add art, launch,
 * roll back or retire. Everyone else with an administrator account can make, rework, save and send characters.
 *
 *   GET    entries               { entries, owner }
 *   POST   entries               a new draft: { kind: 'new' } or { kind: 'rework', reworkOf: id }
 *   GET    entries/<id>          one entry
 *   PUT    entries/<id>          save the character (drafts and the waiting area)
 *   DELETE entries/<id>          throw a draft away
 *   POST   entries/<id>/send     to the waiting area for art          POST entries/<id>/back      back to draft
 *   PUT    entries/<id>/art      owners: pictures and animations      POST entries/<id>/launch    owners: into the game
 *   POST   entries/<id>/rollback owners: the version before it        POST entries/<id>/retire    owners: out of the game
 *   GET    launched.json         what is live (for pages and tests)
 */
const { randomBytes } = require('node:crypto');
const catalog = require('./maker-catalog.js');
const tools = require('./character-edits.js');
const { roster } = require('./roster.js');
const { makerOwners } = require('../../maker-owners.cjs');
const { canPreviewRanger } = require('./permissions.cjs');
const { refreshSora } = require('./sora.cjs');
const garland = require('./garland.cjs');
const refreshGarlandPassive = require('./garland-passive.cjs');

const ENTRIES = 'ff_made_characters';
const EDITS = 'ff_character_edits';
const MAX_JSON = 256 * 1024;
const ART = catalog.ART;

function readBody(req, limit) {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(Buffer.from(JSON.stringify(req.body)));
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}
const clone = (value) => JSON.parse(JSON.stringify(value));
const isAdmin = (user) => String(user?.role || '').trim().toLowerCase() === 'admin';
const ANIMATIONS = ['idle', 'attack', 'cast', 'hurt', 'ko', 'victory', 'stun', 'heavy', 'special'];

function refreshLightSwords(fighter) {
    const passive = fighter?.passive;
    if (fighter?.id !== 'soldier-of-light' || !passive?.swordsOfLight) return fighter;
    const description = passive.description.replace(/\bunpierceable (damage reduction)/i, '$1');
    return { ...fighter, passive: { ...passive, description, swordsOfLight: { ...passive.swordsOfLight, pierceable: true } } };
}

module.exports = function createFinalFantasyMaker({ resolveUser, getCollection = () => null, editor = null, owners = process.env.FF_MAKER_OWNERS, retryMs = 5000, now = () => new Date() }) {
    const collection = (name) => getCollection(name) || null;
    const { isOwner } = makerOwners(owners);
    let live = [];
    let loaded = false;

    /** The live characters, laid on the roster through the editor (or straight on, without one). */
    function publish(list) {
        list = list.map(entry => {
            if (entry.fighter.id === 'sora' || entry.fighter.id === 'soldier-of-light') {
                return { ...entry, fighter: refreshSora(refreshLightSwords(entry.fighter)) };
            }
            if (entry.fighter.id !== garland.id) return entry;
            const fighter = { ...refreshGarlandPassive(entry.fighter) };
            if (fighter.mission?.each) return { ...entry, fighter };
            // Releases saved before Garland's mission was added still carry their original fighter record.
            fighter.mission = garland.mission;
            fighter.unlock = garland.unlock;
            delete fighter.missionOptional;
            const news = newsPost({ ...entry, newsText: '' }, fighter, entry.launchedAt || now().toISOString());
            if (entry.kind === 'rework') news.paragraphs.push(`Unlock Garland with ${garland.mission.name}. ${garland.mission.text}`);
            return { ...entry, fighter, news };
        });
        live = list;
        const fighters = list.map(entry => require('./ranger-barrage.cjs')(entry.fighter));
        // Existing launch posts are stored in the database with the former branding.
        const rebrand = (text) => text.replace(/Final Fantasy Arena/gi, 'Fantasy Arena').replaceAll('Sora (Kingdom of Hearts)', 'Sora (Kingdom Hearts)');
        const news = list.filter((entry) => entry.news).map(({ news }) => ({
            ...news,
            title: rebrand(news.title),
            paragraphs: news.paragraphs.map(rebrand),
            link: { ...news.link, text: rebrand(news.link.text), href: news.link.href.replace(/^\/final-fantasy(?=\b)/, '/fantasy') },
        })).reverse();
        if (editor?.setLaunched) editor.setLaunched(fighters, news);
        else tools.apply(roster, tools.edits(), fighters);
    }
    async function refresh() {
        const store = collection(ENTRIES);
        if (!store) return false;
        // Retire earlier public Ranger records while preserving the administrator review.
        if (!loaded && store.updateMany) {
            await store.updateMany(
                { 'fighter.id': 'ranger', rangerReview: { $ne: true }, status: { $in: ['live','scheduled','waiting','pending','changes','art'] } },
                { $set: { status: 'retired', retiredAt: now().toISOString() },
                  $unset: { batch: '', releaseAt: '', news: '' }, $inc: { revision: 1 } }
            );
        }
        const list = await store.find({ status: 'live' }).toArray();
        list.sort((a, b) => String(a.launchedAt || '').localeCompare(String(b.launchedAt || '')));
        publish(list.filter(entry => entry.fighter.id !== 'ranger'));
        loaded = true;
        return true;
    }
    if (retryMs) {
        const timer = setInterval(() => { refresh().then((done) => { if (done) clearInterval(timer); }).catch(() => {}); }, retryMs);
        timer.unref?.();
        refresh().catch(() => {});
    }

    if (retryMs) {
        const run = () => loaded && require('./release-batch.cjs').due({store:collection(ENTRIES),now,newsPost,refresh})
            .catch(error=>console.error('Character release check',error.message));
        setInterval(run,15000).unref?.();
        run();
    }
    const send = (res, status, body) => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
    };
    const rosterIds = () => roster.map((fighter) => fighter.id);
    // The character a Rework starts from: as it plays now (code, editor changes and earlier Reworks included).
    const liveFighter = (id) => {
        const fighter = roster.find((entry) => entry.id === id);
        return fighter ? clone(fighter) : null;
    };
    const view = (entry) => ({
        ...entry,
        ...(entry.status === 'live' ? { fighter: live.find(saved => saved._id === entry._id)?.fighter || entry.fighter, draft: undefined }
            : { fighter: refreshGarlandPassive(entry.fighter) }),
        _id: undefined, id: entry._id, characterId: entry.fighter?.id,
    });
    function check(entry, body) {
        const base = entry.kind === 'rework' ? refreshLightSwords(refreshGarlandPassive(entry.base)) : null;
        const { fighter, problems } = catalog.cleanCharacter(body, { base, rosterIds: rosterIds() });
        if (entry.kind === 'new') {
            const taken = rosterIds().includes(fighter.id) && !live.some((other) => other._id === entry._id && other.fighter.id === fighter.id);
            if (taken) problems.push('Another character already has this name. Pick a different one.');
        }
        return { fighter: refreshSora(refreshLightSwords(refreshGarlandPassive(fighter))), problems };
    }
    // The art kito adds before a launch, laid on the character.
    function withArt(fighter, art = {}) {
        const out = clone(fighter);
        if (art.portrait) out.portrait = art.portrait;
        if (art.render) out.render = art.render;
        for (const skill of tools.skillsOf(out)) if (art.icons?.[skill.id]) skill.icon = art.icons[skill.id];
        // Every alternate version is a copy inside its slot (jack, swap): keep their pictures in step.
        for (const skill of out.skills || []) {
            for (const alt of Object.values(skill.jack || {})) if (art.icons?.[alt.id]) alt.icon = art.icons[alt.id];
            if (skill.swap && art.icons?.[skill.swap.id]) skill.swap.icon = art.icons[skill.swap.id];
        }
        const sheets = Object.fromEntries(Object.entries(art.sheets || {}).filter(([name, file]) => ANIMATIONS.includes(name) && ART.test(file)));
        if (Object.keys(sheets).length && art.frame?.w && art.frame?.h) {
            out.sprite = {
                base: '', sheets, w: art.frame.w, h: art.frame.h, ax: art.frame.ax ?? Math.round(art.frame.w / 2), feet: art.frame.feet ?? art.frame.h - 8,
                faces: art.frame.faces === 'right' ? 'right' : 'left', frames: Object.fromEntries(Object.keys(sheets).map((name) => [name, art.frames?.[name] || 1])),
            };
            for (const skill of tools.skillsOf(out)) if (art.anims?.[skill.id] && sheets[art.anims[skill.id]]) skill.anim = art.anims[skill.id];
        }
        return out;
    }
    function cleanArt(body, fighter) {
        const out = { icons: {}, sheets: {}, frames: {}, anims: {} };
        const pic = (value) => (typeof value === 'string' && ART.test(value) ? value : undefined);
        out.portrait = pic(body?.portrait);
        out.render = pic(body?.render);
        const ids = tools.skillsOf(fighter).map((skill) => skill.id);
        for (const id of ids) {
            if (pic(body?.icons?.[id])) out.icons[id] = body.icons[id];
            if (ANIMATIONS.includes(body?.anims?.[id])) out.anims[id] = body.anims[id];
        }
        for (const name of ANIMATIONS) {
            if (pic(body?.sheets?.[name])) {
                out.sheets[name] = body.sheets[name];
                out.frames[name] = Math.max(1, Math.min(40, Math.round(Number(body?.frames?.[name]) || 1)));
            }
        }
        const size = (value, max) => { const number = Math.round(Number(value)); return Number.isFinite(number) && number > 0 ? Math.min(max, number) : undefined; };
        if (Object.keys(out.sheets).length) {
            out.frame = { w: size(body?.frame?.w, 600), h: size(body?.frame?.h, 400), ax: size(body?.frame?.ax, 600), feet: size(body?.frame?.feet, 400),
                faces: body?.frame?.faces === 'right' ? 'right' : 'left' };
        }
        return out;
    }
    /** What still stops a launch, in plain words. */
    function launchProblems(entry) {
        const problems = [...(entry.problems || [])];
        const art = entry.art || {};
        if (entry.kind === 'new') {
            if (!art.portrait) problems.push('Add a face picture.');
            for (const skill of entry.fighter.skills) if (!art.icons?.[skill.id]) problems.push(`Add a picture for ${skill.name}.`);
        }
        if (Object.keys(art.sheets || {}).length && !(art.frame?.w && art.frame?.h)) problems.push('Give the animation frame size (width and height of one frame).');
        if (Object.keys(art.sheets || {}).length && !art.sheets.idle) problems.push('Add a standing (idle) animation, or take the other animations out.');
        return problems;
    }

    async function handle(req, res) {
        const user = await resolveUser(req);
        if (!isAdmin(user)) return send(res, user ? 403 : 401, { error: 'Only administrators can use the character maker.' });
        const store = collection(ENTRIES);
        if (!loaded && store) await refresh();
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/').map((part) => decodeURIComponent(part));
        const method = req.method;
        if (method === 'GET' && parts[0] === 'launched.json') return send(res, 200, { ok: true, launched: live.map(view) });
        if (parts[0] === 'approval') return require('./approval.cjs')({
            store, roster, user, send, res, method, id: parts[1], refresh, now, newsPost, launchProblems, withArt,
            readJson: async () => JSON.parse((await readBody(req, MAX_JSON)).toString('utf8')),
        });
        if (parts[0] !== 'entries') return send(res, 404, { error: 'Not found.' });
        if (!store) return send(res, 503, { error: 'The database is not connected, so characters cannot be saved.' });
        const owner = isOwner(user);
        const readJson = async () => JSON.parse((await readBody(req, MAX_JSON)).toString('utf8') || '{}');

        if (parts.length === 1 && method === 'GET') {
            const list = await store.find({ status: { $in: ['draft', 'art', 'live', 'replaced', 'rolled-back', 'retired'] } }).toArray();
            list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
            return send(res, 200, { ok: true, owner, entries: list.filter(entry => entry.fighter?.id !== 'ranger' || canPreviewRanger(user)).map(view) });
        }
        if (parts.length === 1 && method === 'POST') {
            let body;
            try { body = await readJson(); } catch { return send(res, 400, { error: 'That could not be read.' }); }
            const entry = { _id: randomBytes(12).toString('hex'), kind: body.kind === 'rework' ? 'rework' : 'new', status: 'draft',
                createdBy: user.username, createdAt: now().toISOString(), updatedBy: user.username, updatedAt: now().toISOString(), art: {} };
            if (entry.kind === 'rework') {
                const base = liveFighter(String(body.reworkOf || ''));
                if (!base) return send(res, 404, { error: 'That character is not in the game.' });
                entry.reworkOf = base.id;
                entry.base = base;
                entry.fighter = base;
                // Its art carries over; only skills the Rework adds would need new pictures.
                entry.art = { portrait: base.portrait, render: base.render };
                entry.problems = [];
            } else {
                entry.fighter = null;
                entry.problems = ['Give the character a name.'];
            }
            await store.insertOne(entry);
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        const entry = await store.findOne({ _id: parts[1] });
        if (!entry || (entry.fighter?.id === 'ranger' && !canPreviewRanger(user))) return send(res, 404, { error: 'That character was not found.' });
        const action = parts[2] || '';
        const save = async (fields) => {
            Object.assign(entry, fields, { updatedBy: user.username, updatedAt: now().toISOString() });
            await store.replaceOne({ _id: entry._id }, entry);
        };

        if (!action && method === 'GET') return send(res, 200, { ok: true, owner, entry: view(entry) });
        if (!action && method === 'PUT') {
            if (!['draft', 'art'].includes(entry.status)) return send(res, 409, { error: 'A launched character is changed with a new Rework.' });
            let body;
            try { body = await readJson(); } catch (error) { return send(res, error.status || 400, { error: error.status ? 'That is too much to save at once.' : 'That could not be read.' }); }
            const { fighter, problems } = check(entry, body);
            await save({ fighter, problems, draft: body, newsText: String(body.newsText || '').slice(0, 600) });
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        if (!action && method === 'DELETE') {
            if (entry.status !== 'draft' && !(owner && entry.status === 'art')) return send(res, 409, { error: 'Only drafts can be thrown away.' });
            await store.deleteOne({ _id: entry._id });
            return send(res, 200, { ok: true });
        }
        if (action === 'send' && method === 'POST') {
            if (entry.status !== 'draft') return send(res, 409, { error: 'It has already been sent.' });
            if (!entry.fighter || entry.problems?.length) return send(res, 422, { error: 'Fix these first.', problems: entry.problems || [] });
            await save({ status: 'art', sentBy: user.username, sentAt: now().toISOString() });
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        if (action === 'back' && method === 'POST') {
            if (entry.status !== 'art') return send(res, 409, { error: 'Only a character in the waiting area can go back to draft.' });
            await save({ status: 'draft' });
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        if (!owner) return send(res, 403, { error: 'Only kito can add art, launch, roll back or retire characters.' });
        if (action === 'art' && method === 'PUT') {
            if (!['art', 'draft'].includes(entry.status) || !entry.fighter) return send(res, 409, { error: 'Art is added in the waiting area.' });
            let body;
            try { body = await readJson(); } catch { return send(res, 400, { error: 'That could not be read.' }); }
            await save({ art: cleanArt(body, entry.fighter) });
            return send(res, 200, { ok: true, entry: view(entry), problems: launchProblems(entry) });
        }
        if (action === 'launch' && method === 'POST') {
            if (entry.status !== 'art') return send(res, 409, { error: 'Only a character in the waiting area can be launched.' });
            const problems = launchProblems(entry);
            if (problems.length) return send(res, 422, { error: 'Not ready to launch yet.', problems });
            const id = entry.fighter.id;
            if (entry.kind === 'new' && id === 'ranger') return send(res, 409, { error: 'Ranger has been withdrawn.' });
            if (entry.kind === 'new' && rosterIds().includes(id)) return send(res, 409, { error: 'Another character already has this name.' });
            const fighter = withArt(entry.fighter, entry.art);
            const previous = await store.findOne({ status: 'live', 'fighter.id': id });
            // The editor's saved changes to a reworked character are folded into the Rework, so they are kept with it and cleared.
            const edits = collection(EDITS);
            const previousEdit = edits ? await edits.findOne({ id }) : null;
            if (previous) { previous.status = 'replaced'; previous.replacedAt = now().toISOString(); await store.replaceOne({ _id: previous._id }, previous); }
            if (previousEdit && editor?.clearEdit) await editor.clearEdit(id);
            const date = now().toISOString();
            await save({
                status: 'live', fighter, launchedBy: user.username, launchedAt: date, previousEntry: previous?._id || null,
                previousEdit: previousEdit ? (({ _id, ...rest }) => rest)(previousEdit) : null,
                news: newsPost(entry, fighter, date),
            });
            await refresh();
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        if (action === 'rollback' && method === 'POST') {
            if (entry.status !== 'live' || entry.kind !== 'rework') return send(res, 409, { error: 'Only a launched Rework can be rolled back.' });
            await save({ status: 'rolled-back', rolledBackAt: now().toISOString() });
            if (entry.previousEntry) {
                const previous = await store.findOne({ _id: entry.previousEntry });
                if (previous) { previous.status = 'live'; await store.replaceOne({ _id: previous._id }, previous); }
            }
            const edits = collection(EDITS);
            if (entry.previousEdit && edits) await edits.replaceOne({ id: entry.previousEdit.id }, entry.previousEdit, { upsert: true });
            if (entry.previousEdit && editor?.reload) await editor.reload();
            await refresh();
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        if (action === 'retire' && method === 'POST') {
            if (entry.status !== 'live' || entry.kind !== 'new') return send(res, 409, { error: 'Only a launched new character can be taken out of the game.' });
            await save({ status: 'retired', retiredAt: now().toISOString() });
            await refresh();
            return send(res, 200, { ok: true, entry: view(entry) });
        }
        return send(res, 404, { error: 'Not found.' });
    }

    /** The news post a launch adds (kito's rule), shown on the arena's News and homepage while the arena is private. */
    function newsPost(entry, fighter, date) {
        const reworked = entry.kind === 'rework';
        // A Rework's post shows only the skills it changed (like Shinobi Arena's skill-change posts).
        const stable = (value) => (Array.isArray(value) ? `[${value.map(stable).join(',')}]` : value && typeof value === 'object'
            ? `{${Object.keys(value).sort().map((key) => `${key}:${stable(value[key])}`).join(',')}}` : JSON.stringify(value));
        const before = new Map(reworked ? tools.skillsOf(entry.base).map((skill) => [skill.id, stable(skill)]) : []);
        const changed = reworked ? tools.skillsOf(fighter).filter((skill) => before.get(skill.id) !== stable(skill)).map((skill) => skill.id) : [];
        const text = String(entry.newsText || '').trim() || (reworked
            ? `${fighter.name} has been reworked. Their new skills are below.`
            : `${fighter.name} joins Fantasy Arena.${fighter.mission ? ` Unlock them with the mission ${fighter.mission.name}: ${fighter.mission.text}` : ' They are unlocked from the start.'}`);
        return {
            key: `ff-made-${entry._id}`, date: date.slice(0, 10),
            title: reworked ? `Fantasy Arena: ${fighter.name} reworked` : `Fantasy Arena: ${fighter.name} joins the arena`,
            paragraphs: [text.slice(0, 260), ...(!reworked && fighter.id === 'sora' ? [
                'Sora chains three Keyblade strikes and cycles Fire, Thunder, and Blizzard. Continue the Keyblade chain on the same enemy to mark them for Sealing The Keyhole.',
                'Sealing The Keyhole banishes its target for two turns and features that enemy in the animation. His recut pixel sprites have cleaner outlines and a smaller scale. His portraits are available in Smooth and Pixel.',
            ] : [])], sections: [{ character: fighter.id, text: reworked ? 'The skills this Rework changed.' : 'Their full kit.', ...(changed.length ? { skills: changed } : {}) }],
            link: !reworked && ['sora', 'garland'].includes(fighter.id) ? { text: `View ${fighter.name.split(' (')[0]} in Characters & Skills`, href: `/fantasy/characters?character=${fighter.id}` }
                : { text: 'Play Fantasy Arena', href: '/fantasy-arena/' },
        };
    }

    const handler = function finalFantasyMaker(req, res) {
        handle(req, res).catch((error) => {
            console.error('Final Fantasy maker error:', error);
            if (!res.headersSent) send(res, 500, { error: 'Something went wrong in the character maker. Please try again.' });
        });
    };
    handler.refresh = refresh;
    handler.news = () => live.filter((entry) => entry.news).map((entry) => entry.news).reverse();
    return handler;
};
