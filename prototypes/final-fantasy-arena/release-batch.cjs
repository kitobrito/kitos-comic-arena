'use strict';
const { randomUUID } = require('node:crypto');
const garland = require('./garland.cjs');
const refreshGarlandPassive = require('./garland-passive.cjs');

// A scheduled batch is stored on the approved entries. The server resumes due batches
// on startup. Transactions prevent a second admin or worker from releasing half a batch.
async function transition({ store, newsPost, now }, items, action, by, when, group) {
  const date = now().toISOString();
  if (
    !Array.isArray(items) ||
    !items.length ||
    new Set(items.map((i) => i.id)).size !== items.length ||
    !['schedule', 'release', 'cancel'].includes(action)
  )
    throw new RangeError('Choose approved characters.');
  if (action === 'schedule' && !(Date.parse(when) > Date.parse(date)))
    throw new RangeError('Choose a future time.');
  const batch = randomUUID();
  await store.client.withSession((session) =>
    session.withTransaction(async () => {
      const docs = [];
      for (const item of items) {
        if (typeof item.id !== 'string' || !Number.isInteger(item.revision))
          throw new RangeError('Invalid selection.');
        const e = await store.findOne({ _id: item.id, revision: item.revision }, { session });
        if (
          !e ||
          e.fighter?.id === 'ranger' ||
          e.status !== (group ? 'scheduled' : 'waiting') ||
          (group && e.batch !== group) ||
          (!group && action === 'cancel')
        )
          throw new RangeError('Review changed. Reload before trying again.');
        if (e._id === 'approval-garland') {
          e.fighter = refreshGarlandPassive(e.fighter);
          e.fighter.mission = garland.mission;
          e.fighter.unlock = garland.unlock;
          delete e.fighter.missionOptional;
        }
        if (action !== 'cancel' && !e.fighter.mission?.wins && !e.fighter.missionOptional)
          throw new RangeError('Every character needs a mission.');
        docs.push(e);
      }
      if (
        group &&
        (await store.countDocuments({ batch: group, status: 'scheduled' }, { session })) !== docs.length
      )
        throw new RangeError('Select the whole scheduled batch.');
      for (const entry of docs) {
        entry.revision++;
        entry.updatedAt = date;
        entry.updatedBy = by;
        delete entry.batch;
        delete entry.releaseAt;
        if (action === 'schedule') {
          Object.assign(entry, { status: 'scheduled', batch, releaseAt: new Date(when).toISOString() });
        } else if (action === 'cancel') {
          entry.status = 'waiting';
        } else {
          if (await store.findOne({ status: 'live', 'fighter.id': entry.fighter.id }, { session }))
            throw new RangeError('A selected character is already live.');
          Object.assign(entry, {
            status: 'live',
            launchedAt: date,
            launchedBy: by,
            news: newsPost(entry, entry.fighter, date),
          });
        }
        await store.replaceOne({ _id: entry._id }, entry, { session });
      }
    }),
  );
}
async function due(context) {
  const { store, now, refresh } = context;
  if (!store) return;
  const pending = await store.find({ status: 'scheduled', releaseAt: { $lte: now().toISOString() } }).toArray();
  for (const group of new Set(pending.map((e) => e.batch))) {
    const entries = pending.filter((e) => e.batch === group);
    try {
      await transition(
        context,
        entries.map((e) => ({ id: e._id, revision: e.revision })),
        'release',
        entries[0].updatedBy,
        null,
        group,
      );
    } catch (error) {
      console.error('Scheduled character release', group, error.message);
    }
  }
  if (pending.length) await refresh();
}
module.exports = { transition, due };
