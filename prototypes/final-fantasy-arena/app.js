'use strict';

/* Fantasy Arena prototype: character select and battle screens.
 * Rules live in engine.js and characters in roster.js; this file draws them and plays the effects,
 * using the site's shared battle animations (scripts/battle-fx.js) and the aether orbs at the start
 * of each turn (scripts/energy-fx.js). */
(() => {
  const { roster, aether: AETHER_INFO, affinities: AFFINITY_INFO = {}, classes: CLASS_INFO = {} } = window.FFArenaRoster;
  const approvalFighters = window.FFArenaApprovalFighters || [];
  const previewIds = new Set(approvalFighters.map(fighter => fighter.id));
  roster.push(...approvalFighters);
  const isPrivateFighter = id => previewIds.has(id);
  const hasPrivateFighter = team => team.some(isPrivateFighter);
  // Each class name with its short explanation on hover (kito's three tiers, roster.js).
  const classText = name => CLASS_INFO.damage?.[name] || CLASS_INFO.action?.[name] || CLASS_INFO.tags?.[name] || '';
  const classList = skill => (skill.classes.length ? skill.classes.map((name, i) => [i ? ', ' : '', el('abbr', { title: classText(name === 'Action' ? 'Ongoing' : name) }, name === 'Action' ? 'Ongoing' : name)]).flat() : 'None');
  const E = window.FFArenaEngine;
  const NEWS = window.FFArenaNews || [];
  // Bump when battle sprite sheets (art/sprites/) are recut, so browsers drop their cached copies.
  const SPRITE_VERSION = 'ranger-3';
  // Missions (missions.js): a fighter with a mission stays locked until it's done. Kept in this browser for now.
  const M = window.FFArenaMissions;
  let unlockAccount = null;
  const FAT_CHOCOBO_ID = 'barrett-wallace-tetra-disaster';
  let fatChocobo = { count: 0, goal: 8, unlocked: false, summon: 'tetra-disaster' };
  let titanMission = { count: 0, goal: 30, unlocked: false };
  let missionState = M ? M.load() : { wins: {}, done: [] };
  // Administrators can play a mission character switched on for them on the Characters & Skills page without doing
  // the mission (kito, Dec 26). editor/edits.js says who is an administrator and which characters are switched on.
  // Testers have their own switch there too (kito, Dec 29); editor/edits.js lists both.
  const ADMIN_UNLOCK = window.FFArenaAdminUnlock || { admin: false, ids: [] };
  const openToAdmins = fighter => Boolean(fighter.mission && (ADMIN_UNLOCK.ids || []).includes(fighter.id));
  const openToTesters = fighter => Boolean(fighter.mission && (ADMIN_UNLOCK.testerIds || []).includes(fighter.id));
  const adminFree = fighter => Boolean(ADMIN_UNLOCK.admin && openToAdmins(fighter));
  const testerFree = fighter => Boolean(ADMIN_UNLOCK.tester === true && openToTesters(fighter));
  const isLocked = fighter => !isPrivateFighter(fighter.id) && Boolean(M && fighter.mission && !M.unlocked(missionState, fighter, unlockAccount?.level || 1) && !adminFree(fighter) && !testerFree(fighter));
  // The line under the mission bar says who the character is open to: admins, testers, or both.
  const accessNote = fighter => {
    if (!adminFree(fighter) && !testerFree(fighter)) return null;
    const who = openToAdmins(fighter) && openToTesters(fighter) ? 'admins and testers' : openToAdmins(fighter) ? 'admins' : 'testers';
    return `Unlocked for ${who}: you can play this character now.`;
  };
  const byId = new Map(roster.map(fighter => [fighter.id, fighter]));
  // The shared aether-orb animation knows the arena's four energy slots by these names.
  const FX_TYPE = { strength: 'bloodline', intelligence: 'ninjutsu', vitality: 'taijutsu', wisdom: 'genjutsu' };
  const TURN_SECONDS = 60;
  const $ = selector => document.querySelector(selector);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  // The Thief's potion-drinking animations (drink-health, drink-mana), when his sprite has them.
  const hasDrink = (ref, item) => Boolean(unit(ref)?.fighter.sprite?.frames?.[`drink-${item}`]);
  const sameRef = (a, b) => Boolean(a && b) && a.side === b.side && a.slot === b.slot;
  const within = (promise, ms) => Promise.race([Promise.resolve(promise).catch(() => {}), wait(ms)]);
  // The shared animations are extras: if one fails, the battle carries on without it.
  const fx = run => { try { return run(); } catch (error) { return null; } };
  // UI sounds (sfx.js): app.js asks for the ones a button alone can't tell, like a skill you can't use.
  const sfx = (name, delay) => fx(() => window.FFArenaSfx?.play(name, delay));
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, '');
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    node.append(...children.flat().filter(child => child != null && child !== false));
    return node;
  };

  // ---- Character names that fit ---------------------------------------------------------------------
  // Names can end in a game tag, like "Warrior (FFI)" (kito, Dec 26: every FFI character). A name in a
  // one line spot shrinks until it fits instead of being cut off; small tiles put the tag on a line of its own.
  const splitName = name => { const match = /^(.*\S)\s+(\([^()]+\))$/.exec(name || ''); return match ? [match[1], match[2]] : [name || '', '']; };
  let fitQueued = false;
  function fitNames() {
    fitQueued = false;
    const nodes = [...document.querySelectorAll('[data-fit]')];
    nodes.forEach(node => { node.style.fontSize = ''; });
    const sizes = nodes.map(node => (node.clientWidth && node.scrollWidth > node.clientWidth + 1
      ? Math.max(0.6, (node.clientWidth / node.scrollWidth) * 0.98) * parseFloat(getComputedStyle(node).fontSize) : 0));
    nodes.forEach((node, index) => { if (sizes[index]) node.style.fontSize = `${sizes[index].toFixed(2)}px`; });
  }
  const queueFit = () => { if (!fitQueued) { fitQueued = true; requestAnimationFrame(fitNames); } };
  addEventListener('resize', queueFit);
  document.fonts?.ready?.then(queueFit);
  // One line: the whole name, shrunk to fit.
  const nameLine = (name, props = {}) => { queueFit(); return el('span', { ...props, dataset: { ...(props.dataset || {}), fit: '' } }, name); };
  // Two lines: the name, then its tag.
  const nameTile = name => {
    const [base, tag] = splitName(name);
    queueFit();
    return el('span', { class: 'ff-tile-name' }, el('span', { class: 'ff-tile-base', dataset: { fit: '' } }, base),
      tag ? el('span', { class: 'ff-tile-tag', dataset: { fit: '' } }, tag) : null);
  };

  // ---- Descriptions: key words in brighter, bolder white ---------------------------------------------
  // Numbers with what they count (20 damage, 3 turns, 1 combo point), skill and passive names, and the
  // game's terms. Everything else in a description is a softer white.
  // Every skill a character has, in kit order: the four slots, then the skills Red Mage's slot 1 can become.
  // Flee's slot also holds Swarm of Bats.
  // The name a fighter's skills give a mode (Thief Gloves for 'gloves').
  const modeName = (fighter, mode) => fighter.skills.flatMap(skill => skill.effects || []).find(effect => effect.type === 'mode' && effect.mode === mode)?.label || mode;
  // The Ninja's slot 3 also holds her other tools (Ninja Tools).
  const allSkills = fighter => [...fighter.skills, ...fighter.skills.flatMap(skill => [...Object.values(skill.jack || {}), ...(skill.swap ? [skill.swap] : []),
    ...(skill.tools || []).filter(tool => tool.id !== skill.id)])];
  const KEY_TERMS = ['destructible defense', 'affliction damage', 'combo points?', 'affinit(?:y|ies)', 'invulnerable', 'invulnerability',
    'stun(?:ned|ning|s)?', 'asleep', 'sleep(?:ing)?', 'stacks?', 'aether', 'Fire', 'Frost', 'Lightning', 'Strength', 'Intelligence',
    'Agility', 'Wisdom', 'cooldowns?', 'evades?', 'evasion', 'damage reduction', 'reduces? damage', 'Luck points?', 'bleed(?:ing)?',
    'critically strike', 'cleans(?:e|es|ed|ing)', 'nullif(?:y|ies)', 'revives?', 'improved', 'non-damage skills', 'damage skills', 'random Aether', 'Red or White Aether', 'Red or Blue Aether', 'steals?', 'paralyzes', 'piercing damage', 'Health Potion', 'Mana Potion', 'Knife Sharpener', 'Iron Ring', 'Lucky Coin'];
  const UNITS = '(?:(?:additional|more|less|extra|affliction|piercing|destructible|magical) )*(?:damage|turns?|combo points?|Luck points?|health|defense|aether|times|items?)';
  const KEY_RE = (() => {
    const names = [...new Set(roster.flatMap(fighter => [...allSkills(fighter).map(skill => skill.name), fighter.passive?.name])
      .filter(name => name && !/^(Empty Skill)$/.test(name)))].sort((a, b) => b.length - a.length)
      .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    // Longer phrases first, so "combo points" wins over the passive named Combo.
    const phrases = KEY_TERMS.filter(term => term.includes(' '));
    const words = KEY_TERMS.filter(term => !term.includes(' '));
    // Not \b at the ends: a name ending in a mark (ZAP!, kito Dec 30: "ZAP! Isn't highlighted") has no word boundary after it.
    return new RegExp(`(?<![\\w])(\\d+%? ${UNITS}|\\d+HP|\\d+%|${[...phrases, ...names, ...words].join('|')})(?![\\w])`, 'gi');
  })();
  function rich(text) {
    if (!text) return [];
    const out = [];
    let last = 0;
    for (const match of String(text).matchAll(KEY_RE)) {
      if (match.index > last) out.push(text.slice(last, match.index));
      out.push(el(/^\d/.test(match[0]) ? 'b' : 'i', { class: `ff-key ${/^\d/.test(match[0]) ? 'ff-num' : 'ff-term'}` }, match[0]));
      last = match.index + match[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  // A skill's items (Pickpocket's): a row of pictures with a few words each, under the description.
  // Tapping a picture shows that item's full effect underneath; tapping it again hides it.
  // A run of crystals and the words between them ("{strength} or {wisdom}") stays on one line.
  function itemShort(text) {
    const words = part => part.split(/(\{\w+\})/).filter(Boolean)
      .map(bit => (/^\{\w+\}$/.test(bit) ? crystal(bit.slice(1, -1)) : bit));
    return String(text).split(/(\{\w+\}(?:[^{}]*\{\w+\})*)/).filter(Boolean)
      .map(part => (part.startsWith('{') ? el('span', { class: 'ff-nowrap' }, words(part)) : part));
  }
  function itemsLine(skill) {
    if (!skill?.items?.length) return null;
    const detail = el('span', { class: 'ff-item-detail ff-rich', 'aria-live': 'polite' });
    const buttons = skill.items.map(item => el('button', {
      type: 'button', class: 'ff-item', title: `${item.name}: ${item.text}`, 'aria-label': `${item.name}: ${item.text}`, 'aria-pressed': 'false',
      onclick: event => {
        event.stopPropagation();
        const open = event.currentTarget.getAttribute('aria-pressed') !== 'true';
        for (const other of buttons) other.setAttribute('aria-pressed', 'false');
        event.currentTarget.setAttribute('aria-pressed', String(open));
        detail.replaceChildren(...(open ? rich(`${item.name}: ${item.text}`) : []));
      },
    }, el('img', { src: item.icon, alt: '' }), el('small', {}, itemShort(item.short))));
    return el('p', { class: 'ff-items-line' }, el('span', { class: 'ff-items' }, buttons), detail);
  }

  // ---- Crystals --------------------------------------------------------------------------------
  function crystal(type) {
    const colour = AETHER_INFO[type]?.colour || '#888';
    const span = el('span', { class: `ff-crystal ff-crystal-${type}`, title: AETHER_INFO[type]?.name || type });
    span.innerHTML = `<svg viewBox="0 0 16 18" aria-hidden="true"><polygon points="8,0.8 15,6 8,17.2 1,6" fill="${colour}" stroke="#0b1145" stroke-width="1.2" stroke-linejoin="round"/>` +
      `<polygon points="8,0.8 15,6 8,7 1,6" fill="#fff" opacity="${type === 'wisdom' ? '.55' : '.38'}"/><polygon points="1,6 8,7 8,17.2" fill="#000" opacity=".18"/>` +
      `<polygon points="5,3.2 8,1.8 8,4.4" fill="#fff" opacity=".8"/>${type === 'random' ? '<polygon points="8,0.8 15,6 8,17.2 1,6" fill="none" stroke="#c9cfe2" stroke-width=".9"/>' : ''}</svg>`;
    return span;
  }
  const costCrystals = costs => costs.length
    ? el('span', { class: 'ff-costs', 'aria-label': costs.map(cost => AETHER_INFO[cost].name).join(', ') }, costs.map(crystal))
    : el('span', { class: 'ff-costs-none' }, 'None');

  function skillMeta(skill) {
    if (skill.empty) return el('div', { class: 'ff-skill-meta' }, el('span', {}, 'Waiting for its real skill.'));
    if (skill.passive) return el('div', { class: 'ff-skill-meta' }, el('span', {}, el('b', {}, 'Passive: '), 'Always on'));
    return el('div', { class: 'ff-skill-meta' },
      el('span', {}, el('b', {}, 'Cost: '), costCrystals(skill.cost)),
      el('span', {}, el('b', {}, 'Cooldown: '), skill.cooldown ? String(skill.cooldown) : 'None'),
      el('span', {}, el('b', {}, 'Classes: '), classList(skill)));
  }

  // The title under a character's name: "Job" for the heroes, "Boss" for Vampire Lord and Lich (kito, Dec 27).
  const titleOf = fighter => fighter.job || 'Job';

  // ---- Character select ------------------------------------------------------------------------
  const PICKED_TEAM_KEY = 'ff-arena-picked-team-v1';
  function playableTeam(ids) {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids)].filter(id => byId.has(id) && !isLocked(byId.get(id))).slice(0, 3);
  }

  function restorePickedTeam() {
    try { return playableTeam(JSON.parse(localStorage.getItem(PICKED_TEAM_KEY) || '[]')); }
    catch { return []; }
  }

  function rememberPickedTeam(team) {
    try { localStorage.setItem(PICKED_TEAM_KEY, JSON.stringify(team.filter(id => !isPrivateFighter(id)))); }
    catch { /* The selection still works if browser storage is unavailable. */ }
  }

  const restoredTeam = restorePickedTeam();
  const pick = { selected: restoredTeam[0] || roster[0].id, skill: 0, team: restoredTeam, mode: 'bot' };

  function renderSelect() {
    const fighter = byId.get(pick.selected);
    const inTeam = pick.team.includes(fighter.id);
    const locked = isLocked(fighter);
    const passive = fighter.passive && { ...fighter.passive, passive: true };
    const skills = allSkills(fighter).map(skill =>
      skill.id === FAT_CHOCOBO_ID ? E.barrettSummonSkill(skill, fatChocobo.summon) : skill);
    const skill = pick.skill === 'passive' && passive ? passive : skills[pick.skill] || skills[0];
    $('#detail').classList.toggle('has-render', Boolean(fighter.render));
    $('#detail').replaceChildren(
      fighter.render ? el('img', { class: 'ff-detail-render', src: fighter.render, alt: fighter.name })
        : el('img', { class: 'ff-detail-face', src: fighter.portrait, alt: fighter.name }),
      el('div', {},
        el('h3', { class: 'ff-detail-name' }, fighter.name),
        el('p', { class: 'ff-detail-title' }, titleOf(fighter)),
        el('p', { class: 'ff-detail-job' },
          el('span', {}, `Max Health: ${E.MAX_HP}`),
          fighter.blank ? el('span', { class: 'ff-detail-extra' }, `Main Aether: ${AETHER_INFO[fighter.mainAether].name}`)
            : fighter.unlock ? el('span', { class: 'ff-detail-extra' }, `Unlock: ${fighter.unlock}`) : null),
        el('p', { class: 'ff-detail-text ff-rich' }, rich(fighter.description)),
        isPrivateFighter(fighter.id) ? el('p', { class: 'ff-hint' }, 'Private preview · Practice vs Computer only') : null,
        fighter.blank ? el('span', { class: 'ff-tag' }, 'BLANK STARTER') : null,
        missionBox(fighter),
        fighter.id === 'barrett-wallace' ? [fatChocoboMission(false), titanMissionBox(false)] : null,
        el('div', { class: 'ff-detail-actions' },
          fighter.id === 'barrett-wallace' ? el('button', { type: 'button', class: 'ff-button', id: 'barrett-summon-open',
            'aria-haspopup': 'dialog', onclick: openBarrettSummons }, 'Summons') : null,
          el('button', { type: 'button', class: 'ff-button', id: 'team-toggle', onclick: () => toggleTeam(fighter.id),
            disabled: locked || (!inTeam && pick.team.length >= 3) }, locked ? 'Locked' : inTeam ? 'Remove from Team' : 'Add to Team'))),
      el('div', { class: 'ff-skillrow', role: 'group', 'aria-label': `${fighter.name}'s skills` },
        skills.map((entry, index) => el('button', {
          type: 'button', class: 'ff-skill-thumb', 'aria-pressed': String(index === pick.skill), 'aria-label': entry.name,
          onclick: () => { pick.skill = index; renderSelect(); },
        }, el('img', { src: entry.icon, alt: '' }))),
        passive ? el('button', {
          type: 'button', class: 'ff-skill-thumb ff-passive-thumb', 'aria-pressed': String(pick.skill === 'passive'),
          'aria-label': `Passive: ${passive.name}`, onclick: () => { pick.skill = 'passive'; renderSelect(); },
        }, el('img', { src: passive.icon, alt: '' }), el('b', {}, 'P')) : null),
      el('div', { class: 'ff-skill-text' },
        el('h3', {}, skill.passive ? `Passive: ${skill.name}` : skill.name), el('p', { class: 'ff-rich' }, rich(skill.description)), itemsLine(skill), skillMeta(skill)));

    $('#roster').replaceChildren(...roster.map(entry => el('button', {
      type: 'button', role: 'option', class: `ff-roster-item${pick.team.includes(entry.id) ? ' in-team' : ''}${isLocked(entry) ? ' is-locked' : ''}`,
      'aria-selected': String(entry.id === pick.selected), dataset: { id: entry.id }, 'aria-label': `${entry.name}${isLocked(entry) ? ', locked' : ''}`,
      onclick: () => { pick.selected = entry.id; pick.skill = 0; renderSelect(); },
      ondblclick: () => { if (!pick.team.includes(entry.id)) toggleTeam(entry.id); },
    }, el('img', { src: entry.portrait, alt: '' }), nameTile(entry.name), lockBadge(entry))));

    // Wide screens: the scrolling list in the Select a Character box (face, name, main aether).
    $('#char-list').replaceChildren(...roster.map(entry => el('button', {
      type: 'button', role: 'option', class: `ff-char-item${pick.team.includes(entry.id) ? ' in-team' : ''}${isLocked(entry) ? ' is-locked' : ''}`,
      'aria-selected': String(entry.id === pick.selected), dataset: { id: entry.id }, 'aria-label': `${entry.name}${isLocked(entry) ? ', locked' : ''}`,
      onclick: () => { pick.selected = entry.id; pick.skill = 0; renderSelect(); },
      ondblclick: () => { if (!pick.team.includes(entry.id)) toggleTeam(entry.id); },
    }, el('img', { src: entry.portrait, alt: '' }), nameLine(entry.name), lockBadge(entry), entry.mainAether ? crystal(entry.mainAether) : null)));

    $('#team').replaceChildren(...[0, 1, 2].map(slot => {
      const id = pick.team[slot];
      const member = id && byId.get(id);
      return el('li', { class: `ff-team-slot${member ? ' filled' : ''}` },
        el('button', { type: 'button', 'aria-label': member ? `Remove ${member.name}` : 'Empty team slot',
          onclick: () => { if (member) toggleTeam(id); } },
        member ? el('img', { src: member.portrait, alt: member.name }) : 'EMPTY'));
    }));
    $('#team-status').textContent = pick.team.length === 3 ? 'Your team is ready.' : `Pick ${3 - pick.team.length} more character${pick.team.length === 2 ? '' : 's'}.`;
    renderSaved();
    renderMatchBar();
  }

  // Match options, the Start button and the online boxes only. Picking a game mode and the page's checks with the
  // server redraw just these, not the whole character select (kito, Dec 29: picking a mode lagged on iPhone and
  // sometimes took two taps while the whole screen was being redrawn every few seconds).
  function renderMatchBar() {
    const privateTeam = hasPrivateFighter(pick.team);
    $('#trial-mode').hidden = !missionState.astosTrial?.ready;
    $('#start').disabled = online.soloStarting || pick.team.length !== 3 || Boolean(online.queue) || Boolean(online.invite) ||
      (privateTeam && (pick.mode !== 'bot' || Boolean(online.starting))) || (pick.mode === 'private' && !online.privateTo);
    $('#start').textContent = privateTeam && pick.mode === 'bot' ? 'Start Private Practice'
      : pick.mode === 'private' ? (online.invite ? 'Invite Sent' : online.privateTo ? `Invite ${online.privateTo}` : 'Pick a Player')
      : pick.mode === 'astos-trial' ? 'Fight Astos'
      : isOnline(pick.mode) ? `Find ${pick.mode === 'ranked' ? 'a Ranked' : 'a Quick'} Game` : 'Start Match';
    document.querySelectorAll('#modes button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === pick.mode)));
    renderOnlineInfo();
  }

  function toggleTeam(id) {
    if (pick.team.includes(id)) { pick.team = pick.team.filter(member => member !== id); sfx('removeFromTeam'); }
    else if (pick.team.length < 3 && !isLocked(byId.get(id))) { pick.team.push(id); sfx('addToTeam'); }
    else { sfx('deny'); return; }
    if (hasPrivateFighter(pick.team)) pick.mode = 'bot';
    rememberPickedTeam(pick.team);
    renderSelect();
  }

  // ---- Team Saver ------------------------------------------------------------------------------
  // Save the picked team with a name and load it again with one tap (kito's launch list, Dec 30). Teams are kept on
  // the player's account (teams.cjs), so they follow them to any device; if the server can't be reached (a copy of the
  // page opened on its own), they are kept in this browser instead. Loading a team skips a character that is locked
  // or no longer in the game and says so.
  const SAVED_KEY = 'ff-arena-saved-teams-v1';
  const saved = { teams: [], max: 10, local: false, note: '', armed: null, armTimer: 0, busy: false };
  const localTeams = () => { try { const list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; } };
  const keepLocal = teams => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(teams)); } catch { /* private mode */ } };
  const sameTeamName = (a, b) => a.toLowerCase() === b.toLowerCase();
  // The server didn't answer for teams (no account here, or no such address): use this browser's list.
  const noServer = result => result.status === 0 || result.status === 401 || result.status === 404;

  async function teamsApi(path, body) {
    try {
      const response = await fetch(`teams/${path}`, body === undefined ? { cache: 'no-store', credentials: 'same-origin' }
        : { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { ok: response.ok, status: response.status, body: await response.json().catch(() => ({})) };
    } catch {
      return { ok: false, status: 0, body: {} };
    }
  }

  async function loadSavedTeams() {
    const result = await teamsApi('list');
    if (result.ok) { saved.teams = result.body.teams || []; saved.max = result.body.max || saved.max; saved.local = false; }
    else if (noServer(result)) { saved.teams = localTeams(); saved.local = true; }
    else saved.note = result.body.error || 'Saved teams are unavailable right now.';
    renderSaved();
  }

  function renderSaved() {
    if (!$('#saved-box')) return;
    $('#team-save').disabled = pick.team.length !== 3 || saved.busy || hasPrivateFighter(pick.team);
    $('#saved-note').textContent = saved.note || (saved.teams.length ? '' : 'Pick three characters, then press Save Team.');
    const key = JSON.stringify([saved.teams, saved.armed, pick.team, [...byId.keys()].filter(id => isLocked(byId.get(id)))]);
    if ($('#saved-list').dataset.key === key) return;
    $('#saved-list').dataset.key = key;
    $('#saved-list').replaceChildren(...saved.teams.map(entry => {
      const members = entry.team.map(id => byId.get(id));
      const current = entry.team.length === pick.team.length && entry.team.every((id, at) => pick.team[at] === id);
      const armed = saved.armed !== null && sameTeamName(saved.armed, entry.name);
      return el('li', { class: `ff-saved-team${current ? ' is-current' : ''}` },
        el('button', { type: 'button', class: 'ff-saved-load', 'aria-label': `Load ${entry.name}: ${members.map(member => member?.name || 'missing character').join(', ')}`,
          onclick: () => loadSavedTeam(entry) },
        el('span', { class: 'ff-saved-faces' }, members.map(member => member
          ? el('img', { src: member.portrait, alt: '', class: isLocked(member) ? 'is-locked' : '' })
          : el('span', { class: 'ff-saved-gone', 'aria-hidden': 'true' }, '?'))),
        el('span', { class: 'ff-saved-name', title: entry.name }, entry.name)),
        el('button', { type: 'button', class: `ff-saved-delete${armed ? ' is-armed' : ''}`, 'aria-label': armed ? `Press again to delete ${entry.name}` : `Delete ${entry.name}`,
          title: armed ? 'Press again to delete' : 'Delete', onclick: () => deleteSavedTeam(entry) }, armed ? 'DELETE?' : '✕'));
    }));
  }

  function loadSavedTeam(entry) {
    const usable = entry.team.filter(id => byId.has(id) && !isLocked(byId.get(id)));
    const skipped = entry.team.filter(id => !usable.includes(id));
    pick.team = usable.slice(0, 3);
    rememberPickedTeam(pick.team);
    if (usable[0]) { pick.selected = usable[0]; pick.skill = 0; }
    saved.note = skipped.length
      ? `Loaded ${entry.name} without ${skipped.map(id => byId.get(id)?.name || 'a character no longer in the game').join(' and ')} (${skipped.some(id => byId.has(id)) ? 'locked' : 'gone'}).`
      : `Loaded ${entry.name}.`;
    sfx(skipped.length ? 'deny' : 'addToTeam');
    renderSelect();
  }

  function openSaveTeam() {
    if (pick.team.length !== 3 || hasPrivateFighter(pick.team)) return;
    const names = pick.team.map(id => byId.get(id));
    $('#save-team-faces').replaceChildren(...names.map(member => el('img', { src: member.portrait, alt: member.name })));
    const current = saved.teams.find(entry => entry.team.every((id, at) => pick.team[at] === id));
    let number = saved.teams.length + 1;
    while (saved.teams.some(entry => sameTeamName(entry.name, `Team ${number}`))) number += 1;
    $('#save-team-name').value = current ? current.name : `Team ${number}`;
    $('#save-team-status').textContent = saved.teams.length >= saved.max && !current ? `You can keep ${saved.max} teams. Use a saved team's name to replace it, or delete one first.` : '';
    $('#save-team-dialog').showModal();
    $('#save-team-name').select();
  }

  async function saveTeam() {
    const name = $('#save-team-name').value.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) { $('#save-team-status').textContent = 'Give the team a name.'; return; }
    if (pick.team.length !== 3 || saved.busy || hasPrivateFighter(pick.team)) return;
    const team = pick.team.slice();
    const replacing = saved.teams.some(entry => sameTeamName(entry.name, name));
    saved.busy = true;
    $('#save-team-ok').disabled = true;
    let result = saved.local ? { ok: false, status: 0, body: {} } : await teamsApi('save', { name, team });
    if (!result.ok && noServer(result)) {
      saved.local = true;
      const teams = localTeams().filter(entry => !sameTeamName(entry.name, name));
      const at = localTeams().findIndex(entry => sameTeamName(entry.name, name));
      if (at < 0 && teams.length >= saved.max) result = { ok: false, status: 400, body: { error: `You can keep ${saved.max} teams. Delete one to save another.` } };
      else {
        const next = localTeams();
        if (at >= 0) next[at] = { name, team }; else next.push({ name, team });
        keepLocal(next);
        result = { ok: true, status: 200, body: { teams: next } };
      }
    }
    saved.busy = false;
    $('#save-team-ok').disabled = false;
    if (!result.ok) { $('#save-team-status').textContent = result.body.error || 'The team couldn\'t be saved. Try again.'; sfx('deny'); return; }
    saved.teams = result.body.teams || [];
    saved.note = `${replacing ? 'Replaced' : 'Saved'} ${name}.`;
    $('#save-team-dialog').close();
    sfx('addToTeam');
    renderSaved();
  }

  // A first press turns ✕ into DELETE? for a few seconds; a second press deletes, so a stray tap loses nothing.
  async function deleteSavedTeam(entry) {
    clearTimeout(saved.armTimer);
    if (saved.armed === null || !sameTeamName(saved.armed, entry.name)) {
      saved.armed = entry.name;
      saved.armTimer = setTimeout(() => { saved.armed = null; renderSaved(); }, 3000);
      renderSaved();
      return;
    }
    saved.armed = null;
    let result = saved.local ? { ok: false, status: 0, body: {} } : await teamsApi('delete', { name: entry.name });
    if (!result.ok && noServer(result)) {
      saved.local = true;
      const next = localTeams().filter(other => !sameTeamName(other.name, entry.name));
      keepLocal(next);
      result = { ok: true, body: { teams: next } };
    }
    if (result.ok) { saved.teams = result.body.teams || []; saved.note = `Deleted ${entry.name}.`; sfx('removeFromTeam'); }
    else saved.note = result.body.error || 'The team couldn\'t be deleted. Try again.';
    renderSaved();
  }

  // ---- Missions --------------------------------------------------------------------------------
  // A locked fighter shows a padlock on their face; their details show the mission and how far it's come.
  function lockBadge(fighter) {
    return isLocked(fighter) ? el('b', { class: 'ff-lock', 'aria-hidden': 'true' }, 'MISSION') : null;
  }
  function missionBar({ count, goal }) {
    return el('span', { class: 'ff-mission-bar', role: 'img', 'aria-label': `${count} of ${goal}` },
      el('i', { style: `width:${Math.round((count / goal) * 100)}%` }), el('b', {}, `${count}/${goal}`));
  }
  function missionBars(progress) {
    if (progress.each) return progress.each.map(entry => el('span', { class: 'ff-mission-streak' },
      byId.get(entry.id)?.name || entry.id, ' ', missionBar(entry)));
    if (!progress.streak) return missionBar(progress);
    return [el('span', {}, 'Total wins', missionBar(progress)),
      el('span', {}, 'Wins in a row', missionBar(progress.streak))];
  }
  function unlockBalance() {
    if (!unlockAccount) return 'Sign in to earn Character Unlock Points.';
    const { points, lockedUntil } = unlockAccount;
    return `${points} Character Unlock Points${lockedUntil ? ` · earning paused until ${new Date(lockedUntil).toLocaleString()}` : ''}`;
  }

  let missionRevision;
  function syncMissions(next) {
    if (!next || (missionRevision !== undefined && next.revision <= missionRevision)) return [];
    const previouslyDone = missionState.done;
    missionRevision = next.revision;
    missionState = { ...missionState, ...M.normalize(next) };
    if (!battle.game) renderSelect();
    if ($('#missions-dialog').open) renderMissions();
    return missionState.done.filter(id => !previouslyDone.includes(id))
      .map(id => roster.find(fighter => fighter.mission?.id === id)).filter(Boolean);
  }

  function syncUnlocks(next) {
    if (!next || next.revision < (unlockAccount?.revision || 0)) return;
    if (unlockAccount && ['revision', 'level', 'lockedUntil'].every(key => next[key] === unlockAccount[key])) return;
    const first = !unlockAccount;
    unlockAccount = next;
    missionState.purchased = next.purchased;
    if (first) pick.team = restorePickedTeam();
    if (!battle.game) renderSelect();
    if ($('#missions-dialog').open) renderMissions();
  }

  function syncTrial(next) {
    if (!next) return;
    const previous = missionState.astosTrial;
    if (previous && ['goal', 'streak', 'cleared', 'ready'].every(key => next[key] === previous[key])) return;
    missionState.astosTrial = next;
    if (!battle.game) renderSelect();
    if ($('#missions-dialog').open) renderMissions();
  }

  function chooseTrial() {
    if ($('#missions-dialog').open) $('#missions-dialog').close();
    if (hasPrivateFighter(pick.team)) {
      if (battle.game) backToSelect();
      return;
    }
    pick.mode = 'astos-trial';
    if (battle.game) backToSelect();
    else renderMatchBar();
    $('#start').focus();
  }

  function unlockOffer(fighter) {
    if (fighter.mission.encounter) {
      const trial = missionState.astosTrial;
      return trial?.ready ? el('button', { type: 'button', class: 'ff-button', onclick: chooseTrial },
        trial.cleared ? 'Replay The Dark Elf trial' : 'Choose a team for The Dark Elf trial') : null;
    }
    if (unlockAccount?.purchased.includes(fighter.id)) return el('p', { class: 'ff-hint' }, 'Unlocked with Character Unlock Points.');
    if (!isLocked(fighter)) return null;
    const level = M.requiredLevel(fighter.mission);
    const price = M.unlockPrice(fighter.mission);
    const eligible = (unlockAccount?.level || 1) >= level;
    const feedback = el('p', { class: 'ff-hint', role: 'status' });
    const button = el('button', { type: 'button', class: 'ff-button',
      disabled: !eligible || (unlockAccount?.points || 0) < price,
      onclick: async () => {
        if (!window.confirm(`Unlock ${fighter.name} for ${price} Character Unlock Points?`)) return;
        button.disabled = true;
        const result = await api('unlock-character', { id: fighter.id });
        if (result.ok) syncUnlocks(result.body.unlocks);
        else {
          feedback.textContent = result.body?.error || 'The purchase could not be completed. Try again.';
          button.disabled = false;
        }
      },
    }, `Unlock for ${price} points`);
    return el('div', {}, el('p', { class: 'ff-hint' },
      `Required for the mission or purchase: Level ${level} · ${globalThis.FFArenaRanks.forLevel(level).name}`),
    button, feedback);
  }

  function missionBox(fighter) {
    if (!M || !fighter.mission) return null;
    const now = M.progress(missionState, fighter);
    return el('div', { class: `ff-mission${now.done ? ' is-done' : ''}` },
      el('p', { class: 'ff-mission-title' }, el('span', {}, now.done ? 'Mission complete' : 'Mission'), el('b', {}, fighter.mission.name)),
      el('p', { class: 'ff-mission-text' }, now.done ? `${fighter.name} is unlocked.` : fighter.mission.text),
      now.done ? null : missionBars(now), unlockOffer(fighter),
      !now.done && accessNote(fighter) ? el('p', { class: 'ff-mission-admin' }, accessNote(fighter)) : null);
  }
  function syncBarrettSummons(next = fatChocobo, titan = titanMission) {
    if (next.count === fatChocobo.count && next.unlocked === fatChocobo.unlocked && next.summon === fatChocobo.summon &&
        titan.count === titanMission.count && titan.unlocked === titanMission.unlocked) return;
    fatChocobo = next;
    titanMission = titan;
    if (!battle.game) renderSelect();
    if ($('#missions-dialog').open) renderMissions();
  }

  function openBarrettSummons() {
    const form = $('#barrett-summon-form');
    const alternate = form.elements.summon[1];
    const titan = form.elements.summon[2];
    titan.disabled = !titanMission.unlocked;
    $('#barrett-titan-lock').textContent = titanMission.unlocked ? ''
      : `Locked · ${titanMission.count}/${titanMission.goal} wins with Barrett`;
    form.elements.summon.value = fatChocobo.summon;
    alternate.disabled = !fatChocobo.unlocked;
    $('#barrett-summon-lock').textContent = fatChocobo.unlocked ? ''
      : `Locked · ${fatChocobo.count}/${fatChocobo.goal} wins in a row with Barrett`;
    $('#barrett-summon-status').textContent = '';
    $('#barrett-summon-dialog').showModal();
  }

  async function equipBarrettSummon(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    $('#barrett-summon-status').textContent = 'Saving…';
    const result = await api('barrett-summon', { summon: form.elements.summon.value });
    button.disabled = false;
    if (!result.ok) {
      $('#barrett-summon-status').textContent = result.body?.error || 'Could not save your summon. Try again.';
      return;
    }
    syncBarrettSummons(result.body.fatChocobo, result.body.titan);
    if ($('#barrett-summon-dialog').open) $('#barrett-summon-dialog').close();
    $('#barrett-summon-open')?.focus();
  }

  function fatChocoboMission(list) {
    const copy = el('div', {}, el('h3', {}, 'The Fat Chocobo'),
      el('p', {}, fatChocobo.unlocked ? 'Complete. Choose your summon from Barrett’s character panel.'
        : 'Win eight Quick or Ranked battles in a row with Barrett Wallace on your team.'),
      missionBar(fatChocobo));
    const icon = el('img', { src: 'art/barrett-wallace-fat-chocobo.png', alt: '' });
    return list ? el('section', { id: 'mission-fat-chocobo', class: `ff-mission-row${fatChocobo.unlocked ? ' is-done' : ''}` }, icon, copy)
      : el('div', { class: `ff-mission${fatChocobo.unlocked ? ' is-done' : ''}` }, copy);
  }

  function titanMissionBox(list) {
    const copy = el('div', {}, el('h3', {}, 'Anger of the Land'),
      el('p', {}, titanMission.unlocked ? 'Complete. Equip Anger of the Land from Barrett’s Summons menu.'
        : 'Win 30 Quick or Ranked battles with Barrett Wallace on your team. The wins do not have to be consecutive.'),
      missionBar(titanMission));
    return list ? el('section', { id: 'mission-anger-of-the-land', class: `ff-mission-row${titanMission.unlocked ? ' is-done' : ''}` },
      el('img', { src: 'art/barrett-wallace-titan.png', alt: '' }), copy)
      : el('div', { class: `ff-mission${titanMission.unlocked ? ' is-done' : ''}` }, copy);
  }

  function renderMissions() {
    const rows = M ? M.list(roster) : [];
    $('#missions-body').replaceChildren(el('p', { class: 'ff-hint' }, unlockBalance()),
      el('p', { class: 'ff-hint' }, 'Ranked and Quick battles count toward mission wins and streaks. Practice keeps your current progress.'), fatChocoboMission(true), titanMissionBox(true), ...(rows.length ? rows.map(({ fighter, mission }) => {
      const now = M.progress(missionState, fighter);
      return el('section', { class: `ff-mission-row${now.done ? ' is-done' : ''}`, id: `mission-${mission.id}` },
        el('img', { src: fighter.portrait, alt: '' }),
        el('div', {}, el('h3', {}, mission.name), el('p', {}, now.done ? `Complete: ${fighter.name} is unlocked.` : mission.text),
          el('p', { class: 'ff-hint' }, `Reward: ${fighter.name}`), missionBars(now), unlockOffer(fighter),
          !now.done && accessNote(fighter) ? el('p', { class: 'ff-mission-admin' }, accessNote(fighter)) : null));
    }) : [el('p', {}, 'No missions yet.')]),
    el('p', { class: 'ff-hint' }, `The Dark Elf trial, Barrett’s summon missions, and Character Unlock Points are saved to your account. ${window.FFArenaReleased ? 'Character mission progress is saved to your account.' : 'Other mission progress is saved in this browser.'}`));
  }

  function renderLegend() {
    $('#aether-legend').replaceChildren(...E.AETHER.map(type => el('span', {}, crystal(type), AETHER_INFO[type].name)),
      el('span', {}, crystal('random'), 'Random'));
  }

  // ---- Battle state ----------------------------------------------------------------------------
  const battle = { game: null, mode: 'bot', queue: [], picking: null, busy: false, timer: null, turnEndsAt: 0, names: [],
    view: 'ally', focus: { ally: 0, enemy: 0 }, effectsOf: null, shown: null, lastAetherAnimationTurn: -1 };
  // Ranked and Quick games are against other players (or a stand-in from the shared bot list), through the server.
  // So are private battles, against a player you invited by name (or who invited you).
  const isOnline = mode => ['ranked', 'quick', 'private', 'tournament', 'practice', 'astos-trial'].includes(mode);
  const untimedPractice = () => battle.mode === 'bot' || battle.mode === 'practice';
  const turnDeadline = (view, receivedAt = Date.now()) => view?.turnEndsIn == null ? null : receivedAt + view.turnEndsIn;
  const onlineLabel = mode => ({ ranked: 'Ranked', private: 'Private battle', tournament: 'Tournament', practice: 'Practice', 'astos-trial': 'Astos trial' }[mode] || 'Quick game');
  const viewSide = () => (battle.mode === 'bot' ? 0 : isOnline(battle.mode) ? battle.side : E.active(battle.game));
  const humanTurn = () => battle.game && battle.game.winner === null && (battle.mode === 'local' || E.active(battle.game) === (isOnline(battle.mode) ? battle.side : 0));
  const unit = ref => E.unitAt(battle.game, ref);
  // Desktop and phone layouts each draw a card per fighter: effects go to the one on screen.
  const cardsOf = ref => [...document.querySelectorAll(`.ff-card[data-side-index="${ref.side}"][data-slot="${ref.slot}"]`)];
  const cardOf = ref => { const all = cardsOf(ref); return all.find(node => node.getClientRects().length) || all[0] || null; };
  const queuedCosts = (exceptSlot = -1) => battle.queue.filter(entry => entry.slot !== exceptSlot)
    .flatMap(entry => E.effectiveSkill(battle.game, battle.game.teams[E.active(battle.game)][entry.slot], entry.skill).cost);

  function startMatch() {
    const privateTeam = hasPrivateFighter(pick.team);
    if (privateTeam && (pick.mode !== 'bot' || pick.team.length !== 3 || online.queue || online.invite || online.starting)) return;
    if (pick.mode === 'private') return sendInvite();
    if (pick.mode === 'astos-trial' || (pick.mode === 'bot' && online.me && !privateTeam)) return startSolo(pick.mode === 'bot' ? 'practice' : pick.mode);
    if (isOnline(pick.mode)) return joinQueue(pick.mode);
    const others = roster.filter(fighter => !fighter.mission?.encounter && !isPrivateFighter(fighter.id)).sort(() => Math.random() - 0.5).slice(0, 3).map(fighter => fighter.id);
    battle.mode = pick.mode;
    battle.names = pick.mode === 'bot' ? ['You', 'Computer'] : ['Player 1', 'Player 2'];
    battle.side = 0; battle.online = null; battle.players = null;
    battle.game = E.create({ teams: [pick.team.slice(), others], roster, barrettSummons: [fatChocobo.summon], firstSide: Math.random() < 0.5 ? 0 : 1 });
    enterBattle();
  }

  // The battle screen for a new battle (practice, local or online), with battle.game already made.
  function enterBattle(begin = startTurn) {
    stopTimer();
    $('#battle').classList.toggle('ff-untimed', untimedPractice());
    battle.lastAetherAnimationTurn = -1;
    battle.queue = []; battle.exchanges = []; battle.picking = null; battle.busy = false; battle.recent = []; battle.effectsOf = null; battle.shown = null; renderRecent();
    closeConfirm();
    battle.view = 'ally'; battle.focus = { ally: 0, enemy: 0 }; battle.enemyPick = null; battle.peek = null;
    Scene.reset();
    battle.cinematicStart = null;
    battle.cinematicEnd = null;
    const cinematics = new Set(battle.game.teams.flatMap(team => team.flatMap(unit => unit.fighter.skills.map(skill => skill.cinematic))));
    for (const name of cinematics) {
      if (name === 'sora-keyhole') window.FFArenaKeyhole?.preload();
      else if (E.summonPresentation(name)) window.FFArenaTetra?.preload(name);
    }
    $('#select').hidden = true;
    $('#battle').hidden = false;
    $('#battle-end').hidden = true;
    window.ArenaChat?.refresh(); // Arena Chat opens the private room with the other player
    window.scrollTo(0, 0);
    fx(() => window.FFArenaMusic?.play('battle')); // the battle theme (music.js)
    sfx('battleStart');
    fx(() => window.FFArenaSfx?.loadSkills(battle.game.teams.flat().flatMap(member => allSkills(member.fighter)))); // skill sounds
    renderBattle();
    fx(() => window.BattleFX?.reset?.([...document.querySelectorAll('.ff-card')]));
    fx(() => window.BattleFX?.enter?.([...document.querySelectorAll('.ff-card')]));
    const game = battle.game;
    setTimeout(() => { if (battle.game === game) begin(); }, 600);
  }

  function backToSelect() {
    window.ArenaChat?.refresh();
    window.FFArenaTetra?.stop();
    stopTimer();
    if (battle.online) { battle.online = null; api('leave', {}).then(result => showOnlineState(result.body), () => {}); }
    else setTimeout(() => showOnlineState(), 0); // look for private battle invites again
    battle.game = null;
    $('#battle').hidden = true;
    $('#select').hidden = false;
    renderSelect();
    fx(() => window.FFArenaMusic?.play('select')); // back to the character select music
  }

  // ---- Battle drawing --------------------------------------------------------------------------
  // The engine works out a whole turn before it plays. While it plays, cards and sprites show each fighter's
  // health and whether they're standing as far as the animations have got, so nobody falls before the hit
  // that finishes them lands (kito, Dec 26). battle.shown is null between turns: then it's the real state.
  const shownKey = ref => `${ref.side}-${ref.slot}`;
  const shownOf = fighterUnit => battle.shown?.get(shownKey(fighterUnit)) || fighterUnit;
  // Use the resolved unit (side + slot), never the focused portrait or a fixed row.
  const markedByRanger = (game, fighterUnit) => E.effectsOn(game, fighterUnit, viewSide())
    .some(status => status.kind === 'rangerMark');
  const showRangerMark = fighterUnit => standing(fighterUnit) && (battle.shown
    ? shownOf(fighterUnit).rangerMark : markedByRanger(battle.game, fighterUnit));
  const hpOf = fighterUnit => shownOf(fighterUnit).hp;
  const standing = fighterUnit => shownOf(fighterUnit).alive;
  // The Ninja's Stealth as far as the turn has played (her Stealth loop stands in for her idle while she has it).
  const inStealth = fighterUnit => Boolean(battle.game) && (battle.shown ? Boolean(shownOf(fighterUnit).stealth) : E.stealthed(battle.game, fighterUnit));
  // Marilith's Wrath of a Snake: her sword stacks as far as the turn has played, and her angry face while she has any.
  const wrathOf = fighterUnit => (standing(fighterUnit) ? shownOf(fighterUnit).wrath ?? fighterUnit.wrath ?? 0 : 0);
  const faceOf = fighterUnit => (fighterUnit.fighter.angryPortrait && wrathOf(fighterUnit) > 0 ? fighterUnit.fighter.angryPortrait : fighterUnit.fighter.portrait);
  function setShown(ref, change) {
    const now = battle.shown?.get(shownKey(ref));
    if (now) Object.assign(now, change);
  }
  // Ammo (kito, Dec 30: "add ammo to ninjas shuriken and make it more obvious how many are left"): a skill with a set
  // number of uses a battle (the Ninja's 3 Shuriken) shows how many are left, as far as the turn has played.
  const ammoSkillOf = fighterUnit => fighterUnit.fighter.skills.find(skill => skill?.uses);
  const ammoLeft = (fighterUnit, skill) => Math.max(0, skill.uses - ((battle.shown ? shownOf(fighterUnit).used : fighterUnit.used)?.[skill.id] || 0));
  const ammoStars = (left, most) => Array.from({ length: most }, (_, i) => el('i', { class: i < left ? 'on' : '' }));
  /** Its uses left on a skill's picture: a big number and one shuriken per use, or nothing once it's spent or swapped. */
  function ammoTag(fighterUnit, index, where) {
    const base = fighterUnit.fighter.skills[index];
    if (!base?.uses || !battle.game || E.skillAt(battle.game, fighterUnit, index) !== base) return null;
    const left = ammoLeft(fighterUnit, base);
    return el('span', { class: `ff-ammo-tag ${where}${left <= 1 ? ' is-low' : ''}`, dataset: { ammo: String(left) },
      title: `${left} of ${base.uses} ${base.name} left this battle`, 'aria-label': `${left} of ${base.uses} ${base.name} left this battle` },
    el('b', {}, String(left)), el('span', { class: 'ff-ammo-stars' }, ...ammoStars(left, base.uses)));
  }
  // The Red Wizard's Arcane Resonance stacks on someone (kito, Dec 30: a little blue flame per stack beside "Resonance").
  const resonanceOn = (game, fighterUnit) => fighterUnit.statuses.filter(status => status.kind === 'resonance' && status.until > game.turn)
    .reduce((most, status) => Math.max(most, status.stacks || 0), 0);
  /** Works out one step of a turn (run gives its events) and plays it, showing health and falls as they happen. */
  async function playStep(game, run) {
    const shown = new Map(game.teams.flat().map(fighterUnit => [shownKey(fighterUnit), { hp: fighterUnit.hp, alive: fighterUnit.alive, executed: fighterUnit.executed, banishedUntil: fighterUnit.banishedUntil, duel: fighterUnit.duel, chaos: fighterUnit.chaos, wrath: fighterUnit.wrath || 0,
      used: { ...(fighterUnit.used || {}) }, limit: fighterUnit.limit, limitBreak: E.limitBreak(fighterUnit), stealth: fighterUnit.statuses.some(status => status.kind === 'stealth' && status.until > game.turn),
      rangerMark: markedByRanger(game, fighterUnit), resonance: resonanceOn(game, fighterUnit) }]));
    battle.shown = shown;
    try {
      await playEvents(run());
    } finally {
      if (battle.shown === shown) battle.shown = null;
    }
  }

  function drawLimit(gauge, fighterUnit) {
    const data = shownOf(fighterUnit);
    const max = fighterUnit.fighter.passive.limiter.max;
    const value = data.limit || 0;
    const ready = battle.shown ? data.limitBreak : E.limitBreak(fighterUnit);
    const label = ready ? 'Limit Break' : 'Limit';
    // Keep the glow and swirl in phase when battle cards are redrawn.
    if (ready && gauge.dataset.tier !== 'break') gauge.style.setProperty('--limit-phase', `${-performance.now() / 1000}s`);
    gauge.dataset.tier = ready ? 'break' : value >= max ? 'full' : value >= 40 ? 'green' : value >= max / 2 ? 'yellow' : 'red';
    gauge.style.setProperty('--fill', `${100 * value / max}%`);
    gauge.setAttribute('aria-label', `${label} ${value} of ${max}`);
    gauge.querySelector('.ff-limit-label').textContent = label;
    gauge.querySelector('.ff-limit-number').textContent = `${value}/${max}`;
    return gauge;
  }

  function limitGauge(fighterUnit, above = false) {
    if (!fighterUnit.fighter.passive?.limiter) return null;
    return drawLimit(el('span', { class: `ff-limit${above ? ' ff-limit-sprite' : ''}`, role: 'img' },
      el('span', { class: 'ff-limit-label' }), el('span', { class: 'ff-limit-number' }),
      el('span', { class: 'ff-limit-track' }, el('i', {}))), fighterUnit);
  }

  function hpBox(fighterUnit) {
    const hp = hpOf(fighterUnit);
    const max = E.maxHealth(fighterUnit);
    const box = el('div', { class: 'ff-hp', dataset: { maxHp: String(max) } }, el('span', {}, 'HP'), el('b', {}, `${hp}/${max}`),
      el('div', { class: 'ff-gauge' }, el('i', { style: `width:${100 * hp / max}%` })));
    hpColor(box, hp, max);
    const limit = limitGauge(fighterUnit);
    if (limit) {
      box.classList.add('ff-hp-with-limit');
      box.append(limit);
    }
    return box;
  }
  // Health bar colour blends with health: green at full, yellow at half, red near 0 (hue 120 down to 0).
  function hpColor(box, hp, max) {
    const share = Math.max(0, Math.min(1, hp / max));
    box.style.setProperty('--hp-h', String(Math.round(share * 120)));
  }
  function setHp(ref, hp) {
    for (const card of cardsOf(ref)) setHpOn(card, hp);
  }
  function setHpOn(card, hp) {
    const box = card.querySelector('.ff-hp');
    if (!box) return;
    const max = Number(box.dataset.maxHp) || E.MAX_HP;
    box.querySelector('b').textContent = `${hp}/${max}`;
    box.querySelector('.ff-gauge > i').style.width = `${100 * hp / max}%`;
    hpColor(box, hp, max);
  }

  function card(fighterUnit, targetable) {
    const game = battle.game;
    return withPortraitTip(el('button', {
      type: 'button',
      class: `ff-card character-card${showRangerMark(fighterUnit) ? ' is-ranger-marked' : ''}${standing(fighterUnit) ? '' : ' is-dead'}${targetable ? ' is-targetable' : ''}${E.stunned(game, fighterUnit) ? ' is-stunned' : ''}`,
      dataset: { characterId: fighterUnit.id, sideIndex: String(fighterUnit.side), slot: String(fighterUnit.slot) },
      'aria-label': `${fighterUnit.fighter.name}, ${hpOf(fighterUnit)} health${targetable ? ', can be targeted' : ''}`,
      onclick: () => clickCard(fighterUnit),
    }, el('img', { class: 'character-face', src: faceOf(fighterUnit), alt: '' }),
    nameLine(fighterUnit.fighter.name, { class: 'ff-card-name' }), passiveBadge(fighterUnit), hpBox(fighterUnit)), fighterUnit);
  }

  // Combo points and the Black Mage's affinity, shown under the name. A counter badge has its points as dots, and also as a
  // number, which the phone and classic layouts show on the portrait where the dots don't fit (kito, Dec 29: the Black
  // Belt "does not show how much of combo points stacks I had").
  function counterBadge(kind, label, count, most, title, extra = '') {
    return el('span', { class: `ff-badge ff-combo${kind ? ` ff-${kind}` : ''}${extra}`, dataset: { [kind || 'combo']: String(count) }, title },
      el('span', { class: 'ff-badge-label' }, `${label} `), ...Array.from({ length: most }, (_, i) => el('i', { class: i < count ? 'on' : '' })),
      el('b', { class: 'ff-badge-count' }, `${count}/${most}`));
  }
  function passiveBadge(fighterUnit) {
    const passive = fighterUnit.fighter.passive;
    if (!standing(fighterUnit)) return null;
    // The Ninja's Shuriken: her ammo left, one shuriken each, and the badge turns red once she's out.
    const ammoSkill = ammoSkillOf(fighterUnit);
    if (ammoSkill) {
      const left = ammoLeft(fighterUnit, ammoSkill);
      return counterBadge('ammo', 'AMMO', left, ammoSkill.uses,
        `${ammoSkill.name}: ${left} of ${ammoSkill.uses} left${left ? '' : `, ${ammoSkill.swap ? `the slot is ${ammoSkill.swap.name} now` : 'used up'}`}`, left ? (left === 1 ? ' is-low' : '') : ' is-empty');
    }
    if (!passive) return null;
    if (passive.comboMax) return counterBadge('', 'COMBO', fighterUnit.combo, passive.comboMax, `${passive.name}: ${fighterUnit.combo} of ${passive.comboMax} combo points`);
    if (passive.luckMax) return counterBadge('luck', 'LUCK', fighterUnit.luck, passive.luckMax, `${passive.name}: ${fighterUnit.luck} of ${passive.luckMax} Luck points`);
    if (passive.swordsOfLight && fighterUnit.side === viewSide()) {
      const swords = fighterUnit.lightSwords || 0;
      return counterBadge('', 'LIGHT', swords, passive.swordsOfLight.max, `${passive.name}: ${swords} swords`);
    }
    if (passive.wrathMax) {
      const wrath = wrathOf(fighterUnit);
      return counterBadge('wrath', 'WRATH', wrath, passive.wrathMax, `${passive.name}: ${wrath} of ${passive.wrathMax} sword stacks`);
    }
    // Ruse (the Knight): how many of the 3 new skills he has used, and a lit badge while he holds the miss.
    if (passive.ruse) {
      const held = Boolean(battle.game && E.statusesOf(battle.game, fighterUnit, 'ruse').length);
      const count = held ? passive.ruse : fighterUnit.ruseCount || 0;
      return counterBadge('ruse', 'RUSE', count, passive.ruse, `${passive.name}: ${held ? 'the next enemy harmful skill on him misses' : `${count} of ${passive.ruse} new skills`}`, held ? ' is-ready' : '');
    }
    if (fighterUnit.affinity) {
      const affinity = AFFINITY_INFO[fighterUnit.affinity] || { name: fighterUnit.affinity, colour: '#fff' };
      return el('span', { class: 'ff-badge ff-affinity', style: `--affinity:${affinity.colour}`, title: passive.name }, affinity.name.toUpperCase());
    }
    return null;
  }

  // Pickpocket's items, from its kit in roster.js.
  const ITEM_INFO = Object.fromEntries(roster.flatMap(fighter => allSkills(fighter).flatMap(skill => skill.items || []))
    .map(item => [item.id, item]));
  const STATUS_TEXT = {
    pain: status => `Pain: ${status.amount} HP of delayed damage remains in this stack.`,
    rangerMark: () => 'Aimed Arrow fires immediately at this enemy. Arrow Barrage prioritizes them.',
    invulnerable: status => (status.against?.length ? `Invulnerable to ${status.against.join(' and ')} skills.` : 'Invulnerable: harmful skills can\'t target them.'),
    stun: status => (status.only ? `Their ${status.only} skills are stunned.` : 'Stunned: can\'t use skills.'),
    defense: status => `Has ${status.left} destructible defense.`,
    reduce: status => `Takes ${status.percent ? `${status.percent}%` : status.amount} less damage${status.against?.length ? ` from ${status.against.join(' and ')} skills` : ''}.${status.unpierceable ? ' Works on piercing damage.' : ''}`,
    // Evasion Guard (kito, Dec 29): "will miss".
    counter: status => status.miss ? `The next harmful ${status.against?.length ? `${status.against.join(' or ')} ` : ''}skill used on them misses${status.amount ? `, and its user takes ${status.amount} damage` : ''}.`
      : status.every ? `Counters every enemy who uses a new skill on them${status.amount ? `, dealing ${status.amount}${status.classes?.includes('Affliction') ? ' affliction' : ''} damage to each` : ''}.`
      : `Counters the first harmful ${status.against?.length ? `${status.against.join(' or ')} ` : ''}skill used on them${status.amount ? `, dealing ${status.amount} damage to its user` : ''}${status.stunTurns ? ` and stunning them for ${status.stunTurns} turn${status.stunTurns === 1 ? '' : 's'}` : ''}.`,
    // Kraken (kito, Dec 28).
    blind: status => (status.full ? 'Fully blinded: a harmful skill they use misses, of any class. Ends when they use a new skill.'
      : `Blinded: their next harmful ${status.against?.length ? `${status.against.join(' or ')} ` : ''}skill misses.`),
    // The Ninja (kito, Dec 29).
    stealth: () => 'Stealth: harmful skills can\'t target them, Bypassing skills included. Ends when they use a new skill.',
    caltrops: status => `Caltrops: takes ${status.amount} piercing damage each time they use a new harmful skill.`,
    snare: status => `The first harmful skill they use is countered: they take ${status.amount} damage and are blinded.`,
    soak: status => `Takes ${status.amount} more damage from ${status.against?.length ? status.against.join(' and ') : 'all'} skills.`,
    redirect: status => `Harmful skills used on their team go to them instead.${status.blinds ? ' Anyone who uses one on them is blinded.' : ''}`,
    // Reflecting Strike (kito, Dec 29): it shows that he used it, never on whom.
    reflectMark: () => 'Marked by Reflecting Strike: the next harmful skill used on the Master is reflected to them.',
    retaliate: status => `Any enemy that uses a new skill on them while this destructible defense holds takes ${status.amount} damage (once).`,
    endure: () => 'Their health can\'t be reduced below 1.',
    // Knight (kito, Dec 29).
    taunt: status => `Can only use new harmful skills on ${status.source}.`,
    ruse: () => 'Ruse: the next enemy harmful skill used on them misses.',
    bounce: () => 'His thrown shield bounces to another enemy at the end of his next turn.',
    // Black Wizard (kito, Dec 29).
    fracture: status => `Fractured: ZAP! from ${status.source} deals them more piercing damage.`,
    slow: () => 'Cooldowns are longer. The next harmful skill hits once per target, deals half damage and lasts at most one turn.',
    fog: () => 'Skills cannot miss. One Physical attack on each ally misses on the first turn, then one Magical attack on the second.',
    electrify: status => `Electrified: BANE from ${status.source} deals them more affliction damage each turn.`,
    reflect: status => status.to ? 'Reflects the first new enemy harmful skill used on them to the enemy marked by Reflecting Strike.' : `Reflects the first harmful ${status.against?.length ? `${status.against.join(' or ')} ` : ''}skill used on them back at its user.`,
    ignore: status => ({ stun: 'Ignores stuns.', damage: 'Ignores damage.', nonDamage: 'Ignores harmful non-damage effects.', helpful: 'Ignores helpful effects.', affliction: 'Ignores affliction damage.' }[status.what] || 'Ignores harmful effects.'),
    healBlock: () => 'Cannot be healed.',
    healDown: status => `Receives ${status.amount}% less healing.`,
    nextDamageDown: status => `Their next damaging skill deals ${status.amount} less total damage.`,
    nextStrikeDown: status => `Their next non-affliction hit from a harmful skill deals ${status.amount} less damage. Each hit uses one stack.`,
    damageDown: status => `Deals ${status.amount} less ${status.allDamage ? 'damage with harmful skills' : 'non-affliction damage'}.`,
    vulnerable: status => `Takes ${status.amount} additional damage from ${status.source}.`,
    fastChannel: status => `The next harmful skill deals all its damage immediately.${status.selfTax ? ` Until then, their other skills cost ${status.selfTax} extra random Aether.` : ''}`,
    afflict: status => status.venomHpPercent ? 'Takes 10% of current HP each turn as affliction damage, or 20% at 60 HP or more.' : `Takes ${status.amount} affliction damage each turn.${status.extraOnHit
      ? ` When another of ${String(status.source || '').replace(/ \(FFI\)$/, '')}'s skills damages them, they take ${status.extraOnHit} additional affliction damage (up to ${status.extraOnHitMax || 1} times each turn).` : ''}`,
    mode: status => status.awakeningBreath
      ? `Skills cost ${status.discount} less random Aether. Returns ${status.reflectPercent}% of damage taken and gains ${status.defense} destructible defense each turn.`
      : `${status.label || status.skill} is active.`,
    channel: status => status.drainHealth ? `Loses ${status.amount} health each turn to ${status.source}.`
      : status.endless ? `Takes ${status.amount} damage each turn from ${status.source} until ${status.source} is stunned or dies.${status.uncleansable ? ' Can\'t be cleansed.' : ''}`
      : `Takes ${status.amount} ${status.classes?.includes('Affliction') ? 'affliction ' : ''}damage each turn from ${status.source}.`,
    randomFollowup: status => `Hits a random enemy for ${status.amount} damage on each of the next two turns after casting.`,
    chain: status => `The lightning will chain to an enemy it hasn't struck yet each turn.`,
    sleep: status => `Asleep: their skills are stunned and their cooldowns are paralyzed, and the next skill that damages them deals ${status.bonus} more. Any damage wakes them.`,
    tax: status => `Their skills cost ${status.amount} more random aether.`,
    bleed: status => `Bleeding: takes ${status.amount} piercing damage each turn.`,
    boost: status => `Deals ${status.amount} more damage, except affliction damage.`,
    temper: status => {
      const charges = (status.charges || [status.amount]).map(charge => (typeof charge === 'number' ? { amount: charge, all: false } : charge));
      const all = charges.filter(charge => charge.all).length;
      const kinds = !all ? ' Affliction damage doesn\'t use it.' : all === charges.length ? ' Works on any damage, affliction included.'
        : ` ${all} of the stacks also work on affliction damage.`;
      if (charges.length < 2) return `Their next ${all ? '' : 'non-affliction '}hit deals ${status.amount} more damage.${kinds}`;
      const same = charges.every(charge => charge.amount === charges[0].amount);
      return `Their next ${charges.length} ${all === charges.length ? '' : 'non-affliction '}hits ${same ? `each deal ${charges[0].amount}` : `deal ${status.amount} in all`} more damage (${charges.length} stacks). A skill that hits more than once uses one stack per hit.${kinds}`;
    },
    regen: status => `Regen: heals ${status.amount} and cleanses their afflictions each turn.`,
    silence: status => `Silenced: their skills keep only their damage, and each new skill they use deals them ${status.amount} damage.`,
    leech: status => `Loses ${status.amount} health each turn to ${status.source}, ${status.amount + (status.low || 0)} at 50 health or less.`,
    garlandChain: status => `Forces this fighter and ${status.source} to target each other with harmful skills.`,
    garlandBlaze: status => status.spent ? 'Harmful skills still target Garland.' :
      `The next harmful skill used on Garland deals ${status.amount} affliction damage to this fighter and heals Garland for ${status.heal} HP.`,
    garlandBlades: status => `Takes ${status.amount} damage from ${status.source} again on his next turn.`,
    noInvulnerability: () => 'Cannot gain invulnerability.',
    paralyzed: () => 'Cooldowns stay paused during this fighter’s turn.',
    freeze: () => 'Cooldowns paralyzed: everything cooling down waits a turn longer.',
    mark: status => `The next new skill ${status.source} uses on them steals ${status.amount} health.`,
    soraMark: status => status.mode === 'keyhole' ? 'Sora can target this enemy with Sealing The Keyhole on his next turn.'
      : ['upward', 'rising'].includes(status.mode) ? 'This enemy is marked for the next strike in Sora’s Keyblade combo.'
        : 'Upward Slash triggers the effect of this mark.',
    expose: () => 'Can\'t reduce damage or become invulnerable.',
    busy: status => `Can't use a new skill during ${status.label || status.skill}.`,
    // White Wizard (kito, Dec 30).
    mend: status => `Heals ${status.amount} each turn from ${status.source}.`,
    guardian: status => `A guardian angel watches over them: it heals them ${status.amount} each turn, and if they die their health is set to ${status.revive || 30} instead, they are made Invulnerable for 1 turn, and it ends.`,
    // Red Wizard (kito, Dec 30).
    resonance: status => `Arcane Resonance: ${status.stacks} of ${status.max || 3} stacks from ${status.source}. At ${status.max || 3} stacks they are removed and they take 15 affliction damage that can't be ignored.`,
    discount: status => (status.free ? `Dualcast is free to cast this turn.` : `Dualcast costs ${status.amount} less random Aether this turn.`),
    cap: status => `Protera: the next ${status.uses} enemy damaging skill${status.uses === 1 ? '' : 's'} that deal${status.uses === 1 ? 's' : ''} them damage will have ${status.uses === 1 ? 'its' : 'their'} damage capped to ${status.amount}.${status.healBonus ? ` Healing effects restore ${status.healBonus} extra HP.` : ''}`,
  };
  // Why an Ongoing effect is paused right now, added to its text.
  const HALTED = { isolated: ' Paused by Soul of Chaos.', stunned: ' Paused: its user is stunned.', invulnerable: ' Paused: they are invulnerable to it.' };
  const statusLine = status => `${STATUS_TEXT[status.kind]?.(status) || status.kind}${HALTED[status.halted] || ''}${status.ignored ? ' Ignored.' : ''}`;
  // The effects the person looking at the screen can see (Invisible ones only show to their own team).
  const shownEffects = fighterUnit => E.effectsOn(battle.game, fighterUnit, viewSide());
  // Kraken's blinds last until they make them miss (kito, Dec 29: it showed "494", the end of a never-ending turn count);
  // Ink Supremacy's runs out after 2 turns too, so it counts down.
  const endlessBlind = status => status.kind === 'blind' && status.until >= Number.MAX_SAFE_INTEGER;
  const effectTime = (status, left) => status.kind === 'cap' ? `${status.uses} damaging skill${status.uses === 1 ? '' : 's'} left` : endlessBlind(status) ? 'Until they miss' : status.kind === 'blind' && !status.full ? `${left} turn${left === 1 ? '' : 's'} left, or until they miss` :
    status.kind === 'resonance' ? 'Permanent, until the 3rd stack' : status.kind === 'stealth' || status.kind === 'blind' ? `${left} turn${left === 1 ? '' : 's'} left, or until a new skill` : status.kind === 'fastChannel' || status.untilUsed ? 'Until used' : status.permanent ? 'Permanent' : status.endless ? 'Until it ends' : `${left} turn${left === 1 ? '' : 's'} left`;
  // Temper shows how many times it has stacked.
  const effectCounter = (status, left) => status.kind === 'resonance' ? `${status.stacks}/${status.max || 3}` : status.kind === 'discount' ? (status.free ? 'FREE' : `-${status.amount}`) : status.kind === 'cap' ? `${status.uses}×` : status.kind === 'blind' ? (endlessBlind(status) ? '1×' : String(left)) : status.kind === 'fastChannel' || (status.untilUsed && status.kind !== 'temper') ? '1×' : status.kind === 'temper' ? `${status.stacks || 1}×` : status.permanent || status.endless ? '∞' : String(left);
  function effects(fighterUnit) {
    const game = battle.game;
    return el('div', { class: 'ff-effects' }, shownEffects(fighterUnit).map(status => {
      // Stealth stays on through its holder's next turn so they can use it; it counts as 1 turn (kito's "for 1 turn").
      const left = Math.max(1, Math.ceil((status.until - game.turn - (['stealth', 'fog'].includes(status.kind) ? 1 : 0)) / 2));
      const show = () => showStatus(status, left);
      return Tip.attach(el('button', { type: 'button', class: `ff-effect${status.harmful ? ' harmful' : ''}${status.halted ? ' is-halted' : ''}`, 'aria-label': `${status.skill}: ${status.kind}`,
        onclick: show, onmouseenter: show }, el('img', { src: status.icon, alt: '' }), el('b', {}, effectCounter(status, left))), () => statusTip(status, left));
    }));
  }

  /**
   * Tooltips beside a character's effect icons and portrait (kito, Dec 29: players expect the effect "on tooltip besides
   * your character pfp like in all arenas", not only at the bottom of the screen). A mouse shows it on hover; a tap shows
   * it beside what was tapped (the bottom panel still fills in too), and a tap anywhere else closes it.
   */
  const Tip = (() => {
    let node = null;
    let owner = null;
    const hoverable = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    function hide() { node?.remove(); node = null; owner = null; }
    function show(anchor, parts) {
      hide();
      if (!anchor?.isConnected || !parts?.length) return;
      owner = anchor;
      node = el('div', { class: 'ff-tip', role: 'tooltip' }, ...parts);
      document.body.append(node);
      const a = anchor.getBoundingClientRect();
      const t = node.getBoundingClientRect();
      const W = window.innerWidth; const H = window.innerHeight; const pad = 6;
      // Beside it (right, else left); where neither side has room (a phone), above it, else below it.
      let left = a.right + 8;
      let top = a.top + a.height / 2 - t.height / 2;
      if (left + t.width > W - pad) left = a.left - t.width - 8;
      if (left < pad) {
        left = Math.min(W - t.width - pad, Math.max(pad, a.left + a.width / 2 - t.width / 2));
        top = a.top - t.height - 8;
        if (top < pad) top = a.bottom + 8;
      }
      node.style.left = `${Math.round(left)}px`;
      node.style.top = `${Math.round(Math.min(H - t.height - pad, Math.max(pad, top)))}px`;
    }
    document.addEventListener('pointerdown', event => { if (node && !owner?.contains(event.target)) hide(); }, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    // A redraw replaces what it stood beside: it goes with it.
    setInterval(() => { if (node && !owner?.isConnected) hide(); }, 250);
    return {
      show, hide,
      /** Hover (and keyboard focus) shows `parts()` beside `anchor`; `tap` also shows it on a press. */
      attach(anchor, parts, { tap = true } = {}) {
        anchor.addEventListener('mouseenter', () => { if (hoverable()) show(anchor, parts()); });
        anchor.addEventListener('mouseleave', () => { if (owner === anchor && hoverable()) hide(); });
        anchor.addEventListener('focus', () => { if (hoverable()) show(anchor, parts()); });
        anchor.addEventListener('blur', () => { if (owner === anchor) hide(); });
        if (tap) anchor.addEventListener('click', () => show(anchor, parts()));
        return anchor;
      },
    };
  })();
  const statusTip = (status, left) => [el('b', { class: 'ff-tip-title' }, status.skill),
    el('span', { class: `ff-tip-tag${status.harmful ? ' is-harmful' : ''}` }, status.harmful ? 'Harmful effect' : 'Effect'),
    el('p', { class: 'ff-rich' }, statusLine(status)), el('p', { class: 'ff-tip-hint' }, `From ${status.source}. ${effectTime(status, left)}.`)];
  // Hovering a portrait (with a mouse) lists everything on that character.
  function portraitTip(fighterUnit) {
    const game = battle.game;
    if (!game) return [];
    const list = shownEffects(fighterUnit);
    return [el('b', { class: 'ff-tip-title' }, fighterUnit.fighter.name), el('span', { class: 'ff-tip-tag' }, `${hpOf(fighterUnit)}/${E.maxHealth(fighterUnit)} health`),
      ...(list.length ? list.map(status => {
        const left = Math.max(1, Math.ceil((status.until - game.turn - (['stealth', 'fog'].includes(status.kind) ? 1 : 0)) / 2));
        return el('p', { class: 'ff-rich ff-tip-line' }, el('b', {}, `${status.skill}: `), statusLine(status), el('span', { class: 'ff-tip-hint' }, ` ${effectTime(status, left)}.`));
      }) : [el('p', { class: 'ff-tip-hint' }, 'No effects on them.')])];
  }
  const withPortraitTip = (cardNode, fighterUnit) => {
    const face = cardNode.querySelector('.character-face');
    if (face) Tip.attach(face, () => portraitTip(fighterUnit), { tap: false });
    return cardNode;
  };

  function showStatus(status, left) {
    info(el('h3', {}, status.skill), el('p', {}, statusLine(status)),
      el('p', { class: 'ff-hint' }, `From ${status.source}. ${effectTime(status, left)}.`));
    phoneMove({ icon: status.icon, title: status.skill, tag: status.harmful ? 'Harmful effect' : 'Effect',
      lines: [el('p', {}, statusLine(status)),
        el('p', { class: 'ff-hint' }, `From ${status.source}. ${effectTime(status, left)}.`)] });
  }

  function renderBattle() {
    const game = battle.game;
    if (!game) return;
    const me = viewSide();
    const them = 1 - me;
    const turn = E.active(game);
    const mine = humanTurn() && turn === me;
    const candidates = new Set();
    if (battle.picking && mine) {
      E.targets(game, game.teams[me][battle.picking.slot], battle.picking.skill).candidates.forEach(target => candidates.add(target));
    }
    const playerPanel = (side, right) => {
      const name = battle.names[side];
      return [el('div', { class: 'ff-player-badge' }, name[0]),
        el('div', {}, el('h2', {}, name), el('p', {}, game.winner === null ? (turn === side ? 'TAKING THEIR TURN' : 'WAITING') : (game.winner === side ? 'WINNER' : 'DEFEATED')))];
    };
    $('#player-left').replaceChildren(...playerPanel(me));
    $('#player-right').replaceChildren(...playerPanel(them, true));
    $('#player-left').classList.toggle('is-turn', turn === me && game.winner === null);
    $('#player-right').classList.toggle('is-turn', turn === them && game.winner === null);

    // Aether: what's left after the skills already picked this turn.
    const pool = { ...game.aether[me] };
    let randomReserved = 0;
    if (turn === me) for (const cost of queuedCosts()) { if (cost === 'random') randomReserved += 1; else pool[cost] -= 1; }
    $('#aether-bar').replaceChildren(...E.AETHER.map(type => el('span', {
      class: `ff-aether-count chakra-item${pool[type] < game.aether[me][type] ? ' is-reserved' : ''}`,
      dataset: { energyCounter: FX_TYPE[type], aether: type }, title: AETHER_INFO[type].name,
    }, el('span', { class: 'chakra-box' }, crystal(type)), el('b', {}, String(pool[type])))),
    el('span', { class: 'ff-aether-total' }, `TOTAL ${E.total(pool)}${randomReserved ? ` · ${randomReserved} RANDOM` : ''}`));

    const rows = [me, them].map(side => game.teams[side].map(fighterUnit => {
      const targetable = candidates.has(fighterUnit);
      if (side === them) return pickAnywhere(el('div', { class: 'ff-panel ff-row' }, effects(fighterUnit), card(fighterUnit, targetable)), fighterUnit);
      const queued = battle.queue.find(entry => entry.slot === fighterUnit.slot);
      const queuedSkill = queued && E.skillAt(game, fighterUnit, queued.skill);
      return pickAnywhere(el('div', { class: 'ff-panel ff-row' },
        card(fighterUnit, targetable),
        el('button', { type: 'button', class: `ff-queued${queued ? ' filled' : ''}`, 'aria-label': queued ? `Cancel ${queuedSkill.name}` : 'No skill picked',
          onclick: event => { if (queued) cancelQueued(queued, { x: event.clientX, y: event.clientY }); } },
        queued ? el('img', { src: queuedSkill.icon, alt: '' }) : null),
        el('div', { class: 'ff-skills' }, fighterUnit.fighter.skills.map((_, index) => {
          const skill = E.skillAt(game, fighterUnit, index);
          const pool2 = game.aether[me];
          const check = mine ? E.usable(game, fighterUnit, index) : { ok: false };
          const live = E.effectiveSkill(game, fighterUnit, index);
          const affordableNow = check.ok && !queued && E.affordable(pool2, [...queuedCosts(fighterUnit.slot), ...live.cost]);
          const cooldown = E.cooldownLeft(game, fighterUnit, index);
          return el('button', {
            type: 'button', class: `ff-skill${affordableNow ? '' : ' is-off'}${E.affinityMatch(fighterUnit, skill) ? ' is-boosted' : ''}${live !== skill && (live.hits > 1 || live.cost.length <= skill.cost.length) ? ' is-changed' : ''}`, 'aria-label': skill.name,
            'aria-pressed': String(Boolean(battle.picking && battle.picking.slot === fighterUnit.slot && battle.picking.skill === index)),
            onclick: () => clickSkill(fighterUnit, index), onmouseenter: () => showSkill(fighterUnit, index),
          }, el('img', { src: skill.icon, alt: '' }), cooldown && fighterUnit.alive
            ? el('span', { class: 'ff-cd', 'aria-label': `${cooldown} turn${cooldown === 1 ? '' : 's'} of cooldown left` }, String(cooldown)) : null,
          costUp(skill, live, 'is-desk'), ammoTag(fighterUnit, index, 'is-desk'));
        })),
        effects(fighterUnit)), fighterUnit, '.ff-skills, .ff-queued');
    }));
    $('#side-left').replaceChildren(...rows[0]);
    $('#side-right').replaceChildren(...rows[1]);
    $('#ready').disabled = !mine || battle.busy;
    $('#open-exchange').disabled = !mine || battle.busy;
    $('#pb-exchange-btn').disabled = !mine || battle.busy;
    $('#surrender').disabled = game.winner !== null || (!isOnline(battle.mode) && (battle.busy || !humanTurn()));
    renderPhone({ me, them, turn, mine, candidates, pool, randomReserved });
    renderClassic({ me, them, turn, mine, candidates, pool, randomReserved });
    Scene.mountCardTags();
  }

  function info(...children) {
    $('#info').replaceChildren(...children);
    phoneMove({ lines: children.filter(Boolean).map(node => node.cloneNode(true)) });
  }
  function infoHint(text) {
    $('#info').append(el('p', { class: 'ff-hint' }, text));
    $('#pb-move-body').append(el('p', { class: 'ff-hint' }, text));
    $('#cl-move-body')?.append(el('p', { class: 'ff-hint' }, text));
  }
  // Until a skill or character is picked, the info box shows who you are up against: their avatar,
  // name, their team's health (never their aether), and their three characters (press one to read about it).
  // No win/loss record is shown, for the computer or for players (kito, Dec 30: "Remove the record vs you part").
  // Pressing their box at the top brings this back.
  // Only your own side's aether is ever shown: the computer's, a Quick or Ranked opponent's and,
  // in a local game, the other player's stay hidden.
  function showsAetherOf(side) { return side === viewSide(); }
  function opponentLines(side) {
    const game = battle.game;
    const team = game.teams[side];
    const up = team.filter(standing).length;
    const health = team.reduce((sum, fighterUnit) => sum + hpOf(fighterUnit), 0);
    const lines = [];
    const stats = el('div', { class: 'pb-opp-stats' });
    if (isOnline(battle.mode) && battle.players?.[side]) {
      const player = battle.players[side];
      stats.append(el('p', { class: 'pb-opp-stat' }, el('span', {}, 'Level'), el('b', {}, String(player.level))));
    }
    stats.append(el('p', { class: 'pb-opp-stat' }, el('span', {}, 'Team health'), el('b', {}, `${health}/${team.reduce((sum, fighterUnit) => sum + E.maxHealth(fighterUnit), 0)}`)));
    stats.append(el('p', { class: 'pb-opp-stat' }, el('span', {}, 'Standing'), el('b', {}, `${up} of ${team.length}`)));
    // The enemy's aether stays hidden (kito, Dec 27), so you can't read what they can afford.
    if (showsAetherOf(side)) stats.append(el('p', { class: 'pb-opp-stat' }, el('span', {}, 'Aether'), el('b', { class: 'pb-opp-aether' },
      ...E.AETHER.map(type => el('span', { title: AETHER_INFO[type].name }, crystal(type), String(game.aether[side][type]))))));
    lines.push(stats, el('div', { class: 'pb-opp-team' }, ...team.map(fighterUnit => el('button', {
      type: 'button', class: `pb-opp-char${standing(fighterUnit) ? '' : ' is-dead'}`, 'aria-label': `Read about ${fighterUnit.fighter.name}`,
      onclick: () => phoneCardClick(fighterUnit),
    }, el('img', { src: faceOf(fighterUnit), alt: '' }), nameTile(fighterUnit.fighter.name),
    el('small', {}, standing(fighterUnit) ? `HP ${hpOf(fighterUnit)}/${E.maxHealth(fighterUnit)}` : 'KO')))));
    return lines;
  }
  function battleAvatar(side) {
    if (battle.mode === 'bot' && side === 1) return 'art/avatar-computer.png';
    return battle.players?.[side]?.avatarUrl || (!isOnline(battle.mode) && side === 0 ? online.me?.avatarUrl : null)
      || 'art/avatar-player.png';
  }
  function showOpponent() {
    const game = battle.game;
    if (!game) return;
    const side = 1 - viewSide();
    const avatar = battleAvatar(side);
    const tag = game.winner !== null ? (game.winner === side ? 'Winner' : 'Defeated')
      : battle.mode === 'bot' ? (humanTurn() ? 'Practice opponent' : 'Taking their turn')
      : isOnline(battle.mode) ? (humanTurn() ? `${onlineLabel(battle.mode)} opponent` : 'Taking their turn')
      : 'Local player';
    $('#info').replaceChildren(el('h3', {}, battle.names[side]), el('p', { class: 'ff-hint' }, tag), ...opponentLines(side));
    phoneMove({ icon: avatar, title: battle.names[side], tag, lines: () => opponentLines(side) });
    for (const [bodyAt, iconAt] of MOVE_BOXES) { $(iconAt)?.classList.add('is-avatar'); $(bodyAt)?.classList.add('is-opp'); }
  }
  function defaultInfo() {
    if (!battle.game) return;
    showOpponent();
  }
  function viewedSkill(fighterUnit, index, effective = false) {
    const base = fighterUnit.fighter.skills[index];
    if (!battle.game) return base;
    // Flee's slot changing to Swarm of Bats would reveal whether Flee is cooling down.
    if (fighterUnit.side !== viewSide() && base.swap && !base.swapWhile && !base.swapWhen) return base;
    return effective ? E.effectiveSkill(battle.game, fighterUnit, index) : E.skillAt(battle.game, fighterUnit, index);
  }

  function showSkill(fighterUnit, index) {
    const skill = viewedSkill(fighterUnit, index);
    const live = viewedSkill(fighterUnit, index, true);
    const ownSkill = !battle.game || fighterUnit.side === viewSide();
    const meta = ownSkill ? live : { ...live, cooldown: skill.cooldown };
    const notes = [];
    if (live.cost.join() !== skill.cost.join() || live.hits > 1) notes.push(`Right now it costs ${live.cost.length ? live.cost.map(cost => AETHER_INFO[cost].name).join(' + ') : 'nothing'}${live.hits > 1 ? ` and casts ${live.hits} times` : ''}.`);
    // Red Mage: her other kind of skill improved this one for this turn.
    if (battle.game && Object.keys(skill.modes || {}).some(mode => mode.startsWith('red-mage-') && E.modeStacks(battle.game, fighterUnit, mode))) {
      notes.push('Improved this turn.');
    }
    // Flee: while it cools down, this slot is Swarm of Bats.
    const base = fighterUnit.fighter.skills[index];
    if (battle.game && base?.swap && base.swapWhile && skill === base.swap) {
      notes.push(`${modeName(fighterUnit.fighter, base.swapWhile)} is on, so this slot is ${skill.name} instead of ${base.name}.`);
    } else if (battle.game && ownSkill && base?.swap && skill === base.swap) {
      const left = Math.max(1, Math.ceil(((fighterUnit.readyBy?.[base.id] || 0) - (fighterUnit.side === E.active(battle.game) ? battle.game.turn : battle.game.turn + 1)) / 2));
      notes.push(`${base.name} is cooling down, so this slot is ${skill.name} for ${left} more turn${left === 1 ? '' : 's'}.`);
    }
    // The Ninja: Shuriken's throws left, Fukiya once they're spent, this turn's tool, and Katana's Stealth.
    if (battle.game && base?.uses) {
      const left = Math.max(0, base.uses - (fighterUnit.used?.[base.id] || 0));
      notes.push(skill === base.swap ? `Out of ${base.name}, so this slot is ${skill.name} for the rest of the battle.`
        : `Ammo: ${left} of ${base.uses} ${base.name} left this battle.${left === 1 ? ' This is her last one.' : ''}`);
    }
    if (battle.game && base?.tools) notes.push(`Ninja Tools: slot 3 is ${skill.name} this turn. It changes to another tool next turn.`);
    if (battle.game && skill.requires?.stealth && !E.stealthed(battle.game, fighterUnit) && fighterUnit.alive) notes.push(`Only from Stealth: use Smoke Bomb or Kaginawa first.`);
    // Red Mage's slot 1 (kito, Dec 28): the slot keeps the cooldown of the skill she used there, whichever skill it shows now.
    const slotLeft = battle.game && ownSkill && base?.jack ? E.cooldownLeft(battle.game, fighterUnit, index) : 0;
    if (slotLeft && fighterUnit.alive) notes.push(`Slot 1 is on cooldown for ${slotLeft} more turn${slotLeft === 1 ? '' : 's'}, whichever skill it changes to.`);
    if (battle.game && E.affinityMatch(fighterUnit, skill)) {
      notes.push(`It matches the ${AFFINITY_INFO[fighterUnit.affinity]?.name || fighterUnit.affinity} affinity: ${fighterUnit.fighter.passive.affinityBonus} more damage this turn.`);
    }
    info(el('h3', {}, `${fighterUnit.fighter.name}: ${skill.name}`), el('p', { class: 'ff-rich' }, rich(skill.description)), itemsLine(skill), skillMeta(meta),
      ...notes.map(note => el('p', { class: 'ff-hint ff-now' }, note)));
    phoneMove({ icon: skill.icon, title: skill.name, tag: `${fighterUnit.fighter.name} Skill`,
      lines: [el('p', { class: 'ff-rich' }, rich(skill.description)), itemsLine(skill), phoneMeta(meta),
        ...notes.map(note => el('p', { class: 'ff-hint' }, note))] });
  }
  function showPassive(fighterUnit) {
    const passive = fighterUnit.fighter.passive;
    if (!passive) return;
    const chaos = shownOf(fighterUnit).chaos || 0;
    const now = passive.chaos ? `${chaos} of ${passive.chaos.max} Chaos stacks. ${passive.chaos.stackOnOwnTurn ? 'Gains a stack at the end of his own turn. ' : ''}${chaos * passive.chaos.heal} HP healed at the end of each turn.${passive.chaos.reduction ? ` ${chaos * passive.chaos.reduction} damage reduction.` : ''}`
      : passive.comboMax ? `${fighterUnit.combo} of ${passive.comboMax} combo points stored.`
      : passive.wrathMax ? `${wrathOf(fighterUnit)} of ${passive.wrathMax} sword stacks: +${wrathOf(fighterUnit) * passive.wrath} damage on her hits (not Flame Sword's burn).`
      : passive.luckMax ? `${fighterUnit.luck} of ${passive.luckMax} Luck points stored.`
      : fighterUnit.tool && battle.game ? `Slot 3 this turn: ${E.skillAt(battle.game, fighterUnit, fighterUnit.fighter.skills.findIndex(skill => skill.tools)).name}.`
      : fighterUnit.affinity ? `Current affinity: ${AFFINITY_INFO[fighterUnit.affinity]?.name || fighterUnit.affinity}.` : '';
    info(el('h3', {}, `${fighterUnit.fighter.name}: Passive: ${passive.name}`), el('p', { class: 'ff-rich' }, rich(passive.description)), now ? el('p', { class: 'ff-hint ff-now' }, now) : null);
    phoneMove({ icon: passive.icon, title: passive.name, tag: `${fighterUnit.fighter.name} Passive`,
      lines: [el('p', { class: 'ff-rich' }, rich(passive.description)), now ? el('p', { class: 'ff-hint' }, now) : null] });
  }

  // Recent moves: the last four skills used, newest first, with who used them and what they did.
  // Each row shows the health change as "before - damage (after)", one line per character hit.
  function renderRecent() {
    for (const id of ['pb-recent', 'cl-recent']) renderRecentIn(document.getElementById(id));
  }
  function renderRecentIn(box) {
    if (!box) return;
    const tapped = battle.game && battle.effectsOf && unit(battle.effectsOf);
    box.classList.toggle('is-effects', Boolean(tapped));
    if (tapped) return box.replaceChildren(...effectsList(tapped));
    const change = hit => `${hit.before} ${hit.heal ? '+' : '-'} ${Math.abs(hit.after - hit.before)} (${hit.after})`;
    const rows = (battle.recent || []).slice(-4).reverse().map(move => {
      const hits = move.hits.filter(hit => hit.after !== hit.before);
      const one = hits.length === 1 && move.targets.length <= 1;
      return el('li', { class: `pb-recent-row ${move.mine ? 'is-mine' : 'is-theirs'}` },
        el('img', { class: 'pb-recent-face', src: move.face, alt: '' }), el('img', { class: 'pb-recent-icon', src: move.icon, alt: '' }),
        el('span', { class: 'pb-recent-text' }, el('b', {}, move.skill), ' ', move.targets.length ? `on ${[...new Set(move.targets)].join(', ')}` : '',
          !one && hits.length ? el('small', { class: 'pb-recent-hits' }, hits.map(hit => `${hit.name} ${change(hit)}`).join(' · ')) : null),
        el('span', { class: 'pb-recent-amount' }, one ? change(hits[0]) : move.note || '',
          // Aether a skill stole or removed: its gem, +1 when you gained it and -1 when a team lost it.
          ...(move.aether || []).map(entry => el('span', { class: `pb-recent-aether ${entry.good ? 'is-good' : 'is-bad'}`, title: `${entry.sign === '+' ? 'Gained' : 'Lost'} 1 ${AETHER_WORD[entry.type]} Aether` },
            `${entry.sign}1`, crystal(entry.type)))));
    });
    box.replaceChildren(el('h4', {}, 'Recent moves'), rows.length ? el('ol', {}, ...rows) : el('p', { class: 'ff-hint' }, 'No moves yet.'));
  }
  // Tapping a character on phones swaps the recent moves for everything on that character: the skill they
  // picked this turn, skills aimed at them that wait for Confirm, and every effect with what it does and
  // how long it lasts. Tapping them again, picking a skill or a new turn starting brings the moves back.
  function effectsList(fighterUnit) {
    const game = battle.game;
    const me = viewSide();
    const rows = [];
    // A skill picked this turn has a Cancel button where its turns left would be (kito, Dec 30).
    const cancelButton = entry => el('button', { type: 'button', class: 'pb-effect-cancel', onclick: event => { event.stopPropagation(); cancelQueued(entry, { x: event.clientX, y: event.clientY }); } }, 'Cancel');
    const row = (kind, icon, name, text, left) => el('li', { class: `pb-recent-row pb-effect-row ${kind}` },
      el('img', { class: 'pb-recent-icon', src: icon, alt: '' }),
      el('span', { class: 'pb-effect-text' }, el('b', {}, name), el('small', {}, ...[].concat(text))),
      el('span', { class: 'pb-recent-amount' }, left));
    const queued = fighterUnit.side === me && E.active(game) === me && battle.queue.find(entry => entry.slot === fighterUnit.slot);
    if (queued) {
      const skill = E.skillAt(game, fighterUnit, queued.skill);
      const target = unit(queued.target);
      rows.push(row('is-pending', skill.icon, skill.name, `Using it this turn${target && target !== fighterUnit ? ` on ${target.fighter.name}` : ''}.`, cancelButton(queued)));
    }
    for (const { actor, index, entry } of aimedAt(fighterUnit)) {
      const skill = E.skillAt(game, actor, index);
      rows.push(row('is-pending', skill.icon, skill.name, `From ${actor.fighter.name}, used when you press Confirm.`, cancelButton(entry)));
    }
    for (const status of shownEffects(fighterUnit)) {
      // Stealth stays on through its holder's next turn so they can use it; it counts as 1 turn (kito's "for 1 turn").
      const left = Math.max(1, Math.ceil((status.until - game.turn - (['stealth', 'fog'].includes(status.kind) ? 1 : 0)) / 2));
      // An effect the character put on themselves reads "From self", with self in bold.
      const own = status.casterSide === fighterUnit.side && status.casterSlot === fighterUnit.slot;
      rows.push(row(status.harmful ? 'is-theirs' : 'is-mine', status.icon, status.skill,
        [`${statusLine(status)} From `, own ? el('b', { class: 'pb-effect-self' }, 'self') : status.source, '.'],
        effectTime(status, left)));
    }
    const back = el('button', { type: 'button', class: 'pb-recent-back', onclick: () => { battle.effectsOf = null; renderRecent(); } }, 'Recent moves');
    return [el('h4', {}, el('span', {}, `${fighterUnit.fighter.name}'s effects`), back),
      rows.length ? el('ol', {}, ...rows) : el('p', { class: 'ff-hint' }, `Nothing is affecting ${fighterUnit.fighter.name} right now.`)];
  }
  function recordHit(move, event, heal, ticks) {
    const target = unit(event.target);
    // Damage from an effect that acts again on a later turn (an affliction, a bleed) gets its own row,
    // so it isn't added to whatever move came before it. Pickpocket's items stay on the Pickpocket row.
    const pickpocketItem = (move?.skill === 'Pickpocket' || move?.skill === 'Mug') && Object.values(ITEM_INFO).some(item => item.name === event.skill);
    if (event.skill !== move?.skill && !pickpocketItem) {
      move = ticks.get(event.skill);
      if (!move && event.skill) {
        const caster = battle.game.teams.flat().find(other => (heal ? other.side === event.target.side : other.side !== event.target.side)
          && allSkills(other.fighter).some(entry => entry.name === event.skill));
        const skill = caster && allSkills(caster.fighter).find(entry => entry.name === event.skill);
        if (skill) {
          move = { mine: caster.side === viewSide(), face: caster.fighter.portrait, icon: skill.icon, skill: skill.name, targets: [], hits: [], note: '', tick: true };
          ticks.set(event.skill, move);
          (battle.recent ||= []).push(move);
        }
      }
    }
    if (!move) return;
    if (move.tick && target && !move.targets.includes(target.fighter.name)) move.targets.push(target.fighter.name);
    const hit = move.hits.find(entry => entry.side === event.target.side && entry.slot === event.target.slot);
    const before = heal ? event.hp - event.amount : event.hp + event.amount;
    if (hit) hit.after = event.hp;
    else move.hits.push({ side: event.target.side, slot: event.target.slot, name: target?.fighter.name || '', before, after: event.hp, heal });
    renderRecent();
  }
  // ---- Phone battle (tall screens) -----------------------------------------------------------------
  // Drawn alongside the desktop battle from the same state; CSS shows one or the other.
  // A skill that costs more right now (Lich's other skills during Stop Time, anyone hit by Dagger Stab): "+1" in the
  // corner of its picture, so the higher cost shows without opening the skill.
  function costUp(skill, live, where) {
    const extra = (live?.cost?.length || 0) - (skill?.cost?.length || 0);
    if (!(extra > 0)) return null;
    return el('span', { class: `ff-costup ${where}`, title: `Costs ${extra} extra random Aether right now`,
      'aria-label': `Costs ${extra} extra random Aether right now` }, `+${extra}`);
  }
  function phoneMeta(skill) {
    if (skill.empty || skill.passive) return null;
    return el('p', { class: 'pb-meta' },
      el('b', {}, 'Cost'), costCrystals(skill.cost), el('i', {}, '|'),
      el('b', {}, 'Cooldown'), skill.cooldown ? String(skill.cooldown) : 'None', el('i', {}, '|'),
      el('b', {}, 'Classes'), classList(skill));
  }
  // The Selected Move box (modern layout) and the classic layout's info box show the same thing. `lines` is a list of
  // nodes (copied for the second box) or a function that makes them, for lines with buttons in them.
  const MOVE_BOXES = [['#pb-move-body', '#pb-move-icon'], ['#cl-move-body', '#cl-move-icon']];
  function phoneMove({ icon = null, title = null, tag = '', lines = [] }) {
    MOVE_BOXES.forEach(([bodyAt, iconAt], index) => {
      const body = $(bodyAt);
      const picture = $(iconAt);
      if (!body) return;
      picture.hidden = !icon;
      picture.classList.remove('is-avatar');
      body.classList.remove('is-opp');
      if (icon) picture.src = icon;
      body.classList.toggle('is-wide', !icon);
      const made = (typeof lines === 'function' ? lines() : index ? lines.filter(Boolean).map(node => node.cloneNode(true)) : lines).filter(Boolean);
      // Long text scrolls inside the box instead of running out of it (kito, Dec 29). A skill's Cost / Cooldown /
      // Classes line stays put under the scrolling text, so it's always in the box.
      const head = title ? [el('h3', {}, el('span', {}, title), tag ? el('small', {}, tag) : null)] : [];
      const meta = made.find(node => node.classList?.contains('pb-meta'));
      body.classList.toggle('has-meta', Boolean(meta));
      body.scrollTop = 0;
      body.replaceChildren(...(meta ? [el('div', { class: 'pb-move-text' }, ...head, ...made.filter(node => node !== meta)), meta] : [...head, ...made]));
    });
  }

  // Who each skill picked this turn will hit: the chosen target, or everyone a group skill reaches.
  function aimedAt(target) {
    const game = battle.game;
    const me = viewSide();
    if (!game || E.active(game) !== me) return [];
    const allies = game.teams[me];
    return battle.queue.flatMap(entry => {
      const actor = allies[entry.slot];
      if (!actor || actor === target) return [];
      const { mode, candidates } = E.targets(game, actor, entry.skill);
      const chosen = [entry.target, entry.target2].filter(Boolean);
      const hit = mode === 'one' || mode === 'two' ? candidates.filter(other => chosen.some(at => other.side === at.side && other.slot === at.slot)) : candidates;
      return hit.includes(target) ? [{ actor, index: entry.skill, entry }] : [];
    });
  }

  function phoneCard(fighterUnit, targetable, focused, queuedSkill, onQueued, pending = []) {
    const game = battle.game;
    const statuses = shownEffects(fighterUnit);
    const slots = [];
    if (queuedSkill) {
      slots.push(el('button', { type: 'button', class: 'pb-slot is-queued', 'aria-label': `Cancel ${queuedSkill.name}`,
        onclick: event => { event.stopPropagation(); onQueued({ x: event.clientX, y: event.clientY }); } }, el('img', { src: queuedSkill.icon, alt: '' })));
    }
    // Skills aimed at this character this turn wait here until the turn is confirmed.
    // Pressing one takes that skill back (kito, Dec 30).
    for (const { actor, index, entry } of pending) {
      const aimed = E.skillAt(battle.game, actor, index);
      slots.push(el('button', { type: 'button', class: 'pb-slot is-pending', title: `${aimed.name}: press to cancel`, 'aria-label': `Cancel ${aimed.name} from ${actor.fighter.name}`,
        onclick: event => { event.stopPropagation(); if (!cancelQueued(entry, { x: event.clientX, y: event.clientY })) showSkill(actor, index); } }, el('img', { src: aimed.icon, alt: '' })));
    }
    for (const status of statuses) {
      // Stealth stays on through its holder's next turn so they can use it; it counts as 1 turn (kito's "for 1 turn").
      const left = Math.max(1, Math.ceil((status.until - game.turn - (['stealth', 'fog'].includes(status.kind) ? 1 : 0)) / 2));
      slots.push(Tip.attach(el('button', { type: 'button', class: `pb-slot${status.harmful ? ' harmful' : ''}${status.halted ? ' is-halted' : ''}`, 'aria-label': `${status.skill}: ${status.kind}`,
        onclick: event => { event.stopPropagation(); showStatus(status, left); } }, el('img', { src: status.icon, alt: '' }), el('b', {}, effectCounter(status, left))), () => statusTip(status, left)));
    }
    // Six boxes (two rows of three): with more than six things on a character, the last box shows how
    // many more, and pressing it lists every effect in the Selected Move box.
    if (slots.length > 6) {
      const extra = slots.length - 5;
      slots.splice(5, slots.length, el('button', { type: 'button', class: 'pb-slot pb-more', 'aria-label': `${extra} more effects`,
        onclick: event => { event.stopPropagation(); showAllEffects(fighterUnit); } }, `+${extra}`));
    }
    while (slots.length < 6) slots.push(el('span', { class: 'pb-slot', 'aria-hidden': 'true' }));
    const open = () => phoneCardClick(fighterUnit);
    return withPortraitTip(pickAnywhere(el('div', {
      class: `ff-card character-card pb-card${showRangerMark(fighterUnit) ? ' is-ranger-marked' : ''}${standing(fighterUnit) ? '' : ' is-dead'}${targetable ? ' is-targetable' : ''}${E.stunned(game, fighterUnit) ? ' is-stunned' : ''}${focused ? ' is-focus' : ''}`,
      role: 'button', tabindex: '0',
      dataset: { characterId: fighterUnit.id, sideIndex: String(fighterUnit.side), slot: String(fighterUnit.slot) },
      'aria-label': `${fighterUnit.fighter.name}, ${hpOf(fighterUnit)} health${targetable ? ', can be targeted' : ''}`,
      onclick: open, onkeydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } },
    }, el('img', { class: 'character-face', src: faceOf(fighterUnit), alt: '' }),
    nameLine(fighterUnit.fighter.name, { class: 'ff-card-name' }), passiveBadge(fighterUnit),
    el('span', { class: 'pb-slots' }, slots.slice(0, 6)), hpBox(fighterUnit)), fighterUnit), fighterUnit);
  }

  function showAllEffects(fighterUnit) {
    const game = battle.game;
    const lines = shownEffects(fighterUnit).map(status => {
      // Stealth stays on through its holder's next turn so they can use it; it counts as 1 turn (kito's "for 1 turn").
      const left = Math.max(1, Math.ceil((status.until - game.turn - (['stealth', 'fog'].includes(status.kind) ? 1 : 0)) / 2));
      return el('p', {}, `${status.skill}: ${statusLine(status)} (${effectTime(status, left)})`);
    });
    phoneMove({ title: `${fighterUnit.fighter.name}'s effects`, tag: `${lines.length} active`, lines });
  }

  function phoneCardClick(fighterUnit) {
    const game = battle.game;
    if (!game) return;
    if (battle.picking && humanTurn()) {
      const actor = game.teams[E.active(game)][battle.picking.slot];
      if (E.targets(game, actor, battle.picking.skill).candidates.includes(fighterUnit)) return clickCard(fighterUnit);
    }
    if (fighterUnit.side === viewSide()) { battle.focus.ally = fighterUnit.slot; battle.view = 'ally'; }
    else { battle.focus.enemy = fighterUnit.slot; battle.view = 'enemy'; battle.enemyPick = null; }
    const again = battle.effectsOf && battle.effectsOf.side === fighterUnit.side && battle.effectsOf.slot === fighterUnit.slot;
    battle.effectsOf = again ? null : { side: fighterUnit.side, slot: fighterUnit.slot };
    clickCard(fighterUnit);
    renderBattle();
  }

  function renderPhone({ me, them, turn, mine, candidates, pool, randomReserved }) {
    const game = battle.game;
    if (!$('#pb')) return;
    const who = (side, menu) => {
      const status = game.winner === null ? (turn === side ? 'TURN' : 'WAITING') : (game.winner === side ? 'WINNER' : 'DEFEATED');
      return [el('h2', {}, el('img', { class: 'pb-player-avatar', src: battleAvatar(side), alt: '' }), el('span', {}, battle.names[side])), el('p', {}, status),
        menu ? el('button', { type: 'button', class: 'pb-menu-btn', 'aria-label': 'Battle menu', 'data-arena-chat-badge': '', onclick: () => $('#pb-menu').showModal() }, '☰') : null];
    };
    $('#pb-me').replaceChildren(...who(me, true).filter(Boolean));
    $('#pb-them').replaceChildren(...who(them, false).filter(Boolean));
    $('#pb-them').onclick = () => { battle.effectsOf = null; showOpponent(); renderRecent(); };
    $('#pb-me').classList.toggle('is-turn', turn === me && game.winner === null);
    $('#pb-them').classList.toggle('is-turn', turn === them && game.winner === null);

    // Your aether, each colour with how many you have left after the skills already picked.
    $('#pb-aether').replaceChildren(...E.AETHER.map(type => el('span', {
      class: `ff-aether-count chakra-item${pool[type] < game.aether[me][type] ? ' is-reserved' : ''}`,
      dataset: { energyCounter: FX_TYPE[type], aether: type }, title: AETHER_INFO[type].name,
    }, el('span', { class: 'chakra-box' }, crystal(type)), el('b', {}, String(pool[type])))),
    el('span', { class: 'pb-aether-total' }, `Total ${E.total(pool)}${randomReserved ? ` · ${randomReserved} random` : ''}`));

    const allies = game.teams[me];
    const enemies = game.teams[them];
    battle.focus.ally = Math.min(battle.focus.ally, allies.length - 1);
    battle.focus.enemy = Math.min(battle.focus.enemy, enemies.length - 1);
    const pendingOn = aimedAt;
    $('#pb-allies').replaceChildren(...allies.map(fighterUnit => {
      const queued = battle.queue.find(entry => entry.slot === fighterUnit.slot);
      return phoneCard(fighterUnit, candidates.has(fighterUnit), battle.view === 'ally' && battle.focus.ally === fighterUnit.slot,
        queued && E.skillAt(game, fighterUnit, queued.skill), at => cancelQueued(queued, at),
        pendingOn(fighterUnit));
    }));
    $('#pb-enemies').replaceChildren(...enemies.map(fighterUnit => phoneCard(fighterUnit, candidates.has(fighterUnit),
      battle.view === 'enemy' && battle.focus.enemy === fighterUnit.slot, null, null, pendingOn(fighterUnit))));

    Scene.update(me, them);

    // Skills of the character you're looking at: your own to use, or an enemy's to read.
    const enemyView = battle.view === 'enemy';
    const fighterUnit = enemyView ? enemies[battle.focus.enemy] : allies[battle.focus.ally];
    const buttons = fighterUnit.fighter.skills.map((_, index) => {
      const skill = viewedSkill(fighterUnit, index);
      const live = viewedSkill(fighterUnit, index, true);
      const cooldown = enemyView ? 0 : E.cooldownLeft(game, fighterUnit, index);
      let usable = false;
      const locked = !enemyView && battle.queue.some(entry => entry.slot === fighterUnit.slot);
      if (!enemyView && mine && !locked) {
        const check = E.usable(game, fighterUnit, index);
        usable = check.ok && E.affordable(game.aether[me], [...queuedCosts(fighterUnit.slot), ...live.cost]);
      }
      const queued = !enemyView && battle.queue.some(entry => entry.slot === fighterUnit.slot && entry.skill === index);
      const pressed = enemyView ? battle.enemyPick === index
        : Boolean(battle.picking && battle.picking.slot === fighterUnit.slot && battle.picking.skill === index);
      // A skill on cooldown shows its turns left in the middle of its picture on your side.
      const cooling = cooldown > 0 && fighterUnit.alive;
      return el('button', {
        type: 'button', 'aria-pressed': String(pressed),
        class: `pb-skill${!enemyView && !usable ? ' is-off' : ''}${cooling ? ' is-cooling' : ''}${queued ? ' is-queued' : ''}${E.affinityMatch(fighterUnit, skill) ? ' is-boosted' : ''}`,
        onclick: () => {
          battle.effectsOf = null;
          renderRecent();
          if (enemyView) { battle.enemyPick = index; showSkill(fighterUnit, index); renderBattle(); return; }
          clickSkill(fighterUnit, index);
          if (!battle.picking) renderBattle();
        },
      }, el('img', { src: skill.icon, alt: '' }),
      cooling ? el('span', { class: 'pb-cd', 'aria-label': `${cooldown} turn${cooldown === 1 ? '' : 's'} of cooldown left` }, String(cooldown)) : null,
      costUp(skill, live, 'is-phone'), ammoTag(fighterUnit, index, 'is-phone'),
      el('span', { class: 'pb-skill-name' }, skill.name),
      el('span', { class: 'pb-skill-cost' }, costCrystals(live.cost),
        enemyView ? null : el('span', {}, cooldown && fighterUnit.alive ? `CD ${cooldown}` : live.cooldown ? `CD ${live.cooldown}` : '—'),
        ...(() => {
          const base = fighterUnit.fighter.skills[index];
          if (!base?.uses || skill !== base) return [];
          const left = ammoLeft(fighterUnit, base);
          return [el('span', { class: `pb-ammo-left${left <= 1 ? ' is-low' : ''}` }, `${left} left`)];
        })()));
    });
    const passive = fighterUnit.fighter.passive;
    const passiveNow = !passive ? '' : passive.comboMax ? `${fighterUnit.combo} of ${passive.comboMax} combo points. `
      : passive.wrathMax ? `${wrathOf(fighterUnit)} of ${passive.wrathMax} sword stacks (+${wrathOf(fighterUnit) * passive.wrath} damage). `
      : passive.luckMax ? `${fighterUnit.luck} of ${passive.luckMax} Luck points. `
      : passive.jack && fighterUnit.jack ? `Slot 1 is ${E.skillAt(game, fighterUnit, 0).name} (${AETHER_INFO[fighterUnit.jack].name} Aether). `
      : fighterUnit.affinity ? `Affinity: ${AFFINITY_INFO[fighterUnit.affinity]?.name || fighterUnit.affinity}. ` : '';
    $('#pb-skills').replaceChildren(...buttons, ...[passive && el('button', { type: 'button', class: 'pb-passive', onclick: () => showPassive(fighterUnit) },
      el('span', {}, 'Passive'), el('img', { src: passive.icon, alt: '' }),
      el('span', {}, el('b', {}, passive.name), el('small', {}, passiveNow + passive.description)))].filter(Boolean));
    $('#pb-skills').setAttribute('aria-label', `${fighterUnit.fighter.name}'s skills`);
    $('#pb-view-ally').setAttribute('aria-pressed', String(!enemyView));
    $('#pb-view-enemy').setAttribute('aria-pressed', String(enemyView));
    $('#pb-confirm').disabled = !mine || battle.busy;
    renderRecent();
  }

  // ---- Classic layout -------------------------------------------------------------------------------
  // The classic arena battle screen (kito's screenshot, Dec 26) in Final Fantasy blue boxes: your three characters down
  // the left, each with their face, health, effects and a row of skills (the first box holds the skill picked this
  // turn); the enemy's faces down the right; the ready button, timer and aether at the top; the battlefield between the
  // teams; menu and info boxes along the bottom. It's drawn from the same state as the modern layout, and the choice is
  // kept in this browser (picked on character select or from the battle menu).
  const LAYOUT_KEY = 'ff-arena-layout-v1';
  let layout = (() => { try { return localStorage.getItem(LAYOUT_KEY) === 'classic' ? 'classic' : 'modern'; } catch { return 'modern'; } })();
  function setLayout(next) {
    layout = next === 'classic' ? 'classic' : 'modern';
    try { localStorage.setItem(LAYOUT_KEY, layout); } catch { /* private mode: kept until the page closes */ }
    applyLayout();
  }
  // The battlefield and its frame can be hidden without moving the battle controls.
  const FIELD_KEY = 'ff-arena-hide-field-v1';
  let hideField = (() => { try { return localStorage.getItem(FIELD_KEY) === 'on'; } catch { return false; } })();
  const fieldHidden = () => hideField;
  function setHideField(next) {
    hideField = Boolean(next);
    try { localStorage.setItem(FIELD_KEY, hideField ? 'on' : 'off'); } catch { /* private mode: kept until the page closes */ }
    applyLayout();
  }
  function applyLayout() {
    const classic = layout === 'classic';
    document.body.classList.toggle('ff-layout-classic', classic);
    window.FFAppearance?.setLayout(layout, hideField);
    document.body.classList.toggle('ff-hide-field', hideField);
    // One battlefield (with its sprites) is shown at a time, so it moves into whichever layout is on.
    const scene = $('#pb-scene');
    const slot = $('#cl-scene-slot');
    const allies = $('#pb-allies');
    if (scene && slot && allies) {
      if (classic && scene.parentElement !== slot) slot.append(scene);
      if (!classic && scene.parentElement === slot) allies.after(scene);
    }
    document.querySelectorAll('[data-layout]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.layout === layout)));
    document.querySelectorAll('[data-field]').forEach(button => button.setAttribute('aria-pressed', String((button.dataset.field === 'hide') === hideField)));
    if ($('#pb-layout')) $('#pb-layout').textContent = classic ? 'Modern Layout' : 'Classic Layout';
    for (const [id, words] of [['#pb-field', ['Hide Battlefield', 'Show Battlefield']], ['#cl-field', ['HIDE BATTLEFIELD', 'SHOW BATTLEFIELD']]]) {
      const button = $(id);
      if (button) { button.textContent = words[hideField ? 1 : 0]; button.setAttribute('aria-pressed', String(hideField)); }
    }
    if (battle.game) { renderBattle(); queueFit(); }
  }

  // Effects on a character, as small icons beside their face: skills aimed at them that wait for the turn to be
  // confirmed (dashed gold), then every effect with its turns left. Past eight, the last icon lists the rest.
  function classicIcons(fighterUnit) {
    const game = battle.game;
    const icons = [];
    // Pressing one takes that skill back (kito, Dec 30).
    for (const { actor, index, entry } of aimedAt(fighterUnit)) {
      const aimed = E.skillAt(game, actor, index);
      icons.push(el('button', { type: 'button', class: 'cl-icon is-pending', title: `${aimed.name}: press to cancel`, 'aria-label': `Cancel ${aimed.name} from ${actor.fighter.name}`,
        onclick: event => { event.stopPropagation(); if (!cancelQueued(entry, { x: event.clientX, y: event.clientY })) showSkill(actor, index); } }, el('img', { src: aimed.icon, alt: '' })));
    }
    for (const status of shownEffects(fighterUnit)) {
      // Stealth stays on through its holder's next turn so they can use it; it counts as 1 turn (kito's "for 1 turn").
      const left = Math.max(1, Math.ceil((status.until - game.turn - (['stealth', 'fog'].includes(status.kind) ? 1 : 0)) / 2));
      icons.push(Tip.attach(el('button', { type: 'button', class: `cl-icon${status.harmful ? ' harmful' : ''}${status.halted ? ' is-halted' : ''}`, 'aria-label': `${status.skill}: ${status.kind}`,
        onclick: event => { event.stopPropagation(); showStatus(status, left); } }, el('img', { src: status.icon, alt: '' }), el('b', {}, effectCounter(status, left))), () => statusTip(status, left)));
    }
    if (icons.length > 8) {
      const extra = icons.length - 7;
      icons.splice(7, icons.length, el('button', { type: 'button', class: 'cl-icon cl-more', 'aria-label': `${extra} more effects`,
        onclick: event => { event.stopPropagation(); showAllEffects(fighterUnit); } }, `+${extra}`));
    }
    return icons;
  }
  // Rank hats (kito, Dec 26): a pixel-art frame over the top left of your characters' faces (mirrored to the top right of
  // the enemy's), picked by each player's level from ranks.js: a new rank every 5 levels (kito, Dec 30), the Holy Paladin
  // from 46, and the Crystal Sovereign for the arena's number one ranked player once they're level 46. Local games have no rank.
  const Ranks = globalThis.FFArenaRanks;
  function rankOfSide(side) {
    if (isOnline(battle.mode)) {
      const player = battle.players?.[side];
      return player ? { level: player.level, top: Boolean(player.top) } : null;
    }
    // The player keeps their Ranked level. The practice opponent uses the bot level cap.
    if (battle.mode === 'bot') {
      const level = online.me?.level || 1;
      return { level: side === 1 ? Ranks.botLevel(level) : level, top: false };
    }
    return null;
  }
  function rankHat(side) {
    const rank = rankOfSide(side);
    if (!rank) return null;
    const info = Ranks.forLevel(rank.level, rank.top);
    return el('img', { class: 'cl-hat', src: info.src, alt: '', title: `${info.name} rank` });
  }
  function classicCardClick(fighterUnit) {
    if (aimable(fighterUnit)) return clickCard(fighterUnit);
    battle.peek = { side: fighterUnit.side, slot: fighterUnit.slot };
    phoneCardClick(fighterUnit);
  }
  function classicCard(fighterUnit, targetable) {
    const game = battle.game;
    const open = () => classicCardClick(fighterUnit);
    const peeked = battle.peek && battle.peek.side === fighterUnit.side && battle.peek.slot === fighterUnit.slot;
    return withPortraitTip(el('div', {
      class: `ff-card character-card cl-card${showRangerMark(fighterUnit) ? ' is-ranger-marked' : ''}${standing(fighterUnit) ? '' : ' is-dead'}${targetable ? ' is-targetable' : ''}${E.stunned(game, fighterUnit) ? ' is-stunned' : ''}${peeked ? ' is-focus' : ''}`,
      role: 'button', tabindex: '0',
      dataset: { characterId: fighterUnit.id, sideIndex: String(fighterUnit.side), slot: String(fighterUnit.slot) },
      'aria-label': `${fighterUnit.fighter.name}, ${hpOf(fighterUnit)} health${targetable ? ', can be targeted' : ''}`,
      onclick: open, onkeydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } },
    }, el('img', { class: 'character-face', src: faceOf(fighterUnit), alt: '' }), rankHat(fighterUnit.side), passiveBadge(fighterUnit), hpBox(fighterUnit)), fighterUnit);
  }
  function classicSkill(fighterUnit, index, mine, queued) {
    const game = battle.game;
    const me = viewSide();
    const skill = E.skillAt(game, fighterUnit, index);
    const live = E.effectiveSkill(game, fighterUnit, index);
    const cooldown = E.cooldownLeft(game, fighterUnit, index);
    const cooling = cooldown > 0 && fighterUnit.alive;
    let usable = false;
    if (mine && !queued) {
      const check = E.usable(game, fighterUnit, index);
      usable = check.ok && E.affordable(game.aether[me], [...queuedCosts(fighterUnit.slot), ...live.cost]);
    }
    const pressed = Boolean(battle.picking && battle.picking.slot === fighterUnit.slot && battle.picking.skill === index);
    const isQueued = Boolean(queued && queued.skill === index);
    return el('button', {
      type: 'button', 'aria-pressed': String(pressed), 'aria-label': skill.name, title: skill.name,
      class: `cl-skill${usable ? '' : ' is-off'}${cooling ? ' is-cooling' : ''}${isQueued ? ' is-queued' : ''}${E.affinityMatch(fighterUnit, skill) ? ' is-boosted' : ''}${live !== skill ? ' is-changed' : ''}`,
      onclick: () => {
        battle.effectsOf = null;
        renderRecent();
        clickSkill(fighterUnit, index);
        if (!battle.picking) renderBattle();
      },
    }, el('img', { src: skill.icon, alt: '' }),
    cooling ? el('span', { class: 'cl-cd', 'aria-label': `${cooldown} turn${cooldown === 1 ? '' : 's'} of cooldown left` }, String(cooldown)) : null,
    costUp(skill, live, 'is-classic'), ammoTag(fighterUnit, index, 'is-classic'));
  }

  function renderClassic({ me, them, turn, mine, candidates, pool, randomReserved }) {
    const game = battle.game;
    if (!$('#cl')) return;
    const rankOf = side => {
      if (game.winner !== null) return game.winner === side ? 'WINNER' : 'DEFEATED';
      const player = isOnline(battle.mode) && battle.players?.[side];
      if (player) return `LEVEL ${player.level}`;
      if (battle.mode === 'bot') return side === 1 ? 'COMPUTER' : 'PRACTICE';
      return 'LOCAL GAME';
    };
    const who = (box, side) => {
      box.replaceChildren(el('img', { class: 'cl-avatar', src: battleAvatar(side), alt: '' }),
        el('div', { class: 'cl-who-text' }, el('h2', {}, battle.names[side]), el('p', {}, rankOf(side))));
      box.classList.toggle('is-turn', turn === side && game.winner === null);
    };
    who($('#cl-me'), me);
    who($('#cl-them'), them);
    $('#cl-them').onclick = () => { battle.effectsOf = null; battle.peek = null; showOpponent(); renderBattle(); };

    const ready = $('#cl-ready');
    ready.disabled = !mine || battle.busy;
    ready.textContent = game.winner !== null ? 'BATTLE OVER' : mine && !battle.busy ? 'PRESS WHEN READY' : turn === me ? 'PLEASE WAIT' : 'OPPONENT\'S TURN';
    $('#cl-exchange').disabled = !mine || battle.busy;
    $('#cl-aether').replaceChildren(...E.AETHER.map(type => el('span', {
      class: `ff-aether-count chakra-item${pool[type] < game.aether[me][type] ? ' is-reserved' : ''}`,
      dataset: { energyCounter: FX_TYPE[type], aether: type }, title: AETHER_INFO[type].name,
    }, el('span', { class: 'chakra-box' }, crystal(type)), el('b', {}, `x${pool[type]}`))),
    el('span', { class: `cl-aether-total${randomReserved ? ' is-reserved' : ''}`, title: randomReserved ? `Total, with ${randomReserved} random cost${randomReserved === 1 ? '' : 's'} still to pay` : 'Total' },
      `T x${E.total(pool)}`));

    $('#cl-allies').replaceChildren(...game.teams[me].map(fighterUnit => {
      const queued = battle.queue.find(entry => entry.slot === fighterUnit.slot);
      const queuedSkill = queued && E.skillAt(game, fighterUnit, queued.skill);
      return pickAnywhere(el('div', { class: `cl-row${standing(fighterUnit) ? '' : ' is-dead'}`, dataset: { slot: String(fighterUnit.slot) } },
        classicCard(fighterUnit, candidates.has(fighterUnit)),
        el('div', { class: 'cl-icons' }, classicIcons(fighterUnit)),
        el('div', { class: 'ff-panel cl-skillbar' },
          el('button', {
            type: 'button', class: `cl-queued${queued ? ' is-filled' : ''}`, title: queued ? `${queuedSkill.name}: press to cancel` : 'The skill picked this turn',
            'aria-label': queued ? `Cancel ${queuedSkill.name}` : 'No skill picked',
            onclick: event => { if (queued) cancelQueued(queued, { x: event.clientX, y: event.clientY }); },
          }, queued ? el('img', { src: queuedSkill.icon, alt: '' }) : el('span', { 'aria-hidden': 'true' }, '?')),
          ...fighterUnit.fighter.skills.map((_, index) => classicSkill(fighterUnit, index, mine, queued)))), fighterUnit, '.cl-skill, .cl-queued');
    }));
    $('#cl-enemies').replaceChildren(...game.teams[them].map(fighterUnit => pickAnywhere(el('div', { class: 'cl-foe' },
      el('div', { class: 'cl-icons' }, classicIcons(fighterUnit)), classicCard(fighterUnit, candidates.has(fighterUnit))), fighterUnit)));

    // The skills of the last character pressed (either team), to read: "Click on a skill".
    const peeked = battle.peek && unit(battle.peek);
    const peek = $('#cl-peek');
    if (!peeked) peek.replaceChildren(el('p', { class: 'cl-peek-hint' }, 'Click on a character'));
    else {
      const passive = peeked.fighter.passive;
      peek.replaceChildren(el('p', { class: 'cl-peek-hint' }, 'Click on a skill'), el('div', { class: 'cl-peek-row' },
        ...peeked.fighter.skills.map((_, index) => {
          const skill = viewedSkill(peeked, index);
          const cooldown = peeked.side === me ? E.cooldownLeft(game, peeked, index) : 0;
          const cooling = cooldown > 0 && peeked.alive;
          return el('button', { type: 'button', class: `cl-peek-skill${cooling ? ' is-cooling' : ''}`, title: skill.name, 'aria-label': `${peeked.fighter.name}: ${skill.name}`,
            onclick: () => showSkill(peeked, index) }, el('img', { src: skill.icon, alt: '' }),
          cooling ? el('span', { class: 'cl-cd' }, String(cooldown)) : null, ammoTag(peeked, index, 'is-classic'));
        }),
        passive ? el('button', { type: 'button', class: 'cl-peek-skill is-passive', title: `Passive: ${passive.name}`, 'aria-label': `${peeked.fighter.name}: passive ${passive.name}`,
          onclick: () => showPassive(peeked) }, el('img', { src: passive.icon, alt: '' }), el('b', {}, 'P')) : null));
    }
    $('#cl-surrender').disabled = $('#surrender').disabled;
  }

  // ---- Battlefield sprites -------------------------------------------------------------------------
  // Each fighter stands on the battlefield, allies on the left facing right and enemies facing them.
  // Characters with animation frames (roster sprite) play them; the rest show their picture.
  const Scene = (() => {
    const actors = new Map();
    let game = null;
    let ticker = null;
    const key = ref => `${ref.side}-${ref.slot}`;
    const dualOn = (fighterUnit, spec) => spec.dual && battle.game && E.statusesOf(battle.game, fighterUnit, 'mode').some(status => status.mode === spec.dual);
    const auraOn = ({ spec, unit }) => spec.auraSkill && battle.game &&
      E.statusesOf(battle.game, unit, 'ignore').some(status => status.skillId === spec.auraSkill && status.what === 'stun');
    const variant = (actor, name) => ((dualOn(actor.unit, actor.spec) || auraOn(actor)) && actor.spec.frames[`${name}2`] ? `${name}2` : name);
    function idleName(actor) {
      const { unit: fighterUnit, spec } = actor;
      if (!standing(fighterUnit) && spec.frames.ko) return 'ko';
      if (battle.game && E.stunned(battle.game, fighterUnit) && spec.frames.stun) return 'stun';
      if (spec.stealthIdle && spec.frames[spec.stealthIdle] && inStealth(fighterUnit)) return spec.stealthIdle;
      return variant(actor, 'idle');
    }
    // Battle sprite sheets carry a version so a browser fetches recut pictures instead of its cached copy.
    function spriteSrc(spec, name) {
      return `${spec.sheets?.[name] || `${spec.base}${name}.png`}?v=${spec.assetVersion || SPRITE_VERSION}`;
    }
    function show(actor, name, frame) {
      const count = actor.spec.frames[name];
      if (!count) return;
      if (actor.sheet !== name) {
        actor.img.src = spriteSrc(actor.spec, name); actor.sheet = name; actor.img.style.width = `${count * 100}%`;
        // Turn the drawing to face the other team. A sheet drawn the other way round names it in spec.facing.
        const drawn = actor.spec.facing?.[name] || actor.spec.faces;
        const flipped = actor.facesLeft ? drawn === 'right' : drawn === 'left';
        actor.node.style.transform = flipped ? 'scaleX(-1)' : '';
        // The names over their head turn back, so they always read left to right.
        actor.tags.style.scale = flipped ? '-1 1' : '';
        if (actor.gauge) actor.gauge.style.scale = flipped ? '-1 1' : '';
      }
      actor.img.style.left = `${-frame * 100}%`;
    }
    function tick() {
      const now = performance.now();
      for (const actor of actors.values()) {
        if (actor.spec?.stealthIdle) actor.node.classList.toggle('is-stealthed', standing(actor.unit) && inStealth(actor.unit));
        if (actor.angel) angelTick(actor.angel, now);
        if (!actor.spec || now < actor.next) continue;
        if (actor.once) {
          const { name, frame, hold, done } = actor.once;
          if (frame < actor.spec.frames[name]) { show(actor, name, frame); actor.once.frame += 1; actor.next = now + 95; continue; }
          if (hold) { actor.next = Infinity; done(); continue; }
          if (actor.once.linger > 0 && !actor.after) {
            actor.next = now + actor.once.linger; actor.once.linger = 0; actor.once.done = () => {}; done(); continue;
          }
          // An animation waiting its turn (a fall after the hurt one) starts straight away, with no idle frame between.
          const after = actor.after;
          actor.once = after || null; actor.after = null; done();
          if (after) { actor.next = 0; continue; }
        }
        const name = idleName(actor);
        if (actor.loop !== name) { actor.loop = name; actor.frame = 0; }
        const count = actor.spec.frames[name];
        if (name === 'ko') { show(actor, name, count - 1); actor.next = now + 400; continue; }
        show(actor, name, actor.frame % count);
        actor.frame += 1;
        actor.next = now + 170;
      }
    }
    function build(fighterUnit, row, facesLeft) {
      const spec = fighterUnit.fighter.sprite || null;
      const node = el('div', { class: `pb-actor ${facesLeft ? 'is-enemy' : 'is-ally'}`, dataset: { row: String(row) } });
      // Status effect names over their head (effect-labels.js). --head is how high the head is, as a share of --sprite-h.
      const tags = el('div', { class: 'ff-tags', role: 'status', style: `--head:${spec ? 0.84 : fighterUnit.fighter.render ? 0.78 : 0.52}` });
      // The same names on the character's card, for when the battlefield is hidden (one holder kept for the whole battle
      // and moved onto each new drawing of the card, so a name that's showing stays put).
      const cardTags = el('div', { class: 'ff-tags ff-card-tags', 'aria-hidden': 'true' });
      const actor = { unit: fighterUnit, spec, node, tags, cardTags, announced: new Set(), facesLeft, img: null, sheet: null, once: null, after: null, loop: null, frame: 0, next: 0 };
      if (spec) {
        // Every sheet starts loading now, so an animation's first use plays its frames instead of waiting on the picture
        // (the Ninja's smoke cloud was skipped the first time she used Smoke Bomb).
        actor.preload = Object.keys(spec.frames).map(name => { const sheet = new Image(); sheet.src = spriteSrc(spec, name); return sheet; });
        // The box is --sprite-h tall (a share of the battlefield's height); the feet sit on the actor's point.
        // `size` (the Master): a box taller than the battlefield's sprite height, so a big effect fits while he keeps his size.
        const H = spec.size ? `calc(var(--sprite-h) * ${spec.size})` : 'var(--sprite-h)';
        const box = el('div', { class: 'pb-sheet', style: `height:${H};width:calc(${H} * ${spec.w / spec.h});left:calc(${H} * ${-spec.ax / spec.h});top:calc(${H} * ${-spec.feet / spec.h})` });
        actor.img = el('img', { alt: '' });
        box.append(actor.img);
        // The Ninja in Stealth (kito, Dec 29: "looked kinda faded out and surrounded by smoke while stealthed"): pixel
        // smoke puffs from her Smoke Bomb sheet drift around her, some behind her and some in front, and she fades.
        const smoke = place => el('div', { class: `pb-stealth-smoke is-${place}`, 'aria-hidden': 'true', style: `--puff-small:url('${spec.base}stealth-puff-small.png?v=${SPRITE_VERSION}');--puff-big:url('${spec.base}stealth-puff-big.png?v=${SPRITE_VERSION}')` },
          ...[1, 2, 3].map(n => el('i', { class: `pb-puff pb-puff-${n}` })));
        if (spec.stealthIdle) node.append(smoke('back'));
        node.append(box);
        if (spec.stealthIdle) node.append(smoke('front'));
        show(actor, idleName(actor), 0);
      } else {
        const picture = fighterUnit.fighter.render || fighterUnit.fighter.portrait;
        node.append(el('img', { class: `pb-still${fighterUnit.fighter.render ? '' : ' is-face'}`, src: picture, alt: '' }));
      }
      node.append(tags);
      if (fighterUnit.fighter.passive?.chaos) {
        actor.chaos = el('span', { class: 'pb-chaos' });
        node.append(actor.chaos);
      }
      const gauge = limitGauge(fighterUnit, true);
      if (gauge) { node.append(gauge); actor.gauge = gauge; gauge.style.scale = actor.node.style.transform ? '-1 1' : ''; }
      actors.set(key(fighterUnit), actor);
      return node;
    }
    // Where an actor stands inside the battlefield, in pixels, and how tall its sprite is drawn.
    const spot = actor => ({ x: actor.node.offsetLeft, y: actor.node.offsetTop,
      size: actor.node.querySelector('.pb-sheet, .pb-still')?.getBoundingClientRect().height || 60 });
    /** Slides an actor to stand just in front of another (or back home with null). */
    function dash(actor, other) {
      const node = actor.node;
      if (!other) {
        node.style.transition = 'translate 220ms ease-in';
        node.style.translate = '0px 0px';
        return wait(230).then(() => { node.style.zIndex = ''; node.style.transition = ''; });
      }
      const from = spot(actor);
      const to = spot(other);
      const gap = Math.max(18, from.size * 0.42) * (to.x >= from.x ? 1 : -1);
      node.style.zIndex = '5';
      node.style.transition = 'translate 240ms ease-out';
      node.style.translate = `${Math.round(to.x - from.x - gap)}px ${Math.round(to.y - from.y)}px`;
      return wait(250);
    }
    const BOLT_COLOURS = { fire: '#ff7a3d', frost: '#8fdcff', lightning: '#ffe14a', silence: '#c58cff' };
    /**
     * Plays one of the caster's effect sheets (White Mage's fx-*) over another actor, feet on their feet, then
     * takes it away. The sheet uses the caster's frame size, so it lines up whoever it lands on.
     */
    function overlay(spec, name, actor) {
      const count = spec?.frames[name];
      if (!count || !actor) return Promise.resolve();
      const H = 'var(--sprite-h)';
      // `scale` (the Warmech's mushroom cloud): an effect drawn bigger than the caster's own scale.
      const { w, h, ax = w / 2, feet = h, scale: k = 1 } = spec.overlays?.[name] || spec;
      const img = el('img', { alt: '', src: spriteSrc(spec, name), style: `width:${count * 100}%` });
      const box = el('div', { class: 'pb-sheet pb-overlay', style: `height:calc(${H} * ${k * h / spec.h});width:calc(${H} * ${k * w / spec.h});left:calc(${H} * ${-k * ax / spec.h});top:calc(${H} * ${-k * feet / spec.h})` }, img);
      actor.node.append(box);
      return new Promise(resolve => {
        let frame = 0;
        const step = () => {
          if (frame >= count) { box.remove(); resolve(); return; }
          img.style.left = `${-frame * 100}%`;
          frame += 1;
          setTimeout(step, 95);
        };
        step();
      });
    }
    function beam(actor, target, skill) {
      if (!actor?.spec || !target || actor === target || !skill.beam) return Promise.resolve();
      const scene = actor.node.closest('.pb-scene');
      if (!scene) return Promise.resolve();
      const from = spot(actor);
      const to = spot(target);
      // Warmech (Dec 30): `beamFrom` puts the start at his head (shares of his drawn box, forward and up from his feet),
      // facing whichever way he faces; his beams are drawn thinner than his tall box.
      const start = actor.spec.beamFrom;
      const fromX = start ? from.x + (actor.facesLeft ? -1 : 1) * start.x * from.size : from.x;
      const startY = start ? from.y - start.y * from.size : from.y - from.size * 0.55;
      const thick = start ? from.size * 0.8 : from.size;
      const dx = to.x - fromX;
      const dy = to.y - to.size * 0.55 / (target.spec?.size || 1) - startY;
      // The strip turns on its left middle, so that point sits on the caster's chest: the beam starts at them (kito,
      // Dec 29: "It's not coming directly from Lich") and its far end lands on the target, on every hit.
      const strip = el('div', { class: 'pb-lich-beam', style: `left:${fromX}px;top:${startY - thick / 2}px;width:${Math.hypot(dx, dy)}px;height:${thick}px;rotate:${Math.atan2(dy, dx)}rad` });
      const sheet = el('img', { alt: '', src: spriteSrc(actor.spec, skill.beam) });
      strip.append(sheet);
      scene.append(strip);
      return new Promise(resolve => {
        let frame = 0;
        const step = () => {
          if (frame === 8 || !strip.isConnected) { strip.remove(); resolve(); return; }
          sheet.style.left = `${-frame * 100}%`;
          frame += 1;
          setTimeout(step, 65);
        };
        step();
      });
    }
    /**
     * One of the caster's effect sheets flying from them to the target (the Ninja's shuriken, eggshell and dart), its
     * frames turning as it goes. Drawn at the caster's scale, pointing the way it flies.
     */
    function missile(actor, other, name, start = actor) {
      const spec = actor?.spec;
      const count = spec?.frames[name];
      const scene = actor?.node.closest('.pb-scene');
      if (!count || !scene || !other || !start) return Promise.resolve();
      const from = spot(start);
      const to = spot(other);
      const { w, h, launch } = spec.overlays?.[name] || spec;
      const px = from.size / spec.h;
      const width = w * px; const height = h * px;
      const img = el('img', { alt: '', src: spriteSrc(spec, name), style: `width:${count * 100}%` });
      const flipped = to.x < from.x;
      const node = el('div', { class: 'pb-sheet pb-missile', style: `width:${width}px;height:${height}px;left:${-width / 2}px;top:${-height / 2}px` }, img);
      scene.append(node);
      // Chest height. A sprite drawn in a taller box (`size`: the Knight, the Master) has its chest lower in that box.
      const lift = (size, who) => size * 0.55 / (who?.spec?.size || 1);
      const turn = flipped ? ' scaleX(-1)' : '';
      const forwardOffset = start === actor ? (flipped ? -1 : 1) * from.size * (launch?.x ?? 0.3) / (start.spec?.size || 1) : 0;
      const launchHeight = launch ? from.size * launch.y / (start.spec?.size || 1) : lift(from.size, start);
      const path = [
        { transform: `translate(${from.x + forwardOffset}px, ${from.y - launchHeight}px)${turn}` },
        { transform: `translate(${to.x}px, ${to.y - lift(to.size, other)}px)${turn}` },
      ];
      const duration = 380;
      const run = node.animate ? node.animate(path, { duration, easing: 'linear' }) : null;
      let frame = 0;
      const spin = setInterval(() => { frame = (frame + 1) % count; img.style.left = `${-frame * 100}%`; }, 70);
      return new Promise(resolve => {
        const done = () => { clearInterval(spin); node.remove(); resolve(); };
        if (run && run.finished) run.finished.then(done, done); else setTimeout(done, duration);
      });
    }
    /** A glowing spell that flies from the caster's hands to the target. */
    function bolt(actor, other, skill) {
      const scene = actor.node.closest('.pb-scene');
      if (!scene) return Promise.resolve();
      const from = spot(actor);
      const to = spot(other);
      const colour = BOLT_COLOURS[skill.affinity || skill.bolt] || '#d9b8ff';
      const node = el('span', { class: 'pb-bolt', style: `--bolt:${colour}` });
      scene.append(node);
      const lift = size => size * 0.55;
      const frames = [
        { transform: `translate(${from.x}px, ${from.y - lift(from.size)}px) scale(.6)`, opacity: 0.2 },
        { transform: `translate(${from.x}px, ${from.y - lift(from.size)}px) scale(1)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${to.x}px, ${to.y - lift(to.size)}px) scale(1.2)`, opacity: 1, offset: 0.88 },
        { transform: `translate(${to.x}px, ${to.y - lift(to.size)}px) scale(2)`, opacity: 0 },
      ];
      const run = node.animate ? node.animate(frames, { duration: 420, easing: 'ease-in' }) : null;
      return new Promise(resolve => {
        const done = () => { node.remove(); resolve(); };
        if (run && run.finished) run.finished.then(done, done); else setTimeout(done, 420);
      });
    }
    /**
     * Guardian Spirit's angel (kito, Dec 30: "make it linger above the character it's affecting as if it was another
     * character"). While Guardian Spirit is on someone and the person looking can see it (the skill is Invisible to the
     * other team), the angel from its caster's sprite (`spec.angel`) hovers over them, drawn in its own box like a
     * character and looping its idle frames. It plays its heal frames as it heals them, and its revive frames when it
     * saves them from dying (everyone sees that), then fades away. Its strips share one box: its feet on the ally's feet.
     */
    function angelStatus(actor) {
      if (!battle.game || !standing(actor.unit)) return null;
      return E.effectsOn(battle.game, actor.unit, viewSide()).find(status => status.kind === 'guardian') || null;
    }
    function angelSpec(ref) {
      const spec = battle.game?.teams[ref?.side]?.[ref?.slot]?.fighter.sprite;
      return spec?.angel && spec.frames[spec.angel.idle] ? spec : null;
    }
    function makeAngel(actor, spec) {
      const name = spec.angel.idle;
      const { w, h, ax = w / 2, feet = h } = spec.overlays?.[name] || spec;
      // `scale`, `lift` and `back` (shares of the sprite height): the angel is drawn a little smaller than its sheet and
      // floats up and behind the ally's shoulder, so it overlaps the character standing in the row above them less.
      const { scale: k = 1, lift = 0, back = 0 } = spec.angel;
      const H = 'var(--sprite-h)';
      const img = el('img', { alt: '', src: spriteSrc(spec, name), style: `width:${spec.frames[name] * 100}%` });
      const box = el('div', { class: 'pb-sheet pb-overlay pb-angel', 'aria-hidden': 'true',
        style: `height:calc(${H} * ${k * h / spec.h});width:calc(${H} * ${k * w / spec.h});left:calc(${H} * ${-k * ax / spec.h - back});top:calc(${H} * ${-k * feet / spec.h - lift})` }, img);
      actor.node.append(box);
      actor.angel = { spec, box, img, sheet: name, frame: 0, next: 0, once: null, going: false };
      return actor.angel;
    }
    function angelShow(angel, name, frame) {
      if (angel.sheet !== name) {
        angel.img.src = spriteSrc(angel.spec, name);
        angel.img.style.width = `${angel.spec.frames[name] * 100}%`;
        angel.sheet = name;
      }
      angel.img.style.left = `${-frame * 100}%`;
    }
    function angelTick(angel, now) {
      if (now < angel.next) return;
      if (angel.once) {
        const { name, done } = angel.once;
        if (angel.once.frame < angel.spec.frames[name]) { angelShow(angel, name, angel.once.frame); angel.once.frame += 1; angel.next = now + 95; return; }
        angel.once = angel.after || null;
        angel.after = null;
        if (angel.once) { angel.next = 0; done(); return; }
        done();
      }
      const idle = angel.spec.angel.idle;
      angelShow(angel, idle, angel.frame % angel.spec.frames[idle]);
      angel.frame += 1;
      angel.next = now + 150;
    }
    // afterCurrent: waits for the animation it is playing (its arrival) to finish instead of cutting it short.
    function angelPlay(angel, which, { afterCurrent = false } = {}) {
      const name = angel?.spec.angel[which];
      if (!angel || !angel.spec.frames[name]) return Promise.resolve();
      return new Promise(resolve => {
        const next = { name, frame: 0, done: resolve };
        if (afterCurrent && angel.once) { angel.after?.done(); angel.after = next; return; }
        angel.after?.done();
        angel.after = null;
        angel.once?.done();
        angel.once = next;
        angel.next = 0;
      });
    }
    async function angelLeave(actor) {
      const angel = actor.angel;
      if (!angel || angel.going) return;
      angel.going = true;
      await within(angelPlay(angel, 'fade'), 1200);
      angel.box.remove();
      if (actor.angel === angel) actor.angel = null;
    }
    // kito, Dec 30: "Is the angel sticking around through turns ending until its duration is up". It stays from the turn
    // Guardian Spirit lands until the effect ends: each Guardian Spirit shown on someone is remembered here (the battlefield
    // can be drawn afresh between turns), so later turns keep it up while they play; one that lands this turn shows once
    // it has landed in the replay. It leaves when the effect is over (its 3 turns, or once it has saved them).
    const angelsShown = new Map();
    const angelKey = status => `${status.casterSide}-${status.casterSlot}-${status.skillId}-${status.at}`;
    function syncAngel(actor) {
      if (fieldHidden()) return;
      const status = angelStatus(actor);
      const playing = Boolean(battle.shown);
      const seen = status && angelsShown.get(key(actor.unit)) === angelKey(status);
      const want = status ? !playing || seen || actor.announced.has('guardian') || Boolean(actor.angel) : playing && Boolean(actor.angel);
      if (want && !actor.angel && status) {
        const spec = angelSpec({ side: status.casterSide, slot: status.casterSlot });
        if (spec) {
          const angel = makeAngel(actor, spec);
          // Landing in the replay, it appears out of a spark of light (its summon frames) before it lingers.
          if (playing && !seen) angelPlay(angel, 'summon');
        }
      }
      if (want && status) angelsShown.set(key(actor.unit), angelKey(status));
      if (!want && actor.angel) { angelsShown.delete(key(actor.unit)); angelLeave(actor); }
    }
    /**
     * The names over one fighter's head. While a turn plays (battle.shown) the engine already knows how it ends, so a
     * name only appears once its effect has landed in the replay (announce); between turns it is the real state.
     */
    // While a turn plays, the Resonance name (and its flames) follow the replay, not the turn's end.
    function resonanceLabel(fighterUnit, count) {
      const status = fighterUnit.statuses.find(entry => entry.kind === 'resonance');
      return { key: `Resonance ${count}`, text: 'Resonance', kind: 'resonance', halted: false, flames: count,
        source: status?.source || 'Red Wizard (FFI)', skill: status?.skill || 'Arcane Resonance' };
    }
    function withShownResonance(labels, fighterUnit) {
      const count = shownOf(fighterUnit).resonance;
      if (count === undefined || !standing(fighterUnit)) return labels;
      const rest = labels.filter(label => label.kind !== 'resonance');
      return count > 0 ? [...rest, resonanceLabel(fighterUnit, Math.min(count, 3))] : rest;
    }
    function drawTags(actor) {
      const marked = showRangerMark(actor.unit);
      actor.node.classList.toggle('is-ranger-marked', marked);
      for (const card of cardsOf(actor.unit)) card.classList.toggle('is-ranger-marked', marked);
      const Labels = window.FFArenaEffectLabels;
      if (!Labels || !battle.game) return;
      const playing = Boolean(battle.shown);
      if (!playing) actor.announced.clear();
      let labels = Labels.labelsFor(E, battle.game, actor.unit, viewSide(), standing(actor.unit));
      if (playing) labels = withShownResonance(labels, actor.unit);
      if (shownOf(actor.unit).duel) labels = [{ key: 'soul-of-chaos', text: 'Isolated', kind: 'stun', skill: 'Soul of Chaos', source: 'Garland' }];
      for (const holder of [actor.tags, actor.cardTags]) Labels.render(holder, labels, { only: playing && !shownOf(actor.unit).duel ? actor.announced : null });
      syncAngel(actor);
      if (actor.gauge) drawLimit(actor.gauge, actor.unit);
      if (actor.chaos) {
        actor.chaos.hidden = !standing(actor.unit);
        actor.chaos.textContent = `Chaos ${shownOf(actor.unit).chaos || 0}/${actor.unit.fighter.passive.chaos.max}`;
      }
    }
    return {
      reset() { window.FFArenaTetra?.stop(); window.FFArenaKeyhole?.stop(); actors.clear(); angelsShown.clear(); game = null; },
      drawLimit(ref) {
        const actor = actors.get(key(ref));
        if (actor?.gauge) drawLimit(actor.gauge, actor.unit);
      },
      tetra(unit, start, title, name, opponents) {
        return window.FFArenaTetra?.play({ actor: actors.get(key(unit))?.node,
          field: fieldHidden() ? null : $('#pb-scene'), start, title, name,
          opponents: opponents.map(({ unit, damage, stunned }) => {
            const { fighter } = unit;
            const spec = fighter.sprite;
            const idle = spec && shownOf(unit).stealth && spec.stealthIdle ? spec.stealthIdle
              : spec?.dual && spec.frames.idle2 && dualOn(unit, spec) ? 'idle2' : 'idle';
            return { spec, src: spec?.frames[idle] ? spriteSrc(spec, idle) : null, portrait: fighter.portrait,
              facesRight: (spec?.facing?.[idle] || spec?.faces) === 'right', damage, stunned };
          }) });
      },
      keyhole(target, start, duration) {
        const spec = target.fighter.sprite;
        return window.FFArenaKeyhole?.play({
          field: fieldHidden() ? null : $('#pb-scene'), start, duration,
          target: { id: target.id, spec, src: spec?.frames.idle ? spriteSrc(spec, 'idle') : null, portrait: faceOf(target),
            facesRight: (spec?.facing?.idle || spec?.faces) === 'right' },
        });
      },
      /** Plays one of `source`'s effect sheets over `target` (Kraken's ink splash on whoever he blinds). */
      overlayOn(source, name, target) {
        if (!fieldHidden()) return overlay(actors.get(key(source))?.spec, name, actors.get(key(target)));
      },
      /** One of `source`'s effect sheets flying from them to `target` (the Warmech's missiles and nuclear shell). */
      missileTo(source, name, target) {
        if (fieldHidden()) return Promise.resolve();
        return missile(actors.get(key(source)), actors.get(key(target)), name);
      },
      /** `source`'s beam strip from them to `target` (War Lasers hitting back at an attacker). */
      beamTo(source, target, skill) {
        if (fieldHidden()) return Promise.resolve();
        return beam(actors.get(key(source)), actors.get(key(target)), skill);
      },
      /** The battlefield shakes (Nuclear Strike's blast). */
      shake() {
        const scene = $('#pb-scene');
        if (!scene || fieldHidden() || !scene.animate) return;
        scene.animate([{ translate: '0 0' }, { translate: '-6px 3px' }, { translate: '5px -4px' }, { translate: '-4px -2px' },
          { translate: '3px 4px' }, { translate: '-2px 1px' }, { translate: '0 0' }], { duration: 520, easing: 'linear' });
      },
      /** Guardian Spirit's angel heals them: it plays its heal frames (only where it is showing). */
      angelHeal(ref) {
        const angel = actors.get(key(ref))?.angel;
        if (angel && !angel.going && !fieldHidden()) return angelPlay(angel, 'heal', { afterCurrent: true });
        return Promise.resolve();
      },
      /**
       * Guardian Spirit saves them from dying (they have just fallen): the angel (shown to everyone now) plays its revive
       * frames, they stand back up (`revived` runs then), and the angel fades.
       */
      async angelSave(ref, keeper, revived = () => {}) {
        const actor = actors.get(key(ref));
        if (!actor || fieldHidden()) { revived(); return; }
        let angel = actor.angel;
        if (!angel) { const spec = angelSpec(keeper); if (!spec) { revived(); return; } angel = makeAngel(actor, spec); }
        angel.going = true;
        await within(angelPlay(angel, 'revive'), 1500);
        actor.after?.done();
        actor.once?.done();
        actor.once = null;
        actor.after = null;
        actor.loop = null;
        actor.next = 0;
        revived();
        await within(angelPlay(angel, 'fade'), 1000);
        angel.box.remove();
        if (actor.angel === angel) actor.angel = null;
      },
      rottingEarth(source, target) {
        if (!fieldHidden()) return overlay(actors.get(key(source))?.spec, 'rotting-earth', actors.get(key(target)));
      },
      /** Puts each fighter's names onto their card in the layout that's showing (cards are drawn afresh each time). */
      mountCardTags() {
        const box = layout === 'classic' ? '#cl' : '#pb';
        for (const actor of actors.values()) {
          const host = document.querySelector(`${box} .ff-card[data-side-index="${actor.unit.side}"][data-slot="${actor.unit.slot}"]`);
          if (host && actor.cardTags.parentElement !== host) host.append(actor.cardTags);
        }
      },
      /**
       * An effect of this kind just ended on them in the replay (the Ninja stepping out of Stealth into Katana): its name
       * goes, even though the turn's end state may have it on again (Katana's kill puts her back in Stealth after).
       */
      withdraw(ref, kind) {
        const actor = actors.get(key(ref));
        if (!actor) return;
        actor.announced.delete(kind);
        for (const holder of [actor.tags, actor.cardTags]) {
          holder?.querySelectorAll(`.ff-tag[data-kind="${kind}"]`).forEach(node => node.remove());
          if (holder?.ffTagCycle) holder.ffTagCycle.labels = holder.ffTagCycle.labels.filter(label => label.kind !== kind);
        }
        drawTags(actor);
      },
      /** An effect of this kind just landed on them in the replay: its name can show now. */
      announce(ref, kind) {
        const actor = actors.get(key(ref));
        if (!actor) return;
        if (kind) actor.announced.add(kind);
        drawTags(actor);
      },
      /**
       * Arcane Resonance reaches 3 (kito, Dec 30: "then explodes the entire text bar and flames at 3"): the Resonance name
       * shows alone with its 3 flames over their head (and on their card) and bursts apart, then the names come back.
       */
      async resonanceBurst(ref) {
        const actor = actors.get(key(ref));
        if (!actor) return;
        const Labels = window.FFArenaEffectLabels;
        actor.announced.add('resonance');
        const bursting = [];
        for (const holder of [actor.tags, actor.cardTags]) {
          Labels?.render(holder, [resonanceLabel(actor.unit, 3)]);
          holder.querySelectorAll('.ff-tag[data-kind="resonance"]').forEach(node => {
            node.classList.remove('is-new'); void node.offsetWidth; node.classList.add('is-bursting'); bursting.push(node);
          });
        }
        await wait(bursting.length ? 700 : 0);
        drawTags(actor);
      },
      async execute(ref) {
        const actor = actors.get(key(ref));
        const sprite = actor?.node.querySelector('.pb-sheet, .pb-still');
        if (!sprite || fieldHidden()) return;
        const label = el('span', { class: 'ff-reaper-label', 'aria-hidden': 'true' }, 'EXECUTED');
        label.style.scale = actor.node.style.transform === 'scaleX(-1)' ? '-1 1' : '';
        actor.node.append(label);
        const animations = [label.animate([
          { opacity: 0, translate: '-50% 4px' },
          { opacity: 1, translate: '-50% -3px', offset: .14 },
          { opacity: 1, translate: '-50% -7px', offset: .66 },
          { opacity: 0, translate: '-50% -13px' },
        ], { duration: 900, fill: 'both' }).finished];
        const layers = [-1, 1].map(direction => {
          const half = sprite.cloneNode(true);
          half.classList.add('ff-reaper-half');
          half.style.clipPath = direction < 0 ? 'polygon(0 0,100% 0,100% 42%,0 61%)' : 'polygon(0 61%,100% 42%,100% 100%,0 100%)';
          actor.node.append(half);
          animations.push(half.animate([
            { transform: 'none', opacity: 1 },
            { transform: `translate(${direction * 14}px,${direction * 9}px) rotate(${direction * 12}deg)`, opacity: .85, offset: .42 },
            { transform: `translate(${direction * 28}px,${direction * 15}px) rotate(${direction * 21}deg)`, opacity: 0 },
          ], { duration: 700, easing: 'ease-out', fill: 'forwards' }).finished);
          return half;
        });
        const burst = el('div', { class: 'ff-reaper-pixels', 'aria-hidden': 'true' });
        actor.node.append(burst);
        const box = sprite.getBoundingClientRect();
        for (let i = 0; i < 144; i++) {
          const angle = i * 2.39996;
          const radius = 15 + (i % 23) * 2.6;
          const pixel = el('i', { style: `background:${['#a081d4', '#672d92', '#f23a54', '#ffe1f0'][i % 4]};left:${Math.cos(angle) * box.width * .32}px;top:${Math.sin(i * .77) * box.height * .36 - box.height * .48}px` });
          burst.append(pixel);
          animations.push(pixel.animate([
            { opacity: 0, transform: 'none' },
            { opacity: 1, offset: .17 },
            { opacity: 0, transform: `translate(${Math.cos(angle) * radius}px,${Math.sin(angle) * radius - 12}px) rotate(${i % 6 * 45}deg)` },
          ], { duration: 560 + i % 9 * 22, delay: 160 + i % 11 * 9, easing: 'ease-out', fill: 'both' }).finished);
        }
        actor.node.classList.add('is-executed');
        await Promise.allSettled(animations);
        label.remove();
        burst.remove();
        layers.forEach(layer => layer.remove());
      },
      /** Life: a fallen fighter stands back up. */
      revive(ref) {
        const actor = actors.get(key(ref));
        if (!actor) return;
        actor.after?.done();
        actor.once = null;
        actor.after = null;
        actor.loop = null;
        actor.next = 0;
        actor.node.classList.remove('is-dead', 'is-executed');
      },
      update(me, them) {
        const scene = $('#pb-scene');
        if (!scene || !battle.game) return;
        if (game !== battle.game || scene.dataset.view !== String(me)) {
          game = battle.game;
          actors.clear();
          scene.dataset.view = String(me);
          scene.replaceChildren(
            ...game.teams[me].map((fighterUnit, i) => build(fighterUnit, i, false)),
            ...game.teams[them].map((fighterUnit, i) => build(fighterUnit, i, true)));
        }
        for (const actor of actors.values()) {
          actor.node.classList.toggle('is-dead', !standing(actor.unit));
          actor.node.classList.toggle('is-executed', Boolean(shownOf(actor.unit).executed));
          actor.node.classList.toggle('is-banished', Boolean(shownOf(actor.unit).banishedUntil));
          actor.node.classList.toggle('is-dueling', Boolean(shownOf(actor.unit).duel));
          actor.node.classList.toggle('is-stunned', E.stunned(battle.game, actor.unit));
          actor.node.classList.toggle('is-focus', battle.view === (actor.unit.side === me ? 'ally' : 'enemy')
            && (actor.unit.side === me ? battle.focus.ally : battle.focus.enemy) === actor.unit.slot);
          if (!actor.once && standing(actor.unit) && actor.next === Infinity) actor.next = 0;
          fx(() => drawTags(actor));
        }
        if (!ticker) ticker = setInterval(tick, 40);
      },
      /**
       * Plays one animation, then goes back to standing (or holds the last frame). With afterCurrent it waits
       * for the animation already playing to finish instead of cutting it short.
       */
      // linger: once the last frame shows, the turn goes on but that frame stays up this many ms before idle
      // (the Thief's empty bottle while +15 HEALTH or +1 Aether shows).
      play(ref, name, { hold = false, afterCurrent = false, linger = 0 } = {}) {
        const actor = actors.get(key(ref));
        // With the battlefield hidden nobody sees the sprites, so the turn doesn't wait for them (a fall shows on the card).
        if (!actor || !actor.spec || fieldHidden()) return Promise.resolve();
        const sheet = variant(actor, name);
        if (!actor.spec.frames[sheet]) return Promise.resolve();
        return new Promise(resolve => {
          const next = { name: sheet, frame: 0, hold, linger, done: resolve };
          if (afterCurrent && actor.once && !actor.once.hold) { actor.after?.done(); actor.after = next; return; }
          if (actor.after) { actor.after.done(); actor.after = null; }
          if (actor.once) actor.once.done();
          actor.once = next;
          actor.next = 0;
        });
      },
      /**
       * A countered skill (kito, Dec 29: "a counter should stop a skill in its tracks, cancel it from working, then do
       * something retaliatory"): its user only starts it (a step toward the target, or the first frames of the cast)
       * and nothing reaches anyone. `recover` takes them back to their place once the counter has struck.
       */
      async interrupted(fighterUnit, skill, targets = []) {
        if (fieldHidden()) return;
        const actor = actors.get(key(fighterUnit));
        if (!actor) return;
        const aimed = targets.map(ref => actors.get(key(ref))).find(other => other && other !== actor);
        const start = skill.windup || (actor.spec?.frames.cast ? 'cast' : null);
        if (skill.fx?.delivery === 'melee' && aimed) {
          if (actor.spec?.dashMotion) this.play(fighterUnit, actor.spec.dashMotion);
          const from = spot(actor);
          const to = spot(aimed);
          actor.node.style.zIndex = '5';
          actor.node.style.transition = 'translate 200ms ease-out';
          actor.node.style.translate = `${Math.round((to.x - from.x) * 0.3)}px ${Math.round((to.y - from.y) * 0.3)}px`;
          await wait(210);
        } else {
          if (start) this.play(fighterUnit, start);
          await wait(320);
        }
      },
      recover(fighterUnit) {
        if (fieldHidden()) return Promise.resolve();
        const actor = actors.get(key(fighterUnit));
        if (!actor || !actor.node.style.translate || actor.node.style.translate === '0px 0px') return Promise.resolve();
        return dash(actor, null);
      },
      /**
       * Uses a skill on the battlefield. Fighters who hit up close (Warrior, Black Belt, Thief) dash to their target,
       * strike there and come back; the Black Mage's spells fly across to whoever they're aimed at.
       */
      async cast(fighterUnit, skill, targets = [], { anim: animName, dodge = [], bounceFrom = null } = {}) {
        if (fieldHidden()) return;
        const actor = actors.get(key(fighterUnit));
        const aimed = targets.map(ref => actors.get(key(ref))).filter(other => other && other !== actor);
        // kito, Dec 29: "Wanna use the bottom row for if he dodges an attack", and "realtime dodging": whoever the skill
        // will miss (the Knight's Ruse) starts his dodge as the attack reaches him, not after it.
        let dodged = false;
        const dodgeNow = () => { if (dodged) return; dodged = true; for (const ref of dodge) this.play(ref, 'dodge'); };
        // Shield Throw's bounce: the shield flies on from the enemy it hit to the next one; the Knight stays where he is.
        if (bounceFrom && actor && skill.projectile && aimed.length) {
          const start = actors.get(key(bounceFrom));
          await Promise.all(aimed.map(other => missile(actor, other, skill.projectile, start || actor)));
          return;
        }
        if (fighterUnit.fighter.sprite?.frames.spellbook && E.affinityMatch(fighterUnit, skill)) await this.play(fighterUnit, 'spellbook');
        const delivery = skill.fx?.delivery;
        if (actor && delivery === 'melee' && aimed.length === 1) {
          if (actor.spec?.dashMotion) this.play(fighterUnit, actor.spec.dashMotion);
          // He steps out of the way as they close in.
          setTimeout(dodgeNow, 90);
          await dash(actor, aimed[0]);
          if (skill.anim) await this.play(fighterUnit, skill.anim, skill.linger ? { linger: skill.linger } : {});
          if (skill.linger) await wait(skill.linger);
          if (actor.spec?.frames.walk) this.play(fighterUnit, 'walk');
          await dash(actor, null);
          return;
        }
        // White Mage's Blink on herself plays her own teleport; on an ally she casts and the effect lands on them.
        const onSelf = targets.length > 0 && !aimed.length;
        const name = animName || (onSelf && skill.selfAnim ? skill.selfAnim : skill.anim);
        if (skill.windup) await this.play(fighterUnit, skill.windup);
        // A spell or throw that will miss him: he dodges as it comes in (a missile or bolt starts it below, sooner).
        if (dodge.length) setTimeout(dodgeNow, skill.projectile || skill.beam || delivery === 'projectile' || delivery === 'area' ? 600 : 200);
        // `linger` (the Master's palm barrier and awakened stance): the last frame stays up a moment before he stands again.
        const anim = name ? this.play(fighterUnit, name, skill.linger ? { linger: skill.linger } : {}) : Promise.resolve();
        if (skill.beam && aimed.length) {
          await wait(220);
          await Promise.all(aimed.map(other => beam(actor, other, skill)));
        }
        if (actor && (delivery === 'projectile' || delivery === 'area') && aimed.length) {
          await wait(240);
          dodgeNow();
          await Promise.all(aimed.map(other => bolt(actor, other, skill)));
        }
        // The Ninja throws her shuriken, eggshell or dart: it leaves her hand on the throw's last frames and flies there.
        if (actor && skill.projectile && actor.spec?.frames[skill.projectile] && aimed.length) {
          const release = actor.spec.overlays?.[skill.projectile]?.launch?.frame ?? (actor.spec.frames[name] || 3) - 1;
          await wait(Math.max(0, release * 95));
          dodgeNow();
          await Promise.all(aimed.map(other => missile(actor, other, skill.projectile)));
        }
        if ((skill.overlay || skill.overlays) && actor) {
          const on = targets.map(ref => actors.get(key(ref))).filter(other => other && (other !== actor || !skill.selfAnim));
          if (on.length) {
            // `overlayWait` (the Black Wizard): his spell's frames play a little longer before it lands on them.
            if (delivery !== 'projectile') await wait(skill.overlayWait ?? 260);
            for (const name of skill.overlays || [skill.overlay]) await Promise.all(on.map(other => overlay(actor.spec, name, other)));
          }
        }
        await anim;
        // What she does once it's done (the Ninja slipping into Stealth after Smoke Bomb and Kaginawa).
        if (skill.then) await this.play(fighterUnit, skill.then);
      },
    };
  })();

  // ---- Taking back a skill picked this turn ------------------------------------------------------
  // kito, Dec 30: players found it hard to cancel a skill they'd put on someone, so there are several ways, in both
  // layouts: press the skill's icon on the character it's aimed at, press the skill's own button again, press it in
  // your character's boxes, press Cancel beside it in a character's effects list, double tap (or double click) an empty
  // spot to take back the newest one, or press Esc on a computer. None of them work while a window is open (the
  // Confirm and aether screens), while the turn is playing out, or on the other player's turn.
  const desktopPointer = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  let pickStamp = 0;
  function canTakeBack() {
    return Boolean(battle.game && humanTurn() && !battle.busy && !battle.confirming && !document.querySelector('dialog[open]'));
  }
  function cancelPop(text, at) {
    document.querySelector('.ff-cancel-pop')?.remove();
    const pop = el('div', { class: 'ff-cancel-pop', role: 'status' }, text);
    document.body.append(pop);
    // Where you pressed, kept inside the screen.
    const half = Math.min(pop.offsetWidth / 2 + 8, window.innerWidth / 2);
    const x = at ? Math.min(Math.max(at.x, half), window.innerWidth - half) : window.innerWidth / 2;
    const y = at ? Math.min(at.y < 150 ? at.y + 55 : at.y - 40, window.innerHeight - 40) : window.innerHeight * 0.42;
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
    setTimeout(() => pop.remove(), 1400);
  }
  // The aether a cancelled skill gives back glows for a moment in your aether bar (random costs light the total).
  function glowAether(cost) {
    for (const type of new Set(cost)) {
      const selector = type === 'random' ? '.ff-aether-total, .pb-aether-total, .cl-aether-total' : `.ff-aether-count[data-aether="${type}"]`;
      document.querySelectorAll(selector).forEach(node => {
        node.classList.remove('is-returned');
        void node.offsetWidth;
        node.classList.add('is-returned');
      });
    }
  }
  function cancelQueued(entry, at = null, keepInfo = false) {
    if (!entry || !canTakeBack() || !battle.queue.includes(entry)) return false;
    const game = battle.game;
    const actor = game.teams[E.active(game)][entry.slot];
    const skill = E.skillAt(game, actor, entry.skill);
    const cost = E.effectiveSkill(game, actor, entry.skill).cost;
    battle.queue = battle.queue.filter(other => other !== entry);
    sfx('cancel');
    renderBattle();
    if (!keepInfo) defaultInfo();
    glowAether(cost);
    cancelPop(`Cancelled ${skill.name}`, at);
    return true;
  }
  // The newest thing you did this turn: a skill you're still aiming, or else the last skill you put on someone.
  function takeBackLatest(at = null) {
    if (!canTakeBack()) return false;
    if (battle.picking) {
      const game = battle.game;
      const skill = E.skillAt(game, game.teams[E.active(game)][battle.picking.slot], battle.picking.skill);
      battle.picking = null;
      sfx('cancel');
      renderBattle();
      defaultInfo();
      cancelPop(`Stopped aiming ${skill.name}`, at);
      return true;
    }
    const latest = battle.queue.reduce((best, entry) => (!best || (entry.at || 0) >= (best.at || 0) ? entry : best), null);
    return cancelQueued(latest, at);
  }
  // A double tap on an empty spot: the battlefield or the gaps between boxes. Boxes, buttons, cards and windows keep
  // their own presses, a single tap does nothing, and the two taps have to be quick and close together.
  const NOT_EMPTY = 'button, a, input, select, textarea, label, dialog, [role="button"], [tabindex], .ff-panel, .ff-card, .pb-slot, .cl-icons, .cl-icon, .cl-skillbar, .ff-end, .ff-cancel-pop, .ff-tip';
  const DOUBLE_TAP_MS = 350;
  const emptySpot = target => target instanceof Element && Boolean(target.closest('#battle')) && !target.closest(NOT_EMPTY);
  function watchDoubleTap() {
    let down = null;
    let last = null;
    document.addEventListener('pointerdown', event => {
      down = event.isPrimary && emptySpot(event.target) && !$('#battle').hidden ? { x: event.clientX, y: event.clientY, t: event.timeStamp } : null;
    }, true);
    document.addEventListener('pointerup', event => {
      const start = down;
      down = null;
      // A tap, not a drag or a long press, that started and ended on an empty spot.
      if (!start || !emptySpot(event.target) || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12 || event.timeStamp - start.t > 500) { last = null; return; }
      const near = event.pointerType === 'mouse' ? 16 : 36;
      const tap = { x: event.clientX, y: event.clientY, t: event.timeStamp };
      if (last && tap.t - last.t <= DOUBLE_TAP_MS && Math.hypot(tap.x - last.x, tap.y - last.y) <= near) {
        last = null;
        window.getSelection?.()?.removeAllRanges();
        takeBackLatest(tap);
        return;
      }
      last = tap;
    }, true);
    document.addEventListener('pointercancel', () => { down = null; last = null; }, true);
  }
  function watchDialogDoubleTap() {
    for (const dialog of document.querySelectorAll('dialog.ff-dialog:not(#handoff)')) {
      let last = null;
      dialog.addEventListener('close', () => { last = null; });
      dialog.addEventListener('click', event => {
        const bounds = dialog.getBoundingClientRect();
        const { clientX: x, clientY: y, timeStamp: t } = event;
        const outside = x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom;
        if (!dialog.open || event.target !== dialog || !outside || event.detail === 0) {
          last = null;
          return;
        }
        if (last && t - last.t <= DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) <= 36) {
          last = null;
          if (typeof dialog.requestClose === 'function') dialog.requestClose();
          else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
          return;
        }
        last = { x, y, t };
      });
    }
  }

  // A line in the Selected Move box after a skill is put on someone, saying how to take it back.
  function cancelTip(fighterUnit) {
    const whose = fighterUnit && fighterUnit.side === viewSide() ? 'your' : 'the enemy';
    const where = fighterUnit ? `its icon on ${whose} ${fighterUnit.fighter.name}` : 'its icon';
    infoHint(`To cancel it, press ${where}, or ${desktopPointer() ? 'double click' : 'double tap'} an empty spot.`);
  }

  // ---- Picking skills and targets ----------------------------------------------------------------
  function clickSkill(fighterUnit, index) {
    const game = battle.game;
    showSkill(fighterUnit, index);
    if (!humanTurn() || battle.busy || fighterUnit.side !== E.active(game)) return;
    if (battle.picking && battle.picking.slot === fighterUnit.slot && battle.picking.skill === index) {
      battle.picking = null;
      sfx('cancel');
      return renderBattle();
    }
    const ready = battle.queue.find(entry => entry.slot === fighterUnit.slot);
    // Pressing the skill that's already picked again takes it back.
    if (ready && ready.skill === index && cancelQueued(ready, null, true)) return;
    if (ready) {
      infoHint(`${fighterUnit.fighter.name} is already using ${E.skillAt(game, fighterUnit, ready.skill).name} this turn. Press it again, or its icon on its target, to cancel it.`);
      sfx('deny');
      return;
    }
    const skill = E.effectiveSkill(game, fighterUnit, index);
    const check = E.usable(game, fighterUnit, index);
    if (!check.ok || !E.affordable(game.aether[fighterUnit.side], [...queuedCosts(fighterUnit.slot), ...skill.cost])) {
      infoHint(check.ok ? 'Not enough aether left this turn.' : check.reason);
      sfx('deny');
      return;
    }
    battle.queue = battle.queue.filter(entry => entry.slot !== fighterUnit.slot);
    battle.picking = { slot: fighterUnit.slot, skill: index };
    renderBattle();
    const aim = E.targets(game, fighterUnit, index).mode;
    infoHint(aim === 'two' ? 'Pick two highlighted characters to target them.'
      : aim === 'all' || aim === 'random' ? 'Pick any highlighted character to use it.' : 'Pick a highlighted character to target them.');
  }

  // While a skill is being aimed, can this character be picked as its target?
  function aimable(fighterUnit) {
    const game = battle.game;
    if (!game || !battle.picking || !humanTurn()) return false;
    const actor = game.teams[E.active(game)][battle.picking.slot];
    return Boolean(actor) && E.targets(game, actor, battle.picking.skill).candidates.includes(fighterUnit);
  }

  // While aiming, a press anywhere on a character's card picks them, effect boxes, name and health bar included
  // (kito, Dec 26), not only the portrait. Runs before the boxes' own presses, which still open an effect otherwise.
  // `skip` names parts that keep their own press, like your character's skill buttons on a computer.
  function pickAnywhere(node, fighterUnit, skip = null) {
    node.addEventListener('click', event => {
      if (!aimable(fighterUnit) || (skip && event.target.closest(skip))) return;
      event.stopPropagation();
      event.preventDefault();
      clickCard(fighterUnit);
    }, true);
    return node;
  }

  function clickCard(fighterUnit) {
    const game = battle.game;
    if (battle.picking && humanTurn()) {
      const actor = game.teams[E.active(game)][battle.picking.slot];
      const { candidates, mode } = E.targets(game, actor, battle.picking.skill);
      if (candidates.includes(fighterUnit)) {
        const here = { side: fighterUnit.side, slot: fighterUnit.slot };
        // A skill that hits two chosen characters (character maker): the first press keeps the first target.
        if (mode === 'two' && candidates.length > 1) {
          const first = battle.picking.first;
          if (!first || (first.side === here.side && first.slot === here.slot)) {
            battle.picking = { ...battle.picking, first: first ? null : here };
            renderBattle();
            infoHint(first ? 'Pick a highlighted character to target them.' : `${fighterUnit.fighter.name} is the first target. Pick a second one.`);
            return;
          }
          battle.queue.push({ slot: battle.picking.slot, skill: battle.picking.skill, target: first, target2: here, at: ++pickStamp });
          battle.picking = null;
          sfx('confirm');
          renderBattle();
          defaultInfo();
          cancelTip(fighterUnit);
          return;
        }
        battle.queue.push({ slot: battle.picking.slot, skill: battle.picking.skill, target: here, at: ++pickStamp });
        battle.picking = null;
        sfx('confirm');
        renderBattle();
        defaultInfo();
        cancelTip(fighterUnit);
        return;
      }
    }
    if (fighterUnit.fighter.passive && standing(fighterUnit)) return showPassive(fighterUnit);
    info(el('h3', {}, fighterUnit.fighter.name), el('p', { class: 'ff-info-title' }, titleOf(fighterUnit.fighter)), el('p', { class: 'ff-rich' }, rich(fighterUnit.fighter.description)),
      el('p', { class: 'ff-hint' }, `${hpOf(fighterUnit)}/${E.maxHealth(fighterUnit)} health${standing(fighterUnit) ? '' : ' · defeated'}`));
  }

  // ---- Turns -----------------------------------------------------------------------------------
  function startTimer(seconds = TURN_SECONDS, onExpire) {
    stopTimer();
    battle.turnEndsAt = performance.now() + seconds * 1000;
    const fill = $('#timer-fill');
    const phoneFill = $('#pb-timer-fill');
    const phoneTime = $('#pb-time');
    const classicFill = $('#cl-timer-fill');
    const tick = () => {
      const left = Math.max(0, battle.turnEndsAt - performance.now());
      fill.style.width = `${(left / (seconds * 1000)) * 100}%`;
      phoneFill.style.width = fill.style.width;
      if (classicFill) classicFill.style.width = fill.style.width;
      const secs = Math.ceil(left / 1000);
      phoneTime.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      phoneTime.classList.toggle('is-low', secs <= 10);
      if (left <= 0) { stopTimer(); onExpire?.(); return; }
      battle.timer = requestAnimationFrame(tick);
    };
    battle.timer = requestAnimationFrame(tick);
  }
  function stopTimer() { if (battle.timer) cancelAnimationFrame(battle.timer); battle.timer = null; }

  async function startTurn() {
    const game = battle.game;
    if (!game || game.winner !== null) return;
    const turn = game.turn;
    battle.effectsOf = null;
    const side = E.active(game);
    if (battle.mode === 'bot' && side === 1) return botTurn();
    if (isOnline(battle.mode) && side !== battle.side) return opponentTurn();
    if (battle.mode === 'local') {
      $('#handoff-title').textContent = `${battle.names[side]}'s turn`;
      await new Promise(resolve => {
        const dialog = $('#handoff');
        $('#handoff-ok').onclick = () => { dialog.close(); resolve(); };
        dialog.showModal();
      });
    }
    if (battle.game !== game || game.turn !== turn) return;
    battle.busy = false;
    renderBattle();
    defaultInfo();
    // Reconnecting can rebuild the same turn, but its Aether has already been shown.
    if (turn > battle.lastAetherAnimationTurn) {
      battle.lastAetherAnimationTurn = turn;
      sfx('yourTurn');
      fx(() => window.EnergyFX?.play({ gains: game.lastGain[side].map(type => FX_TYPE[type]), losses: [] }));
    }
    // Online, the server's clock decides; the page sends the turn a moment before the server passes it.
    if (!untimedPractice()) {
      const seconds = isOnline(battle.mode) ? Math.max(3, Math.min(TURN_SECONDS, (battle.online.endsAt - Date.now()) / 1000 - 1)) : TURN_SECONDS;
      startTimer(seconds, () => autoReady());
    }
    if (isOnline(battle.mode)) watchMyTurn(game);
  }

  async function botTurn() {
    battle.busy = true;
    renderBattle();
    defaultInfo();
    await wait(1400);
    const { plan, payment } = E.botPlan(battle.game);
    await finishTurn(plan, payment);
  }

  // Time ran out: the turn goes with what's picked so far. With the Confirm turn window open, its skill order and the
  // aether already picked are kept, and any random cost still unpaid takes the aether there's most of.
  function autoReady() {
    const game = battle.game;
    if (!game || battle.busy || !humanTurn()) return;
    const side = E.active(game);
    const open = battle.confirming;
    if (open) battle.queue = open.order.slice();
    if (E.checkPlan(game, side, battle.queue)) battle.queue = [];
    const costs = E.planCosts(game, side, battle.queue);
    const picked = open && !E.checkPlan(game, side, battle.queue) ? open.picks.filter(Boolean) : [];
    const rest = E.autoPayment(game.aether[side], [...costs.filter(cost => cost !== 'random'), ...picked,
      ...Array(Math.max(0, costs.filter(cost => cost === 'random').length - picked.length)).fill('random')]);
    const payment = rest ? [...picked, ...rest] : E.autoPayment(game.aether[side], costs) || [];
    closeConfirm();
    finishTurn(battle.queue, payment);
  }

  function pressReady() {
    const game = battle.game;
    if (!game || battle.busy || !humanTurn()) { if (game && game.winner === null) sfx('deny'); return; }
    battle.picking = null;
    const side = E.active(game);
    const problem = E.checkPlan(game, side, battle.queue);
    if (problem) { info(el('h3', {}, 'Can\'t end the turn yet'), el('p', {}, problem)); sfx('deny'); return; }
    openConfirm();
  }

  function closeConfirm() {
    battle.confirming = null;
    if ($('#turn-confirmation').open) $('#turn-confirmation').close();
  }

  // The Confirm turn window (kito, Dec 26): every turn ends here, even with no random cost to pay. Random costs are paid
  // with aether the player picks (nothing is picked for them; a picked one is pressed again to put it back), and the
  // turn's skills sit in a row the player drags left or right: the one furthest left is used first.
  function openConfirm() {
    const game = battle.game;
    const side = E.active(game);
    const state = { order: battle.queue.slice(), picks: [] };
    const costs = E.planCosts(game, side, state.order);
    const random = costs.filter(cost => cost === 'random').length;
    state.picks = Array(random).fill(null);
    battle.confirming = state;
    const left = { ...game.aether[side] };
    costs.filter(cost => cost !== 'random').forEach(cost => { left[cost] -= 1; });
    const dialog = $('#turn-confirmation');
    const used = type => state.picks.filter(pick => pick === type).length;
    const count = () => state.picks.filter(Boolean).length;

    const drawPay = () => {
      $('#pay-section').hidden = !random;
      if (!random) return;
      const picked = count();
      $('#pay-note').textContent = picked === random
        ? `Random cost${random === 1 ? '' : 's'} paid. Press a picked aether to put it back.`
        : `Pick ${random - picked} more aether for your random cost${random === 1 ? '' : 's'} (${picked}/${random}).`;
      $('#pay-slots').replaceChildren(...state.picks.map((type, index) => type
        ? el('button', { type: 'button', class: 'ff-pay-slot is-filled', 'aria-label': `Put back ${AETHER_INFO[type].name}`,
          onclick: () => { state.picks[index] = null; sfx('cancel'); draw(); } }, crystal(type))
        : el('span', { class: 'ff-pay-slot', 'aria-label': 'Random cost, not paid yet' }, crystal('random'))));
      $('#pay-pool').replaceChildren(...E.AETHER.map(type => {
        const have = left[type] - used(type);
        return el('button', { type: 'button', class: 'ff-pay-pick', disabled: have <= 0 || picked >= random,
          'aria-label': `Pay with ${AETHER_INFO[type].name}, ${have} left`,
          onclick: () => { const free = state.picks.indexOf(null); if (free < 0) return; state.picks[free] = type; sfx('confirm'); draw(); } },
        crystal(type), el('span', {}, AETHER_INFO[type].name), el('b', {}, `×${have}`));
      }));
    };

    const tile = (entry, index) => {
      const unit = game.teams[side][entry.slot];
      const skill = E.skillAt(game, unit, entry.skill);
      const node = el('div', { class: 'ff-order-tile', role: 'listitem', tabindex: '0', dataset: { slot: String(entry.slot) },
        'aria-label': `${index + 1}: ${skill.name} (${unit.fighter.name}). Use the arrow keys to move it.` },
      el('b', { class: 'ff-order-number' }, String(index + 1)),
      el('img', { src: skill.icon, alt: '', draggable: 'false' }),
      el('span', { class: 'ff-order-name' }, skill.name));
      node.addEventListener('keydown', event => {
        const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
        if (!step) return;
        event.preventDefault();
        const to = index + step;
        if (to < 0 || to >= state.order.length) return;
        const [moved] = state.order.splice(index, 1);
        state.order.splice(to, 0, moved);
        sfx('cursor');
        drawOrder();
        $(`#order-row [data-slot="${entry.slot}"]`)?.focus();
      });
      node.addEventListener('pointerdown', event => startDrag(event, node));
      return node;
    };

    const drawOrder = () => {
      const many = state.order.length > 1;
      $('#order-note').textContent = !state.order.length ? 'No skills this turn. Press OK to end your turn without using any.'
        : many ? 'Drag the skills left or right. The one on the left goes first.' : 'One skill this turn.';
      $('#order-row').replaceChildren(...state.order.map(tile));
      $('#order-row').classList.toggle('is-single', !many);
    };

    // Dragging a skill: it follows the finger or mouse, and passing the middle of the one beside it swaps the two.
    const startDrag = (event, node) => {
      if (state.dragging || state.order.length < 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
      event.preventDefault();
      state.dragging = true;
      const drag = new AbortController();
      const dialog = $('#turn-confirmation');
      const row = $('#order-row');
      let originX = event.clientX;
      let moved = false;
      node.classList.add('is-dragging');
      const place = x => { node.style.transform = `translateX(${x - originX}px)`; };
      const onMove = move => {
        if (move.pointerId !== event.pointerId) return;
        if (Math.abs(move.clientX - event.clientX) > 4) moved = true;
        place(move.clientX);
        const box = node.getBoundingClientRect();
        const middle = box.left + box.width / 2;
        const before = node.previousElementSibling, after = node.nextElementSibling;
        const swap = putBefore => {
          const was = node.getBoundingClientRect().left - (move.clientX - originX);
          row.insertBefore(node, putBefore);
          const now = node.getBoundingClientRect().left - (move.clientX - originX);
          originX += now - was;
          place(move.clientX);
          [...row.children].forEach((child, at) => { const badge = child.querySelector('.ff-order-number'); if (badge) badge.textContent = String(at + 1); });
          sfx('cursor');
        };
        if (before && middle < before.getBoundingClientRect().left + before.getBoundingClientRect().width / 2) swap(before);
        else if (after && middle > after.getBoundingClientRect().left + after.getBoundingClientRect().width / 2) swap(after.nextElementSibling);
      };
      const onUp = up => {
        if (up.pointerId != null && up.pointerId !== event.pointerId) return;
        drag.abort();
        state.dragging = false;
        node.classList.remove('is-dragging');
        node.style.transform = '';
        if (!moved || !dialog.open) return;
        const slots = [...row.children].map(child => Number(child.dataset.slot));
        state.order = slots.map(slot => state.order.find(entry => entry.slot === slot));
        drawOrder();
      };
      const options = { signal: drag.signal };
      window.addEventListener('pointermove', onMove, options);
      window.addEventListener('pointerup', onUp, options);
      window.addEventListener('pointercancel', onUp, options);
      window.addEventListener('blur', onUp, options);
      dialog.addEventListener('close', onUp, options);
    };

    const draw = () => {
      drawPay();
      drawOrder();
      $('#pay-ok').disabled = count() !== random;
    };
    $('#pay-ok').onclick = () => {
      if (count() !== random) return;
      const payment = state.picks.slice();
      const plan = state.order.slice();
      battle.queue = plan;
      closeConfirm();
      finishTurn(plan, payment);
    };
    $('#pay-cancel').onclick = () => {
      // The new order stays for when the turn is confirmed; the picked aether goes back.
      battle.queue = state.order.slice();
      closeConfirm();
      renderBattle();
    };
    dialog.onclose = () => { if (battle.confirming === state) { battle.queue = state.order.slice(); battle.confirming = null; } };
    draw();
    dialog.showModal();
  }

  async function finishTurn(plan, payment) {
    const game = battle.game;
    battle.busy = true;
    battle.picking = null;
    stopTimer();
    renderBattle();
    if (isOnline(battle.mode)) {
      // Send the turn first: the server checks it, and both players' battles take it in the same order.
      const sent = await api('turn', { match: battle.online.id, revision: battle.online.revision,
        action: { exchanges: battle.exchanges, plan: plan.map(entry => ({ slot: entry.slot, skill: entry.skill, target: entry.target, ...(entry.target2 ? { target2: entry.target2 } : {}) })), payment } });
      if (battle.game !== game) return;
      if (!sent.ok) return resync(sent.body?.state?.match);
      battle.online.revision += 1;
      const view = sent.body.match;
      setPresentation(view?.actions.at(-1), view);
      battle.online.endsAt = turnDeadline(sent.body.match);
    }
    battle.exchanges = [];
    battle.queue = [];
    await playStep(game, () => { try { return E.execute(game, plan, payment); } catch (error) { return []; } });
    if (game.winner === null && battle.game === game) await playStep(game, () => E.endTurn(game));
    await finishPresentation();
    if (battle.game !== game) return;
    renderBattle();
    if (game.winner !== null) return endMatch();
    startTurn();
  }

  function setPresentation(action, view) {
    battle.cinematicStart = action?.presentationAt && Number.isFinite(view?.serverTime)
      ? performance.now() + action.presentationAt - view.serverTime : null;
  }

  async function finishPresentation() {
    const remaining = (battle.cinematicEnd || 0) - performance.now();
    if (remaining > 0) await wait(remaining);
    battle.cinematicStart = null;
    battle.cinematicEnd = null;
  }

  // ---- Effects ---------------------------------------------------------------------------------
  function number(ref, text, kind = '') {
    const face = cardOf(ref)?.querySelector('.character-face');
    const box = face?.getBoundingClientRect();
    if (!box || !box.width) return;
    const tag = el('span', { class: `ff-number ${kind}`, 'aria-hidden': 'true' }, text);
    tag.style.left = `${box.left + box.width / 2}px`;
    tag.style.top = `${box.top + box.height * 0.45}px`;
    document.body.append(tag);
    // Two potion labels on one card at once (+15 HEALTH and +1 BLUE from drinking both) stack instead of overlapping.
    if (kind.includes('potion')) {
      tag.dataset.on = `${ref.side}-${ref.slot}`;
      const above = [...document.querySelectorAll('.ff-number.potion')].filter(other => other !== tag && other.dataset.on === tag.dataset.on).length;
      if (above) tag.style.top = `${box.top + box.height * 0.45 + above * (tag.offsetHeight + 6)}px`;
    }
    // A long label (+15 HEALTH, +1 BLUE) stays on screen on a card at the edge.
    const half = tag.offsetWidth / 2 + 4;
    if (half > 4) tag.style.left = `${Math.min(Math.max(box.left + box.width / 2, half), window.innerWidth - half)}px`;
    const animation = tag.animate?.([
      { transform: 'translateY(0) scale(.6)', opacity: 0 },
      { transform: 'translateY(-34px) scale(1.15)', opacity: 1, offset: 0.25 },
      { transform: 'translateY(-8px) scale(1)', opacity: 1, offset: 0.45 },
      { transform: 'translateY(-16px)', opacity: 1, offset: 0.6 },
      { transform: 'translateY(-10px)', opacity: 1, offset: 0.85 },
      { transform: 'translateY(-22px)', opacity: 0 },
    ], { duration: 1100, easing: 'ease-out' });
    if (animation) animation.finished.catch(() => {}).then(() => tag.remove());
    else setTimeout(() => tag.remove(), 1100);
  }

  // Sprites from the shared effect library, picked by what a skill does (a kit can set skill.fx).
  function fxProfile(skill) {
    if (skill.fx) return skill.fx;
    const types = new Set(skill.effects.map(effect => effect.type));
    if (types.has('heal')) return { delivery: 'support', impact: 'fantasy-spells/spell_heal_001' };
    if (types.has('invulnerable') || types.has('defense') || types.has('reduce')) return { delivery: 'self', impact: 'fantasy-spells/spell_defense_up_001' };
    if (types.has('stun')) return { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', travel: 'impacts/directional_impact_001', impact: 'lightning/lightning_burst_001' };
    if (skill.classes.includes('Energy') || skill.classes.includes('Ranged')) {
      return { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', travel: 'impacts/directional_impact_001', impact: 'magic-bursts/round_light_burst_001' };
    }
    return { delivery: 'melee', impact: 'impacts/directional_impact_003' };
  }

  async function playEvents(events) {
    const game = battle.game;
    // A recap belongs to a cast in this event batch, never the previous turn's move.
    // Thunder's chained cast has exactly one hit; later turn-start ticks are not part of it.
    let recentMove = null;
    let chained = false;
    const ticks = new Map();
    const hurting = new Map(); // each fighter's hurt animation, so a fall waits for the hit to finish
    // The Thief's stolen potions this batch: whether he drinks both at once, and whether that has played yet.
    const potions = new Map();
    const refKey = ref => `${ref.side}-${ref.slot}`;
    // kito, Dec 29: each drink ends on the empty bottle, which stays up while what it gave shows.
    const DRINK_LINGER = 650;
    async function drinkPotion(ref, kind) {
      const state = potions.get(refKey(ref));
      if (state?.both) {
        if (state.played) return;
        state.played = true;
        await within(fx(() => Scene.play(ref, 'drink-both', { linger: DRINK_LINGER })), 1000);
        return;
      }
      await within(fx(() => Scene.play(ref, `drink-${kind}`, { linger: DRINK_LINGER })), 1000);
    }
    // A cast that a counter stops (the next event of its user before another cast is "countered") only starts.
    const stopped = new Map(); // each stopped cast and the counter that stopped it
    events.forEach((event, at) => {
      if (event.type !== 'cast') return;
      for (const later of events.slice(at + 1)) {
        if (later.type === 'cast') break;
        if (later.type === 'countered' && refKey(later.actor) === refKey(event.actor)) { stopped.set(event, later); break; }
      }
    });
    // A skill that misses someone (the Knight's Ruse, or a blind) on its way: who it misses, so they dodge as it comes in.
    const misses = new Map();
    events.forEach((event, at) => {
      if (event.type !== 'cast') return;
      const dodgers = [];
      for (const later of events.slice(at + 1)) {
        if (later.type === 'cast') break;
        if (later.type === 'dodge') dodgers.push(later.target);
        if (later.type === 'blindMiss' && refKey(later.actor) === refKey(event.actor)) dodgers.push(...event.targets.filter(ref => ref.side !== event.actor.side));
      }
      const able = dodgers.filter(ref => unit(ref)?.fighter.sprite?.frames.dodge);
      if (able.length) misses.set(event, able);
    });
    let interrupted = null; // who is standing mid-step until the counter has hit back
    for (const [at, event] of events.entries()) {
      if (battle.game !== game) return;
      // A stolen Mana Potion: the Thief drinks it, then the Aether it took shows as +1 of its colour over him
      // (then the gem flies as for any stolen Aether).
      if (event.type === 'drain' && event.item === 'mana' && hasDrink(event.actor, 'mana')) {
        await drinkPotion(event.actor, 'mana');
        number(event.actor, `+1 ${(AETHER_WORD[event.aether] || event.aether).toUpperCase()}`, `potion aether-${event.aether}`);
      }
      switch (event.type) {
        case 'cast': {
          // An Invisible skill (Kraken's Tentacle Counter) is hidden from the other team: they don't see it used.
          if (event.invisible && event.actor.side !== viewSide()) { recentMove = null; break; }
          const actor = unit(event.actor);
          const base = allSkills(actor.fighter).find(entry => entry.id === event.skillId) || actor.fighter.skills[event.skill];
          const skill = event.aiming ? {...base,anim:event.aiming,icon:'art/ranger-'+event.aiming+'-px36.png',projectile:null} : base;
          info(el('h3', {}, event.chained ? `${skill.name} chains to another enemy` : event.bounced ? `${skill.name} bounces to another enemy` : event.again ? `${skill.name} strikes again` : `${actor.fighter.name} uses ${skill.name}`),
            el('p', { class: 'ff-rich' }, rich(skill.description)), itemsLine(skill));
          battle.recent = battle.recent || [];
          recentMove = { mine: event.actor.side === viewSide(), face: actor.fighter.portrait, icon: skill.icon, skill: skill.name,
            targets: event.targets.map(ref => unit(ref)?.fighter.name).filter(Boolean), hits: [], note: '' };
          chained = !!(event.chained || event.bounced);
          ticks.clear();
          battle.recent.push(recentMove);
          renderRecent();
          if (stopped.has(event)) {
            // Countered: the skill is stopped before it lands. No sound, no effects on anyone, no hit.
            // Evasion Guard makes it miss (kito, Dec 29: "will miss").
            const missed = stopped.get(event).miss;
            $('#announce').textContent = `${actor.fighter.name} uses ${skill.name}, and it ${missed ? 'misses' : 'is countered'}.`;
            recentMove.note = missed ? 'Missed' : 'Countered';
            renderRecent();
            interrupted = event.actor;
            await within(fx(() => Scene.interrupted(actor, skill, event.targets)), 800);
            break;
          }
          $('#announce').textContent = `${actor.fighter.name} uses ${skill.name}.`;
          fx(() => window.FFArenaSfx?.skill(skill)); // the skill's sound from the pack (sfx.js)
          const presentation = event.cinematic && E.summonPresentation(event.cinematic);
          if (presentation) {
            stopTimer();
            const start = battle.cinematicStart ?? performance.now();
            battle.cinematicEnd = start + presentation.duration;
            if (event.cinematic === 'sora-keyhole') {
              const outcome = events.slice(at + 1).find(item => item.type === 'banish' || item.type === 'cast');
              const target = outcome?.type === 'banish' && unit(outcome.target);
              if (target) await Scene.keyhole(target, start, presentation.duration);
              if (battle.game !== game) return;
              break;
            }
            const opponents = [];
            if (event.cinematic === 'fat-chocobo' || event.cinematic === 'anger-of-the-land') {
              const outcomes = [];
              for (const item of events.slice(at + 1)) {
                if (item.type === 'cast') break;
                if (item.skill === skill.name && item.target) outcomes.push(item);
              }
              for (const foe of game.teams[1 - actor.side].filter(standing)) {
                const affected = outcomes.filter(item => refKey(item.target) === refKey(foe));
                opponents.push({ unit: foe,
                  damage: affected.filter(item => item.type === 'damage').reduce((total, item) => total + item.amount, 0),
                  stunned: affected.some(item => item.type === 'status' && item.kind === 'stun') });
              }
            }
            await Scene.tetra(actor, start, skill.name, event.cinematic, opponents);
            if (battle.game !== game) return;
            break;
          }
          // Swarm of Bats' second steal plays its own animation (the aerial swarm).
          const moves = fx(() => Scene.cast(actor, skill, event.targets, { anim: event.again ? skill.again : null, dodge: misses.get(event) || [],
            bounceFrom: event.bounced ? event.from : null }));
          await within(fx(() => window.BattleFX?.cast({
            actor: cardOf(event.actor), targets: event.targets.map(cardOf), characterId: event.characterId,
            skillId: event.skillId, fallbackProfile: fxProfile(skill),
          })), 1600);
          await within(moves, 2600);
          break;
        }
        case 'damage':
          recordHit(recentMove, event, false, ticks);
          if (chained) recentMove = null;
          setShown(event.target, { hp: event.hp });
          setHp(event.target, event.hp);
          number(event.target, String(event.amount));
          if (event.amount) fx(() => window.BattleFX?.recoil(cardOf(event.target), -event.amount, { affliction: event.affliction }));
          // A sprite with a heavy hit animation (the Vampire Lord) plays it for a big hit.
          if (event.amount) {
            const spec = unit(event.target)?.fighter.sprite;
            hurting.set(shownKey(event.target), fx(() => Scene.play(event.target, spec?.heavy && event.amount >= spec.heavy ? 'heavy' : 'hurt')));
          }
          if (!['Tetra Disaster (Summon)', 'The Fat Chocobo', 'Anger of the Land'].includes(recentMove?.skill)) await wait(260);
          break;
        case 'steelskinEnd':
          await within(fx(() => Scene.play(event.target, 'release')), 650);
          break;
        case 'limit': {
          const fighter = unit(event.target);
          setShown(event.target, { limit: event.value, limitBreak: event.ready });
          cardsOf(event.target).forEach(card => {
            const gauge = card.querySelector('.ff-limit');
            if (gauge && fighter) drawLimit(gauge, fighter);
          });
          Scene.drawLimit(event.target);
          break;
        }
        case 'heal': {
          // A stolen Health Potion: the Thief drinks it first, then +15 health shows.
          const potion = event.skill === 'Health Potion' && hasDrink(event.target, 'health');
          if (potion) await drinkPotion(event.target, 'health');
          recordHit(recentMove, event, true, ticks);
          setShown(event.target, { hp: event.hp });
          setHp(event.target, event.hp);
          if (event.amount) number(event.target, potion ? `+${event.amount} HEALTH` : String(event.amount), potion ? 'heal potion' : 'heal');
          // Guardian Spirit's angel heals them (kito, Dec 30: its own heal animation).
          if (event.guardian) fx(() => Scene.angelHeal(event.target));
          if (event.amount) fx(() => window.BattleFX?.recoil(cardOf(event.target), event.amount));
          await wait(260);
          break;
        }
        case 'channelPulse':
        case 'passivePulse': {
          const actor = unit(event.actor);
          const base = event.type === 'passivePulse' ? actor.fighter.passive : allSkills(actor.fighter).find(entry => entry.id === event.skillId);
          if (base) {
            const skill = event.name ? { ...base, name: event.name, anim: event.anim, overlay: event.overlay, projectile: event.projectile, fx: event.fx } : base;
            const targets = event.targets || [event.target];
            if (event.type === 'passivePulse') {
              ticks.clear();
              recentMove = { mine: event.actor.side === viewSide(), face: actor.fighter.portrait, icon: skill.icon, skill: skill.name,
                targets: targets.map(target => unit(target).fighter.name), hits: [], note: '' };
              battle.recent.push(recentMove);
              renderRecent();
            }
            fx(() => window.FFArenaSfx?.skill(skill));
            await within(fx(() => Scene.cast(actor, skill, targets)), 1800);
          }
          break;
        }
        case 'equip': {
          // Ninja Tools: she takes out this turn's tool (or her blowgun once Shuriken is spent), with its equip animation.
          number(event.target, event.skill.toUpperCase(), 'small');
          await within(fx(() => Scene.play(event.target, event.anim)), 900);
          break;
        }
        // QUAKE makes BANE last a turn longer on them (the Black Wizard, kito Dec 29).
        case 'extend':
          number(event.target, `${(event.skill || '').toUpperCase()} +1`, 'small');
          await wait(200);
          break;
        case 'caltrops':
          number(event.target, 'CALTROPS', 'small');
          await wait(200);
          break;
        case 'restealth': {
          // Katana took an enemy down (kito, Dec 29: "toss another smoke bomb at her feet if she gets a kill with katana"):
          // she throws Smoke Bomb down where she stands, the same toss, cloud and slip into Stealth as the skill itself.
          const ninja = unit(event.target);
          const bomb = ninja?.fighter.skills.find(slot => slot.id === event.bomb);
          if (bomb) {
            fx(() => window.FFArenaSfx?.skill(bomb));
            const thrown = fx(() => Scene.cast(ninja, bomb, [event.target]));
            await wait(500);
            number(event.target, 'STEALTH', 'small heal');
            await within(thrown, 2200);
          } else {
            number(event.target, 'STEALTH', 'small heal');
            await within(fx(() => Scene.play(event.target, 'stealth-in')), 700);
          }
          break;
        }
        case 'status':
          if (event.kind === 'stealth') setShown(event.target, { stealth: true });
          // An Invisible skill's effect is hidden from the other team: from the team it's on when an enemy put it there
          // (Tentacle Counter), from the enemies when its user put it on their own team (Guardian Spirit).
          if (event.invisible && (event.caster ? event.caster.side !== viewSide() : event.target.side === viewSide())) break;
          if (event.kind === 'rangerMark') setShown(event.target, { rangerMark: true });
          if (event.kind === 'blind') {
            // Kraken's ink flies onto whoever he blinds.
            const inker = event.actor && unit(event.actor)?.fighter.sprite;
            if (inker?.frames.splash) fx(() => Scene.overlayOn(event.actor, 'splash', event.target));
          }
          // Warmech (kito, Dec 30): War Missiles sends a missile to each enemy it marks, and both marks lock on to them.
          if (event.kind === 'timedHit' && event.actor) {
            const caster = unit(event.actor);
            const markSkill = caster && allSkills(caster.fighter).find(entry => entry.name === event.skill);
            const mark = markSkill?.markFx;
            if (mark) {
              if (mark.projectile) await within(fx(() => Scene.missileTo(event.actor, mark.projectile, event.target)), 900);
              if (mark.overlay) fx(() => Scene.overlayOn(event.actor, mark.overlay, event.target));
            }
          }
          if (event.kind === 'healBlock' && event.actor) {
            const passive = unit(event.actor)?.fighter.passive;
            if (passive) fx(() => window.FFArenaSfx?.skill(passive));
            fx(() => Scene.rottingEarth(event.actor, event.target));
          }
          fx(() => window.BattleFX?.status(cardOf(event.target), event.harmful));
          fx(() => Scene.announce(event.target, event.kind)); // its name over their head (effect-labels.js)
          if (event.skill !== 'Tetra Disaster (Summon)') await wait(180);
          break;
        case 'combo': {
          const badge = cardOf(event.target)?.querySelector('.ff-combo');
          badge?.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('on', i < event.combo));
          if (badge) { badge.dataset.combo = String(event.combo); const count = badge.querySelector('.ff-badge-count'); if (count) count.textContent = `${event.combo}/${badge.querySelectorAll('i').length}`; }
          // The points he has now, over him as they change (kito, Dec 29).
          number(event.target, `COMBO ${event.combo}`, 'small combo');
          break;
        }
        case 'wrath': {
          // Wrath of a Snake: one more sword stack. Her face turns angry and the badge fills in.
          setShown(event.target, { wrath: event.wrath });
          const target = unit(event.target);
          for (const node of cardsOf(event.target)) {
            const badge = node.querySelector('.ff-wrath');
            badge?.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('on', i < event.wrath));
            if (badge) badge.dataset.wrath = String(event.wrath);
            const face = node.querySelector('.character-face');
            if (face && target?.fighter.angryPortrait) face.setAttribute('src', target.fighter.angryPortrait);
          }
          if (target?.fighter.passive) fx(() => window.FFArenaSfx?.skill(target.fighter.passive));
          number(event.target, `WRATH ${event.wrath}`, 'small');
          await wait(220);
          break;
        }
        case 'ammo': {
          // A throw used: one shuriken goes dark on her badge and skill, and the number left shows over her.
          const left = Math.max(0, event.uses - event.used);
          const shown = battle.shown?.get(shownKey(event.target));
          if (shown) shown.used = { ...shown.used, [event.skillId]: event.used };
          for (const node of cardsOf(event.target)) {
            const badge = node.querySelector('.ff-ammo');
            if (!badge) continue;
            badge.querySelectorAll('i').forEach((star, i) => star.classList.toggle('on', i < left));
            badge.dataset.ammo = String(left);
            badge.classList.toggle('is-low', left === 1);
            badge.classList.toggle('is-empty', left === 0);
            const count = badge.querySelector('.ff-badge-count');
            if (count) count.textContent = `${left}/${event.uses}`;
          }
          number(event.target, left ? `${left} LEFT` : `OUT OF ${event.name.toUpperCase()}`, `small ammo${left ? '' : ' is-empty'}`);
          break;
        }
        case 'luck': {
          const badge = cardOf(event.target)?.querySelector('.ff-luck');
          badge?.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('on', i < event.luck));
          if (badge) badge.dataset.luck = String(event.luck);
          break;
        }
        case 'crit':
          number(event.target, 'CRITICAL', 'small');
          await wait(220);
          break;
        case 'steal': {
          // Pickpocket: say what was stolen and hold the first item up.
          const names = event.items.map(item => ITEM_INFO[item]);
          // kito, Dec 29: the Mana Potion says which Aether it took (the drain that follows names it).
          const manaDrain = events.slice(events.indexOf(event) + 1)
            .find(next => next.type === 'drain' && next.item === 'mana' && sameRef(next.actor, event.actor));
          const itemText = (id, item) => {
            if (id !== 'mana' || !event.target) return item.text;
            const robbed = unit(manaDrain?.target || event.target);
            const whom = robbed?.side === viewSide() ? 'you' : robbed?.fighter.name;
            if (!manaDrain) return `${whom === 'you' ? 'You had' : `${whom} had`} no Aether to steal.`;
            return `Stole 1 ${AETHER_WORD[manaDrain.aether] || manaDrain.aether} Aether from ${whom}.`;
          };
          info(el('h3', {}, `${unit(event.actor).fighter.name} steals ${names.map(item => item.name).join(' and ')}`),
            ...event.items.map((id, i) => el('p', { class: 'ff-rich ff-stolen' }, el('img', { src: names[i].icon, alt: '' }), rich(`${names[i].name}: ${itemText(id, names[i])}`))));
          $('#announce').textContent = `Stole ${names.map(item => item.name).join(' and ')}.`;
          if (recentMove) { recentMove.note = `Stole ${event.items.length}`; renderRecent(); }
          // A stolen Health or Mana Potion is drunk (kito, Dec 28) just before what it gives shows, so those play at
          // their own heal or Aether event; both potions in one steal are drunk together (drink-both). A Mana Potion
          // that found no Aether is still drunk, here (or with the Health Potion when he stole both).
          const later = events.slice(events.indexOf(event) + 1);
          const drinksHealth = event.items.includes('health') && hasDrink(event.actor, 'health');
          const drinksMana = event.items.includes('mana') && hasDrink(event.actor, 'mana');
          const manaGives = later.some(next => next.type === 'drain' && next.item === 'mana' && sameRef(next.actor, event.actor));
          potions.set(refKey(event.actor), { both: drinksHealth && drinksMana && hasDrink(event.actor, 'both'), played: false });
          for (const item of event.items) {
            if (item === 'health' && drinksHealth) continue;
            if (item === 'mana' && drinksMana) {
              if (manaGives || potions.get(refKey(event.actor)).both) continue;
              await drinkPotion(event.actor, 'mana');
              continue;
            }
            await within(fx(() => Scene.play(event.actor, `present-${item}`, {})), 1000);
          }
          break;
        }
        case 'drain': // Mana Potion, Drain: 1 aether goes from one team to the other
        case 'burn': // Vampire Bite: 1 aether leaves their team
          await aetherMoves(event, recentMove, ticks);
          break;
        case 'cooldowns':
          if (event.delayed) number(event.target, event.target.side === viewSide() ? `+${event.turns} COOLDOWN` : 'COOLDOWN EXTENDED', 'small');
          await wait(event.delayed ? 220 : 0);
          break;
        case 'wake':
          number(event.target, 'AWAKE', 'small');
          fx(() => Scene.announce(event.target));
          break;
        // Guardian Spirit (kito, Dec 30): instead of dying, their health is set to 30 and the angel revives them.
        // kito, Dec 30: "first show their death animation is this happens then the revive animation".
        case 'guardian': {
          setShown(event.target, { hp: 0, alive: true });
          setHp(event.target, 0);
          await within(hurting.get(shownKey(event.target)), 900);
          await within(fx(() => Scene.play(event.target, 'ko', { hold: true, afterCurrent: true })), 1600);
          number(event.target, 'GUARDIAN SPIRIT', 'small heal');
          if (recentMove) { recentMove.note = 'Saved'; renderRecent(); }
          let stood = false;
          const up = () => {
            if (stood) return;
            stood = true;
            setShown(event.target, { hp: event.hp, alive: true });
            setHp(event.target, event.hp);
            number(event.target, String(event.hp), 'heal');
          };
          await within(fx(() => Scene.angelSave(event.target, event.actor, up)), 3200);
          up();
          break;
        }
        // Protera (kito, Dec 30): this skill's damage to them is capped.
        case 'capped':
          number(event.target, `PROTERA ${event.limit}`, 'small heal');
          await wait(220);
          break;
        case 'chaos':
          setShown(event.target, { chaos: event.chaos });
          Scene.update(viewSide(), 1 - viewSide());
          break;
        case 'duelStart':
        case 'duelEnd': {
          const duel = event.type === 'duelStart';
          for (const ref of [event.actor, event.target]) {
            setShown(ref, { duel });
            if (duel) number(ref, 'ISOLATED', 'small');
          }
          Scene.update(viewSide(), 1 - viewSide());
          break;
        }
        case 'banish':
          setShown(event.target, { alive: false, banishedUntil: true });
          number(event.target, 'BANISHED', 'small');
          Scene.update(viewSide(), 1 - viewSide());
          break;
        case 'returnFromBanish':
          setShown(event.target, { alive: true, banishedUntil: false, hp: event.hp });
          fx(() => Scene.revive(event.target));
          Scene.update(viewSide(), 1 - viewSide());
          break;
        case 'revive':
          // Life: they stand back up (the heal that follows brings their health back).
          setShown(event.target, { alive: true, hp: 0, executed: false });
          fx(() => Scene.revive(event.target));
          cardsOf(event.target).forEach(node => node.classList.remove('is-dead'));
          fx(() => window.BattleFX?.reset(cardsOf(event.target)));
          number(event.target, 'LIFE', 'small heal');
          await wait(300);
          break;
        case 'cleanse':
          number(event.target, 'CLEANSE', 'small heal');
          fx(() => Scene.announce(event.target));
          await wait(220);
          break;
        case 'silenced':
          number(event.actor, 'SILENCED', 'small');
          await wait(300);
          break;
        case 'fizzle':
          number(event.actor, 'MISS', 'small');
          await wait(300);
          break;
        // Class rules (kito, Dec 25): counters, reflects, ignored effects and Control or Channeled effects that end early.
        case 'lightSwords':
          if (event.amount > 0 && (!event.invisible || event.actor.side === viewSide())) {
            await within(fx(() => Scene.play(event.actor, 'conjure')), 850);
          }
          break;
        case 'lightBlade':
          fx(() => window.FFArenaSfx?.skill({ id: 'soldier-of-light-wave' }));
          await within(fx(() => Scene.play(event.actor, 'throw')), 900);
          await within(Promise.all(event.targets.map(target => fx(() => Scene.missileTo(event.actor,
            event.targets.length > 1 ? 'swords-fx' : 'sword-fx', target)))), 850);
          recentMove = null;
          break;
        case 'countered': {
          // Evasion Guard (kito, Dec 29: "will miss"): MISS over whoever used it, and the Master who set it plays his guard
          // and counter palm (it shows itself only now: it's invisible until then).
          const guardian = event.owner && unit(event.owner);
          const guardSkill = guardian && allSkills(guardian.fighter).find(entry => entry.name === event.by && entry.counterAnim);
          number(event.miss ? event.actor : event.target, event.miss ? 'MISS' : 'COUNTER', 'small');
          // A skill that misses the Knight (Evasion Guard on him): he dodges it.
          if (event.miss && unit(event.target)?.fighter.sprite?.frames.dodge) fx(() => Scene.play(event.target, 'dodge'));
          // Kraken's Tentacle Counter shows itself only now: he blocks and sweeps back.
          if (event.snare) await within(fx(() => Scene.play(event.target, 'counter')), 1600);
          else if (guardSkill && guardian.fighter.sprite?.frames[guardSkill.counterAnim]) {
            await within(fx(() => Scene.play(event.owner, guardSkill.counterAnim)), 1200);
            // Reflect (Red Wizard): his mirror sends a fireball back at whoever it countered.
            const back = guardSkill.counterFx?.projectile;
            if (back && guardian.fighter.sprite.frames[back]) await within(fx(() => Scene.missileTo(event.owner, back, event.actor)), 900);
          }
          else await wait(300);
          if (interrupted) { const back = interrupted; interrupted = null; fx(() => Scene.recover(back)); }
          {
            // What the counter does back (its damage and blind) is the counter's move, not the countered skill's.
            const by = unit(event.owner || event.target);
            const counterSkill = by && allSkills(by.fighter).find(entry => entry.name === event.by);
            recentMove = null;
            if (counterSkill && battle.recent) {
              recentMove = { mine: event.target.side === viewSide(), face: by.fighter.portrait, icon: counterSkill.icon, skill: counterSkill.name,
                targets: [unit(event.actor)?.fighter.name].filter(Boolean), hits: [], note: '' };
              ticks.clear();
              battle.recent.push(recentMove);
              renderRecent();
            }
          }
          break;
        }
        // Red Wizard (kito, Dec 30). Arcane Resonance: a stack on an enemy (soulflame burns on them and the count shows),
        // and at 3 stacks the blast.
        case 'resonance': {
          const caster = unit(event.actor);
          setShown(event.target, { resonance: event.stacks });
          // At 3 the burst says it (its "ARCANE BURST" would sit on top of a "3/3").
          if (event.stacks < event.max) number(event.target, `RESONANCE ${event.stacks}/${event.max}`, 'small resonance');
          fx(() => Scene.announce(event.target, 'resonance'));
          if (caster?.fighter.sprite?.frames.soulflame && event.stacks < event.max) fx(() => Scene.overlayOn(event.actor, 'soulflame', event.target));
          await wait(160);
          break;
        }
        case 'resonanceBurst': {
          const caster = unit(event.actor);
          const passive = caster?.fighter.passive;
          if (passive) fx(() => window.FFArenaSfx?.skill(passive));
          number(event.target, 'ARCANE BURST', 'small resonance');
          const boom = caster?.fighter.sprite?.frames['soul-burst'] ? fx(() => Scene.overlayOn(event.actor, 'soul-burst', event.target)) : null;
          // The Resonance name and its 3 flames burst apart with the blast, then it shows what is left (usually nothing).
          setShown(event.target, { resonance: 3 });
          const tag = fx(() => Scene.resonanceBurst(event.target));
          setShown(event.target, { resonance: event.stacks });
          await within(Promise.all([boom, tag]), 760);
          fx(() => Scene.announce(event.target, 'resonance'));
          break;
        }
        // Powerful Fire's secondary damage the following turn: a split fireball flies to each of the other enemies.
        case 'tickFx': {
          const caster = unit(event.actor);
          const skill = caster && allSkills(caster.fighter).find(entry => entry.id === event.skillId);
          const projectile = skill?.tickFx?.projectile;
          if (projectile && caster.fighter.sprite?.frames[projectile] && standing(caster)) {
            if (skill) fx(() => window.FFArenaSfx?.skill(skill));
            await within(fx(() => Scene.missileTo(event.actor, projectile, event.target)), 700);
          }
          break;
        }
        // Reflect countered someone: Dualcast costs less next turn (shown to his own team; Reflect is invisible).
        case 'discount':
          if (event.invisible && event.target.side !== viewSide()) break;
          number(event.target, event.free ? `${(event.skill || '').toUpperCase()} FREE` : `${(event.skill || '').toUpperCase()} -${event.amount}`, 'small heal');
          await wait(200);
          break;
        // Warmech (kito, Dec 30). A War Missiles or Nuclear Strike mark strikes: a missile dives on them, or the nuclear
        // shell flies to them and the mushroom cloud goes up (the battlefield shakes).
        case 'detonate': {
          const caster = unit(event.actor);
          const markSkill = caster && allSkills(caster.fighter).find(entry => entry.id === event.skillId);
          const blast = markSkill?.detonateFx || {};
          number(event.target, (event.skill || '').toUpperCase(), 'small');
          if (markSkill) fx(() => window.FFArenaSfx?.skill(markSkill));
          if (blast.projectile && caster && standing(caster)) await within(fx(() => Scene.missileTo(event.actor, blast.projectile, event.target)), 900);
          const boom = blast.overlay ? fx(() => Scene.overlayOn(event.actor, blast.overlay, event.target)) : null;
          if (blast.shake) setTimeout(() => fx(() => Scene.shake()), 260);
          await within(boom, blast.shake ? 700 : 420);
          break;
        }
        // War Lasers hitting back at whoever used a harmful skill on him: a laser to them and they burn.
        case 'thorns': {
          const caster = unit(event.actor);
          const laser = caster && allSkills(caster.fighter).find(entry => entry.id === event.skillId);
          number(event.target, (event.skill || '').toUpperCase(), 'small');
          if (laser?.beam) await within(fx(() => Scene.beamTo(event.actor, event.target, laser)), 700);
          if (laser?.thornsFx?.overlay) fx(() => Scene.overlayOn(event.actor, laser.thornsFx.overlay, event.target));
          await wait(200);
          break;
        }
        // War Booster Blowback goes off (everyone sees it now): his boosters fire and the attacker burns.
        case 'blowback': {
          const caster = unit(event.actor);
          const blowSkill = caster && allSkills(caster.fighter).find(entry => entry.id === event.skillId);
          const fxs = blowSkill?.blowbackFx || {};
          number(event.target, 'BLOWBACK', 'small');
          if (blowSkill) fx(() => window.FFArenaSfx?.skill(blowSkill));
          if (fxs.anim) fx(() => Scene.play(event.actor, fxs.anim));
          await wait(420);
          if (fxs.overlay) await within(fx(() => Scene.overlayOn(event.actor, fxs.overlay, event.target)), 700);
          break;
        }
        // Regenerator: he repairs himself as he ends his turn (the heal and any defense follow).
        case 'regenerate': {
          const passive = unit(event.target)?.fighter.passive;
          if (passive?.anim && standing(unit(event.target))) {
            fx(() => window.FFArenaSfx?.skill(passive));
            await within(fx(() => Scene.play(event.target, passive.anim)), 600);
          }
          break;
        }
        case 'defenseUp':
          number(event.target, `+${event.amount} DD`, 'small heal');
          await wait(220);
          break;
        case 'retaliate': {
          // Retaliatory Strikes (kito, Dec 29): the Master's palm answers whoever used a skill on his guarded team.
          number(event.target, 'RETALIATE', 'small');
          const striker = unit(event.actor);
          if (striker?.fighter.sprite?.frames.palm) await within(fx(() => Scene.play(event.actor, 'palm')), 900);
          else await wait(260);
          break;
        }
        case 'dodge':
          // Ruse (kito, Dec 29): the skill misses the Knight. He dodged as it came in (above); the dodge plays here if not.
          number(event.target, 'MISS', 'small');
          if (recentMove && event.all) { recentMove.note = 'Missed'; renderRecent(); }
          await wait(320);
          break;
        case 'blindMiss':
          // Blinded: the skill misses, and the blind is used up.
          number(event.actor, 'MISS', 'small');
          fx(() => Scene.announce(event.actor));
          await wait(320);
          break;
        case 'reflected':
          number(event.target, 'REFLECT', 'small');
          // The Master turns the strike aside with his guard (Reflecting Strike sends it to the enemy he marked).
          if (unit(event.target)?.fighter.sprite?.frames.guard) await within(fx(() => Scene.play(event.target, 'guard')), 1000);
          else await wait(300);
          break;
        case 'ignored':
          number(event.target, 'IGNORED', 'small');
          await wait(220);
          break;
        case 'cancel':
          if (event.kind === 'rangerMark') setShown(event.target, { rangerMark: markedByRanger(battle.game, unit(event.target)) });
          // Stealth ends quietly as the Ninja uses a new skill: she steps out of it into the move.
          if (event.kind === 'stealth') { setShown(event.target, { stealth: false }); fx(() => Scene.withdraw(event.target, 'stealth')); break; }
          fx(() => Scene.announce(event.target));
          if (event.why !== 'dead') { number(event.target, 'ENDED', 'small'); await wait(220); }
          break;
        case 'executed':
          setShown(event.target, { hp: 0 });
          setHp(event.target, 0);
          number(event.target, 'EXECUTED', 'executed');
          if (recentMove) { recentMove.note = 'Executed'; renderRecent(); }
          await within(fx(() => Scene.execute(event.target)), 1200);
          break;
        case 'death': {
          if (event.executed) {
            setShown(event.target, { alive: false, executed: true });
            fx(() => Scene.announce(event.target));
            cardsOf(event.target).forEach(node => node.classList.add('is-dead'));
            break;
          }
          // They fall once the killing hit has shown: the hit's own animation finishes, then the fall follows on.
          fx(() => Scene.play(event.target, 'ko', { hold: true, afterCurrent: true }));
          await within(hurting.get(shownKey(event.target)), 900);
          setShown(event.target, { alive: false });
          fx(() => Scene.announce(event.target)); // nothing stays over a fallen fighter's head
          const target = cardOf(event.target);
          await within(fx(() => window.BattleFX?.death(target, { killerId: event.killerId, skillId: event.skillId })), 2600);
          cardsOf(event.target).forEach(node => node.classList.add('is-dead'));
          break;
        }
        default: break;
      }
    }
    renderBattle();
  }

  // Stolen or removed aether (kito, Dec 28: "make it very obvious which one you take"). The gem itself,
  // big and in its own colour, lifts off the team that loses it and flies to the one that takes it,
  // the aether bar's gem for that colour flashes as its number changes, and the info box, recent moves
  // and battle log name the colour. Only your own aether bar is ever shown: when the enemy loses or
  // gains a gem, it flies from or to their character instead, so their totals stay hidden.
  const AETHER_WORD = { strength: 'Red', intelligence: 'Blue', vitality: 'Green', wisdom: 'White' };
  const AETHER_BARS = ['#aether-bar', '#pb-aether', '#cl-aether'];
  const spotOf = node => {
    const box = node?.getBoundingClientRect?.();
    return box && box.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
  };
  // Your aether bar's gem for that colour, in whichever layout is on screen.
  const aetherChip = type => AETHER_BARS.map(bar => document.querySelector(`${bar} [data-aether="${type}"] .chakra-box`))
    .find(node => node && node.getClientRects().length && node.getBoundingClientRect().width) || null;
  const faceSpot = ref => spotOf(cardOf(ref)?.querySelector('.character-face') || cardOf(ref));
  function aetherPop(spot, text, good) {
    if (!spot) return;
    const tag = el('span', { class: `ff-number ff-aether-pop ${good ? 'is-good' : 'is-bad'}`, 'aria-hidden': 'true' }, text);
    tag.style.left = `${spot.x}px`;
    tag.style.top = `${spot.y}px`;
    document.body.append(tag);
    const up = spot.y > 90 ? -1 : 1; // near the top of the screen (the phone's aether bar) it drops below instead
    const animation = tag.animate?.([
      { transform: 'translateY(0) scale(.6)', opacity: 0 },
      { transform: `translateY(${28 * up}px) scale(1.15)`, opacity: 1, offset: 0.2 },
      { transform: `translateY(${30 * up}px) scale(1)`, opacity: 1, offset: 0.8 },
      { transform: `translateY(${40 * up}px)`, opacity: 0 },
    ], { duration: 1500, easing: 'ease-out' });
    if (animation) animation.finished.catch(() => {}).then(() => tag.remove());
    else setTimeout(() => tag.remove(), 1500);
  }
  function flyAether(type, from, to, label, burn) {
    if (!from || !document.body.animate) return Promise.resolve();
    // Kept clear of the screen's sides, so its label is never cut off on a character at the edge.
    const edge = x => Math.min(Math.max(x, 100), window.innerWidth - 100);
    from = { ...from, x: edge(from.x) };
    if (to) to = { ...to, x: edge(to.x) };
    const gem = el('span', { class: `ff-aether-fly${burn ? ' is-burn' : ''}`, style: `--gem:${AETHER_INFO[type]?.colour || '#fff'}`, 'aria-hidden': 'true' },
      crystal(type), el('b', {}, label));
    gem.style.left = `${from.x}px`;
    gem.style.top = `${from.y}px`;
    document.body.append(gem);
    const dx = to ? to.x - from.x : 0;
    const dy = to ? to.y - from.y : 0;
    // It arcs up on its way over, but never off the top of the screen.
    const arc = Math.max(Math.min(dy, 0) - Math.max(50, Math.abs(dx) * 0.25), 36 - (from.y + dy / 2));
    const rise = Math.max(-26, 30 - from.y); // held up over where it came from (lower if that's near the top)
    const frames = burn ? [
      { transform: 'translate(0, 0) scale(.4)', opacity: 0 },
      { transform: `translate(0, ${rise}px) scale(1.5)`, opacity: 1, offset: 0.2 },
      { transform: `translate(0, ${rise - 4}px) scale(1.5) rotate(0deg)`, opacity: 1, offset: 0.65 },
      { transform: `translate(0, ${rise - 10}px) scale(2) rotate(20deg)`, opacity: 0 },
    ] : [
      { transform: 'translate(0, 0) scale(.4)', opacity: 0 },
      { transform: `translate(0, ${rise}px) scale(1.6)`, opacity: 1, offset: 0.18 },
      { transform: `translate(0, ${rise}px) scale(1.6)`, opacity: 1, offset: 0.36 }, // held up so you can see which one
      { transform: `translate(${dx / 2}px, ${dy / 2 + arc}px) scale(1.45)`, opacity: 1, offset: 0.68 },
      { transform: `translate(${dx}px, ${dy}px) scale(1.05)`, opacity: 1, offset: 0.9 },
      { transform: `translate(${dx}px, ${dy}px) scale(.7)`, opacity: 0 },
    ];
    const animation = gem.animate(frames, { duration: burn ? 1300 : 1700, easing: 'ease-in-out' });
    return animation.finished.catch(() => {}).then(() => gem.remove());
  }
  // The gem in your aether bar (or the enemy character) that just gained or lost it glows in its colour.
  function aetherFlash(type, ref, gained) {
    const nodes = ref ? cardsOf(ref) : AETHER_BARS.flatMap(bar => [...document.querySelectorAll(`${bar} [data-aether="${type}"]`)]);
    for (const node of nodes) {
      node.style.setProperty('--gem', AETHER_INFO[type]?.colour || '#fff');
      node.classList.remove('is-aether-gained', 'is-aether-lost');
      void node.offsetWidth;
      node.classList.add(gained ? 'is-aether-gained' : 'is-aether-lost');
      setTimeout(() => node.classList.remove('is-aether-gained', 'is-aether-lost'), 2200);
    }
  }
  async function aetherMoves(event, move, ticks) {
    const me = viewSide();
    const stolen = event.type === 'drain';
    const lostSide = stolen ? event.from : event.side;
    const type = event.aether;
    const word = AETHER_WORD[type] || AETHER_INFO[type]?.name || type;
    const actor = unit(event.actor);
    const target = unit(event.target);
    const good = stolen ? event.to === me : lostSide !== me; // good news for you
    const sentence = stolen
      ? (event.to === me ? `You stole 1 ${word} Aether from ${target.fighter.name}` : `${actor.fighter.name} stole 1 ${word} Aether from you`)
      : (lostSide === me ? `${actor.fighter.name} removed 1 ${word} Aether from you` : `You removed 1 ${word} Aether from ${target.fighter.name}`);
    // Words: added under the skill in the info box (or on its own for a channel's last turn), and read out.
    const line = el('p', { class: `ff-aether-taken ${good ? 'is-good' : 'is-bad'}` }, crystal(type), el('b', {}, `${sentence}.`));
    if (event.item === 'mana') {
      // The Mana Potion's own line in the info box already says which Aether it stole.
    } else if (move && move.skill === event.skill) {
      $('#info').append(line);
      for (const at of ['#pb-move-body', '#cl-move-body']) $(at)?.append(line.cloneNode(true));
    } else {
      info(el('h3', {}, `${event.skill || actor.fighter.name}: ${stolen ? 'steals' : 'removes'} 1 ${word} Aether`), line);
    }
    $('#announce').textContent = `${sentence}.`;
    // Recent moves: a gem with +1 or -1 on the row of the skill that took it.
    let row = move && move.skill === event.skill ? move : event.skill && ticks.get(event.skill);
    if (!row && event.skill) {
      const skill = allSkills(actor.fighter).find(entry => entry.name === event.skill);
      if (skill) {
        row = { mine: actor.side === me, face: actor.fighter.portrait, icon: skill.icon, skill: skill.name, targets: [target.fighter.name], hits: [], note: '', tick: true };
        ticks.set(event.skill, row);
        (battle.recent ||= []).push(row);
      }
    }
    if (row) {
      (row.aether ||= []).push({ type, good, sign: stolen && event.to === me ? '+' : '-' });
      renderRecent();
    }
    // The gem: from your bar if it's yours, else from the character it's taken from; to your bar if you
    // took it, else to the enemy who took it. A removed gem shatters where it was.
    const from = lostSide === me ? spotOf(aetherChip(type)) || faceSpot(event.target) : faceSpot(event.target);
    const to = !stolen ? null : event.to === me ? spotOf(aetherChip(type)) || faceSpot(event.actor) : faceSpot(event.actor);
    aetherPop(from, `-1 ${word.toUpperCase()}`, lostSide !== me);
    if (lostSide === me) aetherFlash(type, null, false);
    await flyAether(type, from, to, `${word.toUpperCase()} AETHER`, !stolen);
    renderBattle();
    if (stolen) {
      aetherPop(to, `+1 ${word.toUpperCase()}`, event.to === me);
      aetherFlash(type, event.to === me ? null : event.actor, true);
    }
    if (lostSide === me) aetherFlash(type, null, false);
    await wait(stolen ? 700 : 300);
  }

  // A finished practice battle goes to the character Win Rates page (winrates.cjs, kito Dec 29): online battles are saved
  // by the server, but practice runs in this browser. Only your team counts there; the computer's doesn't.
  function reportPractice(game, won) {
    const teamOf = side => game.teams[side].map(fighterUnit => fighterUnit.id);
    fetch('winrates/practice', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team: teamOf(viewSide()), enemy: teamOf(1 - viewSide()), won }) }).catch(() => {});
  }

  function endMatch() {
    const game = battle.game;
    stopTimer();
    battle.busy = true;
    renderBattle();
    const winners = [...document.querySelectorAll(`.ff-card[data-side-index="${game.winner}"]`)];
    const losers = [...document.querySelectorAll(`.ff-card[data-side-index="${1 - game.winner}"]`)];
    fx(() => window.BattleFX?.victory(winners));
    game.teams[game.winner].filter(fighterUnit => fighterUnit.alive).forEach(fighterUnit => fx(() => Scene.play(fighterUnit, 'victory', { hold: true })));
    fx(() => window.BattleFX?.defeat(losers));
    const solo = battle.mode !== 'local';
    const won = solo ? game.winner === viewSide() : true;
    const privateBattle = game.teams[0].some(fighterUnit => isPrivateFighter(fighterUnit.id));
    if (battle.mode === 'bot' && !privateBattle) { reportPractice(game, won); }
    // Mission goals and streaks are updated only for qualifying Ranked and Quick battles.
    const moved = M && !window.FFArenaReleased && battle.mode !== 'tournament' && !privateBattle ? M.recordBattle(missionState, { roster, team: game.teams[viewSide()].map(fighterUnit => fighterUnit.id), mode: battle.mode, won, level: unlockAccount?.level || 1 }) : [];
    if (moved.length) M.save(missionState);
    defaultInfo();
    $('#end-title').textContent = solo ? (won ? 'VICTORY' : 'DEFEAT') : `${battle.names[game.winner].toUpperCase()} WINS`;
    $('#end-message').textContent = solo
      ? (won ? 'Your party stands victorious.' : 'Your party has fallen.')
      : `${battle.names[game.winner]} takes the battle.`;
    $('#end-ranked').replaceChildren();
    $('#end-unlock-points').replaceChildren();
    $('#end-trial-note').textContent = '';
    $('#end-trial').hidden = true;
    if (['ranked', 'quick', 'practice', 'astos-trial'].includes(battle.mode)) showOnlineResult(battle.online?.id);
    $('#end-mission').replaceChildren(...moved.map(entry => el('p', { class: `ff-end-mission${entry.justDone ? ' is-done' : ''}` },
      entry.justDone ? `Mission complete! ${entry.fighter.name} is unlocked.` : entry.each ? `Mission: ${entry.count} of ${entry.goal} character streaks complete for ${entry.fighter.name}.` : entry.reset ? `Mission: the wins in a row toward ${entry.fighter.name} start again.`
        : `Mission: ${entry.count} of ${entry.goal} wins toward ${entry.fighter.name}.`,
      entry.justDone ? null : missionBars(entry))));
    $('.ff-end-panel').classList.toggle('won', won);
    setTimeout(() => {
      $('#battle-end').hidden = false; $('#end-continue').focus();
      fx(() => window.FFArenaMusic?.play(won ? 'victory' : 'defeat')); // kito's victory or defeat music in place of the battle theme (music.js)
      sfx(won ? 'victory' : 'defeat');
      if (moved.some(entry => entry.justDone)) sfx('missionComplete', 1700);
    }, 900);
  }

  // ---- Ranked and Quick games ----------------------------------------------------------------
  // matchmaking.cjs on the server matches two queued players, or a stand-in from the shared bot list once
  // nobody has turned up. It keeps the battle's seed and every turn; this page builds the same battle from
  // them, sends its own turns and plays the other player's as they arrive.
  const online = { me: null, queue: null, error: '', poll: null, soloStarting: false,
    // Private battles: the invite you sent, the invites sent to you, the player you picked and the search.
    invite: null, invites: [], privateTo: null, players: null, search: '', searchSeq: 0, searchTimer: null };
  async function api(path, body) {
    try {
      const response = await fetch(`api/${path}`, body === undefined ? { cache: 'no-store', credentials: 'same-origin' }
        : { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { ok: response.ok, status: response.status, body: await response.json().catch(() => ({})) };
    } catch {
      return { ok: false, status: 0, body: { error: 'Couldn\'t reach the server. Check your connection.' } };
    }
  }
  const clock = ms => { const secs = Math.floor(Math.max(0, ms) / 1000); return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; };

  // Your player card (kito, Dec 30): rank name and hat over your avatar, level with the experience to the next level,
  // Ranked wins and losses with the share won, the current streak (wins in a row, or losses as a minus) and your
  // place on the ladder.
  const formatNumber = value => Math.max(0, Math.floor(Number(value) || 0)).toLocaleString('en-US');
  function renderPlayerCard() {
    const card = $('#player-card');
    const me = online.me;
    if (!card) return;
    card.hidden = !me;
    if (!me) return;
    const rank = globalThis.FFArenaRanks.forLevel(me.level, me.top);
    $('#player-avatar').src = me.avatarUrl || 'art/avatar-player.png';
    $('#player-hat').src = rank.src;
    $('#player-rank').textContent = me.rank || rank.name;
    $('#player-level').textContent = `Level ${me.level}`;
    // "Ladder" drops on computers, where the box is narrow (ff-arena.css).
    $('#player-ladder').replaceChildren(...(me.position ? [el('i', {}, 'Ladder '), `#${me.position}`] : ['Unranked']));
    const percent = Math.max(0, Math.min(100, Number(me.percent) || 0));
    $('#player-exp-fill').style.width = `${percent}%`;
    $('#player-exp-bar').setAttribute('aria-valuenow', String(percent));
    $('#player-exp').textContent = me.nextLevelAt
      ? `${formatNumber(me.experience)} / ${formatNumber(me.nextLevelAt)} EXP`
      : `${formatNumber(me.experience)} EXP · top level`;
    const games = me.wins + me.losses;
    $('#player-ratio').textContent = `${me.wins}-${me.losses}${games ? ` (${Math.round((me.wins / games) * 100)}%)` : ''}`;
    const streak = Math.trunc(Number(me.streak) || 0);
    $('#player-streak').textContent = streak > 0 ? `+${streak}` : String(streak);
    $('#player-streak').className = streak > 0 ? 'is-up' : streak < 0 ? 'is-down' : '';
  }

  function renderOnlineInfo() {
    renderPlayerCard();
    const points = $('#player-unlock-points');
    points.textContent = unlockAccount ? `${unlockAccount.points} Unlock Points${unlockAccount.lockedUntil ? ' · paused' : ''}` : '';
    points.title = unlockBalance();
    if (!$('#online-info')) return;
    const me = online.me;
    const showRecord = me && (isOnline(pick.mode) || online.queue);
    $('#online-record').textContent = showRecord ? `Ranked record: Lv ${me.level} · ${me.wins} W · ${me.losses} L` : '';
    $('#online-error').textContent = online.error;
    $('#queue-box').hidden = !online.queue && !online.invite;
    if (online.queue) {
      $('#queue-text').textContent = `Searching for a ${online.queue.mode === 'ranked' ? 'Ranked' : 'Quick'} opponent… ${clock(online.queue.waited)}`;
    } else if (online.invite) {
      $('#queue-text').textContent = `Waiting for ${online.invite.to} to answer… ${clock(online.invite.waited)}`;
    }
    const privateTeam = hasPrivateFighter(pick.team);
    document.querySelectorAll('#modes button').forEach(button => {
      button.disabled = Boolean(online.queue || online.invite) || (privateTeam && button.dataset.mode !== 'bot');
    });
    renderPrivate();
    renderInvites();
    renderResetStats();
  }

  // ---- Reset my stats (kito, Dec 30: "players should be able to reset their accounts stats whenever") ----
  // Your Ranked wins, losses, win streak and best streak go back to 0. Level, experience, missions and unlocked
  // characters stay. Asks once more first, and waits while you're searching or inviting.
  function renderResetStats() {
    const box = $('#reset-stats');
    if (!box) return;
    box.hidden = !online.me;
    const busy = Boolean(online.queue || online.invite);
    $('#reset-stats-open').disabled = busy || online.resetting;
    if (busy) closeResetStats();
  }
  function openResetStats() {
    $('#reset-stats-done').textContent = '';
    $('#reset-stats-open').hidden = true;
    $('#reset-stats-confirm').hidden = false;
    $('#reset-stats-no').focus();
  }
  function closeResetStats() {
    $('#reset-stats-confirm').hidden = true;
    $('#reset-stats-open').hidden = false;
  }
  async function resetStats() {
    if (online.resetting) return;
    online.resetting = true;
    $('#reset-stats-yes').disabled = true;
    online.error = '';
    $('#reset-stats-done').textContent = '';
    const result = await api('reset-stats', { confirm: true });
    online.resetting = false;
    $('#reset-stats-yes').disabled = false;
    closeResetStats();
    if (!result.ok) {
      online.error = result.body?.error || 'Your stats couldn\'t be reset. Try again.';
      renderOnlineInfo();
      return;
    }
    $('#reset-stats-done').textContent = 'Your wins, losses and streaks are back to 0.';
    showOnlineState(result.body);
  }

  // ---- Private battles ----------------------------------------------------------------------------
  // Pick Private Battle, find a player by name and invite them with your team. They see the invite on their page and
  // accept with their own team, or say no. Private battles change no Ranked record and don't count toward missions.
  function renderPrivate() {
    const box = $('#private-box');
    if (!box) return;
    box.hidden = pick.mode !== 'private' || Boolean(online.invite);
    if (box.hidden) return;
    const list = online.players;
    const text = online.search.trim();
    $('#private-hint').textContent = list === null ? 'Looking for players…'
      : list.length ? (online.privateTo ? (pick.team.length === 3 ? '' : 'Pick your team, then press Invite.') : 'Pick a player, then press Invite.')
        : text ? `No player called "${text}" can play Fantasy Arena yet.`
          : 'Nobody else is on the arena right now. Type a name to find a player.';
    // Drawn again only when the list or the pick changes, so a tap on a player isn't lost to a redraw.
    const listKey = JSON.stringify([online.privateTo, list]);
    if ($('#private-list').dataset.key === listKey) return;
    $('#private-list').dataset.key = listKey;
    $('#private-list').replaceChildren(...(list || []).map(player => el('li', {}, el('button', {
      type: 'button', role: 'option', class: `ff-private-player${player.name === online.privateTo ? ' is-picked' : ''}`,
      'aria-selected': String(player.name === online.privateTo),
      onclick: () => { online.privateTo = player.name === online.privateTo ? null : player.name; online.error = ''; sfx('addToTeam'); renderMatchBar(); },
    }, el('img', { src: player.avatarUrl || 'art/avatar-player.png', alt: '' }),
    el('span', { class: 'ff-private-name' }, player.name),
    el('span', { class: 'ff-private-level' }, `Lv ${player.level}`),
    el('span', { class: `ff-private-status${player.inBattle ? ' is-busy' : player.online ? ' is-on' : ''}` },
      player.inBattle ? 'In a battle' : player.online ? 'Online' : 'Offline')))));
  }
  function searchPlayers(text = online.search) {
    online.search = text;
    clearTimeout(online.searchTimer);
    online.searchTimer = setTimeout(async () => {
      const seq = ++online.searchSeq;
      const result = await api(`players?q=${encodeURIComponent(text.trim())}`);
      if (seq !== online.searchSeq) return;
      online.players = result.ok ? result.body.players || [] : [];
      if (!result.ok) online.error = result.body?.error || 'Couldn\'t look for players.';
      renderMatchBar();
    }, 250);
  }
  async function sendInvite() {
    online.error = '';
    const team = pick.team.slice();
    const to = online.privateTo;
    if (team.length !== 3 || !to) return;
    online.invite = { to, waited: 0 };
    renderMatchBar();
    const result = await api('invite', { to, team });
    if (!result.ok) { online.invite = null; online.error = result.body?.error || 'Couldn\'t send the invite.'; renderMatchBar(); return; }
    showOnlineState(result.body);
  }
  function renderInvites() {
    const box = $('#invite-list');
    if (!box) return;
    const ready = pick.team.length === 3 && !hasPrivateFighter(pick.team);
    // Drawn again only when something on them changes, so the cards don't flash each time the page checks in.
    const key = JSON.stringify([ready, online.invites.map(invite => [invite.from, invite.level, invite.avatarUrl])]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...online.invites.map(invite => el('section', { class: 'ff-invite ff-panel', 'aria-label': `Invite from ${invite.from}` },
      el('img', { src: invite.avatarUrl || 'art/avatar-player.png', alt: '' }),
      el('div', { class: 'ff-invite-text' },
        el('p', {}, el('b', {}, invite.from), ` (Level ${invite.level}) wants a private battle.`),
        el('p', { class: 'ff-hint' }, ready ? 'Accept to battle with your team.' : 'Pick three characters, then Accept.')),
      el('div', { class: 'ff-invite-buttons' },
        el('button', { type: 'button', class: 'ff-button', disabled: !ready, onclick: () => answerInvite(invite.from, true) }, 'ACCEPT'),
        el('button', { type: 'button', class: 'ff-button', onclick: () => answerInvite(invite.from, false) }, 'DECLINE')))));
  }
  async function answerInvite(from, yes) {
    online.error = '';
    if (yes && (pick.team.length !== 3 || hasPrivateFighter(pick.team))) return;
    online.invites = online.invites.filter(invite => invite.from !== from);
    renderMatchBar();
    const result = await api(yes ? 'accept' : 'decline', yes ? { from, team: pick.team.slice() } : { from });
    if (!result.ok) online.error = result.body?.error || 'Couldn\'t answer the invite.';
    showOnlineState(result.ok ? result.body : result.body?.state);
  }

  // What the server says about you: your Ranked record, whether you're queued, and any battle you're in.
  async function showOnlineState(given) {
    clearTimeout(online.poll);
    const state = given || (await api('state')).body;
    if (!state || !state.me) return;
    online.me = state.me;
    syncMissions(state.missions);
    syncTrial(state.astosTrial);
    syncBarrettSummons(state.fatChocobo, state.titan);
    syncUnlocks(state.unlocks);
    online.queue = state.queue;
    const hadInvites = online.invites.map(invite => invite.from).join();
    online.invite = state.invite || null;
    online.invites = state.invites || [];
    if (state.notice) online.error = state.notice;
    if (state.match && !battle.game && (state.match.winner === null || pendingPresentation(state.match))) {
      online.queue = null;
      online.invite = null;
      online.invites = [];
      renderMatchBar();
      return startOnlineMatch(state.match);
    }
    if (battle.game) return;
    if (online.invites.some(invite => !hadInvites.split(',').includes(invite.from))) sfx('missionComplete');
    renderMatchBar();
    // Keep checking while you wait, and every few seconds on character select so invites sent to you show up.
    online.poll = setTimeout(() => showOnlineState(), document.hidden ? 20000 : online.queue || online.invite ? 1500 : 4000);
  }

  async function startSolo(mode) {
    if (online.soloStarting || pick.team.length !== 3) return;
    online.soloStarting = true;
    online.error = '';
    renderMatchBar();
    const result = await api('solo', { mode, team: pick.team.slice() });
    online.soloStarting = false;
    if (!result.ok) { online.error = result.body?.error || 'Could not start the battle.'; renderMatchBar(); return; }
    showOnlineState(result.body);
  }

  async function joinQueue(mode) {
    online.error = '';
    const team = pick.team.slice();
    if (team.length !== 3) return;
    online.queue = { mode, waited: 0 };
    renderMatchBar();
    const result = await api('queue', { mode, team });
    if (!result.ok) { online.queue = null; online.error = result.body?.error || 'Couldn\'t join the queue.'; renderMatchBar(); return; }
    showOnlineState(result.body);
  }
  async function leaveQueue() {
    clearTimeout(online.poll);
    const result = await api('leave', {});
    online.queue = null;
    if (result.ok) showOnlineState(result.body); else renderMatchBar();
  }

  // The characters exactly as the server had them when this battle began. They can differ from
  // this page's copy when a character launched or was reworked after the page loaded.
  async function matchRoster(view) {
    if (view.roster) return view.roster;
    const result = await api('state?roster=1');
    const match = result.body?.match;
    return match && match.id === view.id && Array.isArray(match.roster) ? match.roster : roster;
  }

  function pendingPresentation(view) {
    const action = view.actions.at(-1);
    return action?.presentationAt + (action?.presentationDuration ?? E.TETRA_PRESENTATION.duration) > view.serverTime;
  }

  async function startOnlineMatch(view) {
    if (online.starting === view.id) return;
    online.starting = view.id;
    const receivedAt = Date.now();
    const fighters = await matchRoster(view).finally(() => { online.starting = null; });
    if (battle.game) return;
    battle.mode = view.mode;
    battle.side = view.side;
    battle.players = view.players;
    battle.names = view.players.map(player => player.name);
    const resumed = pendingPresentation(view);
    const revision = view.actions.length - Number(resumed);
    battle.online = { id: view.id, revision, endsAt: turnDeadline(view, receivedAt), roster: fighters, competition: view.competition };
    battle.game = E.replay({ ...view, roster: fighters, actions: view.actions.slice(0, revision) });
    enterBattle(resumed ? () => {
      battle.busy = true;
      const elapsed = Date.now() - receivedAt;
      catchUp({ ...view, serverTime: view.serverTime + elapsed, turnEndsIn: view.turnEndsIn == null ? null : view.turnEndsIn - elapsed });
    } : startTurn);
  }

  // The other player's turn: check the server until it arrives, then play it.
  async function opponentTurn() {
    const game = battle.game;
    battle.busy = true;
    renderBattle();
    defaultInfo();
    if (!untimedPractice()) startTimer(Math.max(1, (battle.online.endsAt - Date.now()) / 1000));
    while (battle.game === game && game.winner === null) {
      await wait(1500);
      if (battle.game !== game) return;
      const result = await api('state');
      if (battle.game !== game) return;
      if (!result.ok) continue;
      const view = result.body.match;
      if (!view || view.id !== battle.online.id) return resync(null);
      if (view.actions.length > battle.online.revision) return catchUp(view);
    }
  }

  // Your own turn: the server can still pass it (time ran out) or end the battle (the other player gave up).
  async function watchMyTurn(game) {
    const revision = battle.online.revision;
    const stale = () => battle.game !== game || battle.busy || battle.online?.revision !== revision || game.winner !== null;
    while (!stale()) {
      await wait(3000);
      if (stale()) return;
      const result = await api('state');
      if (stale() || !result.ok) continue;
      const view = result.body.match;
      if (!view || view.id !== battle.online.id) return resync(null);
      if (view.actions.length > revision) return resync(view);
    }
  }

  async function playAction(game, action) {
    if (Number.isInteger(action.surrender)) { E.surrender(game, action.surrender); return; }
    for (const [from, to] of action.exchanges || []) {
      if (!E.exchange(game, E.active(game), from, to)) throw new Error('Out of step with the server.');
    }
    await playStep(game, () => E.execute(game, action.plan || [], action.payment || []));
    if (game.winner === null && battle.game === game) await playStep(game, () => E.endTurn(game));
  }
  async function catchUp(view) {
    const game = battle.game;
    try {
      const receivedAt = Date.now();
      const endsAt = turnDeadline(view, receivedAt);
      for (const action of view.actions.slice(battle.online.revision)) {
        setPresentation(action, { serverTime: view.serverTime + Date.now() - receivedAt });
        await playAction(game, action);
        if (battle.game !== game) return;
        battle.online.revision += 1;
      }
      await finishPresentation();
      if (battle.game !== game) return;
      battle.online.endsAt = endsAt;
    } catch {
      return resync(view);
    }
    renderBattle();
    if (game.winner !== null) return endMatch();
    startTurn();
  }

  // Build the battle again from the server's copy, when this page and the server disagree.
  async function resync(view) {
    stopTimer();
    closeConfirm();
    if (!view) view = (await api('state')).body?.match || null;
    if (!battle.online) return;
    if (!view || view.id !== battle.online.id) {
      // The server no longer has this battle (it restarted).
      battle.busy = true;
      $('#end-title').textContent = 'BATTLE ENDED';
      $('#end-message').textContent = 'This battle is no longer running on the server. No result was recorded.';
      $('#end-ranked').replaceChildren();
      $('#end-unlock-points').replaceChildren();
      $('#end-mission').replaceChildren();
      $('#end-trial-note').textContent = '';
      $('#end-trial').hidden = true;
      $('#battle-end').hidden = false;
      return;
    }
    if (!battle.online.roster) battle.online.roster = await matchRoster(view);
    battle.game = E.replay({ ...view, roster: battle.online.roster });
    Object.assign(battle.online, { revision: view.actions.length, endsAt: turnDeadline(view) });
    battle.queue = []; battle.exchanges = []; battle.picking = null; battle.busy = false; battle.shown = null;
    Scene.reset();
    battle.cinematicStart = null;
    battle.cinematicEnd = null;
    renderBattle();
    if (battle.game.winner !== null) return endMatch();
    startTurn();
  }

  // After a Ranked battle: the experience it gave or took and your record now.
  async function showOnlineResult(id) {
    const wasReady = Boolean(missionState.astosTrial?.ready);
    const hadFatChocobo = fatChocobo.unlocked;
    const hadTitan = titanMission.unlocked;
    for (let attempt = 0; attempt < 5; attempt++) {
      const result = await api('state');
      const view = result.body?.match;
      if (result.ok) {
        online.me = result.body.me;
        const completed = syncMissions(result.body.missions);
        for (const fighter of completed) $('#end-mission').append(el('p', { class: 'ff-end-mission is-done' },
          `Mission complete! ${fighter.name} is unlocked.`));
        syncTrial(result.body.astosTrial);
        syncBarrettSummons(result.body.fatChocobo, result.body.titan);
        syncUnlocks(result.body.unlocks);
      }
      if (!view || view.id !== id || battle.online?.id !== id) return;
      if (fatChocobo.unlocked && !hadFatChocobo) {
        $('#end-mission').replaceChildren(el('p', {}, 'The Fat Chocobo is unlocked. Open Summons on Barrett’s character panel to choose which summon to use.'));
      }
      if (titanMission.unlocked && !hadTitan) {
        $('#end-mission').append(el('p', {}, 'Anger of the Land is unlocked. Equip it from Barrett’s Summons menu.'));
      }
      const trial = result.body.astosTrial;
      if (trial?.ready && !wasReady) {
        $('#end-trial-note').textContent = 'The Dark Elf trial is ready. Choose your team to face Astos.';
        $('#end-trial').hidden = false;
      }
      if (view.mode === 'astos-trial') {
        if (view.winner !== view.side) {
          $('#end-trial-note').textContent = 'The trial is still open. You can choose a different team and try again.';
          $('#end-trial').hidden = false;
          return;
        }
        if (trial?.cleared) {
          $('#end-trial-note').textContent = 'The Dark Elf trial is complete. Astos is unlocked.';
          return;
        }
      }
      if (view.mode === 'practice') return;
      const points = view.result?.unlockPoints;
      if (points) $('#end-unlock-points').textContent = points.earned
        ? `+${points.earned} Character Unlock Points`
        : `Point earning paused until ${new Date(points.lockedUntil).toLocaleString()}`;
      const change = view.result?.change;
      if (change) {
        const sign = change.experience > 0 ? '+' : '';
        $('#end-ranked').replaceChildren(el('p', { class: 'ff-end-ranked' },
          `${sign}${change.experience} experience · Level ${change.after}${change.after !== change.before ? ` (was ${change.before})` : ''}`),
        el('p', { class: 'ff-end-ranked' }, `Ranked record: ${change.wins} W · ${change.losses} L`));
      }
      if (points && (view.mode !== 'ranked' || change)) return;
      await wait(800);
    }
  }

  // ---- Exchange, log, surrender, news ----------------------------------------------------------
  function openExchange() {
    const game = battle.game;
    if (!humanTurn() || battle.busy) return;
    const side = E.active(game);
    const options = () => E.AETHER.map(type => el('option', { value: type }, `${AETHER_INFO[type].name} (${game.aether[side][type]})`));
    const fill = () => {
      const from = $('#exchange-from').value || 'strength';
      const to = $('#exchange-to').value || 'wisdom';
      $('#exchange-from').replaceChildren(...options()); $('#exchange-from').value = from;
      $('#exchange-to').replaceChildren(...options()); $('#exchange-to').value = to;
    };
    $('#exchange-status').textContent = '';
    fill();
    $('#exchange-ok').onclick = () => {
      const from = $('#exchange-from').value;
      const to = $('#exchange-to').value;
      if (!E.exchange(game, side, from, to)) {
        $('#exchange-status').textContent = from === to ? 'Pick two different aether.' : `You need 2 ${AETHER_INFO[from].name}.`;
        sfx('deny');
        return;
      }
      sfx('exchange');
      battle.exchanges.push([from, to]);
      // Drop picked skills that can no longer be paid for.
      while (battle.queue.length && E.checkPlan(game, side, battle.queue)) battle.queue.pop();
      $('#exchange-status').textContent = `Traded 2 ${AETHER_INFO[from].name} for 1 ${AETHER_INFO[to].name}.`;
      fill();
      renderBattle();
    };
    $('#exchange-close').onclick = () => $('#exchange-dialog').close();
    $('#exchange-dialog').showModal();
  }

  // A character's kit in a news post, laid out like the character select shows it.
  // `only`: a list of skill ids (a Rework's news post shows only the skills it changed).
  function kitCard(id, only = null, includePassive = false, summon = null) {
    const fighter = byId.get(id);
    if (!fighter) return null;
    const entries = [
      ...(fighter.passive && (!only || includePassive) ? [{ ...fighter.passive, passive: true }] : []),
      ...allSkills(fighter).filter(skill => !only || only.includes(skill.id))
        .map(skill => summon && skill.id === FAT_CHOCOBO_ID ? E.barrettSummonSkill(skill, summon) : skill),
    ];
    return el('section', { class: 'ff-news-kit' },
      fighter.render ? el('img', { class: 'ff-news-render', src: fighter.render, alt: fighter.name }) : null,
      el('div', { class: 'ff-news-kit-head' }, el('a', { href: `/fantasy/characters?character=${encodeURIComponent(fighter.id)}`,
        'aria-label': `View ${fighter.name} in Characters & Skills` }, el('img', { src: fighter.portrait, alt: '' })),
        el('div', {}, el('h4', {}, fighter.name), el('span', { class: 'ff-news-title' }, titleOf(fighter)), el('p', {}, fighter.description),
          fighter.mission ? el('p', { class: 'ff-news-unlock' }, `Unlock: ${fighter.mission.text}`) : null)),
      entries.map(skill => el('div', { class: 'ff-news-skill' }, el('img', { src: skill.icon, alt: '' }),
        el('div', {}, el('h5', {}, skill.passive ? `Passive: ${skill.name}` : skill.name), el('p', {}, skill.description), itemsLine(skill), skillMeta(skill)))));
  }

  // A short part of a post: a title and a line or a few points, with a picture or a character's kit.
  function newsSection(section) {
    if (section.character) {
      const card = kitCard(section.character, section.skills, section.passive, section.summon || (section.fatChocobo ? 'fat-chocobo' : null));
      // The section's short line takes the place of the character's longer description.
      if (card && section.text) card.querySelector('.ff-news-kit-head p:not(.ff-news-unlock)').textContent = section.text;
      return card;
    }
    return el('section', { class: 'ff-news-section' },
      section.title ? el('h4', {}, section.title) : null,
      section.image ? el('img', { src: section.image.src, alt: section.image.alt }) : null,
      section.text ? el('p', {}, section.text) : null,
      section.items ? el('ul', {}, section.items.map(item => el('li', {}, item))) : null);
  }

  function renderNews() {
    $('#news-body').replaceChildren(...NEWS.map(post => el('article', {},
      el('h3', {}, post.title), el('time', { datetime: post.date }, new Date(`${post.date}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })),
      post.author ? el('p', { class: 'ff-hint' }, `By ${post.author}`) : null,
      post.image ? el('img', { src: post.image.src, alt: post.image.alt }) : null,
      post.paragraphs.map(text => el('p', post.key.startsWith('balance-') ? { style: 'white-space: pre-line' } : {}, text)),
      (post.sections || []).map(newsSection),
      (post.characters || []).map(id => kitCard(id)))));
  }

  // ---- Wiring ----------------------------------------------------------------------------------
  function init() {
    renderLegend();
    renderSelect();
    renderNews();
    $('#start').addEventListener('click', startMatch);
    $('#team-save').addEventListener('click', openSaveTeam);
    $('#save-team-ok').addEventListener('click', saveTeam);
    $('#save-team-name').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); saveTeam(); } });
    $('#save-team-cancel').addEventListener('click', () => { sfx('cancel'); $('#save-team-dialog').close(); });
    loadSavedTeams();
    document.querySelectorAll('#modes button').forEach(button => button.addEventListener('click', () => {
      if (pick.mode === button.dataset.mode) return;
      pick.mode = button.dataset.mode;
      renderMatchBar();
    }));
    $('#ready').addEventListener('click', pressReady);
    $('#open-exchange').addEventListener('click', openExchange);
    $('#open-log').addEventListener('click', () => {
      $('#battle-log').replaceChildren(...(battle.game?.log || []).slice().reverse().map(line => el('li', {}, line)));
      $('#log-dialog').showModal();
    });
    $('#surrender').addEventListener('click', () => {
      // Online you can give up on either player's turn.
      if (battle.game && battle.game.winner === null && (isOnline(battle.mode) || (humanTurn() && !battle.busy))) $('#surrender-confirm').showModal();
    });
    $('#surrender-ok').addEventListener('click', async () => {
      $('#surrender-confirm').close();
      sfx('surrender');
      const game = battle.game;
      if (!game || game.winner !== null) return;
      if (isOnline(battle.mode)) {
        await api('surrender', { match: battle.online.id });
        if (battle.game !== game || game.winner !== null) return;
        battle.online.revision += 1;
      }
      E.surrender(game, battle.mode === 'bot' ? 0 : isOnline(battle.mode) ? battle.side : E.active(game));
      endMatch();
    });
    $('#queue-cancel').addEventListener('click', leaveQueue);
    $('#reset-stats-open')?.addEventListener('click', openResetStats);
    $('#reset-stats-no')?.addEventListener('click', () => { closeResetStats(); $('#reset-stats-open').focus(); });
    $('#reset-stats-yes')?.addEventListener('click', resetStats);
    $('#private-search').addEventListener('input', event => searchPlayers(event.target.value));
    document.querySelector('#modes [data-mode="private"]').addEventListener('click', () => { online.players = null; searchPlayers(); });
    showOnlineState();
    $('#surrender-cancel').addEventListener('click', () => $('#surrender-confirm').close());
    $('#end-trial').addEventListener('click', chooseTrial);
    $('#end-continue').addEventListener('click', () => {
      const tournament = battle.online?.competition?.tournament;
      if (!tournament) return backToSelect();
      location.href = '/fantasy/tournaments?tournament=' + encodeURIComponent(tournament);
    });
    if (ADMIN_UNLOCK.admin) $('#ff-compose-news-link').hidden = false;
    $('#open-news').addEventListener('click', () => {
      $('#news-dialog').showModal();
      window.FFArenaNewsPosts?.refresh().then(renderNews);
    });
    $('#barrett-summon-form').addEventListener('submit', equipBarrettSummon);
    $('#open-missions').addEventListener('click', () => { renderMissions(); $('#missions-dialog').showModal(); });
    const linkedMission = new URLSearchParams(location.search).get('mission');
    if (['fat-chocobo', 'anger-of-the-land', 'astos'].includes(linkedMission)) {
      $('#open-missions').click();
      document.getElementById(`mission-${linkedMission}`)?.scrollIntoView({ block: 'center' });
    }
    document.querySelectorAll('dialog [data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && battle.picking) { battle.picking = null; sfx('cancel'); renderBattle(); return; }
      // Esc with nothing being aimed takes back the newest skill picked this turn (not while typing or in a window).
      if (event.key === 'Escape' && !event.repeat && !$('#battle').hidden && !event.target.closest?.('input, textarea, select')) takeBackLatest();
    });
    $('#pb-confirm').addEventListener('click', pressReady);
    watchDoubleTap();
    watchDialogDoubleTap();
    document.addEventListener('dragstart', event => {
      if (event.target instanceof HTMLImageElement) event.preventDefault();
    });
    // Phones: the music and sound controls open in their own window (the Selected Move box keeps its room).
    $('#pb-sound-open')?.addEventListener('click', () => $('#sound-dialog').showModal());
    $('#pb-view-ally').addEventListener('click', () => { battle.view = 'ally'; renderBattle(); });
    $('#pb-view-enemy').addEventListener('click', () => { battle.view = 'enemy'; renderBattle(); });
    const menuDo = button => () => { $('#pb-menu').close(); $(button).click(); };
    $('#pb-exchange').addEventListener('click', menuDo('#open-exchange'));
    $('#pb-log').addEventListener('click', menuDo('#open-log'));
    $('#pb-surrender').addEventListener('click', menuDo('#surrender'));
    // Classic layout: its buttons do what the battle's own buttons do. The layout switch is on character select and in
    // the battle menu (and the classic layout's own Modern Layout button).
    $('#cl-ready').addEventListener('click', pressReady);
    $('#cl-exchange').addEventListener('click', openExchange);
    $('#pb-exchange-btn').addEventListener('click', openExchange);
    $('#cl-surrender').addEventListener('click', () => $('#surrender').click());
    $('#cl-log').addEventListener('click', () => $('#open-log').click());
    $('#cl-layout').addEventListener('click', () => setLayout('modern'));
    $('#cl-sound-open').addEventListener('click', () => $('#sound-dialog').showModal());
    $('#pb-layout').addEventListener('click', () => { $('#pb-menu').close(); setLayout(layout === 'classic' ? 'modern' : 'classic'); });
    document.querySelectorAll('.ff-layout-pick [data-layout]').forEach(button => button.addEventListener('click', () => setLayout(button.dataset.layout)));
    window.FFAppearance?.init(() => online.me?.avatarUrl, async image => {
      const result = await api('avatar', { image });
      if (!result.ok) throw new Error(result.body.error || 'Your avatar could not be saved.');
      const { avatarUrl } = result.body;
      if (online.me) online.me.avatarUrl = avatarUrl;
      renderPlayerCard();
      return avatarUrl;
    });
    // Show or hide the battlefield: on character select, in the battle menu and in the classic layout's menu box.
    $('#pb-field').addEventListener('click', () => { $('#pb-menu').close(); setHideField(!hideField); });
    $('#cl-field').addEventListener('click', () => setHideField(!hideField));
    document.querySelectorAll('.ff-layout-pick [data-field]').forEach(button => button.addEventListener('click', () => setHideField(button.dataset.field === 'hide')));
    applyLayout();
    fx(() => window.BattleFX?.ready?.());
    tryMade();
  }

  /**
   * ?try=<entry>: a practice battle with a character from the character maker as it was last saved (maker.js), before it
   * is launched. It joins this page's roster only (a Rework stands in for the character it reworks), on your team.
   */
  async function tryMade() {
    const id = new URLSearchParams(location.search).get('try');
    if (!id) return;
    try {
      const approval = id.startsWith('approval-');
      const response = await fetch(approval ? 'maker/approval' : `maker/entries/${encodeURIComponent(id)}`, { credentials: 'same-origin', cache: 'no-store' });
      const json = await response.json();
      const entry = approval ? json.entries?.find(item => item.fighter?.id === id.slice('approval-'.length)) : json.entry;
      const fighter = entry?.fighter;
      if (!response.ok || !fighter || (entry.privateReview && !isPrivateFighter(fighter.id))) {
        throw new Error(json.error || 'That character could not be loaded.');
      }
      const art = entry.art || {};
      const made = JSON.parse(JSON.stringify(fighter));
      if (art.portrait) made.portrait = art.portrait;
      if (art.render) made.render = art.render;
      delete made.mission;
      previewIds.add(made.id);
      const at = roster.findIndex(other => other.id === made.id);
      if (at >= 0) roster[at] = made; else roster.push(made);
      byId.set(made.id, made);
      pick.team = [made.id, ...roster.filter(other => other.id !== made.id && !isPrivateFighter(other.id) && !isLocked(other)).slice(0, 2).map(other => other.id)];
      pick.mode = 'bot';
      startMatch();
    } catch (error) {
      window.alert(`Try it: ${error.message}`);
    }
  }

  window.FFArena = { battle, pick, startMatch, renderBattle, missions: () => missionState };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
