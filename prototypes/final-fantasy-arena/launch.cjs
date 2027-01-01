'use strict';

const KEY = 'fantasy-arena-launch';
const REFRESH_MS = 5000;
const DB_OPTIONS = { timeoutMS: 2500 };

function createLaunchState({ envPublic = () => process.env.FANTASY_ARENA_PUBLIC === '1' } = {}) {
    let saved = { revision: 0, launched: false, maintenance: false };
    let nextRead = 0;
    let pending;
    const status = () => ({
        live: envPublic() || saved.launched === true,
        maintenance: saved.maintenance,
        revision: saved.revision,
        ...(saved.release ? { release: saved.release } : {}),
    });

    function accept(doc) {
        if (doc?.revision >= saved.revision) saved = doc;
        nextRead = Date.now() + REFRESH_MS;
        return status();
    }

    async function refresh(collection) {
        if (!collection || Date.now() < nextRead) return status();
        if (!pending) {
            pending = Promise.resolve()
                .then(() => collection.findOne({ key: KEY }, DB_OPTIONS))
                .then(accept)
                .catch(() => {
                    nextRead = Date.now() + REFRESH_MS;
                    return status();
                })
                .finally(() => { pending = null; });
        }
        return pending;
    }

    async function change(collection, action, username) {
        const fields = { maintenance: action === 'maintenance', updatedAt: new Date(), updatedBy: username };
        if (action === 'launch') fields.launched = true;
        const update = { $set: fields, $inc: { revision: 1 } };
        const options = { ...DB_OPTIONS, returnDocument: 'after' };
        let doc;
        try {
            doc = await collection.findOneAndUpdate({ key: KEY }, update, { ...options, upsert: true });
        } catch (error) {
            if (error.code !== 11000) throw error;
            doc = await collection.findOneAndUpdate({ key: KEY }, update, options);
        }
        if (!doc) throw new Error('Fantasy Arena launch state was not saved.');
        return accept(doc);
    }

    return { status, refresh, change, released: () => Boolean(saved.release) };
}

const launchState = createLaunchState();

function createLaunchHandler({ getCollection, resolveUser, isAdmin, requestOrigin, state = launchState }) {
    return async (req, res) => {
        res.set('Cache-Control', 'no-store');
        const collection = getCollection();
        if (req.method === 'GET') return res.json(await state.refresh(collection));
        if (req.method !== 'POST') return res.set('Allow', 'GET, POST').sendStatus(405);
        const origin = req.get('origin');
        if (req.get('sec-fetch-site') === 'cross-site' || !origin || origin !== requestOrigin(req) || !req.is('application/json')) {
            return res.status(403).json({ error: 'Use the Fantasy Arena homepage to change launch status.' });
        }
        try {
            const user = await resolveUser(req);
            if (!isAdmin(user)) return res.status(user ? 403 : 401).json({ error: 'Only admins can change launch status.' });
            const { action, confirm } = req.body || {};
            if (!['launch', 'maintenance'].includes(action) || confirm !== true) {
                return res.status(400).json({ error: 'Confirm the launch or maintenance notice to continue.' });
            }
            if (!collection) return res.status(503).json({ error: 'Launch settings are temporarily unavailable.' });
            return res.json(await state.change(collection, action, user.username));
        } catch {
            return res.status(503).json({ error: 'Could not save the launch settings. Try again.' });
        }
    };
}

module.exports = { LAUNCH_KEY: KEY, launchState, createLaunchState, createLaunchHandler };
