'use strict';

/* Final Fantasy Arena missions. A fighter with a `mission` in roster.js is locked until the player completes it.
 * Progress is kept in this browser (localStorage). Astos is the first boss mission. Local two-player games don't count, because both players share one device.
 *
 * Pure logic plus a small storage wrapper, so it runs in the browser (window.FFArenaMissions) and in Node tests. */
(function (root, factory) {
  const missions = factory();
  if (typeof module === 'object' && module.exports) module.exports = missions;
  else root.FFArenaMissions = missions;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const KEY = globalThis.FFArenaReleased ? 'ff-arena-missions-live-v1' : 'ff-arena-missions-v1';

  const fresh = () => ({ wins: {}, done: [] });
  function normalize(state) {
    const out = fresh();
    if (state && typeof state === 'object') {
      for (const [id, count] of Object.entries(state.wins || {})) out.wins[id] = Math.max(0, Math.floor(Number(count) || 0));
      out.done = Array.isArray(state.done) ? state.done.filter(id => typeof id === 'string') : [];
    }
    return out;
  }

  /** Every mission in the roster: { fighter, mission }. */
  const list = roster => roster.filter(fighter => fighter.mission).map(fighter => ({ fighter, mission: fighter.mission }));

  const requiredLevel = mission => Math.min(46, Math.max(1, Number(mission?.minLevel) || 1));
  const unlockPrice = mission => 100 + 50 * Math.floor((requiredLevel(mission) - 1) / 5);
  const rankEligible = (mission, level) => level == null || level >= requiredLevel(mission);

  function eachProgress(state, mission) {
    return mission.characters.map(id => ({
      id, count: Math.min(mission.wins, state.wins[`${mission.id}:each:${id}`] || 0), goal: mission.wins,
    }));
  }

  /** How far a mission has come: { count, goal, done }. */
  function progress(state, fighter) {
    const mission = fighter.mission;
    if (!mission) return { count: 0, goal: 0, done: true };
    if (mission.encounter) {
      const trial = state.astosTrial;
      const goal = trial?.goal ?? (mission.streak || mission.wins);
      return { count: trial?.streak || 0, goal, done: Boolean(trial?.cleared), ready: Boolean(trial?.ready) };
    }
    if (mission.each) {
      const each = eachProgress(state, mission);
      const complete = each.filter(entry => entry.count >= entry.goal).length;
      return { count: complete, goal: each.length, each, done: state.done.includes(mission.id) || complete === each.length };
    }
    const count = Math.min(mission.wins, state.wins[mission.id] || 0);
    const streak = mission.streak ? { count: Math.min(mission.streak, state.wins[`${mission.id}:streak`] || 0), goal: mission.streak } : null;
    const eligible = mission.requiresMission === 'astos' ? Boolean(state.astosTrial?.cleared)
      : !mission.requiresMission || state.done.includes(mission.requiresMission) || Boolean(state.purchased?.includes(mission.requiresMission));
    return { count, goal: mission.wins, ...(streak ? { streak } : {}),
      done: state.done.includes(mission.id) || (eligible && count >= mission.wins && (!streak || streak.count >= streak.goal)) };
  }

  /** Whether a fighter can be picked: no mission, or its mission is done. */
  const unlocked = (state, fighter, level) => fighter.mission?.encounter ? Boolean(state.astosTrial?.cleared)
    : !fighter.mission || state.purchased?.includes(fighter.id) || state.done.includes(fighter.mission.id) ||
      (rankEligible(fighter.mission, level) && progress(state, fighter).done);

  /**
   * A finished Ranked or Quick battle counts if the required characters or groups were on the team. Returns what moved: [{ fighter, count, goal, done, justDone }].
   */
  const COUNTED_MODES = Object.freeze(['quick', 'ranked']);
  function modesForMission(mission) {
    const allowed = (mission.modes || COUNTED_MODES).filter(mode => COUNTED_MODES.includes(mode));
    // Keep legacy Practice-only missions playable under the new rules.
    return allowed.length ? allowed : COUNTED_MODES;
  }
  /**
   * Whether a team counts for a mission. A mission names a `group` (the Vampire Lord's: job characters), or, made in the
   * character maker, `groups` and `characters` (any one of them on the team, or all of the characters with need: 'all').
   * A mission that names nobody counts any team.
   */
  function counts(mission, roster, team) {
    const groups = [...(mission.groups || []), ...(mission.group ? [mission.group] : [])];
    const characters = mission.characters || [];
    if (!groups.length && !characters.length) return true;
    const teamGroups = new Set(team.map(id => roster.find(fighter => fighter.id === id)?.group).filter(Boolean));
    if (groups.some(group => teamGroups.has(group))) return true;
    if (!characters.length) return false;
    return mission.need === 'all' ? characters.every(id => team.includes(id)) : characters.some(id => team.includes(id));
  }
  function recordBattle(state, { roster, team, mode, won, level }) {
    if (!COUNTED_MODES.includes(mode)) return [];
    const moved = [];
    for (const { fighter, mission } of list(roster)) {
      if (mission.encounter || !rankEligible(mission, level) || state.done.includes(mission.id) || state.purchased?.includes(fighter.id) ||
          !modesForMission(mission).includes(mode)) continue;
      if (mission.each) {
        const entries = eachProgress(state, mission).filter(entry => team.includes(entry.id) && entry.count < entry.goal);
        if (!entries.length || (!won && entries.every(entry => !entry.count))) continue;
        for (const entry of entries) state.wins[`${mission.id}:each:${entry.id}`] = won ? entry.count + 1 : 0;
        const now = progress(state, fighter);
        if (now.done) state.done.push(mission.id);
        moved.push({ fighter, ...now, justDone: now.done, reset: !won });
        continue;
      }
      const qualifies = counts(mission, roster, team);
      // kito, Dec 29: "For wins in a row, it should only affect a mission at all if the required character is in your
      // team". A battle without them neither adds to a mission nor starts its count again, win or lose.
      if (!qualifies) continue;
      if (mission.streak) {
        const key = `${mission.id}:streak`;
        const before = state.wins[key] || 0;
        if (won) state.wins[key] = Math.min(mission.streak, before + 1);
        else if (before && before < mission.streak) {
          state.wins[key] = 0;
          moved.push({ fighter, ...progress(state, fighter), justDone: false, reset: true });
        }
      }
      // "In a row": a loss with them on the team, in a mode that counts, starts the count again.
      if (!won) {
        if (mission.inRow && state.wins[mission.id]) { state.wins[mission.id] = 0; moved.push({ fighter, ...progress(state, fighter), justDone: false, reset: true }); }
        continue;
      }
      state.wins[mission.id] = Math.min(mission.wins, (state.wins[mission.id] || 0) + 1);
      const now = progress(state, fighter);
      if (now.done) state.done.push(mission.id);
      moved.push({ fighter, ...now, done: state.done.includes(mission.id), justDone: state.done.includes(mission.id) });
    }
    return moved;
  }

  function load(storage = globalThis.localStorage) {
    try { return normalize(JSON.parse(storage?.getItem(KEY) || 'null')); } catch { return fresh(); }
  }
  function save(state, storage = globalThis.localStorage) {
    try { storage?.setItem(KEY, JSON.stringify(normalize(state))); } catch { /* private mode */ }
  }

  return { KEY, fresh, normalize, list, progress, unlocked, requiredLevel, unlockPrice, rankEligible, COUNTED_MODES, modesForMission, counts, recordBattle, load, save };
}));
