'use strict';

globalThis.ShinobiMissions = (() => {
  const { roster } = globalThis.shinobiRoster;
  const names = new Map(roster.map(fighter => [fighter.name.toLowerCase(), fighter.id]));
  const key = 'shinobi-arena-mission-progress-v1';
  const difficulty = 4;
  const scale = count => Math.ceil(count / 10) * difficulty;
  const winGoal = count => Math.max(1, scale(count) - 1);
  const scaledText = text => text.replace(/\bWin (\d+) (battles?|Ladder games?)\b/i,
    (_, count, unit) => `Win ${winGoal(Number(count))} ${unit.replace(/s$/i, '')}s`)
    .replace(/\b(\d+) times?\.$/i, (_, count) => `${scale(Number(count))} times.`);
  const simplify = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');

  function objective(text) {
    const wins = /^Win (\d+) battles?( in a row)? with (.+)\.$/i.exec(text);
    if (wins) {
      const group = wins[3] === 'any Ninja of the Sound Genin (Dosu, Kin, Zaku)'
        ? ['Kinuta Dosu', 'Tsuchi Kin', 'Abumi Zaku'] : wins[3].split(' or ');
      const fighters = group.map(name => names.get(name.toLowerCase()));
      if (fighters.every(Boolean)) return { type: wins[2] ? 'streak' : 'wins', goal: winGoal(Number(wins[1])), fighters };
    }
    const skill = /^Use (.+)'s "([^"]+)"(?: on an enemy affected by "([^"]+)")? (\d+) times\.$/i.exec(text);
    if (skill) {
      const fighter = names.get(skill[1].toLowerCase());
      const requested = simplify(skill[2]);
      const profile = roster.find(entry => entry.id === fighter);
      const match = profile?.skills.find(move => simplify(move.name) === requested ||
        simplify(move.name).endsWith(requested));
      if (fighter && match && (!skill[3] || skill[3] === 'Sharingan')) {
        return { type: 'skill', goal: scale(Number(skill[4])), fighters: [fighter],
          skill: match.name, mark: skill[3] };
      }
    }
    return null;
  }

  const starters = roster.filter(fighter => fighter.unlock === 'No requirements');
  const rosterById = new Map(roster.map(fighter => [fighter.id, fighter]));
  function customObjective(mission) {
    const reward = rosterById.get(mission.unlocks[0]);
    const words = `${reward?.name ?? ''} ${mission.name}`.toLowerCase().split(/[^a-z]+/);
    const match = starters.find(fighter => fighter.name.toLowerCase().split(' ').some(name => words.includes(name)));
    const seed = [...mission.id].reduce((hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0, 0);
    const fighter = match ?? starters[seed % starters.length];
    const goal = winGoal(10);
    return { rule: { type: 'wins', goal, fighters: [fighter.id] },
      text: `Win ${goal} battles with ${fighter.name} in any match type.` };
  }
  const missions = globalThis.shinobiMissions.map(mission => {
    if (mission.borderReward) {
      const rules = mission.streakFighters.map(id => ({ type: 'streak', goal: mission.streakGoal, fighters: [id] }));
      const objectives = mission.objectives.length ? mission.objectives : rules.map(rule =>
        `Win ${rule.goal} battles in a row with ${rosterById.get(rule.fighters[0]).name}.`);
      return { ...mission, objectives, displayObjectives: objectives, rules, available: true };
    }
    if (!mission.objectives.length) {
      const { rule, text } = customObjective(mission);
      return { ...mission, displayObjectives: [text], rules: [rule], available: true, custom: true };
    }
    const rules = mission.objectives.map(objective);
    return { ...mission, displayObjectives: mission.objectives.map(scaledText), rules,
      available: mission.unlocks.length > 0 && rules.length > 0 && rules.every(Boolean) };
  });
  const unlocks = new Map();
  for (const mission of missions) {
    if (!mission.available && !globalThis.ShinobiProfile?.account?.offers) continue;
    for (const id of mission.unlocks) {
      if (!unlocks.has(id)) unlocks.set(id, []);
      unlocks.get(id).push(mission);
    }
  }

  function load() {
    try {
      const state = ShinobiProfile.account?.missions ?? (ShinobiProfile.account ? null : JSON.parse(localStorage.getItem(key)));
      if (state && typeof state === 'object' && state.progress && Array.isArray(state.completed)) return state;
    } catch {
      // A fresh profile can be used when storage is unavailable.
    }
    return { progress: {}, completed: [] };
  }

  const state = load();
  const trackedMissions = () => Array.isArray(state.trackedMissions)
    ? [...state.trackedMissions] : state.activeCustom ? [state.activeCustom] : [];
  function save() {
    try {
      if (ShinobiProfile.account) ShinobiProfile.save('missions', state);
      else localStorage.setItem(key, JSON.stringify(state));
    } catch { /* Progress stays in this session. */ }
  }
  function track(mission) {
    if (!mission.custom || state.completed.includes(mission.id)) return;
    state.trackedMissions = [...new Set([...trackedMissions(), mission.id])];
    delete state.activeCustom;
    save();
  }

  function untrack(mission) {
    state.trackedMissions = trackedMissions().filter(id => id !== mission.id);
    delete state.activeCustom;
    save();
  }
  const required = id => unlocks.get(id) ?? [];
  const owned = id => globalThis.ShinobiProfile?.account?.purchased?.includes(id) ||
    !unlocks.has(id) || required(id).some(mission => state.completed.includes(mission.id));
  const unlocked = id => globalThis.ShinobiProfile?.account?.unlockAll === true || owned(id);
  const count = (mission, index) => state.progress[mission.id]?.[index] ?? 0;

  const newlyCompleted = missions.filter(mission => mission.available &&
    !state.completed.includes(mission.id) && mission.rules.some(rule => rule.type !== 'skill') &&
    mission.rules.every((rule, index) => count(mission, index) >= rule.goal));
  if (newlyCompleted.length) {
    const completed = new Set(newlyCompleted.map(mission => mission.id));
    state.completed.push(...completed);
    state.trackedMissions = trackedMissions().filter(id => !completed.has(id));
    delete state.activeCustom;
    save();
  }

  function equippedBorder() {
    return missions.find(mission => mission.id === state.equippedBorder &&
      mission.borderReward && state.completed.includes(mission.id));
  }

  function toggleBorder(mission) {
    if (!mission.borderReward || !state.completed.includes(mission.id)) return;
    if (state.equippedBorder === mission.id) delete state.equippedBorder;
    else state.equippedBorder = mission.id;
    save();
  }

  function record(game) {
    if (game.winner === null || game.missionsRecorded) return [];
    game.missionsRecorded = true;
    const side = game.missionSide ?? 0;
    const completed = [];
    for (const mission of missions) {
      if (!mission.available || state.completed.includes(mission.id) ||
          (mission.custom && !game.trackedMissions?.includes(mission.id))) continue;
      const values = mission.rules.map((rule, index) => {
        const before = count(mission, index);
        if (before >= rule.goal) return before;
        if (rule.type === 'skill') {
          return Math.min(rule.goal, before + game.missionActions.filter(action => action.side === side &&
            rule.fighters.includes(action.id) && action.name === rule.skill &&
            (!rule.mark || action.sharingan)).length);
        }
        if (!game.startingTeams[side].some(id => rule.fighters.includes(id))) return before;
        if (game.winner === side) return Math.min(rule.goal, before + 1);
        return rule.type === 'streak' ? 0 : before;
      });
      state.progress[mission.id] = values;
      if (values.every((value, index) => value >= mission.rules[index].goal)) {
        state.completed.push(mission.id);
        if (mission.custom) {
          state.trackedMissions = trackedMissions().filter(id => id !== mission.id);
          delete state.activeCustom;
        }
        completed.push(mission);
      }
    }
    save();
    return completed;
  }

  return { missions, required, owned, unlocked, count, record, track, untrack, trackedMissions, equippedBorder, toggleBorder,
    complete: mission => state.completed.includes(mission.id) };
})();
