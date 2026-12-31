/* Arena Chat (kito, Dec 31): the Chat button and its overlay, shared by Pokémon, Fantasy, Comic and Shinobi Arena.
   The server (arena-chat.cjs) decides everything that matters: who you are, which rooms you can read, mutes, bans
   and what moderators may do. This file only shows it. All text is put on the page as text, never as HTML.
   Load with <script src="/scripts/arena-chat.js" data-arena="comic|pokemon|shinobi|fantasy|auto" defer>. */
(function () {
  'use strict';
  if (window.ArenaChat) return;

  var script = document.currentScript;
  var config = (script && script.dataset) || {};
  var STORE_KEY = 'arenaChat.v1';
  var ROLE_LABEL = { admin: 'ADMIN', mod: 'MOD' };
  var ARENA_LABEL = { pokemon: 'Pokémon', fantasy: 'Fantasy', comic: 'Comic', shinobi: 'Shinobi' };

  function arenaOfPage() {
    var declared = String(config.arena || 'auto').toLowerCase();
    if (ARENA_LABEL[declared]) return declared;
    var fromBody = document.body && document.body.dataset ? String(document.body.dataset.pageArena || '').toLowerCase() : '';
    if (ARENA_LABEL[fromBody]) return fromBody;
    var fromUrl = new URLSearchParams(location.search).get('arena');
    if (ARENA_LABEL[fromUrl]) return fromUrl;
    try { return localStorage.getItem('comicArenaMode') === 'pokemon' ? 'pokemon' : 'comic'; } catch (e) { return 'comic'; }
  }

  // ---- small helpers -------------------------------------------------------------------------------------
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function button(className, text, label) {
    var node = el('button', className, text);
    node.type = 'button';
    if (label) node.setAttribute('aria-label', label);
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function hue(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }
  function avatar(name, size) {
    var node = el('span', 'ac-avatar' + (size ? ' ac-avatar-' + size : ''), (name || '?').charAt(0).toUpperCase());
    node.style.background = 'hsl(' + hue(name || '?') + ' 45% 42%)';
    node.setAttribute('aria-hidden', 'true');
    return node;
  }
  function roleTag(role) {
    return ROLE_LABEL[role] ? el('span', 'ac-role-tag ac-role-' + role, ROLE_LABEL[role]) : null;
  }
  function when(ms) {
    if (!ms) return '';
    var date = new Date(ms);
    var today = new Date();
    var time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (date.toDateString() === today.toDateString()) return 'Today at ' + time;
    var yesterday = new Date(today.getTime() - 86400000);
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday at ' + time;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' }) + ' ' + time;
  }
  function until(sanction) {
    if (!sanction) return '';
    return sanction.permanent ? 'permanently' : 'until ' + when(sanction.endsAt);
  }
  function remember() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ open: state.open, channel: state.channel })); } catch (e) { /* private mode */ }
  }
  function recall() {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  // ---- state -----------------------------------------------------------------------------------------------
  var saved = recall();
  var state = {
    arena: arenaOfPage(), ws: null, connected: false, retry: 0, stopped: false, me: null, channels: [], durations: [],
    emojis: [], limits: {}, ban: null, mute: null, appeal: null, members: [], match: null, channel: saved.channel || null,
    open: Boolean(saved.open), messages: {}, loaded: {}, unread: {}, pending: {}, appeals: [], log: [], card: null,
    lastMatchChannel: null,
    // Buddy list (shared with Fantasy Arena's profiles) and direct messages.
    buddies: { buddies: [], received: [], sent: [], dmSetting: 'all' }, dms: [], dmInfo: {}, newDmOpen: false, readSent: {},
  };
  var ui = {};

  // ---- building the overlay --------------------------------------------------------------------------------
  function build() {
    ui.launch = button('ac-launch', '', 'Open chat');
    ui.launch.appendChild(el('span', 'ac-launch-icon', '💬'));
    ui.launch.appendChild(el('span', 'ac-launch-text', 'Chat'));
    ui.badge = el('span', 'ac-badge');
    ui.badge.hidden = true;
    ui.launch.appendChild(ui.badge);
    ui.launch.addEventListener('click', function () { setOpen(!state.open); });

    ui.overlay = el('div', 'ac-overlay');
    ui.overlay.hidden = true;
    ui.overlay.setAttribute('role', 'dialog');
    ui.overlay.setAttribute('aria-modal', 'true');
    ui.overlay.setAttribute('aria-label', 'Arena Chat');
    ui.overlay.addEventListener('mousedown', function (event) { if (event.target === ui.overlay) setOpen(false); });

    ui.window = el('div', 'ac-window');
    ui.overlay.appendChild(ui.window);

    var rail = el('nav', 'ac-rail');
    rail.setAttribute('aria-label', 'Servers');
    var server = el('div', 'ac-server', 'AC');
    server.title = 'Arena Chat';
    rail.appendChild(server);
    rail.appendChild(el('div', 'ac-rail-line'));
    ui.window.appendChild(rail);

    ui.sidebar = el('aside', 'ac-sidebar');
    var serverName = el('header', 'ac-server-name');
    serverName.appendChild(el('span', '', 'Arena Chat'));
    ui.sidebar.appendChild(serverName);
    ui.channelList = el('nav', 'ac-channels');
    ui.channelList.setAttribute('aria-label', 'Channels');
    ui.sidebar.appendChild(ui.channelList);
    ui.mePanel = el('footer', 'ac-me');
    ui.sidebar.appendChild(ui.mePanel);
    ui.window.appendChild(ui.sidebar);

    ui.main = el('main', 'ac-main');
    var top = el('header', 'ac-top');
    ui.menuButton = button('ac-icon-button ac-menu', '☰', 'Channels');
    ui.menuButton.addEventListener('click', function () { toggleDrawer('channels'); });
    top.appendChild(ui.menuButton);
    ui.title = el('h2', 'ac-title');
    top.appendChild(ui.title);
    ui.topic = el('span', 'ac-topic');
    top.appendChild(ui.topic);
    ui.membersButton = button('ac-icon-button ac-members-toggle', '👥', 'Members');
    ui.membersButton.addEventListener('click', function () { toggleDrawer('members'); });
    top.appendChild(ui.membersButton);
    var close = button('ac-icon-button ac-close', '✕', 'Close chat');
    close.addEventListener('click', function () { setOpen(false); });
    top.appendChild(close);
    ui.main.appendChild(top);

    ui.status = el('div', 'ac-status');
    ui.status.setAttribute('role', 'status');
    ui.status.hidden = true;
    ui.main.appendChild(ui.status);
    ui.log = el('div', 'ac-log');
    ui.log.setAttribute('role', 'log');
    ui.log.setAttribute('aria-live', 'polite');
    ui.main.appendChild(ui.log);
    ui.panel = el('div', 'ac-panel');
    ui.panel.hidden = true;
    ui.main.appendChild(ui.panel);

    ui.composer = el('form', 'ac-composer');
    ui.composer.setAttribute('autocomplete', 'off');
    ui.emojiButton = button('ac-emoji-button', '😀', 'Emoji');
    ui.emojiButton.addEventListener('click', function () { ui.picker.hidden = !ui.picker.hidden; });
    ui.input = el('input', 'ac-input');
    ui.input.type = 'text';
    ui.input.maxLength = 300;
    ui.input.setAttribute('enterkeyhint', 'send');
    ui.sendButton = el('button', 'ac-send', 'Send');
    ui.sendButton.type = 'submit';
    ui.picker = el('div', 'ac-picker');
    ui.picker.hidden = true;
    ui.picker.setAttribute('role', 'listbox');
    ui.picker.setAttribute('aria-label', 'Emoji');
    ui.composer.appendChild(ui.emojiButton);
    ui.composer.appendChild(ui.input);
    ui.composer.appendChild(ui.sendButton);
    ui.composer.appendChild(ui.picker);
    ui.composer.addEventListener('submit', function (event) { event.preventDefault(); sendCurrent(); });
    ui.main.appendChild(ui.composer);
    ui.window.appendChild(ui.main);

    ui.members = el('aside', 'ac-members');
    ui.members.setAttribute('aria-label', 'Members');
    ui.window.appendChild(ui.members);

    ui.scrim = el('div', 'ac-scrim');
    ui.scrim.addEventListener('click', function () { toggleDrawer(null); });
    ui.window.appendChild(ui.scrim);

    ui.modal = el('div', 'ac-modal');
    ui.modal.hidden = true;
    ui.modal.addEventListener('mousedown', function (event) { if (event.target === ui.modal) closeCard(); });
    ui.overlay.appendChild(ui.modal);

    ui.toast = el('div', 'ac-toast');
    ui.toast.hidden = true;
    ui.toast.setAttribute('role', 'status');
    ui.overlay.appendChild(ui.toast);

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !state.open) return;
      if (!ui.modal.hidden) closeCard();
      else if (!ui.picker.hidden) ui.picker.hidden = true;
      else if (ui.window.dataset.drawer) toggleDrawer(null);
      else setOpen(false);
    });

    document.body.appendChild(ui.launch);
    document.body.appendChild(ui.overlay);
    hookLegacyChats();
    render();
  }

  // The battles' older chat boxes now open this chat instead (Comic and Pokémon's Chat tab, Shinobi's OPEN CHAT),
  // and so does any page button marked data-arena-chat-open (Fantasy Arena's CHAT button in its top bar).
  var LEGACY_TOGGLES = '[data-arena-chat-open], .match-chat-toggle, #shinobi-match-chat > summary, .bs-chat-closed';
  function hookLegacyChats() {
    document.documentElement.classList.add('ac-has-arena-chat');
    document.addEventListener('click', function (event) {
      var target = event.target && event.target.closest && event.target.closest(LEGACY_TOGGLES);
      if (!target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // A button inside a page's own menu window closes that window first, so the chat shows on top.
      var dialog = target.closest('dialog');
      if (dialog && dialog.open && typeof dialog.close === 'function') dialog.close();
      setOpen(true);
    }, true);
  }

  function toggleDrawer(name) {
    var current = ui.window.dataset.drawer || '';
    if (!name || current === name) delete ui.window.dataset.drawer;
    else ui.window.dataset.drawer = name;
  }

  function setOpen(open) {
    state.open = open;
    ui.overlay.hidden = !open;
    ui.launch.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('ac-open', open);
    remember();
    if (open) {
      if (!state.ws && !state.stopped) connect();
      markRead(state.channel);
      renderMessages(true);
      if (!state.ban && window.matchMedia('(min-width: 760px)').matches) setTimeout(function () { ui.input.focus(); }, 30);
    } else {
      toggleDrawer(null);
      ui.picker.hidden = true;
      closeCard();
    }
    renderBadge();
  }

  // ---- connection ------------------------------------------------------------------------------------------
  function connect() {
    if (state.stopped) return;
    var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/chat';
    var ws;
    try { ws = new WebSocket(url); } catch (e) { return scheduleReconnect(); }
    state.ws = ws;
    ws.addEventListener('open', function () {
      state.connected = true;
      state.retry = 0;
      ws.send(JSON.stringify({ type: 'hello', arena: state.arena }));
      render();
    });
    ws.addEventListener('message', function (event) {
      var data;
      try { data = JSON.parse(event.data); } catch (e) { return; }
      receive(data);
    });
    ws.addEventListener('close', function (event) {
      if (state.ws !== ws) return;
      state.ws = null;
      state.connected = false;
      if (event.code === 4001) { state.stopped = true; state.me = null; }
      render();
      scheduleReconnect();
    });
  }
  function scheduleReconnect() {
    if (state.stopped) return;
    state.retry += 1;
    if (state.retry > 12) { state.stopped = true; render(); return; }
    setTimeout(connect, Math.min(20000, 1000 * Math.pow(1.6, state.retry)));
  }
  function request(type, payload) {
    if (!state.ws || state.ws.readyState !== 1) { toast('Chat is reconnecting…'); return false; }
    var message = payload || {};
    message.type = type;
    state.ws.send(JSON.stringify(message));
    return true;
  }

  function receive(data) {
    switch (data.type) {
      case 'welcome':
        state.me = data.me;
        state.channels = data.channels || [];
        state.durations = data.durations || [];
        state.emojis = data.emojis || [];
        state.limits = data.limits || {};
        state.ban = data.ban;
        state.mute = data.mute;
        state.appeal = data.appeal;
        if (data.limits && data.limits.message) ui.input.maxLength = data.limits.message;
        buildPicker();
        if (!validChannel(state.channel)) state.channel = defaultChannel();
        loadChannel(state.channel);
        render();
        return;
      case 'match': {
        var previous = state.match && state.match.channel;
        state.match = data.channel ? { channel: data.channel, opponent: data.opponent, ended: data.ended } : null;
        if (state.match && state.match.channel !== previous && !data.ended && state.lastMatchChannel !== data.channel) {
          // A new battle opens on its private room.
          state.lastMatchChannel = data.channel;
          state.channel = data.channel;
          loadChannel(data.channel, true);
        } else if (!state.match && isMatch(state.channel)) {
          state.channel = defaultChannel();
          loadChannel(state.channel);
        }
        remember();
        render();
        return;
      }
      case 'history':
        state.messages[data.channel] = data.messages || [];
        state.loaded[data.channel] = true;
        if (data.channel === state.channel) renderMessages(true);
        return;
      case 'message': {
        var message = data.message;
        var list = state.messages[message.channel] || (state.messages[message.channel] = []);
        if (!list.some(function (entry) { return entry.id === message.id; })) list.push(message);
        if (list.length > 120) list.splice(0, list.length - 120);
        if (data.nonce) delete state.pending[data.nonce];
        var mine = state.me && message.username.toLowerCase() === state.me.username.toLowerCase();
        if (data.dm) noteConversation(message.channel, data.dm.with, message.at);
        if (!mine && (!state.open || message.channel !== state.channel || document.hidden)) {
          state.unread[message.channel] = (state.unread[message.channel] || 0) + 1;
        }
        if (message.channel === state.channel) renderMessages(mine || nearBottom());
        if (!mine && isDm(message.channel) && state.open && message.channel === state.channel && !document.hidden) sendRead(message.channel);
        renderChannels();
        renderBadge();
        return;
      }
      case 'buddies':
        state.buddies = data;
        renderMembers();
        renderChannels();
        return;
      case 'dms':
        state.dms = data.conversations || [];
        state.dms.forEach(function (entry) {
          state.dmInfo[entry.channel] = state.dmInfo[entry.channel] || { with: entry.with };
          state.dmInfo[entry.channel].with = entry.with;
          if (entry.unread && !(state.open && state.channel === entry.channel)) state.unread[entry.channel] = entry.unread;
        });
        if (isDm(state.channel) && !validChannel(state.channel)) { state.channel = defaultChannel(); loadChannel(state.channel); }
        render();
        return;
      case 'dm-opened':
        state.dmInfo[data.channel] = { with: data.with, canSend: data.canSend, note: data.note };
        noteConversation(data.channel, data.with, null);
        state.newDmOpen = false;
        closeCard();
        selectChannel(data.channel);
        return;
      case 'deleted': {
        var messages = state.messages[data.channel] || [];
        state.messages[data.channel] = messages.filter(function (entry) { return entry.id !== data.id; });
        if (data.channel === state.channel) renderMessages(false);
        return;
      }
      case 'presence':
        state.members = data.members || [];
        renderMembers();
        return;
      case 'sanction':
        state.ban = data.ban;
        state.mute = data.mute;
        state.appeal = data.appeal;
        render();
        return;
      case 'warned':
        toast('A moderator warned you (warning ' + data.number + '): ' + data.reason, 8000);
        if (!state.open) setOpen(true);
        return;
      case 'error':
        if (data.nonce && state.pending[data.nonce]) {
          ui.input.value = ui.input.value || state.pending[data.nonce];
          delete state.pending[data.nonce];
        }
        if (data.mute) { state.mute = data.mute; renderComposer(); }
        if (data.dm && ui.dmError) { ui.dmError.textContent = data.error; ui.dmError.hidden = false; return; }
        if (ui.cardError && !ui.modal.hidden) { ui.cardError.textContent = data.error; ui.cardError.hidden = false; }
        else toast(data.error);
        if (ui.panelError) { ui.panelError.textContent = data.error; ui.panelError.hidden = false; }
        return;
      case 'done':
        toast(data.summary || 'Done.');
        return;
      case 'user':
        state.card = data.user;
        renderCard();
        return;
      case 'appeals':
        state.appeals = data.appeals || [];
        if (state.channel === 'staff:appeals') renderPanel();
        renderChannels();
        return;
      case 'modlog':
        state.log = data.entries || [];
        if (state.channel === 'staff:log') renderPanel();
        return;
      case 'staff-changed':
        if (state.channel === 'staff:appeals' || data.appeals) request('appeals');
        if (state.channel === 'staff:log') request('modlog');
        return;
      default:
    }
  }

  // ---- channels --------------------------------------------------------------------------------------------
  function isMatch(channel) { return typeof channel === 'string' && channel.indexOf('match:') === 0; }
  function isDm(channel) { return typeof channel === 'string' && channel.indexOf('dm:') === 0; }
  function dmWith(channel) { return (state.dmInfo[channel] && state.dmInfo[channel].with) || 'player'; }
  // Keeps the conversation list in order as messages come and go.
  function noteConversation(channel, withName, at) {
    var found = state.dms.filter(function (entry) { return entry.channel === channel; })[0];
    if (!found) { found = { channel: channel, with: withName, lastAt: at || 0, unread: 0 }; state.dms.unshift(found); }
    if (withName) found.with = withName;
    if (at) found.lastAt = at;
    state.dms.sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); });
    state.dmInfo[channel] = state.dmInfo[channel] || { with: withName };
    if (withName) state.dmInfo[channel].with = withName;
  }
  function sendRead(channel) {
    var time = Date.now();
    if (state.readSent[channel] && time - state.readSent[channel] < 2000) return;
    state.readSent[channel] = time;
    request('dm-read', { channel: channel });
  }
  function openDm(username) { request('dm-open', { username: username }); }
  function isStaffView(channel) { return channel === 'staff:appeals' || channel === 'staff:log'; }
  function isStaff() { return state.me && (state.me.role === 'admin' || state.me.role === 'mod'); }
  function validChannel(channel) {
    if (!channel) return false;
    if (isMatch(channel)) return Boolean(state.match && state.match.channel === channel);
    if (isDm(channel)) return state.dms.some(function (entry) { return entry.channel === channel; });
    if (isStaffView(channel)) return isStaff();
    return state.channels.some(function (entry) { return entry.id === channel; });
  }
  function defaultChannel() {
    if (state.match && !state.match.ended) return state.match.channel;
    if (state.channels.some(function (entry) { return entry.id === state.arena; })) return state.arena;
    return state.channels[0] ? state.channels[0].id : null;
  }
  function loadChannel(channel, force) {
    if (!channel) return;
    if (channel === 'staff:appeals') { request('appeals'); return; }
    if (channel === 'staff:log') { request('modlog'); return; }
    if (force || !state.loaded[channel]) request('history', { channel: channel });
  }
  function selectChannel(channel) {
    state.channel = channel;
    remember();
    loadChannel(channel, isMatch(channel));
    markRead(channel);
    toggleDrawer(null);
    render();
    if (window.matchMedia('(min-width: 760px)').matches && !isStaffView(channel)) ui.input.focus();
  }
  function markRead(channel) {
    if (isDm(channel) && state.open) sendRead(channel);
    if (channel && state.unread[channel]) { delete state.unread[channel]; renderChannels(); renderBadge(); }
  }
  function channelTitle(channel) {
    if (isMatch(channel)) return 'vs-' + (state.match ? state.match.opponent : 'opponent');
    if (isDm(channel)) return dmWith(channel);
    if (channel === 'staff:appeals') return 'appeals';
    if (channel === 'staff:log') return 'mod-log';
    var found = state.channels.filter(function (entry) { return entry.id === channel; })[0];
    return found ? found.name : '';
  }
  function channelTopic(channel) {
    if (isMatch(channel)) return state.match && state.match.ended ? 'Your battle is over. This room closes in a few minutes.' : 'Private: only you and ' + (state.match ? state.match.opponent : 'your opponent') + ' can read this.';
    if (isDm(channel)) return 'Direct messages between you and ' + dmWith(channel) + '.';
    if (channel === 'staff:appeals') return 'Ban appeals from players. Only moderators and admins see this.';
    if (channel === 'staff:log') return 'Every warning, mute, ban and appeal, newest first.';
    var found = state.channels.filter(function (entry) { return entry.id === channel; })[0];
    return found ? 'Everyone on ' + found.label + ' character select and in battle' : '';
  }

  // ---- rendering -----------------------------------------------------------------------------------------
  function render() {
    renderChannels();
    renderTop();
    renderMe();
    renderMembers();
    renderMain();
    renderBadge();
  }

  function channelButton(id, prefix, name, active) {
    var node = button('ac-channel' + (active ? ' ac-active' : ''), '');
    node.appendChild(el('span', 'ac-channel-icon', prefix));
    node.appendChild(el('span', 'ac-channel-name', name));
    var unread = state.unread[id] || 0;
    if (id === 'staff:appeals') unread = state.appeals.filter(function (entry) { return entry.status === 'open'; }).length;
    if (unread) {
      node.classList.add('ac-unread');
      node.appendChild(el('span', 'ac-count', unread > 99 ? '99+' : unread));
    }
    if (active) node.setAttribute('aria-current', 'true');
    node.addEventListener('click', function () { selectChannel(id); });
    return node;
  }

  function renderChannels() {
    if (!ui.channelList) return;
    clear(ui.channelList);
    if (state.ban) {
      ui.channelList.appendChild(el('p', 'ac-category', 'Banned'));
      ui.channelList.appendChild(el('p', 'ac-side-note', 'You can still send an appeal.'));
      return;
    }
    if (state.match) {
      ui.channelList.appendChild(el('p', 'ac-category', 'Your battle'));
      ui.channelList.appendChild(channelButton(state.match.channel, '🔒', channelTitle(state.match.channel), state.channel === state.match.channel));
    }
    ui.channelList.appendChild(el('p', 'ac-category', 'Arena channels'));
    state.channels.forEach(function (channel) {
      ui.channelList.appendChild(channelButton(channel.id, '#', channel.name, state.channel === channel.id));
    });
    renderDmList();
    if (isStaff()) {
      ui.channelList.appendChild(el('p', 'ac-category', 'Moderation'));
      ui.channelList.appendChild(channelButton('staff:appeals', '⚖', 'appeals', state.channel === 'staff:appeals'));
      ui.channelList.appendChild(channelButton('staff:log', '📋', 'mod-log', state.channel === 'staff:log'));
    }
  }

  // Direct messages: one row per conversation, a + to start one by name, and who may message you.
  function renderDmList() {
    var head = el('div', 'ac-category ac-category-row');
    head.appendChild(el('span', '', 'Direct messages'));
    var add = button('ac-add', '+', 'New direct message');
    add.title = 'New direct message';
    add.addEventListener('click', function () { state.newDmOpen = !state.newDmOpen; renderChannels(); if (state.newDmOpen && ui.dmInput) ui.dmInput.focus(); });
    head.appendChild(add);
    ui.channelList.appendChild(head);
    ui.dmError = null;
    if (state.newDmOpen) {
      var form = el('form', 'ac-dm-form');
      ui.dmInput = el('input', 'ac-input ac-dm-input');
      ui.dmInput.type = 'text';
      ui.dmInput.maxLength = 40;
      ui.dmInput.placeholder = 'Player name';
      ui.dmInput.setAttribute('aria-label', 'Player name');
      ui.dmInput.setAttribute('autocomplete', 'off');
      form.appendChild(ui.dmInput);
      var go = el('button', 'ac-primary ac-small', 'Message');
      go.type = 'submit';
      form.appendChild(go);
      ui.dmError = el('p', 'ac-error');
      ui.dmError.hidden = true;
      form.appendChild(ui.dmError);
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var name = ui.dmInput.value.trim();
        if (name) openDm(name);
      });
      ui.channelList.appendChild(form);
    }
    if (!state.dms.length && !state.newDmOpen) ui.channelList.appendChild(el('p', 'ac-side-note', 'Message any player: press + or tap their name.'));
    state.dms.slice(0, 30).forEach(function (entry) {
      var row = channelButton(entry.channel, '@', entry.with, state.channel === entry.channel);
      row.classList.add('ac-dm-row');
      var buddy = state.buddies.buddies.filter(function (item) { return item.username.toLowerCase() === String(entry.with).toLowerCase(); })[0];
      if (buddy) row.insertBefore(el('span', 'ac-dot ' + (buddy.online ? 'ac-dot-on' : 'ac-dot-off')), row.firstChild.nextSibling);
      ui.channelList.appendChild(row);
    });
    var setting = el('label', 'ac-dm-setting', 'Messages from ');
    var select = el('select', 'ac-select ac-small-select');
    [['all', 'Everyone'], ['buddies', 'Buddies only']].forEach(function (option) {
      var node = el('option', '', option[1]);
      node.value = option[0];
      select.appendChild(node);
    });
    select.value = state.buddies.dmSetting || 'all';
    select.addEventListener('change', function () { request('dm-setting', { value: select.value }); });
    setting.appendChild(select);
    ui.channelList.appendChild(setting);
  }

  function renderTop() {
    clear(ui.title);
    if (state.ban) {
      ui.title.appendChild(el('span', 'ac-hash', '⛔'));
      ui.title.appendChild(document.createTextNode('banned'));
      ui.topic.textContent = 'Your chat ban covers every arena.';
      return;
    }
    var prefix = isMatch(state.channel) ? '🔒' : isDm(state.channel) ? '@' : state.channel === 'staff:appeals' ? '⚖' : state.channel === 'staff:log' ? '📋' : '#';
    ui.title.appendChild(el('span', 'ac-hash', prefix));
    ui.title.appendChild(document.createTextNode(channelTitle(state.channel) || 'chat'));
    ui.topic.textContent = channelTopic(state.channel);
  }

  function renderMe() {
    clear(ui.mePanel);
    if (!state.me) {
      ui.mePanel.appendChild(el('span', 'ac-me-text', state.stopped ? 'Sign in to chat.' : 'Connecting…'));
      return;
    }
    ui.mePanel.appendChild(avatar(state.me.username));
    var text = el('div', 'ac-me-text');
    var name = el('b', 'ac-name ac-name-' + state.me.role, state.me.username);
    text.appendChild(name);
    var tag = roleTag(state.me.role);
    if (tag) text.appendChild(tag);
    var line = state.ban ? 'Banned ' + until(state.ban) : state.mute ? 'Muted ' + until(state.mute)
      : state.connected ? (state.match && !state.match.ended ? 'In battle' : 'Online') + ' · ' + ARENA_LABEL[state.arena] : 'Reconnecting…';
    text.appendChild(el('small', '', line));
    ui.mePanel.appendChild(text);
  }

  function memberRow(member) {
    var row = button('ac-member', '');
    row.appendChild(avatar(member.username, 'sm'));
    var text = el('span', 'ac-member-text');
    var line = el('span', 'ac-member-line');
    line.appendChild(el('span', 'ac-name ac-name-' + member.role, member.username));
    var tag = roleTag(member.role);
    if (tag) line.appendChild(tag);
    text.appendChild(line);
    var where = member.arena ? ARENA_LABEL[member.arena] : '';
    text.appendChild(el('small', '', (member.status === 'battle' ? 'In battle' : 'On character select') + (where ? ' · ' + where : '')));
    row.appendChild(text);
    row.addEventListener('click', function () { openCard(member.username); });
    return row;
  }

  function buddyRow(buddy) {
    var row = button('ac-member ac-buddy' + (buddy.online ? '' : ' ac-offline'), '');
    var face = el('span', 'ac-avatar-wrap');
    face.appendChild(avatar(buddy.username, 'sm'));
    face.appendChild(el('span', 'ac-dot ' + (buddy.online ? 'ac-dot-on' : 'ac-dot-off')));
    row.appendChild(face);
    var text = el('span', 'ac-member-text');
    text.appendChild(el('span', 'ac-name', buddy.username));
    var where = buddy.arena ? ' · ' + ARENA_LABEL[buddy.arena] : '';
    text.appendChild(el('small', '', buddy.status === 'battle' ? 'In battle' + where : buddy.online ? 'Online' + where : 'Offline'));
    row.appendChild(text);
    row.addEventListener('click', function () { openCard(buddy.username); });
    return row;
  }

  function renderBuddies() {
    var data = state.buddies || {};
    var buddies = data.buddies || [];
    var online = buddies.filter(function (buddy) { return buddy.online; }).length;
    ui.members.appendChild(el('p', 'ac-category', 'Buddies — ' + online + '/' + buddies.length + ' online'));
    if (!buddies.length) ui.members.appendChild(el('p', 'ac-side-note', 'No buddies yet. Tap a player’s name and press Add buddy.'));
    buddies.forEach(function (buddy) { ui.members.appendChild(buddyRow(buddy)); });
    if ((data.received || []).length) {
      ui.members.appendChild(el('p', 'ac-category', 'Buddy requests — ' + data.received.length));
      data.received.forEach(function (name) {
        var row = el('div', 'ac-request');
        var who = button('ac-name ac-request-name', name);
        who.addEventListener('click', function () { openCard(name); });
        row.appendChild(who);
        var yes = button('ac-primary ac-small', 'Accept');
        yes.addEventListener('click', function () { request('buddy', { action: 'accept', username: name }); });
        var no = button('ac-secondary ac-small', 'No');
        no.addEventListener('click', function () { request('buddy', { action: 'remove', username: name }); });
        row.appendChild(yes);
        row.appendChild(no);
        ui.members.appendChild(row);
      });
    }
  }

  function renderMembers() {
    if (!ui.members) return;
    clear(ui.members);
    if (state.ban || !state.me) return;
    renderBuddies();
    var groups = [['admin', 'Admins'], ['mod', 'Moderators'], ['player', 'Online']];
    groups.forEach(function (group) {
      var members = state.members.filter(function (member) { return member.role === group[0]; });
      if (!members.length) return;
      ui.members.appendChild(el('p', 'ac-category', group[1] + ' — ' + members.length));
      members.forEach(function (member) { ui.members.appendChild(memberRow(member)); });
    });
    if (!state.members.length) ui.members.appendChild(el('p', 'ac-side-note', 'Nobody else is here yet.'));
  }

  // Where a page already has its own Chat button (one of LEGACY_TOGGLES), that button opens this chat and carries
  // the unread count, and the floating button stays out of the way.
  // A page can also mark a button that only shows the unread count (data-arena-chat-badge), like Fantasy Arena's
  // battle menu button, whose menu holds a CHAT button.
  var BADGE_HOLDERS = LEGACY_TOGGLES + ', [data-arena-chat-badge]';
  function shown(node) { return node.offsetParent !== null && node.getClientRects().length > 0; }
  function legacyToggle() {
    var found = document.querySelectorAll(BADGE_HOLDERS);
    for (var i = 0; i < found.length; i++) {
      if (shown(found[i]) && !found[i].closest('dialog')) return found[i];
    }
    return null;
  }
  function renderBadge() {
    if (!ui.badge) return;
    var legacy = legacyToggle();
    ui.launch.classList.toggle('ac-launch-hidden', Boolean(legacy));
    var count = 0;
    Object.keys(state.unread).forEach(function (channel) {
      if (isMatch(channel) || isDm(channel) || channel === state.arena) count += state.unread[channel];
    });
    ui.badge.hidden = !count || state.open;
    ui.badge.textContent = count > 99 ? '99+' : String(count);
    var marks = document.querySelectorAll('.ac-legacy-badge');
    for (var i = 0; i < marks.length; i++) if (!legacy || !legacy.contains(marks[i])) marks[i].remove();
    if (legacy) {
      var mark = legacy.querySelector('.ac-legacy-badge');
      if (!mark) {
        mark = el('span', 'ac-badge ac-legacy-badge' + (legacy.hasAttribute('data-arena-chat-badge') ? ' ac-corner-badge' : ''));
        legacy.appendChild(mark);
      }
      mark.textContent = ui.badge.textContent;
      mark.hidden = ui.badge.hidden;
    }
    ui.launch.classList.toggle('ac-launch-match', Boolean(state.match && !state.match.ended));
  }

  function renderMain() {
    var staffView = isStaffView(state.channel);
    var showPanel = Boolean(state.ban) || staffView;
    ui.panel.hidden = !showPanel;
    ui.log.hidden = showPanel;
    ui.composer.hidden = showPanel || !state.me;
    ui.membersButton.hidden = Boolean(state.ban);
    ui.status.hidden = true;
    if (!state.me) {
      ui.log.hidden = false;
      clear(ui.log);
      ui.log.appendChild(el('p', 'ac-empty', state.stopped ? 'Chat needs you to be signed in. Sign in and reload the page.' : 'Connecting to chat…'));
      return;
    }
    if (showPanel) renderPanel();
    else { renderMessages(true); renderComposer(); }
  }

  function renderComposer() {
    var muted = Boolean(state.mute);
    var info = isDm(state.channel) ? state.dmInfo[state.channel] || {} : {};
    var closed = isDm(state.channel) && info.canSend === false;
    ui.input.disabled = muted || closed;
    ui.sendButton.disabled = muted || closed;
    ui.emojiButton.disabled = muted || closed;
    ui.input.placeholder = muted ? 'You are muted ' + until(state.mute) : closed ? info.note || 'You can’t message this player.'
      : isMatch(state.channel) ? 'Message ' + (state.match ? state.match.opponent : 'your opponent')
        : isDm(state.channel) ? 'Message @' + dmWith(state.channel) : 'Message #' + channelTitle(state.channel);
    if (muted) {
      ui.status.hidden = false;
      ui.status.textContent = 'You are muted ' + until(state.mute) + (state.mute.reason ? '. Reason: ' + state.mute.reason : '.');
    }
  }

  function nearBottom() {
    return ui.log.scrollHeight - ui.log.scrollTop - ui.log.clientHeight < 80;
  }

  function renderMessages(stick) {
    if (!ui.log || ui.log.hidden || isStaffView(state.channel) || state.ban) return;
    var list = state.messages[state.channel] || [];
    clear(ui.log);
    if (!state.loaded[state.channel]) {
      ui.log.appendChild(el('p', 'ac-empty', 'Loading messages…'));
      return;
    }
    var intro = el('div', 'ac-intro');
    intro.appendChild(el('div', 'ac-intro-icon', isMatch(state.channel) ? '🔒' : isDm(state.channel) ? '@' : '#'));
    intro.appendChild(el('h3', '', isMatch(state.channel) ? 'Your battle with ' + (state.match ? state.match.opponent : 'your opponent')
      : isDm(state.channel) ? dmWith(state.channel) : 'Welcome to #' + channelTitle(state.channel)));
    var topic = channelTopic(state.channel);
    intro.appendChild(el('p', '', /[.!?]$/.test(topic) ? topic : topic + '.'));
    ui.log.appendChild(intro);
    var last = null;
    list.forEach(function (message) {
      var grouped = last && last.username === message.username && message.at - last.at < 5 * 60000;
      var row = el('div', 'ac-message' + (grouped ? ' ac-grouped' : ''));
      if (!grouped) {
        row.appendChild(avatar(message.username));
        var head = el('div', 'ac-message-head');
        var name = button('ac-name ac-name-' + message.role, message.username);
        name.addEventListener('click', function () { openCard(message.username); });
        head.appendChild(name);
        var tag = roleTag(message.role);
        if (tag) head.appendChild(tag);
        head.appendChild(el('time', 'ac-time', when(message.at)));
        row.appendChild(head);
      } else {
        var stamp = el('time', 'ac-side-time', new Date(message.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
        row.appendChild(stamp);
      }
      row.appendChild(el('div', 'ac-text', message.text));
      if (isStaff() && !isMatch(message.channel) && !isDm(message.channel)) {
        var remove = button('ac-delete', '🗑', 'Delete message');
        remove.title = 'Delete message';
        remove.addEventListener('click', function () {
          if (window.confirm('Delete this message from ' + message.username + '?')) request('delete', { id: message.id, channel: message.channel });
        });
        row.appendChild(remove);
      }
      ui.log.appendChild(row);
      last = message;
    });
    if (stick) ui.log.scrollTop = ui.log.scrollHeight;
  }

  function sendCurrent() {
    var text = ui.input.value.trim();
    if (!text || state.mute || state.ban) return;
    if (!validChannel(state.channel) || isStaffView(state.channel)) return;
    var nonce = Math.random().toString(36).slice(2);
    if (request('send', { channel: state.channel, text: text, nonce: nonce })) {
      state.pending[nonce] = text;
      ui.input.value = '';
      ui.picker.hidden = true;
    }
  }

  function buildPicker() {
    clear(ui.picker);
    state.emojis.forEach(function (emoji) {
      var item = button('ac-emoji', emoji, emoji);
      item.setAttribute('role', 'option');
      item.addEventListener('click', function () {
        var start = ui.input.selectionStart || ui.input.value.length;
        var end = ui.input.selectionEnd || start;
        var value = ui.input.value;
        var next = value.slice(0, start) + emoji + value.slice(end);
        if (Array.from(next).length > (state.limits.message || 300)) return;
        ui.input.value = next;
        ui.input.focus();
        var caret = start + emoji.length;
        try { ui.input.setSelectionRange(caret, caret); } catch (e) { /* some inputs */ }
      });
      ui.picker.appendChild(item);
    });
  }

  // ---- panels: ban screen, appeals, mod log --------------------------------------------------------------
  function renderPanel() {
    clear(ui.panel);
    ui.panelError = null;
    if (state.ban) return renderBanPanel();
    if (state.channel === 'staff:appeals') return renderAppeals();
    if (state.channel === 'staff:log') return renderLog();
  }

  function panelError() {
    ui.panelError = el('p', 'ac-error');
    ui.panelError.hidden = true;
    ui.panelError.setAttribute('role', 'alert');
    return ui.panelError;
  }

  function renderBanPanel() {
    var box = el('section', 'ac-ban');
    box.appendChild(el('div', 'ac-ban-icon', '⛔'));
    box.appendChild(el('h3', '', 'You are banned from Arena Chat ' + until(state.ban) + '.'));
    if (state.ban.reason) box.appendChild(el('p', '', 'Reason: ' + state.ban.reason));
    box.appendChild(el('p', 'ac-muted-text', 'The ban covers chat in every arena. You can still play every battle as usual.'));
    var appeal = state.appeal || { left: 3 };
    var latest = appeal.latest;
    if (latest && latest.status === 'open') {
      box.appendChild(el('p', 'ac-appeal-state', 'Your appeal is waiting for a moderator. You sent it ' + when(latest.at) + '.'));
    } else {
      if (latest && latest.status === 'denied') box.appendChild(el('p', 'ac-appeal-state', 'Your last appeal was turned down' + (latest.note ? ': ' + latest.note : '.')));
      if (appeal.left > 0) {
        var form = el('form', 'ac-form');
        form.appendChild(el('label', 'ac-label', 'Appeal the ban'));
        var text = el('textarea', 'ac-textarea');
        text.maxLength = state.limits.appeal || 1000;
        text.rows = 5;
        text.placeholder = 'Tell the moderators why the ban should end.';
        form.appendChild(text);
        form.appendChild(panelError());
        var submit = el('button', 'ac-primary', 'Send appeal');
        submit.type = 'submit';
        form.appendChild(submit);
        form.appendChild(el('p', 'ac-muted-text', appeal.left + (appeal.left === 1 ? ' appeal left' : ' appeals left') + ' for this ban.'));
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          request('appeal', { text: text.value });
        });
        box.appendChild(form);
      } else {
        box.appendChild(el('p', 'ac-muted-text', 'You have used every appeal for this ban.'));
      }
    }
    ui.panel.appendChild(box);
  }

  function renderAppeals() {
    var list = el('section', 'ac-list');
    list.appendChild(panelError());
    if (!state.appeals.length) list.appendChild(el('p', 'ac-empty', 'No appeals yet.'));
    state.appeals.forEach(function (appeal) {
      var card = el('article', 'ac-appeal ac-appeal-' + appeal.status);
      var head = el('header', 'ac-appeal-head');
      var name = button('ac-name', appeal.username);
      name.addEventListener('click', function () { openCard(appeal.username); });
      head.appendChild(name);
      head.appendChild(el('span', 'ac-pill ac-pill-' + appeal.status, appeal.status === 'open' ? 'Waiting' : appeal.status === 'lifted' ? 'Ban lifted' : 'Ban kept'));
      head.appendChild(el('time', 'ac-time', when(appeal.at)));
      card.appendChild(head);
      card.appendChild(el('p', 'ac-muted-text', 'Banned by ' + appeal.banBy + (appeal.banEndsAt ? ' until ' + when(appeal.banEndsAt) : ' permanently') + (appeal.banReason ? ': ' + appeal.banReason : '')));
      card.appendChild(el('blockquote', 'ac-quote', appeal.text));
      if (appeal.status !== 'open') {
        card.appendChild(el('p', 'ac-muted-text', 'Answered by ' + appeal.decidedBy + (appeal.note ? ': ' + appeal.note : '')));
      } else if (appeal.canDecide) {
        var note = el('input', 'ac-input ac-note');
        note.placeholder = 'Note for the player (optional)';
        note.maxLength = state.limits.reason || 300;
        card.appendChild(note);
        var actions = el('div', 'ac-actions');
        var lift = button('ac-primary', 'Lift the ban');
        lift.addEventListener('click', function () { request('decide', { id: appeal.id, decision: 'lift', note: note.value }); });
        var keep = button('ac-secondary', 'Keep the ban');
        keep.addEventListener('click', function () { request('decide', { id: appeal.id, decision: 'deny', note: note.value }); });
        actions.appendChild(lift);
        actions.appendChild(keep);
        card.appendChild(actions);
      } else {
        card.appendChild(el('p', 'ac-muted-text', 'An admin gave this ban, so an admin answers this appeal.'));
      }
      list.appendChild(card);
    });
    ui.panel.appendChild(list);
  }

  var ACTION_WORDS = { warn: 'warned', mute: 'muted', ban: 'banned', unmute: 'unmuted', unban: 'unbanned', delete: 'deleted a message from',
    'add-mod': 'made a moderator:', 'remove-mod': 'removed as moderator:', appeal: 'appealed', 'appeal-lifted': 'lifted the ban after an appeal from',
    'appeal-denied': 'kept the ban after an appeal from' };
  function durationLabel(id) {
    var found = state.durations.filter(function (entry) { return entry.id === id; })[0];
    return found ? found.label.toLowerCase() : '';
  }
  function renderLog() {
    var list = el('section', 'ac-list');
    if (!state.log.length) list.appendChild(el('p', 'ac-empty', 'Nothing yet.'));
    state.log.forEach(function (entry) {
      var row = el('article', 'ac-log-row');
      var line = el('p', '');
      line.appendChild(el('b', 'ac-name ac-name-' + (entry.byRole || 'player'), entry.by));
      var words = entry.action === 'appeal' ? ' sent an appeal' : ' ' + (ACTION_WORDS[entry.action] || entry.action) + ' ';
      line.appendChild(document.createTextNode(words));
      if (entry.action !== 'appeal') line.appendChild(el('b', 'ac-name', entry.target));
      var extra = '';
      if (entry.action === 'warn' && entry.number) extra += ' (warning ' + entry.number + (entry.punishment ? ', ' + (entry.punishment === 'mute' ? 'muted' : 'banned') + ' ' + durationLabel(entry.duration) : '') + ')';
      if ((entry.action === 'mute' || entry.action === 'ban') && entry.duration) extra += ' ' + (entry.duration === 'perm' ? 'permanently' : 'for ' + durationLabel(entry.duration));
      line.appendChild(document.createTextNode(extra));
      row.appendChild(line);
      if (entry.reason) row.appendChild(el('p', 'ac-muted-text', entry.reason));
      row.appendChild(el('time', 'ac-time', when(entry.at)));
      list.appendChild(row);
    });
    ui.panel.appendChild(list);
  }

  // ---- user card and moderation ------------------------------------------------------------------------
  function openCard(username) {
    state.card = { username: username, loading: true };
    renderCard();
    request('user', { username: username });
  }
  function closeCard() {
    if (!ui.modal) return;
    ui.modal.hidden = true;
    clear(ui.modal);
    ui.cardError = null;
    state.card = null;
  }

  function durationSelect() {
    var select = el('select', 'ac-select');
    state.durations.forEach(function (duration) {
      var option = el('option', '', duration.label);
      option.value = duration.id;
      select.appendChild(option);
    });
    return select;
  }

  function renderCard() {
    var user = state.card;
    if (!user) return;
    clear(ui.modal);
    ui.modal.hidden = false;
    var card = el('section', 'ac-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', user.username);
    var close = button('ac-icon-button ac-card-close', '✕', 'Close');
    close.addEventListener('click', closeCard);
    card.appendChild(close);
    var head = el('header', 'ac-card-head');
    head.appendChild(avatar(user.username, 'lg'));
    var name = el('div', '');
    name.appendChild(el('h3', 'ac-name ac-name-' + (user.role || 'player'), user.username));
    var tag = roleTag(user.role);
    if (tag) name.appendChild(tag);
    head.appendChild(name);
    card.appendChild(head);
    // On Fantasy Arena, the player's profile opens in a new tab (kito, Dec 31), so a battle stays open.
    if (arenaOfPage() === 'fantasy') {
      var profile = el('a', 'ac-profile-link', 'View profile');
      profile.href = '/fantasy/profile?player=' + encodeURIComponent(user.username);
      profile.target = '_blank';
      profile.rel = 'noopener';
      card.appendChild(profile);
    }
    ui.cardError = el('p', 'ac-error');
    ui.cardError.hidden = true;
    ui.cardError.setAttribute('role', 'alert');

    if (!user.loading && user.dm) {
      if (user.dm.canSend) state.dmInfo[user.dm.channel] = { with: user.username, canSend: true, note: '' };
      var social = el('div', 'ac-actions ac-social');
      var message = button('ac-primary', 'Message');
      message.disabled = !user.dm.canSend;
      if (!user.dm.canSend) message.title = user.dm.note;
      message.addEventListener('click', function () { openDm(user.username); });
      social.appendChild(message);
      var buddy = user.buddy;
      if (buddy === 'none') social.appendChild(actionButton('Add buddy', function () { request('buddy', { action: 'request', username: user.username, card: true }); }));
      if (buddy === 'sent') social.appendChild(actionButton('Cancel request', function () { request('buddy', { action: 'remove', username: user.username, card: true }); }));
      if (buddy === 'received') {
        social.appendChild(actionButton('Accept buddy', function () { request('buddy', { action: 'accept', username: user.username, card: true }); }));
        social.appendChild(actionButton('Say no', function () { request('buddy', { action: 'remove', username: user.username, card: true }); }));
      }
      if (buddy === 'buddies') social.appendChild(actionButton('Remove buddy', function () {
        if (window.confirm('Take ' + user.username + ' off your buddy list?')) request('buddy', { action: 'remove', username: user.username, card: true });
      }));
      card.appendChild(social);
      if (buddy === 'buddies') card.appendChild(el('p', 'ac-muted-text', 'Your buddy'));
      if (!user.dm.canSend && user.dm.note) card.appendChild(el('p', 'ac-muted-text', user.dm.note));
    }

    if (user.loading) {
      card.appendChild(el('p', 'ac-muted-text', 'Loading…'));
    } else if (user.warnings) {
      var facts = el('div', 'ac-facts');
      facts.appendChild(el('p', '', 'Warnings: ' + user.warnings.length));
      if (user.mute) facts.appendChild(el('p', 'ac-bad', 'Muted ' + until(user.mute) + ' by ' + user.mute.by + (user.mute.reason ? ': ' + user.mute.reason : '')));
      if (user.ban) facts.appendChild(el('p', 'ac-bad', 'Banned ' + until(user.ban) + ' by ' + user.ban.by + (user.ban.reason ? ': ' + user.ban.reason : '')));
      card.appendChild(facts);
      if (user.warnings.length) {
        var list = el('ol', 'ac-warnings');
        user.warnings.slice(-5).forEach(function (warning) {
          list.appendChild(el('li', '', warning.reason + ' — ' + warning.by + ', ' + when(warning.at)));
        });
        card.appendChild(list);
      }
      var can = user.can || {};
      if (can.moderate) card.appendChild(moderationForm(user));
      var quick = el('div', 'ac-actions');
      if (can.unmute) quick.appendChild(actionButton('Unmute', function () { request('moderate', { action: 'unmute', username: user.username }); }));
      if (can.unban) quick.appendChild(actionButton('Unban', function () { request('moderate', { action: 'unban', username: user.username }); }));
      if (can.appoint && user.role === 'player') quick.appendChild(actionButton('Make moderator', function () {
        if (window.confirm('Make ' + user.username + ' a moderator? They can then warn, mute and ban players.')) request('moderate', { action: 'add-mod', username: user.username });
      }));
      if (can.appoint && user.role === 'mod') quick.appendChild(actionButton('Remove moderator', function () { request('moderate', { action: 'remove-mod', username: user.username }); }));
      if (quick.childNodes.length) card.appendChild(quick);
      if (!can.moderate && user.role === 'admin' && user.username.toLowerCase() !== state.me.username.toLowerCase()) {
        card.appendChild(el('p', 'ac-muted-text', 'Admins can’t be warned, muted or banned.'));
      } else if (!can.moderate && user.role === 'mod' && state.me.role === 'mod') {
        card.appendChild(el('p', 'ac-muted-text', 'Only admins can warn, mute or ban a moderator.'));
      }
    } else {
      card.appendChild(el('p', 'ac-muted-text', user.role === 'admin' ? 'Admin' : user.role === 'mod' ? 'Moderator' : 'Player'));
    }
    card.appendChild(ui.cardError);
    ui.modal.appendChild(card);
  }

  function actionButton(text, onClick) {
    var node = button('ac-secondary', text);
    node.addEventListener('click', onClick);
    return node;
  }

  function moderationForm(user) {
    var form = el('form', 'ac-form ac-mod-form');
    var tabs = el('div', 'ac-tabs');
    tabs.setAttribute('role', 'tablist');
    var action = 'warn';
    var reason = el('textarea', 'ac-textarea');
    reason.rows = 2;
    reason.maxLength = state.limits.reason || 300;
    reason.placeholder = 'Reason (the player sees it)';
    reason.required = true;
    var duration = durationSelect();
    var durationRow = el('label', 'ac-row', 'How long ');
    durationRow.appendChild(duration);
    var punishmentBox = el('fieldset', 'ac-punish');
    var legend = el('legend', '', 'This is warning ' + (user.warnings.length + 1) + ': a mute or ban has to go with it');
    punishmentBox.appendChild(legend);
    var kind = el('div', 'ac-row');
    var punishType = null;
    ['mute', 'ban'].forEach(function (type) {
      var label = el('label', 'ac-radio');
      var input = el('input');
      input.type = 'radio';
      input.name = 'ac-punish-' + user.username;
      input.value = type;
      input.addEventListener('change', function () { punishType = type; });
      label.appendChild(input);
      label.appendChild(document.createTextNode(type === 'mute' ? ' Mute' : ' Ban'));
      kind.appendChild(label);
    });
    punishmentBox.appendChild(kind);
    var punishDuration = durationSelect();
    var punishRow = el('label', 'ac-row', 'How long ');
    punishRow.appendChild(punishDuration);
    punishmentBox.appendChild(punishRow);
    var submit = el('button', 'ac-primary ac-danger');
    submit.type = 'submit';

    function update() {
      Array.prototype.forEach.call(tabs.children, function (tab) {
        tab.classList.toggle('ac-active', tab.dataset.action === action);
        tab.setAttribute('aria-selected', String(tab.dataset.action === action));
      });
      durationRow.hidden = action === 'warn';
      punishmentBox.hidden = !(action === 'warn' && user.nextWarningNeedsPunishment);
      submit.textContent = action === 'warn' ? 'Warn ' + user.username : action === 'mute' ? 'Mute ' + user.username : 'Ban ' + user.username;
    }
    [['warn', 'Warn'], ['mute', 'Mute'], ['ban', 'Ban']].forEach(function (entry) {
      var tab = button('ac-tab', entry[1]);
      tab.dataset.action = entry[0];
      tab.setAttribute('role', 'tab');
      tab.addEventListener('click', function () { action = entry[0]; update(); });
      tabs.appendChild(tab);
    });
    form.appendChild(tabs);
    form.appendChild(reason);
    form.appendChild(durationRow);
    form.appendChild(punishmentBox);
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      ui.cardError.hidden = true;
      if (reason.value.trim().length < 3) { ui.cardError.textContent = 'Write a reason first.'; ui.cardError.hidden = false; return; }
      var payload = { action: action, username: user.username, reason: reason.value };
      if (action !== 'warn') payload.duration = duration.value;
      if (action === 'warn' && user.nextWarningNeedsPunishment) {
        if (!punishType) { ui.cardError.textContent = 'Choose a mute or a ban to go with this warning.'; ui.cardError.hidden = false; return; }
        payload.punishment = { type: punishType, duration: punishDuration.value };
      }
      request('moderate', payload);
    });
    update();
    return form;
  }

  // ---- toast -----------------------------------------------------------------------------------------------
  var toastTimer = null;
  function toast(text, ms) {
    if (!ui.toast) return;
    ui.toast.textContent = text;
    ui.toast.hidden = false;
    if (!state.open) {
      ui.launch.classList.add('ac-launch-flash');
      setTimeout(function () { ui.launch.classList.remove('ac-launch-flash'); }, 1200);
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.hidden = true; }, ms || 4000);
  }

  // ---- start -----------------------------------------------------------------------------------------------
  function start() {
    if (!document.body) return;
    if (!document.querySelector('link[data-arena-chat]')) {
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = (script && script.src ? script.src.replace(/scripts\/arena-chat\.js(\?.*)?$/, 'styles/arena-chat.css$1') : '/styles/arena-chat.css');
      css.setAttribute('data-arena-chat', '');
      document.head.appendChild(css);
    }
    state.arena = arenaOfPage();
    build();
    connect();
    if (state.open) setOpen(true);
    setInterval(renderBadge, 1500);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { refresh(); if (state.open) markRead(state.channel); }
    });
  }
  function refresh() { if (state.ws && state.ws.readyState === 1) request('refresh'); }

  window.ArenaChat = {
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    // Arena pages call this when a battle starts or ends, so the private room shows straight away.
    refresh: refresh,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
