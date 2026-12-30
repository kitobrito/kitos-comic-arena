'use strict';

(() => {
  const root = '/fantasy-arena/';
  const $ = id => document.getElementById(id);
  const modes = { ranked: 'Ranked', quick: 'Quick', private: 'Private', practice: 'Practice' };
  const number = new Intl.NumberFormat();
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const roster = new Map((window.FFArenaRoster?.roster || []).map(fighter => [fighter.id, fighter]));
  const asset = src => src.startsWith('art/') ? root + src : src;
  const streak = count => count === 0 ? '0' : `${Math.abs(count)} ${count > 0 ? 'W' : 'L'}`;
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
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
  function ranked(me) {
    $('profile-avatar').src = asset(me.avatarUrl || 'art/avatar-player.png');
    $('profile-hat').src = root + 'art/rank-hats/' + encodeURIComponent(me.hat) + '.png';
    $('profile-name').textContent = me.name;
    $('profile-rank').textContent = `${me.rank} · Level ${me.level}`;
    $('profile-exp-bar').value = me.nextLevelAt ? me.percent : 100;
    $('profile-exp').textContent = me.nextLevelAt
      ? `${number.format(me.experience)} EXP · ${number.format(me.toNextLevel)} to next level`
      : `${number.format(me.experience)} EXP · Max level`;
    const games = me.wins + me.losses;
    $('profile-stats').replaceChildren(
      metric('Ladder', me.position ? '#' + number.format(me.position) : 'Unranked'),
      metric('Matches', number.format(games)),
      metric('Wins', number.format(me.wins)),
      metric('Losses', number.format(me.losses)),
      metric('Win rate', games ? `${Math.round(me.wins * 100 / games)}%` : '—'),
      metric('Current streak', streak(me.streak)),
      metric('Best win streak', number.format(me.bestStreak)),
    );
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
  function matchRow(match) {
    const row = element('li', null, 'profile-match');
    const details = element('div', null, 'profile-match-main');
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
  function history(data) {
    const status = $('profile-matches-status');
    if (!data || !data.matches.length) {
      status.textContent = data ? 'Your finished Arena matches will appear here.' : 'Match history is temporarily unavailable.';
      status.hidden = false;
    }
    $('profile-matches').replaceChildren(...(data?.matches || []).map(matchRow));
    $('profile-records').replaceChildren(...['quick', 'private', 'practice'].map(mode => {
      const record = data?.records[mode] || { wins: 0, losses: 0 };
      return metric(modes[mode], data ? `${number.format(record.wins)} W · ${number.format(record.losses)} L` : '—');
    }));
  }
  function peers(data) {
    const list = $('profile-similar');
    list.replaceChildren(...data.map(player => {
      const row = element('li', null, 'profile-peer');
      const text = element('div');
      text.append(element('strong', player.name), element('p', `${player.rank} · Lv ${player.level}`));
      if (player.online) text.append(element('span', 'Online', 'profile-online'));
      row.append(picture(player.avatarUrl || 'art/avatar-player.png'), text);
      return row;
    }));
    if (!data.length) list.append(element('li', 'No other players to suggest yet.'));
  }
  async function load() {
    try {
      const response = await fetch(root + 'api/profile', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      ranked(data.me);
      history(data.history);
      peers(data.similar);
      $('profile-status').hidden = true;
      $('profile-content').hidden = false;
    } catch {
      const status = $('profile-status');
      const retry = element('button', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => { status.textContent = 'Loading your profile…'; load(); });
      status.replaceChildren('Your profile could not be loaded. ', retry);
    }
  }
  load();
})();
