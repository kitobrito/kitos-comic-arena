'use strict';

/* Final Fantasy Arena character Win Rates page (winrates.html, served at /final-fantasy/win-rates to administrators
 * and invited testers, kito Dec 29). Reads winrates/data (winrates.cjs) and lists every character with their battles,
 * wins, losses and win rate, in two views: battles against other players only, and every battle with bots included.
 * Sort by win rate, battles or name. Characters with no battles yet sit at the bottom. */
(function () {
  var H = window.FFHome;
  var data = window.FFArenaRoster || { roster: [], aether: {} };
  var box = document.getElementById('ff-wr');
  if (!box) return;
  var ROOT = '/final-fantasy-arena/';
  var CHARACTERS = '/final-fantasy/characters';
  var VIEWS = [['players', 'Against players'], ['all', 'Bots and players']];
  var SORTS = [['rate', 'Win rate'], ['battles', 'Battles'], ['name', 'Name']];
  var params = new URLSearchParams(location.search);
  var state = {
    view: params.get('view') === 'all' ? 'all' : 'players',
    sort: ['battles', 'name'].indexOf(params.get('sort')) !== -1 ? params.get('sort') : 'rate',
    result: null,
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function art(src) { return H ? H.art(src) : (/^(\/|https?:)/.test(src) ? src : ROOT + src); }
  function fighterOf(id) { return data.roster.find(function (fighter) { return fighter.id === id; }) || null; }
  function rateOf(entry) { return entry.battles ? entry.wins / entry.battles : 0; }
  function percent(entry) { return entry.battles ? (rateOf(entry) * 100).toFixed(1) + '%' : '–'; }
  function plural(count, word) { return count + ' ' + word + (count === 1 ? '' : /s$/.test(word) ? 'es' : 's'); }
  function formatDate(iso) {
    return new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }

  function remember() {
    var url = new URL(location.href);
    url.searchParams.set('view', state.view);
    if (state.sort === 'rate') url.searchParams.delete('sort'); else url.searchParams.set('sort', state.sort);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  function pickRow(label, options, current, onPick) {
    var row = el('div', 'ff-wr-pick');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    row.appendChild(el('span', 'ff-wr-pick-label', label));
    options.forEach(function (option) {
      var button = el('button', 'ff-chars-button', option[1]);
      button.type = 'button';
      button.dataset.value = option[0];
      button.setAttribute('aria-pressed', String(option[0] === current));
      button.addEventListener('click', function () { onPick(option[0]); });
      row.appendChild(button);
    });
    return row;
  }

  function sorted(characters) {
    var view = state.view;
    return characters.slice().sort(function (a, b) {
      var x = a[view];
      var y = b[view];
      // Characters with no battles in this view go last, by name.
      if (!x.battles !== !y.battles) return x.battles ? -1 : 1;
      var nameA = (fighterOf(a.id) || { name: a.id }).name;
      var nameB = (fighterOf(b.id) || { name: b.id }).name;
      if (state.sort === 'name' || !x.battles) return nameA.localeCompare(nameB);
      if (state.sort === 'battles') return y.battles - x.battles || rateOf(y) - rateOf(x) || nameA.localeCompare(nameB);
      return rateOf(y) - rateOf(x) || y.battles - x.battles || nameA.localeCompare(nameB);
    });
  }

  function characterRow(entry, place) {
    var fighter = fighterOf(entry.id);
    var numbers = entry[state.view];
    var row = el('a', 'ff-wr-row' + (numbers.battles ? '' : ' is-empty'));
    row.href = CHARACTERS + '?character=' + encodeURIComponent(entry.id);
    row.dataset.character = entry.id;
    row.appendChild(el('span', 'ff-wr-place', numbers.battles ? String(place) : ''));
    var face = el('img', 'ff-wr-face');
    face.alt = '';
    face.loading = 'lazy';
    if (fighter && fighter.portrait) face.src = art(fighter.portrait);
    row.appendChild(face);
    var who = el('span', 'ff-wr-who');
    who.appendChild(el('span', 'ff-wr-name', fighter ? fighter.name : entry.id));
    var bar = el('span', 'ff-wr-bar');
    var fill = el('i', 'ff-wr-fill');
    fill.style.width = (numbers.battles ? Math.round(rateOf(numbers) * 100) : 0) + '%';
    bar.appendChild(fill);
    who.appendChild(bar);
    who.appendChild(el('span', 'ff-wr-record', numbers.battles
      ? plural(numbers.battles, 'battle') + ' · ' + plural(numbers.wins, 'win') + ' · ' + plural(numbers.losses, 'loss')
      : 'No battles yet'));
    row.appendChild(who);
    var rate = el('span', 'ff-wr-rate', percent(numbers));
    row.appendChild(rate);
    row.setAttribute('aria-label', (fighter ? fighter.name : entry.id) + ': ' + (numbers.battles
      ? percent(numbers) + ' win rate, ' + numbers.wins + ' wins and ' + numbers.losses + ' losses in ' + plural(numbers.battles, 'battle')
      : 'no battles yet'));
    return row;
  }

  function draw() {
    var result = state.result;
    var nodes = [];
    var tools = el('div', 'ff-wr-tools');
    tools.appendChild(pickRow('Show', VIEWS, state.view, function (value) { state.view = value; remember(); draw(); }));
    tools.appendChild(pickRow('Sort by', SORTS, state.sort, function (value) { state.sort = value; remember(); draw(); }));
    nodes.push(tools);
    var battles = result.battles[state.view];
    var summary = el('p', 'ff-wr-summary');
    if (!result.battles.all) {
      summary.textContent = 'No battles saved yet. Battles are counted from this update on.';
    } else {
      summary.textContent = (state.view === 'players'
        ? plural(battles, 'battle') + ' against other players'
        : plural(battles, 'battle') + ' with bots and players')
        + (result.since ? ' since ' + formatDate(result.since) + '.' : '.');
    }
    nodes.push(summary);
    var list = el('div', 'ff-wr-list');
    list.setAttribute('role', 'list');
    var place = 0;
    sorted(result.characters).forEach(function (entry) {
      if (entry[state.view].battles) place += 1;
      var row = characterRow(entry, place);
      row.setAttribute('role', 'listitem');
      list.appendChild(row);
    });
    nodes.push(list);
    box.replaceChildren.apply(box, nodes);
  }

  fetch(ROOT + 'winrates/data', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        if (!response.ok) throw new Error(body.error || 'The win rates could not load.');
        return body;
      });
    })
    .then(function (body) { state.result = body; draw(); })
    .catch(function (error) { box.replaceChildren(el('p', 'ff-wr-summary', error.message || 'The win rates could not load.')); });

  window.FFWinRates = { state: state, draw: draw, sorted: sorted };
}());
