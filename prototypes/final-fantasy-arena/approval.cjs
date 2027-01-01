'use strict';

const { COST_TYPES, cleanClasses } = require('./character-edits.js');
const { sora, refreshSoraSprite } = require('./sora.cjs');
const ranger = require('./ranger.cjs');
const garland = require('./garland.cjs');
const refreshGarlandPassive = require('./garland-passive.cjs');
const updateBarrageText = require('./ranger-barrage.cjs');
const key = (id) => 'approval-' + id;
const fail = (message) => {
  throw new RangeError(message);
};
function words(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    fail('Complete each text field within its length limit.');
  return value.trim();
}
function number(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max)
    fail('Enter a whole number from ' + min + ' to ' + max + '.');
  return value;
}

// Only accept editable fields. Art, IDs, effect types and release metadata come from the server.
function edit(base, body, roster) {
  const f = structuredClone(base);
  f.hpMax = number(body.hpMax, 1, 999);
  f.description = words(body.description, 800);
  if (f.passive) f.passive.description = words(body.passive.description, 1200);
  const rows = f.skills.flatMap((skill, i) => [[skill, body.skills[i]],
    ...((skill.sequence || skill.chaosForms) ? skill.tools.map((form, j) => [form, body.skills[i].tools[j]]) : [])]);
  for (const [skill, input] of rows) {
    skill.name = words(input.name, 40);
    skill.description = words(input.description, 1600);
    skill.cooldown = number(input.cooldown, 0, 10);
    if (!Array.isArray(input.cost) || input.cost.length > 6 || input.cost.some((c) => !COST_TYPES.includes(c)))
      fail('Invalid Aether cost.');
    skill.cost = input.cost;
    skill.classes = cleanClasses(input.classes, skill.classes);
    if (!skill.classes?.length) fail('Choose a damage class and action type.');
    for (const [j, effect] of skill.effects.entries()) {
      for (const [field, value] of Object.entries(effect)) {
        if (typeof value !== 'number') continue;
        const time = /turns|delay/i.test(field);
        effect[field] = number(input.effects[j][field], time ? 1 : 0, time ? 10 : field === 'maxCost' ? 6 : 100);
      }
      if (effect.type === 'arrowBarrage' && (effect.bonus > 10 || effect.amount + effect.bonus > 20))
        fail('Arrow Barrage allows up to 10 bonus damage and 20 total damage.');
      if (effect.cap < effect.amount) fail('Maximum damage must cover base damage.');
    }
  }
  // The simple approval form cannot represent separate streaks. Keep the full mission from the character definition.
  if (base.mission?.each) return f;
  delete f.mission;
  delete f.unlock;
  const m = body.mission;
  if (m?.name?.trim()) {
    const name = words(m.name, 60);
    const wins = number(m.wins, 1, 100);
    const ally = roster.find((x) => x.id === m.character && x.id !== f.id);
    if (!ally) fail('Choose an available mission teammate.');
    f.mission = base.mission?.name === name && base.mission.wins === wins && base.mission.characters?.[0] === ally.id
      ? structuredClone(base.mission) : {
      id: f.id,
      name,
      wins,
      minLevel: 1,
      characters: [ally.id],
      modes: ['ranked', 'quick'],
      text:
        'Win ' +
        wins +
        ' Ranked or Quick ' +
        (wins === 1 ? 'battle' : 'battles') +
        ' with ' +
        ally.name +
        ' on your team.',
    };
    f.unlock = 'Mission: ' + name;
  }
  return f;
}

module.exports = async function approval({
  store,
  roster,
  user,
  readJson,
  send,
  res,
  method,
  id,
  refresh,
  now,
  newsPost,
  launchProblems,
  withArt,
}) {
  if (!store) return send(res, 503, { error: 'The character database is offline.' });
  const candidates = [sora, ranger, garland];
  if (method === 'POST' && id === 'batch') {
    try {
      const b = await readJson();
      if (b.group != null && (typeof b.group !== 'string' || b.action !== 'cancel')) fail('Invalid batch.');
      await require('./release-batch.cjs').transition(
        { store, newsPost, now },
        b.items,
        b.action,
        user.username,
        b.when,
        b.group,
      );
      if (b.action === 'release') await refresh();
      return send(res, 200, { ok: true });
    } catch (error) {
      if (error instanceof RangeError || error instanceof SyntaxError)
        return send(res, 422, { error: error.message });
      throw error;
    }
  }
  // New Maker characters with completed artwork can join the same queue.
  const drafts = (
    await store.find({ status: { $in: ['art', 'pending', 'waiting', 'changes', 'scheduled'] } }).toArray()
  ).filter(
    (e) =>
      e.kind === 'new' &&
      e.fighter && e.fighter.id !== 'ranger' &&
      !candidates.some((c) => c.id === e.fighter.id) &&
      (e.status !== 'art' || (!launchProblems(e).length && e.art?.sheets?.idle)),
  );
  if (method === 'GET') {
    const entries = await Promise.all(
      candidates.map(async (fighter) => {
        const entry = await store.findOne({ _id: key(fighter.id) });
        if (fighter.id === 'ranger') {
          const kit = updateBarrageText(structuredClone(entry?.fighter || fighter));
          kit.allowIron ??= true;
          kit.immediateBounce ??= false;
          return { ...entry, fighter: kit, privateReview: true, revision: entry?.revision || 0,
            status: entry?.rangerReview ? entry.status : 'pending' };
        }
        if (!entry) return { fighter, status: 'pending', revision: 0 };
        const reviewed = refreshGarlandPassive(refreshSoraSprite(entry.fighter));
        if (fighter.mission?.each && (['pending', 'waiting', 'changes', 'scheduled'].includes(entry.status) ||
          (entry.status === 'live' && !reviewed.mission?.each))) {
          const { mission, unlock, missionOptional } = fighter;
          return { ...entry, fighter: { ...reviewed, mission, unlock, missionOptional } };
        }
        return { ...entry, fighter: reviewed };
      }),
    );
    for (const draft of drafts)
      entries.push({
        ...draft,
        revision: draft.revision || 0,
        fighter: draft.status === 'art' ? withArt(draft.fighter, draft.art) : draft.fighter,
      });
    return send(res, 200, { entries, team: roster.map(({ id, name }) => ({ id, name })) });
  }
  const draft = drafts.find((e) => e._id === id);
  const base = draft
    ? draft.status === 'art'
      ? withArt(draft.fighter, draft.art)
      : draft.fighter
    : candidates.find((f) => f.id === id);
  if (!base || method !== 'PUT') return send(res, 404, { error: 'Unknown review.' });
  const _id = draft ? draft._id : key(id);
  const old = await store.findOne({ _id });
  const privateReview = base.id === 'ranger';
  const conflict = () => send(res, 409, { error: 'This review changed. Reload to see the latest version.' });
  let entry;
  try {
    const body = await readJson();
    if (
      (old?.revision || 0) !== body.revision ||
      (old && !['art', 'pending', 'waiting', 'changes'].includes(old.status) && !(privateReview && old.status === 'retired'))
    )
      return conflict();
    const status = body.action;
    if (!['pending', 'waiting', 'changes', 'live'].includes(status)) fail('Unknown decision.');
    if (privateReview && status === 'live') fail('Ranger is available for private review only.');
    const fighter = edit(privateReview ? old?.fighter || base : base, body.fighter, roster);
    if (fighter.id === 'ranger') {
      fighter.skills[0].ammunition = require('./arrow-details.js')(fighter.skills[0].effects[0]);
      for (const field of ['allowIron', 'immediateBounce']) {
        if (typeof body.fighter[field] === 'boolean') fighter[field] = body.fighter[field];
        else if (['waiting', 'live'].includes(status))
          fail('Choose both ammunition and ricochet rules before approval.');
      }
    }
    const date = now().toISOString();
    const history = old?.history || [];
    const comment = body.comment?.trim();
    if (status === 'changes' && !comment) fail('Describe what needs fixing.');
    if (comment) history.push({ by: user.username, date, comment: words(comment, 2000) });
    entry = {
      _id,
      kind: 'new',
      status,
      fighter,
      history,
      revision: body.revision + 1,
      updatedAt: date,
      updatedBy: user.username,
      ...(privateReview ? { rangerReview: true } : {}),
    };
    if (status === 'live') {
      if (!fighter.mission && !fighter.missionOptional) fail('Create an unlock mission before release.');
      if (roster.some((x) => x.id === fighter.id)) return conflict();
      Object.assign(entry, { launchedBy: user.username, launchedAt: date, news: newsPost(entry, fighter, date) });
    }
  } catch (e) {
    return send(res, 422, { error: e instanceof RangeError ? e.message : 'Invalid review fields.' });
  }
  // One conditional document write commits the fighter, mission and announcement together.
  if (old) {
    if (
      !(
        await store.replaceOne(
          {
            _id,
            status: old.status,
            updatedAt: old.updatedAt,
            ...(old.revision ? { revision: old.revision } : {}),
          },
          entry,
        )
      ).matchedCount
    )
      return conflict();
  } else {
    try {
      await store.insertOne(entry);
    } catch (e) {
      if (e.code === 11000) return conflict();
      throw e;
    }
  }
  if (entry.status === 'live') await refresh();
  return send(res, 200, { entry });
};
