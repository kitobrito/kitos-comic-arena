'use strict';

globalThis.ShinobiMissions = (() => {
  // Built again (rebuild) when the Character Maker launches or takes out a character with an unlock mission
  // (made-characters.js), so the server's mission list follows without a restart.
  function build() {
  const { roster } = globalThis.shinobiRoster;
  const missionName = fighter => fighter.previousName ?? fighter.name;
  const names = new Map(roster.map(fighter => [fighter.name.toLowerCase(), fighter.id]));
  const renamed = new Map();
  for (const fighter of roster) {
    if (!fighter.previousName) continue;
    const previous = fighter.previousName.toLowerCase();
    names.set(previous, fighter.id);
    renamed.set(previous, fighter.name);
  }
  const oldNamePattern = renamed.size ? new RegExp(
    '(?<![\\w])(?:' + [...renamed.keys()].sort((a, b) => b.length - a.length)
      .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\w])', 'gi') : null;
  const displayText = text => oldNamePattern ? text.replace(oldNamePattern, name => renamed.get(name.toLowerCase())) : text;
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
        ? ['Kinuta Dosu', 'Tsuchi Kin', 'Abumi Zaku'] : wins[3].split(/, | or /);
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

  // A mission's rank: its "Rank: At least ..." requirement, or else its category. The server prices
  // characters from the same rank (shinobi-router.cjs).
  const rankNames = ['Academy Student', 'Genin', 'Chuunin', 'Missing-Nin', 'ANBU', 'Jounin', 'Sannin', 'Jinchuuriki',
    'Akatsuki', 'Kage'];
  const categoryRanks = {
    'B Rank Missions': 2, 'A Rank Missions': 3, 'S Rank Missions': 7,
    'Shippuuden Missions': 2, 'Five Kage Summit Missions': 5, 'Fourth Shinobi World War Pt. 1 Missions': 4,
  };
  // Ranks that fit who a mission's reward is (Kages at Kage, Akatsuki members at Akatsuki, and so on). A mission
  // takes the highest of these and its category's rank, so this only ever raises a mission.
  const rankByReward = {
    Kage: ['Senju Hashirama', 'Shodai Hokage', 'Nidaime Hokage', 'Sandaime Hokage', 'Yondaime Hokage', 'Namikaze Minato',
      'Uchiha Madara', 'Edo Tensei Wood Style Madara (S)', 'Edo Tensei Susanoo Madara (S)', 'Raikage (S)', 'Mizukage (S)',
      'Tsuchikage (S)', 'Kazekage Gaara (S)', 'Tsunade (S)', 'Shinobi War Tsunade (S)', 'Shinobi War Gaara (S)',
      'Shinobi War Mei (S)', 'ET Nidaime Mizukage (S)', 'ET Sandaime Raikage (S)', 'Edo Tensei Muu (S)',
      'Edo Tensei Rasa (S)', 'Karatachi Yagura', 'Edo Tensei Yagura (S)', 'Shinobi War Tobi (S)'],
    Akatsuki: ['Uchiha Itachi (S)', 'Susanoo Itachi (S)', 'Edo Tensei Itachi (S)', 'ET Susanoo Itachi (S)',
      'Hoshigaki Kisame', 'Hoshigaki Kisame (S)', 'Deidara (S)', 'True Art Deidara (S)', 'Edo Tensei Deidara (S)',
      'Hiruko Sasori (S)', 'Kazekage Puppeteer Sasori (S)', 'True Form Sasori (S)', 'Edo Tensei Sasori (S)', 'Hidan (S)',
      'Kakuzu (S)', 'Edo Tensei Kakuzu (S)', 'Konan (S)', 'Konan of the Rain (S)', 'Nagato (S)', 'Edo Tensei Nagato (S)',
      'Deva Path Pein (S)', 'Asura Path Pein (S)', 'Animal Path Pein (S)', 'Female Animal Path Pein (S)',
      'Human Path Pein (S)', 'Naraka Path Pein (S)', 'Preta Path Pein (S)', 'Serious Tobi (S)', 'Zetsu (S)', 'Masked Man',
      'Yahiko (S)'],
    Jinchuuriki: ['Kyuubi Naruto', 'Four Tail Kyuubi Naruto (S)', 'Shukaku Gaara', 'Hachibi Bee (S)', 'Killer Bee (S)',
      'Shinobi War Bee (S)', 'Shinobi War Naruto (S)', 'Nii Yugito (S)', 'Edo Tensei Yugito (S)', 'Utakata (S)',
      'Edo Tensei Fuu (S)', 'Edo Tensei Roshi (S)', 'Edo Tensei Kinkaku (S)', 'Edo Tensei Ginkaku (S)'],
    Sannin: ['Jiraiya', 'Orochimaru', 'Tsunade', 'Jiraiya (S)', 'Sennin Jiraiya (S)', 'Orochimaru (S)', 'Shiore Orochimaru',
      'Sennin Naruto (S)', 'Sennin Kabuto (S)', 'White Snake Kabuto (S)', 'Hanzo of the Salamander (S)',
      'Edo Tensei Hanzo (S)', 'Fukasaku (S)', 'Shima (S)', 'Shimura Danzo (S)', 'Mangekyou Sasuke (S)', 'Susanoo Sasuke (S)',
      'Uchiha Shisui (S)', 'Uzumaki Kushina', 'Mifune (S)', 'Shark Form Kisame (S)'],
    Jounin: ['Hatake Kakashi', 'Hatake Kakashi (S)', 'Shinobi War Kakashi (S)', 'Maito Gai', 'Maito Gai (S)',
      'Sarutobi Asuma', 'Sarutobi Asuma (S)', 'Yuhi Kurenai', 'Yamato (S)', 'Nara Shikaku (S)', 'Hyuuga Hiashi (S)',
      'Yamanaka Inoichi (S)', 'Akimichi Chouza (S)', 'Morino Ibiki (S)', 'Ten Puppets Chiyo (S)', 'Edo Tensei Chiyo (S)',
      'Uchiha Sasuke (S)', 'Gaara Rehabilitated', 'Temari (S)', 'Kankuro (S)', 'Itachi Body Double (S)',
      'Kisame Body Double (S)', 'Edo Tensei Zabuza (S)', 'Edo Tensei Kimimaro (S)', 'Edo Tensei Mangetsu (S)',
      'Edo Tensei Jinpachi (S)', 'Edo Tensei Ameyuri (S)', 'Edo Tensei Kuriarare (S)', 'Edo Tensei Fuguki (S)',
      'Edo Tensei Jinin (S)', 'Edo Tensei Pakura (S)', 'Edo Tensei Haku (S)', 'Young Kushina'],
    'Missing-Nin': ['Uchiha Itachi', 'Momochi Zabuza', 'Kimimaro', 'Yakushi Kabuto', 'Yakushi Kabuto (S)', 'Cursed Seal Sasuke',
      'Hebi Sasuke (S)', 'Hozuki Suigetsu (S)', 'Karin (S)', 'Juugo (S)', 'Guren (S)', 'Mitarashi Anko', 'Baki',
      'Gekko Hayate'],
    Chuunin: ['5th Gate Rock Lee', 'Uzumaki Naruto (S)', 'Haruno Sakura (S)', 'Young Nagato (S)', 'Young Konan (S)',
      'Young Yahiko (S)'],
  };
  const rewardRanks = new Map();
  for (const [rank, list] of Object.entries(rankByReward)) {
    for (const name of list) {
      const id = names.get(name.toLowerCase());
      if (id) rewardRanks.set(id, rankNames.indexOf(rank));
    }
  }
  function rankOf(mission) {
    const explicit = rankNames.findIndex(name => mission.requirements?.includes(`Rank: At least ${name}`));
    if (explicit >= 0) return explicit;
    // Without a rank set on the mission itself, no mission goes above Sannin (no Akatsuki or Kage missions).
    return Math.min(rankNames.indexOf('Sannin'),
      Math.max(categoryRanks[mission.category] ?? 0, ...mission.unlocks.map(id => rewardRanks.get(id) ?? 0)));
  }
  // Every unlock mission is one goal, harder the higher its rank: 4, 6, 8 or 10 wins, then 6 wins in a row
  // for Jinchuuriki and Akatsuki missions and 8 in a row for Kage missions.
  const goals = [[4, 'wins'], [4, 'wins'], [6, 'wins'], [6, 'wins'], [8, 'wins'], [8, 'wins'], [10, 'wins'],
    [6, 'streak'], [6, 'streak'], [8, 'streak']];
  const goalFor = mission => goals[Math.min(rankOf(mission), goals.length - 1)];

  // The only characters that still have to be unlocked, by mission or in the store (December 14 list): every other
  // character is owned by everyone, and admins own all of them. A player keeps any of these they already
  // bought or unlocked by mission.
  // These ones come only from their mission (the store doesn't sell them).
  const missionOnlyCharacters = new Set(['hatake-kakashi-(s)', 'shinobi-war-might-guy-(s)', 'shinobi-alliance-a-(s)',
    'twin-dragons-might-guy', 'et-mokuton-madara-(s)', 'shinobi-alliance-ohnoki-(s)', 'preta-path-pein-(s)',
    // Kazekage Puppeteer Sasori (S) (December 12 rework of Sasori of the Red Sand (S)): Master of Puppets again.
    'sasori-of-the-red-sand-(s)',
    // True Form Sasori (S) (December 12 rework): Perfection Achieved again.
    'true-form-sasori']
    .map(slug => '/chars/' + slug)
    // Characters made in the Character Maker with an unlock mission: only that mission unlocks them.
    .concat(globalThis.ShinobiMade?.missionUnlocks?.() ?? []));
  const newCharacters = new Set(['5th-gate-rock-lee', 'edo-tensei-torune-aburame-(s)', 'edo-tensei-susanoo-madara-(s)',
    'shinobi-alliance-darui-(s)', 'hoshigaki-kisame-(s)', 'samehada-fusion-kisame-(s)', 'uchiha-obito-(s)',
    'rehabilitated-obito-(s)', 'uchiha-itachi', 'goofy-tobi-(s)', 'chiriku-(s)', 'ten-tailed-obito-(s)', 'tobi-(s)',
    'bird-mask-anbu-captain', 'boar-masked-anbu-captain', 'zo', 'monster-form-kakuzu-(s)',
    // Fukasaku (S) and Shima (S) unlock together, from their mission or one purchase.
    'fukasaku-(s)', 'shima-(s)', 'white-snake-orochimaru-(s)', 'eight-headed-serpent-(s)', 'edo-tensei-rinnegan-madara-(s)',
    'edo-tensei-sharingan-madara-(s)', 'the-reaper-of-death', 'drunken-lee', 'edo-tensei-pakura-(s)',
    'mother-and-father-puppeteer-chiyo-(s)', 'shukaku', 'matatabi', 'isobu', 'son-goku', 'kokuo', 'saiken', 'chomei', 'gyuki', 'kurama',
    'kurama-chakra-mode-ii-naruto', 'gedo-mazo', 'might-guy-8th-gate', 'akatsuki-sasuke', 'war-chouza',
    // Kushimaru Kuriarare (Reanimated) (December 19 rework): kito locked him behind The Stitching Needle.
    'edo-tensei-kuriarare-(s)', 'edo-tensei-ameyuri-(s)', 'hyuuga-hiashi-(s)',
    // Juubi - Ten-Tails (December 20): his Akatsuki mission, Rebirth of the Ten-Tails. His Fissions come with him.
    'juubi',
    // Kinkaku (Edo Tensei Kyuubi) (December 24): kito asked for a Jinchuuriki-rank mission, The Nine-Tailed Gold Horn.
    'kinkaku-edo-tensei-kyuubi'].map(slug => '/chars/' + slug).concat([...missionOnlyCharacters]));
  // The lowest mission rank that unlocks each character (characters with no mission are always owned).
  const unlockRank = new Map();
  for (const mission of globalThis.shinobiMissions) {
    for (const id of mission.unlocks) unlockRank.set(id, Math.min(unlockRank.get(id) ?? Infinity, rankOf(mission)));
  }
  // Words that don't make two characters related.
  const commonWords = new Set(['the', 'of', 'a', 'an', 'and', 'in', 'to', 'no', 's', 'with', 'from', 'for', 'edo', 'tensei',
    'et', 'shinobi', 'war', 'alliance', 'young', 'kid', 'adult', 'true', 'form', 'mode', 'sage', 'mission', 'missions',
    'his', 'her', 'their', 'last', 'first', 'new', 'old']);
  const words = text => text.toLowerCase().split(/[^a-z]+/).filter(word => word.length > 1 && !commonWords.has(word));
  const seedOf = mission => [...mission.id].reduce((hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0, 0);
  // Up to three characters related to a mission's reward (sharing a name with it or the mission), picked from
  // characters a player at that rank can already have: starters and characters unlocked by lower-rank missions.
  function relatedFighters(mission) {
    // A reworked character's mission can keep the characters it asked for before the rename.
    if (mission.relatedFighters?.length) return mission.relatedFighters;
    const rank = rankOf(mission);
    const rewards = mission.unlocks.map(id => rosterById.get(id)).filter(Boolean);
    // Matching still uses the names that authored missions and assigned related fighters.
    const rewardWords = new Set(rewards.flatMap(fighter => words(missionName(fighter))));
    const missionWords = new Set(words(mission.name));
    const rewardNames = new Set(rewards.map(fighter => simplify(missionName(fighter))));
    const scored = roster
      // A character that can't be picked on its own (the Ten-Tails Fissions come only with the Juubi) can't win a mission.
      .filter(fighter => !fighter.squadOf && !mission.unlocks.includes(fighter.id) &&
        !fighter.retired &&
        !rewardNames.has(simplify(missionName(fighter))) && (!unlockRank.has(fighter.id) || unlockRank.get(fighter.id) < rank))
      .map(fighter => ({ fighter, score: words(missionName(fighter)).reduce((sum, word) =>
        sum + (rewardWords.has(word) ? 2 : 0) + (missionWords.has(word) ? 1 : 0), 0) }))
      .filter(entry => entry.score > 0)
      .sort((a, b) => b.score - a.score || Number(!starters.includes(a.fighter)) - Number(!starters.includes(b.fighter)));
    const picked = scored.slice(0, 3).map(entry => entry.fighter.id);
    return picked.length ? picked : [starters[seedOf(mission) % starters.length].id];
  }
  const listNames = ids => {
    const list = ids.map(id => rosterById.get(id).name);
    return list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0];
  };
  function unlockGoal(mission, fighters) {
    const [goal, type] = goalFor(mission);
    return { rule: { type, goal, fighters },
      text: `Win ${goal} battles${type === 'streak' ? ' in a row' : ''} with ${listNames(fighters)}.` };
  }

  const missions = globalThis.shinobiMissions.filter(mission =>
    !mission.unlocks.length || mission.unlocks.some(id => !rosterById.get(id)?.retired)).map(mission => {
    const displayRewards = mission.rewards?.map(displayText);
    if (mission.borderReward) {
      // One streak per objective; an objective can list more than one character (any of them wins it).
      const rules = mission.streakFighters.map((id, index) => ({ type: 'streak', goal: mission.streakGoal,
        fighters: mission.streakOptions?.[index] ?? [id] }));
      const objectives = mission.objectives.length ? mission.objectives : rules.map(rule =>
        `Win ${rule.goal} battles in a row with ${listNames(rule.fighters.filter(id => rosterById.has(id)))}.`);
      return { ...mission, objectives, displayObjectives: objectives.map(displayText), displayRewards, rules, available: true };
    }
    // A team condition (Gedo Mazo's mission): every group in `together` needs a character in the starting team. The
    // goal is the rank's (6 in a row at Akatsuki) and the objective is shown as written.
    if (mission.together && mission.unlocks.length) {
      const [goal, type] = goalFor(mission);
      const rule = { type, goal, fighters: [...new Set(mission.together.flat())], together: mission.together };
      return { ...mission, displayObjectives: mission.objectives.map(displayText), displayRewards, rules: [rule], available: true };
    }
    // One streak per character (Might Guy (8th Gate)'s mission): each objective is its own win streak at the rank's
    // goal (6 in a row at Akatsuki), and all of them have to be done.
    if (mission.eachInARow && mission.unlocks.length) {
      const [goal] = goalFor(mission);
      const rules = mission.eachInARow.map(id => ({ type: 'streak', goal, fighters: [id] }));
      return { ...mission, displayObjectives: mission.objectives.map(displayText), displayRewards, rules, available: true };
    }
    // A mission made in the Character Maker: its own goal and characters, as the admin set them.
    if (mission.madeRule) {
      return { ...mission, displayObjectives: mission.objectives.map(displayText), displayRewards, rules: [{ ...mission.madeRule }], available: true };
    }
    if (!mission.unlocks.length) {
      const rules = mission.objectives.map(objective);
      return { ...mission, displayObjectives: mission.objectives.map(text => displayText(scaledText(text))), displayRewards, rules, available: false };
    }
    // Missions with their own objectives keep the characters they name (the first three); the rest get
    // related characters and are worked on by tracking them, as before.
    const named = [...new Set(mission.objectives.map(objective).filter(Boolean).flatMap(rule => rule.fighters))]
      .filter(id => !rosterById.get(id)?.retired).slice(0, 3);
    const custom = !named.length;
    const { rule, text } = unlockGoal(mission, custom ? relatedFighters(mission) : named);
    return { ...mission, displayObjectives: [text], displayRewards, rules: [rule], available: true, ...(custom ? { custom } : {}) };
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
    if (!mission.custom || complete(mission)) return;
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
  // Every character is unlocked for everyone except the ones in newCharacters, which still need their mission or the store.
  const progressKey = mission => mission.progressKey ?? mission.id;
  const complete = mission => state.completed.includes(progressKey(mission));
  const owned = id => !rosterById.get(id)?.retired && (!newCharacters.has(id) || !unlocks.has(id) ||
    (!missionOnlyCharacters.has(id) && globalThis.ShinobiProfile?.account?.purchased?.includes(id)) ||
    required(id).some(complete));
  // Admins own every character, mission-only ones included.
  const unlocked = id => !rosterById.get(id)?.retired && (owned(id) || globalThis.ShinobiProfile?.account?.unlockAll === true);
  const count = (mission, index) => state.progress[progressKey(mission)]?.[index] ?? 0;

  const canProgress = mission => !mission.rankGated ||
    (globalThis.ShinobiProfile?.account?.level ?? 1) >= rankOf(mission) * 5 + 1;

  const newlyCompleted = missions.filter(mission => mission.available && canProgress(mission) &&
    !complete(mission) && mission.rules.some(rule => rule.type !== 'skill') &&
    mission.rules.every((rule, index) => count(mission, index) >= rule.goal));
  if (newlyCompleted.length) {
    const completed = new Set(newlyCompleted.map(mission => mission.id));
    state.completed.push(...newlyCompleted.map(progressKey));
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
      if (!mission.available || !canProgress(mission) || complete(mission) ||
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
        if (rule.together && !rule.together.every(group => game.startingTeams[side].some(id => group.includes(id)))) return before;
        if (game.winner === side) return Math.min(rule.goal, before + 1);
        return rule.type === 'streak' ? 0 : before;
      });
      state.progress[progressKey(mission)] = values;
      if (values.every((value, index) => value >= mission.rules[index].goal)) {
        state.completed.push(progressKey(mission));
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

  return { newCharacters, missionOnlyCharacters, missions, progressKey, rankOf, required, owned, unlocked, count, record, track, untrack, trackedMissions, equippedBorder, toggleBorder,
    complete };
  }
  const api = build();
  // The same object and mission array stay (other code holds them); their contents are refreshed.
  api.rebuild = () => {
    const fresh = build();
    const list = api.missions;
    list.splice(0, list.length, ...fresh.missions);
    Object.assign(api, fresh, { missions: list });
    return api;
  };
  return api;
})();
