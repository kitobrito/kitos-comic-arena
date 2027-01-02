'use strict';

/* Fantasy Arena profiles (/fantasy/profile). With ?player=NAME it shows that player's profile (kito, Dec 31: anyone
 * can open another player's profile by clicking their name); with no name, your own. Profiles come from social.cjs:
 * rank, level and current stats, accolades, most used characters, guild, and teams (shown to others only if the
 * player chose to). Your own also has your recent matches, players near your level and your buddy list. */
(() => {
  const root = '/fantasy-arena/';
  const $ = id => document.getElementById(id);
  const modes = { ranked: 'Ranked', quick: 'Quick', private: 'Private', practice: 'Practice' };
  const number = new Intl.NumberFormat();
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const roster = new Map((window.FFArenaRoster?.roster || []).map(fighter => [fighter.id, fighter]));
  const asset = src => src.startsWith('art/') ? root + src : src;
  const streak = count => count === 0 ? '0' : `${Math.abs(count)} ${count > 0 ? 'W' : 'L'}`;
  const wanted = new URLSearchParams(location.search).get('player') || '';
  const profileHref = name => '/fantasy/profile?player=' + encodeURIComponent(name);
  const guildHref = name => '/fantasy/guilds?name=' + encodeURIComponent(name);
  let data = null;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(href, text, className) {
    const node = element('a', text, className);
    node.href = href;
    return node;
  }
  function button(text, onClick, className) {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }
  function picture(src, alt = '') {
    const img = element('img');
    img.alt = alt;
    img.src = asset(src);
    return img;
  }
  function metric(label, value) {
    const row = element('div');
    row.append(element('dt', label), element('dd', value));
    return row;
  }
  async function send(path, body) {
    const response = await fetch(root + path, { method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'That didn\'t work. Try again.');
    return result;
  }
  async function getJson(path) {
    const response = await fetch(root + path, { credentials: 'same-origin', cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || 'Unavailable'), { status: response.status });
    return result;
  }

  function hero(player, guild) {
    $('profile-avatar').src = asset(player.avatarUrl || 'art/avatar-player.png');
    $('open-avatar').hidden = !data.self || !window.FFAppearance;
    $('profile-hat').src = root + 'art/rank-hats/' + encodeURIComponent(player.hat || 'adventurer') + '.png';
    $('profile-name').textContent = player.name;
    document.title = (data.self ? 'Your Profile' : `${player.name}'s Profile`) + ' · Fantasy Arena';
    $('profile-rank').textContent = `${player.rank} · Level ${player.level}`;
    $('profile-exp-bar').value = player.nextLevelAt ? player.percent : 100;
    $('profile-exp').textContent = player.nextLevelAt
      ? `${number.format(player.experience)} EXP · ${number.format(player.toNextLevel)} to next level`
      : `${number.format(player.experience)} EXP · Max level`;
    const line = $('profile-guild');
    if (guild) {
      line.replaceChildren('Guild ', link(guildHref(guild.name), (guild.abbreviation ? `[${guild.abbreviation}] ` : '') + guild.name),
        ` · ${guild.role}`);
    } else {
      line.replaceChildren(data.self ? 'Not in a guild. ' : 'Not in a guild.');
      if (data.self) line.append(link('/fantasy/guilds', 'Find or start a guild'));
    }
    const presence = $('profile-presence');
    presence.textContent = data.self ? '' : player.inBattle ? 'In battle' : player.online ? 'Online' : 'Offline';
    presence.className = 'profile-presence' + (player.online ? ' is-online' : '');
    buddyAction();
  }

  // Add buddy / Request sent / Accept / Buddies, for another player's profile.
  function buddyAction() {
    const box = $('profile-buddy-action');
    const name = data.player.name;
    const act = (path, next) => async () => {
      box.querySelectorAll('button').forEach(node => { node.disabled = true; });
      try {
        const result = await send(path, { name });
        data.buddy = result.status || next;
      } catch (error) {
        box.append(element('span', error.message, 'profile-error'));
        return;
      }
      buddyAction();
    };
    if (data.self) { box.replaceChildren(); return; }
    const views = {
      none: () => [button('Add buddy', act('social/buddies/request', 'sent'), 'profile-button')],
      sent: () => [element('span', 'Buddy request sent'), button('Cancel', act('social/buddies/remove', 'none'), 'profile-button is-quiet')],
      received: () => [element('span', `${name} asked to be buddies`), button('Accept', act('social/buddies/accept', 'buddies'), 'profile-button'),
        button('No thanks', act('social/buddies/remove', 'none'), 'profile-button is-quiet')],
      buddies: () => [element('span', '★ Buddies', 'profile-buddy-badge'), button('Remove buddy', () => {
        if (window.confirm(`Remove ${name} from your buddies?`)) act('social/buddies/remove', 'none')();
      }, 'profile-button is-quiet')],
    };
    box.replaceChildren(...(views[data.buddy] || views.none)());
  }

  function stats(player) {
    const games = player.wins + player.losses;
    $('profile-stats').replaceChildren(
      metric('Ladder', player.position ? '#' + number.format(player.position) : 'Unranked'),
      metric('Level', number.format(player.level)),
      metric('Wins', number.format(player.wins)),
      metric('Losses', number.format(player.losses)),
      metric('Win rate', games ? `${Math.round(player.wins * 100 / games)}%` : '—'),
      metric('Current streak', streak(player.streak)),
    );
    const peak = player.peak || {};
    $('profile-accolades').replaceChildren(
      metric('Top win streak', number.format(player.bestStreak || 0)),
      metric('Top level', number.format(peak.level || player.level)),
      metric('Top ladder spot', peak.position ? '#' + number.format(peak.position) : '—'),
      metric('Top rank', peak.rank || player.rank),
    );
  }

  function characters(list) {
    const status = $('profile-characters-status');
    status.hidden = Boolean(list.length);
    status.textContent = data.self ? 'Your most used characters show here after your first battle.' : 'No battles yet.';
    $('profile-characters').replaceChildren(...list.map(entry => {
      const fighter = roster.get(entry.id);
      const name = fighter?.name || entry.id;
      const item = element('li', null, 'profile-character');
      const card = link('/fantasy/characters?character=' + encodeURIComponent(entry.id), null, 'profile-character-link');
      card.append(picture(fighter?.portrait || 'art/avatar-player.png', ''), element('strong', name),
        element('span', `${number.format(entry.battles)} ${entry.battles === 1 ? 'battle' : 'battles'} · ${Math.round(entry.wins * 100 / Math.max(1, entry.battles))}% wins`));
      item.append(card);
      return item;
    }));
  }

  function team(ids, label) {
    const box = element('div', null, 'profile-match-team');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    for (const id of ids || []) {
      const fighter = roster.get(id);
      const name = fighter?.name || id;
      const img = picture(fighter?.portrait || 'art/avatar-player.png', name);
      img.title = name;
      box.append(img);
    }
    return box;
  }
  function teams(info) {
    const box = $('profile-teams');
    const parts = [];
    const name = data.player.name;
    const currentTitle = element('h3', 'Current team');
    if (info.current) {
      const row = element('div', null, 'profile-team-row');
      row.append(team(info.current.team, 'Current team'), element('span', `Used in their latest battle${info.current.mode ? ' (' + (modes[info.current.mode] || info.current.mode) + ')' : ''}`
        .replace('their', data.self ? 'your' : 'their')));
      parts.push(currentTitle, row);
    } else {
      parts.push(currentTitle, element('p', data.self ? 'Play a battle to see it here.'
        : info.hidden.current ? `${name} keeps their current team hidden.` : 'No battles yet.', 'profile-note'));
    }
    const topTitle = element('h3', 'Most used teams');
    if (info.top) {
      parts.push(topTitle);
      if (!info.top.length) parts.push(element('p', 'No battles yet.', 'profile-note'));
      for (const entry of info.top) {
        const row = element('div', null, 'profile-team-row');
        row.append(team(entry.team, 'Team'), element('span', `${number.format(entry.battles)} ${entry.battles === 1 ? 'battle' : 'battles'} · ${number.format(entry.wins)} W · ${number.format(entry.battles - entry.wins)} L`));
        parts.push(row);
      }
    } else {
      parts.push(topTitle, element('p', info.hidden.top ? `${name} keeps their most used teams hidden.` : 'No battles yet.', 'profile-note'));
    }
    box.replaceChildren(...parts);
    const form = $('profile-privacy');
    form.hidden = !data.self;
    if (data.self) {
      form.elements.showTopTeams.checked = data.privacy.showTopTeams;
      form.elements.showCurrentTeam.checked = data.privacy.showCurrentTeam;
    }
  }

  function records(list) {
    $('profile-records').replaceChildren(...['quick', 'private', 'practice'].map(mode => {
      const record = list?.[mode] || { wins: 0, losses: 0 };
      return metric(modes[mode], list ? `${number.format(record.wins)} W · ${number.format(record.losses)} L` : '—');
    }));
  }

  function matchRow(match) {
    const row = element('li', null, 'profile-match');
    const details = element('div', null, 'profile-match-main');
    // Opponents stay plain text: a stand-in player's name has no profile, and a link would show who was one.
    const opponent = match.computer && match.mode === 'practice' ? 'Computer' : match.opponent;
    const timestamp = new Date(match.endedAt);
    const meta = element('p', modes[match.mode]);
    if (match.endedAt && Number.isFinite(timestamp.getTime())) {
      const time = element('time', date.format(timestamp));
      time.dateTime = timestamp.toISOString();
      meta.append(' · ', time);
    }
    details.append(element('strong', `vs. ${opponent}`), meta);
    row.append(element('b', match.won ? 'Win' : 'Loss', 'profile-outcome' + (match.won ? '' : ' is-loss')),
      details, team(match.team, 'Your characters'), team(match.enemyTeam, 'Opponent’s characters'));
    return row;
  }
  function history(info) {
    $('profile-matches-window').hidden = false;
    const status = $('profile-matches-status');
    if (!info || !info.matches.length) {
      status.textContent = info ? 'Your finished Arena matches will appear here.' : 'Match history is temporarily unavailable.';
      status.hidden = false;
    }
    $('profile-matches').replaceChildren(...(info?.matches || []).map(matchRow));
  }
  function peers(list) {
    $('profile-similar-window').hidden = false;
    $('profile-similar').replaceChildren(...list.map(player => {
      const row = element('li', null, 'profile-peer');
      const text = element('div');
      text.append(link(profileHref(player.name), player.name, 'profile-name-link'), element('p', `${player.rank} · Lv ${player.level}`));
      if (player.online) text.append(element('span', 'Online', 'profile-online'));
      row.append(picture(player.avatarUrl || 'art/avatar-player.png'), text);
      return row;
    }));
    if (!list.length) $('profile-similar').append(element('li', 'No other players to suggest yet.'));
  }

  // Your buddy list: buddies (online first), requests for you to answer, and the ones you sent.
  async function buddies() {
    $('buddies').hidden = false;
    const box = $('profile-buddies');
    let list;
    try { list = await getJson('social/buddies'); } catch { box.replaceChildren(element('p', 'Your buddies could not be loaded.', 'profile-note')); return; }
    const answer = (path, name) => async () => {
      try { await send(path, { name }); } catch (error) { $('profile-buddies-status').textContent = error.message; }
      buddies();
    };
    const parts = [];
    if (list.received.length) {
      parts.push(element('h3', 'Buddy requests'));
      const ul = element('ul', null, 'profile-list');
      for (const request of list.received) {
        const row = element('li', null, 'profile-peer');
        const text = element('div');
        text.append(link(profileHref(request.name), request.name, 'profile-name-link'), element('p', 'Wants to be your buddy'));
        const tools = element('div', null, 'profile-row-buttons');
        tools.append(button('Accept', answer('social/buddies/accept', request.name), 'profile-button'),
          button('No thanks', answer('social/buddies/remove', request.name), 'profile-button is-quiet'));
        row.append(text, tools);
        ul.append(row);
      }
      parts.push(ul);
    }
    parts.push(element('h3', `Your buddies (${list.buddies.length})`));
    const ul = element('ul', null, 'profile-list');
    for (const buddy of list.buddies) {
      const row = element('li', null, 'profile-peer');
      const text = element('div');
      text.append(link(profileHref(buddy.name), buddy.name, 'profile-name-link'), element('p', `${buddy.rank} · Lv ${buddy.level}${buddy.guild ? ' · ' + buddy.guild : ''}`),
        element('span', buddy.inBattle ? 'In battle' : buddy.online ? 'Online' : 'Offline', buddy.online ? 'profile-online' : 'profile-offline'));
      row.append(picture(buddy.avatarUrl || 'art/avatar-player.png'), text);
      ul.append(row);
    }
    if (!list.buddies.length) ul.append(element('li', 'No buddies yet. Add a player by name, or press Add buddy on their profile.', 'profile-note'));
    parts.push(ul);
    if (list.sent.length) {
      parts.push(element('h3', 'Requests you sent'));
      const sent = element('ul', null, 'profile-list');
      for (const request of list.sent) {
        const row = element('li', null, 'profile-peer');
        const text = element('div');
        text.append(link(profileHref(request.name), request.name, 'profile-name-link'), element('p', 'Waiting for their answer'));
        row.append(text, button('Cancel', answer('social/buddies/remove', request.name), 'profile-button is-quiet'));
        sent.append(row);
      }
      parts.push(sent);
    }
    box.replaceChildren(...parts);
  }

  $('profile-buddy-add').addEventListener('submit', async event => {
    event.preventDefault();
    const input = $('profile-buddy-name');
    const status = $('profile-buddies-status');
    try {
      const result = await send('social/buddies/request', { name: input.value.trim() });
      status.textContent = result.status === 'buddies' ? 'You are buddies now.' : 'Buddy request sent.';
      input.value = '';
    } catch (error) { status.textContent = error.message; }
    buddies();
  });
  $('profile-privacy').addEventListener('change', async () => {
    const form = $('profile-privacy');
    const status = $('profile-privacy-status');
    status.textContent = 'Saving…';
    try {
      const result = await send('social/privacy', { showTopTeams: form.elements.showTopTeams.checked, showCurrentTeam: form.elements.showCurrentTeam.checked });
      data.privacy = result.privacy;
      status.textContent = 'Saved.';
    } catch (error) {
      status.textContent = error.message;
      form.elements.showTopTeams.checked = data.privacy.showTopTeams;
      form.elements.showCurrentTeam.checked = data.privacy.showCurrentTeam;
    }
  });

  window.FFAppearance?.wireAvatar(
    () => $('profile-avatar').src,
    async image => {
      if (!data?.self) throw new Error('Open your own profile to change your avatar.');
      const avatarUrl = await window.FFAppearance.saveAvatarImage(image);
      data.player.avatarUrl = avatarUrl;
      const src = asset(avatarUrl || 'art/avatar-player.png');
      $('profile-avatar').src = src;
      return src;
    }
  );

  async function load() {
    try {
      data = await getJson('social/player' + (wanted ? '?name=' + encodeURIComponent(wanted) : ''));
      hero(data.player, data.guild);
      stats(data.player);
      characters(data.characters);
      teams(data.teams);
      records(data.records);
      // Another player's profile has no matches or buddies column.
      document.querySelector('.profile-columns').classList.toggle('is-single', !data.self);
      $('profile-status').hidden = true;
      $('profile-content').hidden = false;
      if (data.self) {
        buddies();
        // Your recent matches and players near your level (matchmaking.cjs GET /profile).
        getJson('api/profile').then(own => { history(own.history); peers(own.similar); }).catch(() => history(null));
      }
    } catch (error) {
      const status = $('profile-status');
      if (error.status === 404) { status.textContent = 'No Fantasy Arena player has that name.'; return; }
      const retry = element('button', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => { status.textContent = 'Loading the profile…'; load(); });
      status.replaceChildren('The profile could not be loaded. ', retry);
    }
  }
  load();
})();
