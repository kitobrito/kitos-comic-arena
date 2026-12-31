'use strict';

// The Shinobi battle, in the Naruto-Arena layout of Comic and Pokémon Arena (../scripts/ingame-scroll.js):
// names, avatars, the ready bar and chakra along the top; each of your characters with its skill scroll;
// the opponent's team down the right; Surrender / Open Chat / volume scrolls bottom-left; and the info
// scroll along the bottom (the opponent, or the character or skill you inspect). The rules are unchanged:
// pick a skill, click a highlighted portrait, press when ready, assign random chakra, confirm.
(() => {
  const engine = ShinobiCombat;
  const protocol = ShinobiMatchProtocol;
  // Skill text, classes and effect notes as Settings > Terms words them (../scripts/shinobi-terms.js). Display only:
  // the engine reads the text and classes as written.
  const shownDescription = (skill, fighter) => globalThis.ShinobiTerms?.description(skill, fighter) ?? skill?.description ?? '';
  const shownClasses = (skill, fighter) => globalThis.ShinobiTerms?.classes(skill, fighter) ?? skill?.classes ?? '';
  const shownText = text => globalThis.ShinobiTerms?.text(text) ?? text;
  const selection = document.querySelector('#selection');
  const battle = document.querySelector('#battle');
  const stage = battle.querySelector('.ingame-stage');
  const sides = document.querySelector('#sides');
  const battleAnnouncement = document.querySelector('#battle-announcement');
  const dedicatedBattlePage = document.body.hasAttribute('data-shinobi-battle-page');
  const connectionStatus = document.querySelector('#battle-connection-status');
  const chakraColors = { taijutsu: 'green', bloodline: 'red', ninjutsu: 'blue', genjutsu: 'white' };

  function button(text, callback, className) {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', callback);
    return node;
  }
  const skillArt = skill => skill.images.find(ref => ref.kind !== 'page-energy');

  // ---- The info scroll along the bottom: the opponent card and the skill viewer.
  const panel = document.querySelector('#move-panel');
  const iconDetails = document.querySelector('#battle-icon-details');
  const touchIcons = window.matchMedia('(pointer: coarse)');

  function showIconDetails(title, context, description) {
    iconDetails.querySelector('#battle-icon-title').textContent = title;
    iconDetails.querySelector('#battle-icon-context').textContent = context;
    iconDetails.querySelector('#battle-icon-description').textContent = description;
    iconDetails.showModal();
  }

  // ---- Small info tabs (as on Naruto-Arena): hovering an effect, queued skill or skill icon opens a little box
  // beside it; a tap (or click) pins it open until you tap anywhere else. The game behind stays usable.
  const tip = element('div', '', 'battle-tip');
  tip.setAttribute('role', 'tooltip');
  tip.id = 'battle-tip';
  tip.hidden = true;
  document.body.append(tip);
  const tipDetails = new WeakMap();
  let tipState = null; // { key, title, context, description, pinned }
  function placeTip(anchor) {
    const box = anchor.getBoundingClientRect();
    tip.style.left = '0px';
    tip.style.top = '0px';
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const gap = 8;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // Beside the icon, on whichever side has room (toward the middle of the board first), else below it.
    let left = box.left + box.width / 2 < vw / 2 ? box.right + gap : box.left - width - gap;
    if (left < 4 || left + width > vw - 4) left = Math.min(Math.max(4, box.left + box.width / 2 - width / 2), vw - width - 4);
    let top = box.top;
    if (top + height > vh - 4) top = Math.max(4, vh - height - 4);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }
  function tipAnchor() {
    return tipState && [...document.querySelectorAll('[data-tip-key]')]
      .find(node => node.dataset.tipKey === tipState.key && node.isConnected && node.getClientRects().length);
  }
  function hideTip() {
    tipState = null;
    tip.hidden = true;
  }
  function showTip(anchor, details, pinned) {
    tipState = { ...details, key: anchor.dataset.tipKey, pinned };
    tip.replaceChildren(element('strong', details.title, 'battle-tip-title'));
    if (details.lines?.length) {
      for (const line of details.lines) tip.append(element('p', `- ${shownText(line)}`, 'battle-tip-line'));
    } else if (details.description) tip.append(element('p', details.description, 'battle-tip-text'));
    if (details.context) tip.append(element('p', details.context, 'battle-tip-context'));
    tip.hidden = false;
    placeTip(anchor);
  }
  // The board redraws as the game changes: keep an open tab beside its icon, or close it if the icon is gone.
  function syncTip() {
    if (!tipState) return;
    const anchor = tipAnchor();
    if (anchor) showTip(anchor, tipDetails.get(anchor)(), tipState.pinned);
    else hideTip();
  }
  function withTip(node, key, details) {
    tipDetails.set(node, details);
    node.dataset.tipKey = key;
    node.setAttribute('aria-describedby', 'battle-tip');
    node.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && !tipState?.pinned) showTip(node, details(), false);
    });
    node.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse' && tipState && !tipState.pinned && tipState.key === key) hideTip();
    });
    node.addEventListener('focus', () => { if (!tipState?.pinned) showTip(node, details(), false); });
    node.addEventListener('blur', () => { if (tipState && !tipState.pinned && tipState.key === key) hideTip(); });
    return () => {
      if (tipState?.pinned && tipState.key === key) hideTip();
      else showTip(node, details(), true);
    };
  }
  document.addEventListener('pointerdown', event => {
    if (tipState?.pinned && !event.target.closest('#battle-tip, [data-tip-key]')) hideTip();
  }, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && tipState) hideTip(); });
  // Parts of the board (the skill viewer, effect icons) redraw on their own: follow them too.
  let tipFrame = 0;
  new MutationObserver(() => {
    if (!tipState || tipFrame) return;
    tipFrame = requestAnimationFrame(() => { tipFrame = 0; syncTip(); });
  }).observe(document.querySelector('#battle') ?? document.body, { childList: true, subtree: true });
  window.addEventListener('resize', syncTip);
  window.addEventListener('scroll', syncTip, true);

  const opponentPanel = document.querySelector('#battle-opponent');
  opponentPanel.classList.add('bs-opp');
  const scrollPanel = BattleScrollPanel.create({ opponent: opponentPanel, skills: panel });
  stage.append(scrollPanel.panel);

  // ---- The gear (top-left): the battle log.
  const gear = document.querySelector('#battle-menu-button');
  const gearMenu = document.querySelector('#battle-menu');
  function setGear(open) {
    gearMenu.hidden = !open;
    gear.setAttribute('aria-expanded', String(open));
  }
  gear.addEventListener('click', () => {
    setGear(gearMenu.hidden);
  });
  document.addEventListener('click', event => {
    if (!gearMenu.hidden && !event.target.closest('.bs-gear')) setGear(false);
  });

  // ---- Match chat (the Open Chat scroll).
  const chat = document.querySelector('#shinobi-match-chat');
  const chatLog = document.querySelector('#chat-messages');
  const chatInput = document.querySelector('#chat-input');
  const chatForm = document.querySelector('#chat-form');
  const chatStatus = document.querySelector('#chat-status');
  const chatUnread = document.querySelector('#chat-unread');
  const chatSend = chatForm.querySelector('button');
  let chatMatch;
  let lastMessage = 0;
  let unread = 0;
  let chatOpen = false;
  let sendingChat = false;

  function updateUnread() {
    chatUnread.hidden = !unread;
    chatUnread.textContent = unread ? ` (${unread} new)` : '';
  }

  ShinobiMatchmaking.onChat(snapshot => {
    if (!dedicatedBattlePage || snapshot.id !== online?.id) return;
    const isNew = chatMatch !== snapshot.id;
    if (isNew) {
      chatMatch = snapshot.id;
      lastMessage = unread = 0;
      chatLog.replaceChildren();
      chatInput.value = '';
      chatStatus.textContent = '';
      chat.open = false;
    }
    chatOpen = snapshot.chatEnabled;
    chat.hidden = !chatOpen && !snapshot.chat.length;
    chatInput.disabled = !chatOpen;
    chatSend.disabled = !chatOpen || sendingChat;
    if (!chatOpen) chatStatus.textContent = 'Chat is closed for this match.';
    for (const message of snapshot.chat) {
      if (message.id <= lastMessage) continue;
      const item = element('li');
      item.append(element('strong', message.sender), document.createTextNode(`: ${message.text}`));
      chatLog.append(item);
      lastMessage = message.id;
      if (!isNew && !chat.open && message.sender !== ShinobiProfile.account.username) unread++;
    }
    while (chatLog.children.length > 50) chatLog.firstElementChild.remove();
    if (chat.open) chatLog.scrollTop = chatLog.scrollHeight;
    updateUnread();
  });

  chat.addEventListener('toggle', () => {
    chat.querySelector('summary').firstChild.textContent = chat.open ? 'CLOSE CHAT' : 'OPEN CHAT';
    if (!chat.open) return;
    unread = 0;
    updateUnread();
    chatLog.scrollTop = chatLog.scrollHeight;
    chatInput.focus();
  });
  chatForm.addEventListener('submit', async event => {
    event.preventDefault();
    const text = chatInput.value;
    if (!chatOpen || sendingChat || !text.trim()) return;
    sendingChat = chatSend.disabled = true;
    chatStatus.textContent = '';
    try {
      await ShinobiMatchmaking.sendChat(text);
      if (chatInput.value === text) chatInput.value = '';
    } catch (error) {
      chatStatus.textContent = error.status ? error.message : 'Message could not be sent. Try again.';
    } finally {
      sendingChat = false;
      chatSend.disabled = !chatOpen;
    }
  });

  // ---- The two team columns: yours (with skill scrolls) and the opponent's (mirrored).
  const teamColumns = [...sides.querySelectorAll('[data-battle-team]')];
  for (const column of teamColumns) {
    column.className = 'side';
    column.replaceChildren();
  }

  // ---- Top bar: names, avatars, the ready bar, chakra and Exchange.
  const hudRoot = battle.querySelector('[data-battle-hud]');
  const banners = [];
  {
    hudRoot.classList.add('battle-heading');
    for (const [selector, id, avatarClass] of [['.player-left', 'player-one', 'player-avatar-left'], ['.player-right', 'player-two', 'player-avatar-right']]) {
      const banner = hudRoot.querySelector(selector);
      banner.classList.add('player-banner');
      banner.id = id;
      const avatar = element('img', '', avatarClass);
      avatar.alt = '';
      avatar.addEventListener('error', () => { if (!avatar.src.endsWith(defaultAvatar)) avatar.src = defaultAvatar; });
      banner.append(avatar);
      banners.push({ name: banner.querySelector('.player-name'), status: banner.querySelector('.player-status'), avatar });
    }
    // The opponent's avatar brings their details back to the info box.
    banners[1].avatar.addEventListener('click', () => {
      scrollPanel.select('opp');
      if (pending || !inspected) return;
      inspected = null;
      renderSkillPanel();
    });
    const controls = hudRoot.querySelector('[data-battle-turn-controls]');
    controls.classList.add('turn-controls');
    for (const [role, id, label] of [
      ['ready', 'end-turn', 'PRESS WHEN READY'],
      ['exchange', 'exchange-chakra', 'EXCHANGE CHAKRA'],
    ]) {
      const previous = controls.querySelector(`[data-battle-${role}]`);
      const control = element('button', label, previous.className);
      control.setAttribute(`data-battle-${role}`, '');
      control.type = 'button';
      control.id = id;
      if (role === 'ready') control.setAttribute('aria-label', 'End turn');
      previous.replaceWith(control);
      if (role === 'ready') {
        const turn = element('h2', '', 'visually-hidden');
        turn.id = 'turn';
        turn.setAttribute('role', 'status');
        control.after(turn);
      }
    }
    const clock = controls.querySelector('[data-battle-clock]');
    clock.id = 'turn-clock';
    clock.setAttribute('aria-label', 'Turn time remaining');
    const currentBar = clock.querySelector('[data-battle-clock-bar]');
    const progress = element('progress', '', 'timer-bar');
    progress.id = 'turn-clock-bar';
    progress.max = 1;
    progress.value = 1;
    progress.setAttribute('data-battle-clock-bar', '');
    currentBar.replaceWith(progress);
    clock.querySelector('[data-battle-clock-seconds]').id = 'turn-clock-seconds';
    const chakra = controls.querySelector('[data-battle-chakra]');
    chakra.id = 'chakra';
    chakra.setAttribute('aria-label', 'Available chakra');
    chakra.replaceChildren();
  }
  const hud = BattleBoard.bindHud(hudRoot);
  const { chakra: chakraDisplay, clock: turnClock, exchange: exchangeButton, ready: readyButton } = hud;
  const chakraGroups = Object.fromEntries(engine.chakraTypes.map(type => {
    const group = element('span', '', 'chakra-item');
    group.setAttribute('role', 'img');
    group.dataset.energyCounter = type;
    group.dataset.chakra = type;
    group.append(element('span', '', `chakra-box ${chakraColors[type]}`), element('span', '', 'chakra-count'));
    chakraDisplay.append(group);
    return [type, group];
  }));
  const chakraTotal = element('span', '', 'chakra-item');
  chakraTotal.dataset.chakraTotal = '';
  chakraTotal.append(element('span', 'T', 'chakra-icon'), element('span', '', 'chakra-count'));
  chakraDisplay.append(chakraTotal);
  function renderChakraSquares(pool) {
    let total = 0;
    for (const type of engine.chakraTypes) {
      const group = chakraGroups[type];
      const count = pool[type];
      total += count;
      const label = `${count} ${type} chakra`;
      group.setAttribute('aria-label', label);
      group.title = label;
      group.lastElementChild.textContent = `X ${count}`;
    }
    chakraTotal.title = `${total} chakra in total`;
    chakraTotal.lastElementChild.textContent = `X ${total}`;
  }

  // ---- The end-of-turn sheet: random chakra and the order your skills resolve in.
  const confirmation = document.querySelector('#turn-confirmation');
  const exchangeDialog = document.querySelector('#exchange-dialog');
  const chakraColumns = confirmation.querySelector('.chakra-container');
  const submitTurn = document.querySelector('#submit-turn');
  submitTurn.textContent = 'CHOOSE';
  confirmation.querySelector('.cancel-buttonendturn').textContent = 'CANCEL';
  const randomStatus = confirmation.querySelector('#random-remaining');
  const randomPrompt = confirmation.querySelector('.chakrachoose');
  const randomCount = randomPrompt.querySelector('.chakrachoosered');
  const skillOrder = confirmation.querySelector('.skillorder');
  const turnSummary = confirmation.querySelector('#turn-skill-summary');
  const skillPayments = element('div', '', 'skill-payments');
  randomStatus.before(skillPayments);
  const availableRows = [...confirmation.querySelectorAll('.chakra-column .chakra-row')];
  const assignedRows = [...confirmation.querySelectorAll('.chakra-columnright .chakra-row')];
  const amounts = { available: {}, assigned: {} };
  const assignmentControls = {};
  // The shared sheet lists energy by color. Map its row order to Shinobi's chakra names.
  const chakraRowTypes = ['taijutsu', 'bloodline', 'ninjutsu', 'genjutsu'];
  chakraRowTypes.forEach((type, index) => {
    const availableRow = availableRows[index];
    const assignedRow = assignedRows[index];
    amounts.available[type] = availableRow.querySelector('.chakra-amount');
    amounts.assigned[type] = assignedRow.querySelector('.chakra-amount');
    amounts.available[type].classList.add('chakra-available');
    amounts.assigned[type].classList.add('chakra-assigned');
    for (const row of [availableRow, assignedRow]) row.querySelector('.chakra-name').textContent = type;
    const minus = availableRow.querySelector('.minus-button');
    const plus = availableRow.querySelector('.plus-button');
    for (const [control, delta, label] of [[minus, -1, 'Remove'], [plus, 1, 'Assign']]) {
      control.dataset.assign = `${type}-${delta}`;
      control.setAttribute('aria-label', `${label} ${type} chakra`);
      control.addEventListener('click', () => adjustAssignment(type, delta, control));
    }
    assignmentControls[type] = { minus, plus };
  });
  confirmation.querySelector('.chakra-column .chakra-title').textContent = 'CHAKRA LEFT:';
  confirmation.querySelector('.chakra-columnright .chakra-title').textContent = 'RANDOM CHAKRA:';
  randomPrompt.replaceChildren('CHOOSE ', randomCount, ' RANDOM CHAKRA');
  confirmation.querySelector('.cancel-buttonendturn').addEventListener('click', () => confirmation.close());

  const exchangeChoices = exchangeDialog.querySelector('.exchange_chakra_choices');
  const applyExchange = exchangeDialog.querySelector('#apply-exchange');
  const exchangeFrom = element('select');
  const exchangeTo = element('select');
  const exchangeLabels = ['Spend 2', 'Receive 1'].map((text, index) => {
    const label = element('label');
    label.append(text, index === 0 ? exchangeFrom : exchangeTo);
    return label;
  });
  exchangeFrom.id = 'exchange-from';
  exchangeTo.id = 'exchange-to';
  exchangeChoices.replaceChildren(...exchangeLabels);
  const exchangeColumns = [...exchangeDialog.querySelectorAll('.exchange_chakra_column')];
  const exchangeAmounts = { available: {}, assigned: {} };
  for (const [index, column] of exchangeColumns.entries()) {
    column.querySelector('.chakra-title').textContent = index === 0 ? 'Available' : 'After exchange';
    [...column.querySelectorAll('.exchange_chakra_row')].forEach((row, rowIndex) => {
      const type = chakraRowTypes[rowIndex];
      row.querySelector('.chakra-name').textContent = type;
      exchangeAmounts[index === 0 ? 'available' : 'assigned'][type] = row.querySelector('.chakra-amount');
      row.querySelectorAll('.exchange_symbol').forEach(symbol => symbol.remove());
    });
  }
  exchangeDialog.querySelector('.exchange_chakra_title').textContent = 'Chakra exchange';
  exchangeDialog.querySelector('.exchange_chakra_subtitle')?.remove();
  const exchangeStatus = element('p');
  exchangeStatus.setAttribute('role', 'status');
  applyExchange.before(exchangeStatus);
  exchangeDialog.querySelector('.cancel-buttonexchange').addEventListener('click', () => exchangeDialog.close());
  for (const select of [exchangeFrom, exchangeTo]) for (const type of engine.chakraTypes) {
    const option = element('option', type);
    option.value = type;
    select.append(option);
  }

  // ---- Surrender and the end of the battle.
  const surrender = document.querySelector('#surrender-confirm');
  // A "choose one" skill (Might Guy (8th Gate)'s Evening Elephant Next Steps) asks first: the enemy team, or one enemy.
  const targetChoice = document.querySelector('#target-choice');
  const leaveButton = document.querySelector('#leave-match');
  const endOverlay = document.querySelector('#battle-end');
  const endContinue = document.querySelector('#battle-end-continue');

  let game;
  let pending;
  let inspected = null;
  let queued = [];
  let exchanges = [];
  let random = {};
  let online;
  let playerInfo = [];
  let sending = false;
  let onlineError = '';
  let trackedMissions = [];
  let shownBattle;
  const healthChanges = new Map();
  const healthFeedbackDuration = 1800;
  let lastEnergyTurn;
  let seenChakraLosses;
  let orderPick = null;
  let endTimer;
  let shownEnd = null;
  // The pictures on the end screen: winning, losing, and surrendering.
  const endArt = { won: 'art/game-end/victory.jpg', lost: 'art/game-end/loss.jpg', surrendered: 'art/game-end/surrender.jpg' };
  let surrendered = false;
  function showEndScreen({ art, alt, title, lines, won }) {
    const picture = endOverlay.querySelector('.battle-end-portrait');
    picture.src = art;
    picture.alt = alt;
    picture.classList.add('battle-end-scene');
    endOverlay.querySelector('.battle-end-title').textContent = title;
    const message = endOverlay.querySelector('.battle-end-message');
    message.replaceChildren();
    lines.forEach((line, index) => message.append(...(index ? [element('br'), line] : [line])));
    endOverlay.classList.toggle('won', won);
    endOverlay.classList.toggle('surrendered', art === endArt.surrendered);
    endOverlay.hidden = false;
    endContinue.focus({ preventScroll: true });
  }

  function viewSide() {
    return online?.side ?? engine.active(game);
  }

  function playTurnEnergy() {
    const side = engine.active(game);
    if (game.winner !== null || (online && online.side !== side) || lastEnergyTurn === game.turn) return;
    const losses = game.chakraLosses.slice(seenChakraLosses[side]).filter(loss => loss.side === side);
    seenChakraLosses[side] = game.chakraLosses.length;
    lastEnergyTurn = game.turn;
    window.EnergyFX?.play({ gains: game.lastChakraGain, losses });
  }
  let clockSample;
  let clockTimer;
  let autoSubmittedRevision;

  function updateTurnClock() {
    clearInterval(clockTimer);
    turnClock.hidden = false;
    if (!online || game.winner !== null) {
      turnClock.querySelector('progress').value = game.winner === null ? 1 : 0;
      return;
    }
    const tick = () => {
      const now = clockSample.serverNow + (performance.now() - clockSample.receivedAt);
      const clock = BattleClock.readTurnClock(online.turnExpiresAt, online.turnDurationMs, now);
      BattleBoard.renderTurnClock(hud, clock);
      if (clock.remaining > 0 && BattleClock.shouldSubmitTurn(clock.remaining) && ownsTurn() && !sending &&
          autoSubmittedRevision !== online.revision && (queued.length || exchanges.length)) {
        const planned = protocol.plan(game, queued, exchanges);
        if (readyToSubmit(planned)) {
          autoSubmittedRevision = online.revision;
          submitDraft();
        }
      }
    };
    tick();
    clockTimer = setInterval(tick, 200);
  }

  function showBattleFeedback() {
    const fx = globalThis.BattleFX;
    const cards = game.teams.map((_, side) => BattleBoard.fighterCards(columnFor(side)));
    const faces = cards.map(team => team.map(BattleBoard.fighterPortrait));
    const hp = game.teams.map(units => units.map(unit => unit.hp));
    const previous = shownBattle;
    shownBattle = { hp, casts: game.battleCasts.length, winner: game.winner };
    if (!previous) {
      void fx?.enter(faces.flat());
      return;
    }
    for (const cast of fx ? game.battleCasts.slice(previous.casts) : []) {
      const actor = faces[cast.side][cast.slot];
      const targets = cast.targets.map(({ side, slot }) => faces[side][slot]);
      const self = targets.length === 1 && targets[0] === actor;
      void fx.cast({ actor, targets, fallbackProfile: {
        delivery: self ? 'self' : targets.length > 1 ? 'area' :
          cast.classes.includes('melee') || cast.classes.includes('physical') ? 'melee' : 'ranged',
        impact: self ? 'type/buffApply' : 'impacts/directional_impact_002',
      } });
    }
    const now = performance.now();
    const changes = [];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    hp.forEach((units, side) => units.forEach((health, slot) => {
      const change = BattleBoard.healthChange({ hp: previous.hp[side][slot] }, { hp: health });
      const face = faces[side][slot];
      const key = face.dataset.unitKey;
      if (change.delta) {
        healthChanges.set(key, { delta: change.delta, from: previous.hp[side][slot], at: now });
        const name = game.teams[side][slot].fighter.name;
        changes.push(`${name} ${change.delta > 0 ? 'gained' : 'lost'} ${Math.abs(change.delta)} health`);
        if (change.died) void fx?.death(face);
        else fx?.recoil(face, change.delta);
      }
      const recent = healthChanges.get(key);
      if (!recent) return;
      const elapsed = now - recent.at;
      if (elapsed >= healthFeedbackDuration) {
        healthChanges.delete(key);
        return;
      }
      if (!reduceMotion && elapsed < 360) {
        const { displayMaxHp } = BattleBoard.healthMetrics(game.teams[side][slot]);
        const from = Math.min(100, 100 * recent.from / displayMaxHp);
        const bar = cards[side][slot].querySelector('.health-bar');
        bar.animate([{ width: `${from}%` }, { width: bar.style.width }],
          { duration: 360, delay: -elapsed, easing: 'ease-out' });
      }
      const gained = recent.delta > 0;
      const badge = element('span', `${gained ? '+' : '−'}${Math.abs(recent.delta)}`,
        `battle-health-change ${gained ? 'health-gain' : 'health-loss'}`);
      badge.setAttribute('aria-hidden', 'true');
      badge.style.animationDuration = `${healthFeedbackDuration}ms`;
      badge.style.animationDelay = `-${elapsed}ms`;
      face.append(badge);
    }));
    if (changes.length) battleAnnouncement.textContent = changes.join('. ') + '.';
    if (fx && previous.winner === null && (game.winner === 0 || game.winner === 1)) {
      fx.victory(faces[game.winner].filter((_, slot) => hp[game.winner][slot] > 0));
      fx.defeat(faces[1 - game.winner]);
    }
  }

  function ownsTurn() {
    return !online || online.side === engine.active(game);
  }

  function resetDraft() {
    pending = null;
    queued = [];
    exchanges = [];
    random = {};
    orderPick = null;
    if (confirmation.open) confirmation.close();
    if (exchangeDialog.open) exchangeDialog.close();
  }

  function draftKey() {
    return `shinobi-turn-draft:${ShinobiProfile.account.username}`;
  }

  function saveDraft() {
    if (!online || !ownsTurn() || game.winner !== null) return;
    try {
      sessionStorage.setItem(draftKey(), JSON.stringify({
        id: online.id, revision: online.revision, queued, exchanges, random,
      }));
    } catch { /* Browser storage can be disabled. */ }
  }

  function restoreDraft() {
    if (!ownsTurn() || game.winner !== null) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey()));
      if (saved?.id !== online.id || saved.revision !== online.revision) return;
      const planned = protocol.plan(game, saved.queued, saved.exchanges);
      if (!planned) return;
      queued = saved.queued;
      exchanges = saved.exchanges;
      if (randomChakraState(planned, saved.random)) random = saved.random;
    } catch { /* Ignore old or unusable drafts. */ }
  }

  function randomChakraState(planned, assignments = random) {
    return planned && BattleChakra.projectRandomChakra(planned.pool, engine.chakraTypes, planned.randomCost, assignments);
  }

  function missingSkillPayment(planned) {
    return planned.paymentSlots.some(slot => !queued.find(move => move.slot === slot).chakraColor);
  }

  function readyToSubmit(planned) {
    return randomChakraState(planned)?.remaining === 0 && !missingSkillPayment(planned);
  }

  function withMove(unit, index, target) {
    const move = { slot: unit.slot, skill: index,
      target: protocol.encodeTarget(target) };
    const draft = [...queued];
    const slot = draft.findIndex(entry => entry.slot === unit.slot);
    if (slot < 0) draft.push(move);
    else draft[slot] = move;
    return draft;
  }

  function legalTargets(unit, index) {
    return engine.options(game, unit, index, { ignoreCost: true }).filter(target =>
      protocol.plan(game, withMove(unit, index, target), exchanges));
  }

  // What clicking a portrait means while a skill is selected: that character, or (for skills that hit a
  // whole team) the team they are on. Area skills highlight every character they reach.
  function targetForUnit(unit, legal) {
    if (legal.includes(unit)) return unit;
    if (legal.some(target => Array.isArray(target) &&
        (pending?.firstTarget ? target[0] === pending.firstTarget && target[1] === unit : target[0] === unit))) return unit;
    if (!unit.hp || !pending) return undefined;
    const ally = unit.side === pending.unit.side;
    if (engine.chouzaBlocksTarget(game, pending.unit, unit, !ally)) return undefined;
    if (ally && legal.includes('all allies')) return 'all allies';
    if (!ally && legal.includes('all enemies')) return 'all enemies';
    return undefined;
  }

  function unqueue(slot) {
    const index = queued.findIndex(move => move.slot === slot);
    if (index < 0) return false;
    queued.splice(index, 1);
    random = {};
    render();
    return true;
  }

  function renderSkillOrder() {
    const summary = [];
    skillOrder.replaceChildren(...queued.map((move, index) => {
      const unit = game.teams[engine.active(game)][move.slot];
      const skill = engine.skillFor(game, unit, move.skill);
      const name = engine.skillName(unit, move.skill, game, skill);
      const target = protocol.targetFor(game, move.target);
      const targetName = Array.isArray(target) ? target.map(fighter => fighter.fighter.name).join(', then ')
        : typeof target === 'string' ? target : target?.fighter.name;
      const label = targetName ? `${name} → ${targetName}` : name;
      summary.push(element('li', label));
      const preview = button('', () => {
        if (orderPick === null) orderPick = index;
        else if (orderPick === index) orderPick = null;
        else {
          [queued[orderPick], queued[index]] = [queued[index], queued[orderPick]];
          orderPick = null;
          saveDraft();
          render();
        }
        renderSkillOrder();
      }, 'skillpreview');
      preview.title = `${name}. Click two skills to swap their order; double-click to remove.`;
      preview.setAttribute('aria-label', `${index + 1}. ${label}`);
      preview.setAttribute('aria-pressed', String(orderPick === index));
      preview.addEventListener('dblclick', () => {
        orderPick = null;
        unqueue(move.slot);
        renderConfirmation();
      });
      const art = image(skillArt(skill), 'portrait');
      if (art) preview.append(art);
      else preview.textContent = name;
      return preview;
    }));
    turnSummary.replaceChildren(...summary);
    turnSummary.hidden = !summary.length;
  }

  function renderSkillPayments(planned) {
    skillPayments.replaceChildren(...(planned?.paymentSlots ?? []).map(slot => {
      const move = queued.find(entry => entry.slot === slot);
      const unit = game.teams[engine.active(game)][slot];
      const name = engine.skillName(unit, move.skill, game);
      const label = element('label', name + ' chakra: ');
      const select = element('select');
      select.dataset.skillPayment = String(slot);
      select.append(new Option('Choose color', ''));
      const withColor = color => queued.map(entry => entry === move ? { ...entry, chakraColor: color || undefined } : entry);
      for (const type of engine.chakraTypes) {
        const option = new Option(type[0].toUpperCase() + type.slice(1), type);
        option.disabled = !protocol.plan(game, withColor(type), exchanges);
        select.append(option);
      }
      select.value = move.chakraColor ?? '';
      select.addEventListener('change', () => {
        const next = withColor(select.value);
        const updated = protocol.plan(game, next, exchanges);
        if (!updated) return;
        queued = next;
        if (!randomChakraState(updated)) random = {};
        saveDraft();
        renderConfirmation();
        skillPayments.querySelector(`[data-skill-payment="${slot}"]`)?.focus();
      });
      label.append(select);
      return label;
    }));
  }

  function renderConfirmation() {
    const planned = protocol.plan(game, queued, exchanges);
    const projection = randomChakraState(planned);
    const missing = planned && missingSkillPayment(planned);
    chakraColumns.hidden = !projection || !planned.randomCost || missing;
    randomPrompt.hidden = chakraColumns.hidden;
    renderSkillOrder();
    renderSkillPayments(planned);
    if (!projection) {
      randomStatus.textContent = 'Review your queued skills and chakra assignments.';
      submitTurn.disabled = true;
      return;
    }
    const { remaining, pool } = projection;
    randomCount.textContent = String(remaining);
    randomStatus.textContent = missing ? 'Choose the chakra color for your skill above.' : planned.randomCost
      ? remaining ? `Choose ${remaining} random chakra with the + and - buttons before ending your turn.` : 'Random chakra assigned.'
      : queued.length ? 'Ready to resolve your queued skills.' : 'End your turn without using a skill?';
    submitTurn.disabled = missing || remaining !== 0;
    BattleChakra.renderRandomAssignments(amounts, pool, random);
    for (const type of engine.chakraTypes) {
      const { minus, plus } = assignmentControls[type];
      minus.disabled = !random[type];
      plus.disabled = remaining === 0 || pool[type] <= 0;
    }
  }

  function adjustAssignment(type, delta, control) {
    const projection = randomChakraState(protocol.plan(game, queued, exchanges));
    if (!projection) return;
    BattleChakra.adjustRandomChakra(projection.pool, random, projection.remaining, type, delta);
    saveDraft();
    renderConfirmation();
    if (control.disabled) {
      const { minus, plus } = assignmentControls[type];
      (delta === 1 && !submitTurn.disabled ? submitTurn : delta === 1 ? minus : plus).focus();
    }
  }

  async function send(action) {
    if (sending || !ownsTurn()) return;
    sending = true;
    onlineError = '';
    await ShinobiMatchmaking.act(action);
    sending = false;
    if (game) render();
  }

  function choose(target) {
    if (!pending) return;
    const pairs = legalTargets(pending.unit, pending.index).filter(Array.isArray);
    if (pairs.length && !pending.firstTarget) {
      if (!pairs.some(([first]) => first === target)) return;
      pending.firstTarget = target;
      playArenaSound('click');
      render();
      return;
    }
    if (pending.firstTarget) target = [pending.firstTarget, target];
    const draft = withMove(pending.unit, pending.index, target);
    if (protocol.plan(game, draft, exchanges)) {
      queued = draft;
      random = {};
      pending = null;
      playArenaSound('click');
      render();
    }
  }

  function cancelTargeting() {
    if (!pending) return false;
    pending = null;
    render();
    return true;
  }

  // A skill that can hit the enemy team or one enemy (Might Guy (8th Gate)'s Evening Elephant Next Steps): its targets
  // hold 'all enemies' and the single enemies it could pick instead.
  function offersTeamChoice(legal) {
    return legal.includes('all enemies') && legal.some(target => target && typeof target === 'object' && !Array.isArray(target));
  }
  // Pressing such a skill opens a pop-up: THE ENEMY TEAM queues it on the team, ONE ENEMY lets you click the enemy.
  function askTeamChoice(skillName) {
    if (!pending || !offersTeamChoice(legalTargets(pending.unit, pending.index))) return;
    targetChoice.querySelector('.target-choice-skill').textContent = skillName;
    if (!targetChoice.open) targetChoice.showModal();
    targetChoice.querySelector('#target-choice-one').focus();
  }
  targetChoice.querySelector('#target-choice-team').addEventListener('click', () => {
    targetChoice.close('team');
    choose('all enemies');
  });
  targetChoice.querySelector('#target-choice-one').addEventListener('click', () => targetChoice.close('one'));
  targetChoice.querySelector('#target-choice-cancel').addEventListener('click', () => targetChoice.close('cancel'));
  // Escape (or CANCEL) closes it and lets go of the skill, as Escape does while aiming.
  targetChoice.addEventListener('close', () => {
    if (!['team', 'one'].includes(targetChoice.returnValue)) cancelTargeting();
    targetChoice.returnValue = '';
  });

  function currentSkills(unit) {
    const active = Array.from({ length: engine.slotCount?.(game, unit) ?? 4 }, (_, index) => {
      const skill = engine.skillFor(game, unit, index);
      return { skill, title: engine.skillName(unit, index, game, skill), index };
    });
    const extras = unit.fighter.skills.slice(4).filter(skill => /^Passive:/i.test(skill.name) ||
      (skill.name === '7th Gate' && engine.effect(game, unit, 'guySeventhGate')) ||
      (skill.name === '6th Gate' && engine.effect(game, unit, 'guySixthGate')) ||
      (skill.name === 'Drunken Frenzy' && engine.effect(game, unit, 'drunkenFrenzy')) ||
      // Kushimaru Kuriarare (Reanimated)'s passive (kito named it Wire Strings, without "Passive:").
      (skill.name === 'Wire Strings' && unit.fighter.id === '/chars/edo-tensei-kuriarare-(s)'));
    return [...active, ...extras.map(skill => ({ skill, title: skill.name }))];
  }

  const kyuubiUnleashedHat = 'art/rank-hats/kyuubi-unleashed.png';
  // A host of The Fox Sealed wears the form they picked from Kurama's sealed skills: Three-, Four- and Six-Tailed
  // Kyuubi, or Kurama Chakra Mode Level I, Level II and Kurama Tailed Beast Mode.
  const kyuubiSealedHats = {
    tails: { 1: 'art/rank-hats/kyuubi-three-tails-v2.png', 2: 'art/rank-hats/kyuubi-four-tails.png', 3: 'art/rank-hats/kyuubi-six-tails.png' },
    mode: { 1: 'art/rank-hats/kurama-chakra-mode.png', 2: 'art/rank-hats/kurama-chakra-mode-2.png', 3: 'art/rank-hats/kurama-tailed-beast-mode.png' },
  };
  const kyuubiSealedHat = unit => kyuubiSealedHats.tails[unit.kyuubi?.tails] ?? kyuubiSealedHats.mode[unit.kyuubi?.mode];
  // Shukaku after The Shukaku Unleashed, and the ally he is sealed inside (The Shukaku Sealed). A Kurama form hat
  // comes first on a host carrying both.
  const shukakuHat = 'art/rank-hats/shukaku.png';
  // Matatabi after The Matatabi Unleashed, and the ally she is sealed inside (The Matatabi Sealed).
  const matatabiHat = 'art/rank-hats/matatabi.png';
  const beastHat = unit => kyuubiSealedHat(unit) ?? (unit.shukakuUnleashed || unit.shukakuHost ? shukakuHat
    : unit.matatabiUnleashed || unit.matatabiHost ? matatabiHat : undefined);

  function portraitKindFor(unit) {
    if (unit.portraitKind) return unit.portraitKind;
    // Hidan (S) wears his skull face while his Blood Curse Ritual is active.
    if (unit.bloodCurse?.owner && engine.effect(game, unit, 'bloodCurse')) return 'blood-curse-ritual';
    // Might Guy (8th Gate) wears his Final Stance face while Final Stance is up.
    if (engine.effect(game, unit, 'guyFinalStanceFace')) return 'final-stance';
    // Killer Bee (Shinobi War) wears his Hachibi cloak face while Hachibi Chakra Cloak's defense lasts, and Madara
    // (Reanimated Susanoo) his Perfect Susanoo face while his passive is active (battle-faces-content.js).
    if (unit.fighter.id === '/chars/shinobi-alliance-bee-(s)' && unit.beeCloak?.points > 0) return 'hachibi-cloak';
    if (unit.fighter.id === '/chars/edo-tensei-susanoo-madara-(s)' && engine.effect(game, unit, 'perfectSusanoo')) {
      return 'perfect-susanoo';
    }
    return engine.effect(game, unit, 'guySeventhGate') ? 'seventh-gate'
      : engine.effect(game, unit, 'guySixthGate') ? 'sixth-gate'
      : engine.effect(game, unit, 'livingCorpseReanimation') ? 'reanimation' : undefined;
  }

  // Looking at a character (their story and skills) or one of their skills, in the bottom scroll.
  function inspect(unit, index = null) {
    inspected = { side: unit.side, slot: unit.slot, index };
    scrollPanel.select('skill');
    renderSkillPanel();
  }

  // With nothing picked, the skill box shows who you are fighting: their avatar, name, rank and level, clan,
  // ladder place, ranked record and team (as Naruto-Arena does). Click one of their characters to read about it.
  function opponentSummary() {
    const other = 1 - viewSide();
    const info = playerInfo[other] ?? {};
    const avatar = element('img', '', 'skillviewimage opponent-summary-avatar');
    avatar.alt = `${playerName(other)} avatar`;
    avatar.src = playerAvatarFor(other);
    avatar.addEventListener('error', () => { avatar.src = defaultAvatar; }, { once: true });
    const rank = info.level ? `${playerRank(other)} · LEVEL ${info.level}` : playerRank(other);
    const stats = element('div', '', 'ingameskilldescription opponent-summary-stats');
    const stat = (label, value) => {
      const line = element('p', '', 'opponent-summary-stat');
      line.append(element('span', `${label}: `, 'opponent-summary-label'), element('strong', value));
      stats.append(line);
    };
    if (!online) stat('MATCH', 'LOCAL GAME');
    else {
      stat('CLAN', info.clan ?? 'NONE');
      if (!info.bot) stat('LADDER', info.ladderRank ? `#${info.ladderRank}` : 'UNRANKED');
      if (info.ranked) stat('RECORD', `${info.ranked.wins} W · ${info.ranked.losses} L`);
    }
    const team = element('div', '', 'opponent-summary-team');
    team.setAttribute('role', 'group');
    team.setAttribute('aria-label', `${playerName(other)} team`);
    for (const unit of game.teams[other]) {
      const face = button('', () => {
        if (pending) {
          const target = targetForUnit(unit, legalTargets(pending.unit, pending.index));
          if (target !== undefined) choose(target);
          return;
        }
        inspect(unit);
      }, 'opponent-summary-face');
      face.title = unit.fighter.name;
      face.setAttribute('aria-label', `Read about ${unit.fighter.name}`);
      face.classList.toggle('knocked-out', unit.hp === 0);
      const photo = portrait(unit.fighter);
      if (photo) face.append(photo);
      else face.textContent = unit.fighter.name;
      team.append(face);
    }
    return [avatar, element('p', 'YOUR OPPONENT', 'opponent-summary-tag'), element('p', playerName(other), 'ingameskillname'),
      element('p', rank, 'ingamecharacterrole'), stats, team];
  }

  function targetInstruction(legal) {
    if (legal.some(Array.isArray)) {
      return pending.firstTarget ? 'Choose the second enemy to stun helpful skills.' : 'Choose the first enemy to stun harmful skills.';
    }
    if (legal.includes('all enemies') && legal.includes('all allies')) return 'Choose a highlighted portrait to target its whole team.';
    if (offersTeamChoice(legal)) return 'Choose one enemy.';
    if (legal.includes('all enemies')) return 'Choose any highlighted enemy to target the whole enemy team.';
    if (legal.includes('all allies')) return 'Choose any highlighted teammate to target your whole team.';
    const allies = legal.some(target => target.side === pending.unit.side);
    const enemies = legal.some(target => target.side !== pending.unit.side);
    if (allies && enemies) return 'Choose a highlighted teammate or enemy.';
    if (enemies) return 'Choose a highlighted enemy.';
    if (legal.length === 1 && legal[0] === pending.unit) return 'Choose your own portrait.';
    if (allies) return 'Choose a highlighted teammate.';
    return 'No targets available.';
  }

  function renderSkillPanel(legal) {
    const skillError = element('p', onlineError, 'match-error');
    skillError.hidden = !onlineError;
    const shown = pending ? { unit: pending.unit, index: pending.index } :
      inspected ? { unit: game.teams[inspected.side][inspected.slot], index: inspected.index } : null;
    panel.classList.toggle('opponent-summary', !shown);
    if (!shown) {
      panel.replaceChildren(...opponentSummary(), skillError);
      return;
    }
    const { unit } = shown;
    const skills = currentSkills(unit);
    const entry = shown.index === null ? null
      : pending ? { skill: pending.skill, title: engine.skillName(unit, pending.index, game, pending.skill), index: pending.index }
      : skills[shown.index];
    const icons = element('div', '', 'skill-browser-icons');
    icons.setAttribute('role', 'group');
    icons.setAttribute('aria-label', `${unit.fighter.name} skills`);
    skills.forEach(({ skill, title }, position) => {
      const icon = element('button', '', 'skill-browser-icon');
      icon.type = 'button';
      // Phones: a tap opens the small info tab beside the icon. Mouse: a click shows the skill in the viewer.
      const toggle = withTip(icon, `skill:${unit.side}:${unit.slot}:${position}`,
        () => ({ title, description: shownDescription(skill, unit.fighter), context: unit.fighter.name }));
      icon.addEventListener('click', event => {
        if (touchIcons.matches) {
          toggle(event);
          return;
        }
        hideTip();
        inspected = { side: unit.side, slot: unit.slot, index: position };
        renderSkillPanel();
        panel.querySelectorAll('.skill-browser-icon')[position]?.focus({ preventScroll: true });
      });
      icon.setAttribute('aria-label', title);
      icon.setAttribute('aria-pressed', String(entry?.skill === skill));
      const art = image(skillArt(skill), 'portrait');
      if (art) icon.append(art);
      else icon.textContent = title;
      icons.append(icon);
    });
    const picture = entry ? image(skillArt(entry.skill), 'skillviewimage') : portrait(unit.fighter, portraitKindFor(unit));
    if (picture && !entry) picture.classList.add('skillviewimage');
    const nodes = [picture ?? element('span', '', 'skillviewimage'), icons];
    if (entry) {
      const { skill, title } = entry;
      const energy = element('div', '', 'energytext');
      energy.append(element('span', 'CHAKRA: '));
      const costIcons = skill.images.filter(ref => ref.kind === 'page-energy');
      if (Number.isInteger(entry.index) && entry.index < 4 && !costIcons.length) {
        for (const type of engine.skillCosts(game, unit, entry.index)) {
          energy.append(element('span', '', `chakra-box ${chakraColors[type] ?? 'random'}`));
        }
      }
      for (const ref of costIcons) {
        const icon = image(ref, 'energy', ref.title || ref.alt || 'Chakra');
        if (icon) energy.append(icon);
      }
      if (energy.children.length === 1) energy.append(element('span', skill.chakra || 'NONE'));
      const cooldown = Number.isInteger(entry.index) && entry.index < 4 ? engine.cooldownRemaining(game, unit, entry.index) : 0;
      nodes.push(element('p', title, 'ingameskillname'), energy,
        element('p', shownDescription(skill, unit.fighter), 'ingameskilldescription'),
        element('p', `CLASSES: ${shownClasses(skill, unit.fighter) || 'UNLISTED'}`, 'ingameclasses'),
        element('p', `COOLDOWN: ${skill.cooldown || 0}${cooldown ? ` (${cooldown} LEFT)` : ''}`, 'ingamecooldown'));
      if (pending) nodes.push(element('p', targetInstruction(legal ?? legalTargets(unit, pending.index)), 'ingame-target-hint'));
    } else {
      const { hp, hpCap, displayMaxHp } = BattleBoard.healthMetrics(unit);
      const defense = unit.shields + (unit.barriers?.find(barrier => barrier.perfectSusanoo)?.points ?? 0) +
        (unit.barriers ?? []).filter(barrier => barrier.shown && barrier.until >= game.turn)
          .reduce((sum, barrier) => sum + barrier.points, 0);
      const notes = [`ROLE: ${ShinobiRoles.role(unit.fighter)}`, `${BattleBoard.formatHealth(hp, hpCap, displayMaxHp)} HP`];
      if (defense) notes.push(`${defense} DESTRUCTIBLE DEFENSE`);
      if (unit.stoneGolem !== undefined) notes.push(`GOLEM: ${unit.stoneGolem} DEFENSE`);
      if (unit.neurotoxin) notes.push(`NEUROTOXIN: ${unit.neurotoxin} STACK${unit.neurotoxin === 1 ? '' : 'S'}`);
      nodes.push(element('p', unit.fighter.name, 'ingameskillname'), element('p', notes.join(' · '), 'ingamecharacterrole'),
        element('p', unit.fighter.bio, 'ingameskilldescription'));
    }
    nodes.push(skillError);
    panel.replaceChildren(...nodes);
  }

  // Short Naruto-Arena style lines for what an effect does to the character it sits on (effect-tips.js).
  function effectLines(source, unit, name, harmful) {
    const how = { harmful, self: unit === source, enemy: unit.side !== source.side };
    // A host of the sealed Kyuubi uses Kurama's skills, so their tips are under Kurama.
    return globalThis.shinobiEffectLines?.(source.fighter.id, name, how) ??
      (source.kyuubi ? globalThis.shinobiEffectLines?.(source.kyuubi.fighter.id, name, how) : null) ?? null;
  }

  function statusIcons(unit, container) {
    if (!unit.hp) return;
    const box = element('div', '', 'status-icons');
    for (const status of engine.statuses(game, unit)) {
      const source = game.teams[status.side]?.[status.slot];
      if (!source) continue;
      const current = engine.skillFor(game, source, status.index);
      const name = status.name ?? current?.name ?? 'Battle effect';
      const skill = source.fighter.skills.find(entry => entry.name === name) ??
        source.kyuubi?.fighter.skills.find(entry => entry.name === name) ?? current;
      const turns = status.until === Infinity ? null : Math.max(1, Math.ceil((status.until - game.turn + 1) / 2));
      const context = `${source.fighter.name} · ${turns === null ? 'Permanent' : `${turns} turn${turns === 1 ? '' : 's'} left`}`;
      const icon = element('button', '', 'status-icon');
      icon.type = 'button';
      const turnsText = turns === null ? 'PERMANENT' : `${turns} TURN${turns === 1 ? '' : 'S'} LEFT`;
      const toggle = withTip(icon, `status:${unit.side}:${unit.slot}:${status.side}:${status.slot}:${name}`,
        () => ({ title: name, lines: status.onlyLines ? status.lines : status.lines ? [...status.lines, ...(effectLines(source, unit, name, status.harmful) ?? [])]
          : effectLines(source, unit, name, status.harmful), description: skill ? shownDescription(skill, source.fighter) : '',
          context: turnsText }));
      icon.addEventListener('click', toggle);
      icon.classList.toggle('harmful', status.harmful);
      const text = `${name} · ${context}`;
      icon.setAttribute('aria-label', text);
      const art = skill && image(skillArt(skill), 'portrait');
      if (art) icon.append(art);
      else icon.textContent = '!';
      box.append(icon);
    }
    // Your queued skill, shown small on the character it targets (as on Comic and Pokémon Arena).
    if (ownsTurn() && game.winner === null) {
      for (const move of queued) {
        const actor = game.teams[engine.active(game)][move.slot];
        const target = protocol.targetFor(game, move.target);
        const hits = target === unit || (Array.isArray(target) && target.includes(unit)) || (target === 'all enemies' && unit.side !== actor.side && unit.hp) ||
          (target === 'all allies' && unit.side === actor.side && unit.hp);
        if (!hits) continue;
        const skill = engine.skillFor(game, actor, move.skill);
        const role = Array.isArray(target) ? (target[0] === unit ? ' · First target' : ' · Second target') : '';
        const title = `Queued: ${engine.skillName(actor, move.skill, game, skill)}${role}`;
        const marker = element('button', '', 'status-icon queued-marker');
        marker.type = 'button';
        marker.addEventListener('click', withTip(marker, `queued:${unit.side}:${unit.slot}:${move.slot}`,
          () => ({ title, description: shownDescription(skill, actor.fighter), context: `${actor.fighter.name} · this turn` })));
        marker.setAttribute('aria-label', title);
        const art = image(skillArt(skill), 'portrait');
        if (art) marker.append(art);
        else marker.textContent = '!';
        box.append(marker);
      }
    }
    if (box.children.length) container.append(box);
  }

  // Kinkaku (Edo Tensei Kyuubi)'s rage meter (Passive: Kyuubi Rage): a red tank of boiling Kyuubi chakra under his
  // health bar, like the Hulk's in Comic Arena. Cards are rebuilt on every render, so the last value shown is kept per
  // fighter: a change animates from the old value (picking up where it was if the board redraws mid-animation).
  const kinkakuId = '/chars/kinkaku-edo-tensei-kyuubi';
  const rageShown = new Map();
  const rageAnimationMs = 650;
  function rageMeter(unit) {
    const rage = Math.max(0, Math.min(100, Math.round(unit.kinkakuRage ?? 0)));
    const key = `${unit.side}:${unit.slot}`;
    const now = performance.now();
    let record = rageShown.get(key);
    if (!record) record = { from: rage, to: rage, at: -Infinity };
    else if (record.to !== rage) record = { from: record.to, to: rage, at: now };
    rageShown.set(key, record);
    const meter = element('div', '', 'rage-bar-container kyuubi-rage-meter');
    meter.setAttribute('role', 'meter');
    meter.setAttribute('aria-label', 'Rage');
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', '100');
    meter.setAttribute('aria-valuenow', String(rage));
    meter.title = `Rage ${rage}/100`;
    const fluid = element('div', '', 'rage-bar rage-fluid');
    fluid.append(element('span', '', 'rage-surface'));
    for (let index = 1; index <= 6; index += 1) fluid.append(element('span', '', `rage-bubble rage-bubble-${index}`));
    meter.append(fluid, element('span', `${rage}/100`, 'rage-text'));
    meter.classList.toggle('rage-empty', rage <= 0);
    meter.classList.toggle('rage-full', rage >= 100);
    const elapsed = now - record.at;
    if (elapsed < rageAnimationMs + 250 && record.from !== record.to) {
      // Start at the old value, then slide to the new one; a pulse shows which way it went.
      fluid.style.width = `${record.from}%`;
      fluid.style.transitionDelay = `-${Math.round(elapsed)}ms`;
      meter.classList.add(record.to > record.from ? 'rage-surge' : 'rage-drain');
      meter.style.setProperty('--rage-pulse-delay', `-${Math.round(elapsed)}ms`);
      requestAnimationFrame(() => requestAnimationFrame(() => { fluid.style.width = `${rage}%`; }));
    } else {
      fluid.style.width = `${rage}%`;
    }
    return meter;
  }
  // At 100 rage, red Kyuubi chakra tails bubble up over his portrait.
  const svgNS = 'http://www.w3.org/2000/svg';
  function rageTails() {
    const wrap = element('span', '', 'kyuubi-rage-tails');
    wrap.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    const defs = document.createElementNS(svgNS, 'defs');
    defs.innerHTML = '<linearGradient id="kyuubi-tail-fill" x1="0" y1="1" x2="0" y2="0">' +
      '<stop offset="0" stop-color="#b00000"/><stop offset=".35" stop-color="#ff1f0a"/>' +
      '<stop offset=".75" stop-color="#ff7a2a"/><stop offset="1" stop-color="#ffe0a0"/></linearGradient>';
    svg.append(defs);
    // Tails rooted below the bottom edge that curl up the sides of his face, leaving his eyes and grin clear.
    const tails = [
      'M0 112 C -6 86, 10 64, 2 44 C -4 30, 4 18, 12 12 C 6 24, 8 34, 14 46 C 22 66, 12 88, 16 112 Z',
      'M14 112 C 12 92, 26 76, 20 58 C 16 46, 22 36, 31 32 C 26 42, 28 52, 32 62 C 36 80, 28 96, 30 112 Z',
      'M44 112 C 42 100, 50 94, 48 84 C 54 92, 58 100, 56 112 Z',
      'M86 112 C 88 92, 74 76, 80 58 C 84 46, 78 36, 69 32 C 74 42, 72 52, 68 62 C 64 80, 72 96, 70 112 Z',
      'M100 112 C 106 86, 90 64, 98 44 C 104 30, 96 18, 88 12 C 94 24, 92 34, 86 46 C 78 66, 88 88, 84 112 Z',
    ];
    tails.forEach((d, index) => {
      const group = document.createElementNS(svgNS, 'g');
      group.setAttribute('class', `kyuubi-tail kyuubi-tail-${index + 1}`);
      const body = document.createElementNS(svgNS, 'path');
      body.setAttribute('d', d);
      body.setAttribute('class', 'kyuubi-tail-body');
      body.setAttribute('fill', 'url(#kyuubi-tail-fill)');
      // A bright core inside each tail, like boiling chakra.
      const core = document.createElementNS(svgNS, 'path');
      core.setAttribute('d', d);
      core.setAttribute('class', 'kyuubi-tail-core');
      group.append(body, core);
      svg.append(group);
    });
    wrap.append(svg);
    for (let index = 1; index <= 9; index += 1) wrap.append(element('span', '', `kyuubi-tail-bubble kyuubi-tail-bubble-${index}`));
    return wrap;
  }

  function fighterCard(unit, legal, own) {
    const card = element('div', '', 'character-card');
    card.setAttribute('data-battle-fighter', '');
    card.classList.toggle('knocked-out', unit.hp === 0);
    const portraitKind = portraitKindFor(unit);
    const target = pending ? targetForUnit(unit, legal) : undefined;
    const face = button('', () => {
      if (pending) {
        if (target !== undefined) choose(target);
        return;
      }
      inspect(unit);
    }, 'character-face');
    face.setAttribute('aria-label', `${pending ? 'Target' : 'Read about'} ${unit.fighter.name}`);
    if (pending?.firstTarget === unit) {
      face.setAttribute('aria-label', `First target selected: ${unit.fighter.name}`);
      face.setAttribute('aria-pressed', 'true');
      card.dataset.firstTarget = '';
    }
    face.dataset.characterId = unit.fighter.id;
    face.dataset.unitKey = `${unit.side}:${unit.slot}`;
    face.setAttribute('data-battle-portrait', '');
    const photo = portrait(unit.fighter, portraitKind);
    if (photo) face.append(photo);
    // Evasion: two afterimages slide off the portrait and the chance sits in the middle, so players see it
    // without opening the status icons. (A guaranteed block is Nullify and keeps its status icon only.)
    const dodge = unit.hp ? engine.evasionChance(game, unit) : 0;
    face.classList.toggle('has-dodge', dodge > 0);
    if (dodge > 0) {
      const percent = Math.min(99, Math.max(1, Math.round(dodge * 100)));
      if (photo) {
        for (const delay of [0, 1]) {
          const ghost = photo.cloneNode();
          ghost.className = 'dodge-ghost';
          ghost.alt = '';
          ghost.setAttribute('aria-hidden', 'true');
          ghost.style.setProperty('--dodge-delay', String(delay));
          face.append(ghost);
        }
      }
      const marker = element('span', `${percent}%`, 'dodge-marker');
      marker.setAttribute('aria-hidden', 'true');
      face.append(marker);
      face.dataset.dodge = String(percent);
      face.setAttribute('aria-label', `${face.getAttribute('aria-label')}, ${percent}% evasion`);
    }
    // A fallen character gets a painted red X; while their portrait is shattering it is hidden.
    if (unit.hp === 0) {
      const cross = element('span', '', 'death-x');
      // Painted in once, right after the shatter; re-renders pick the stroke up where it is.
      const since = Date.now() - (shatteringUntil.get(`${unit.side}:${unit.slot}`) ?? -Infinity);
      if (since >= 0 && since < 450) {
        cross.classList.add('painting');
        cross.style.animationDelay = `-${since}ms`;
      }
      face.append(cross);
    }
    face.classList.toggle('shattering', (shatteringUntil.get(face.dataset.unitKey) ?? -Infinity) > Date.now());
    if (pending && target !== undefined && typeof target === 'string') {
      face.addEventListener('pointerenter', () => sides.dataset.areaHover = `${unit.side === pending?.unit.side ? 'allies' : 'enemies'}`);
      face.addEventListener('pointerleave', () => delete sides.dataset.areaHover);
    }
    // The rank hat frames each face, as the comic and Pokémon frames do.
    const hat = element('img', '', 'rank-hat');
    hat.alt = '';
    // Kurama's hat becomes the Nine-Tailed Fox once he has used The Fox Unleashed.
    hat.src = unit.kyuubiUnleashed ? kyuubiUnleashedHat
      : beastHat(unit) ?? rankHats.get(playerRank(unit.side)) ?? rankHats.get(defaultRank);
    if (unit.kyuubiUnleashed) hat.classList.add('kyuubi-unleashed-hat');
    else if (kyuubiSealedHat(unit)) hat.classList.add('kyuubi-sealed-hat');
    else if (beastHat(unit)) hat.classList.add('tailed-beast-hat');
    const health = BattleBoard.createHealthBar(`${unit.fighter.name} health`, unit);
    const { hp, hpCap, displayMaxHp } = BattleBoard.healthMetrics(unit);
    health.append(element('span', BattleBoard.formatHealth(hp, hpCap, displayMaxHp), 'health-text'));
    card.append(hat, face, health);
    // Kinkaku (Edo Tensei Kyuubi): his rage meter under his health bar, and red chakra tails on his face at 100 rage.
    if (unit.fighter.id === kinkakuId) {
      card.classList.add('has-rage-meter', 'kyuubi-rage-card');
      card.append(rageMeter(unit));
      if (unit.hp > 0 && (unit.kinkakuRage ?? 0) >= 100) {
        face.classList.add('kyuubi-rage-full');
        face.append(rageTails());
      }
    }
    const defense = unit.shields + (unit.barriers?.find(barrier => barrier.perfectSusanoo)?.points ?? 0) +
        (unit.barriers ?? []).filter(barrier => barrier.shown && barrier.until >= game.turn)
          .reduce((sum, barrier) => sum + barrier.points, 0);
    if (defense) {
      const shield = element('span', String(defense), 'defense-badge');
      shield.title = `${defense} destructible defense`;
      card.append(shield);
    }
    const skills = own ? skillScroll(unit) : null;
    statusIcons(unit, skills ?? card);
    card.classList.toggle('area-target', typeof target === 'string');
    card.dataset.team = unit.side === pending?.unit.side ? 'allies' : 'enemies';
    if (skills) card.append(skills);
    BattleBoard.setFighterTarget(card, { selecting: Boolean(pending), legal: target !== undefined || pending?.firstTarget === unit });
    return card;
  }

  // Two clicks or taps on the same fighter's queue box close together count as a double click. Counted here
  // rather than left to the browser's dblclick, which phones do not send reliably and which can miss when the
  // board redraws between the two clicks.
  let lastQueueBoxClick = null;
  function queueBoxTappedTwice(unit, event) {
    const now = performance.now();
    const twice = event.detail >= 2 || (lastQueueBoxClick?.slot === unit.slot && now - lastQueueBoxClick.at < 450);
    lastQueueBoxClick = twice ? null : { slot: unit.slot, at: now };
    return twice;
  }

  function skillScroll(unit) {
    const holder = element('div', '', 'skillholder');
    const scroll = element('div', '', 'skillscrollingame');
    const queuedMove = queued.find(move => move.slot === unit.slot);
    const queueBox = button('', event => {
      // A double click or double tap on the box takes back the skill in it: the queued one, or the one
      // still being aimed.
      if (queueBoxTappedTwice(unit, event)) {
        if (pending?.unit === unit) cancelTargeting();
        else unqueue(unit.slot);
        return;
      }
      const move = queued.find(entry => entry.slot === unit.slot);
      if (move) inspect(unit, move.skill);
    }, 'skillqueue');
    queueBox.title = queuedMove ? 'Double-click to remove this skill from your turn.' : 'No skill queued';
    queueBox.setAttribute('aria-label', queuedMove ? `Queued: ${engine.skillName(unit, queuedMove.skill, game)}. Double-click to remove.` : `${unit.fighter.name} has no queued skill`);
    const previewSkill = pending?.unit === unit ? pending.skill : queuedMove && engine.skillFor(game, unit, queuedMove.skill);
    if (previewSkill) {
      const preview = image(skillArt(previewSkill), 'portrait');
      if (preview) queueBox.append(preview);
      queueBox.classList.add('filled');
    }
    scroll.append(queueBox);
    // Kurama shows only as many skill boxes as he has skills (2 until The Fox Unleashed, then 4).
    const slots = engine.slotCount?.(game, unit) ?? 4;
    scroll.classList.toggle('two-skill-row', slots < 4);
    Array.from({ length: slots }).forEach((_, index) => {
      const skill = engine.skillFor(game, unit, index);
      const skillName = engine.skillName(unit, index, game);
      const usable = unit.hp && ownsTurn() && game.winner === null && !sending && legalTargets(unit, index).length > 0;
      const locked = Boolean(queuedMove) && queuedMove.skill !== index;
      const pick = button('', () => {
        if (pending?.unit === unit && pending.index === index) {
          cancelTargeting();
          return;
        }
        if (!usable || queuedMove) {
          pending = null;
          inspect(unit, index);
          render();
          return;
        }
        pending = { unit, index, skill };
        inspected = { side: unit.side, slot: unit.slot, index };
        scrollPanel.select('skill');
        render();
        askTeamChoice(skillName);
      }, 'skillimage');
      pick.title = `${skillName}: ${shownDescription(skill, unit.fighter)}`;
      pick.setAttribute('aria-label', skillName);
      pick.setAttribute('aria-pressed', String(pending?.unit === unit && pending?.index === index));
      pick.classList.toggle('skill-unusable', !usable);
      pick.classList.toggle('selected-target', queuedMove?.skill === index);
      pick.classList.toggle('queued-skill-locked', locked);
      pick.setAttribute('aria-disabled', String(!usable));
      if (queuedMove?.skill === index) pick.addEventListener('dblclick', event => {
        event.stopPropagation();
        unqueue(unit.slot);
      });
      const icon = image(skillArt(skill), 'portrait');
      if (icon) pick.append(icon);
      else pick.textContent = skillName;
      const cooldown = engine.cooldownRemaining(game, unit, index);
      if (cooldown) {
        pick.append(element('span', String(cooldown), 'skill-cooldown'));
        pick.setAttribute('aria-description', `Cooldown: ${cooldown} turn${cooldown === 1 ? '' : 's'}`);
      }
      scroll.append(pick);
    });
    const order = queued.findIndex(move => move.slot === unit.slot);
    if (order >= 0) scroll.append(element('span', String(order + 1), 'queue-order'));
    holder.append(scroll);
    return holder;
  }

  function columnFor(side) {
    return teamColumns[side === viewSide() ? 0 : 1];
  }

  function playerName(side) {
    return online?.players[side] ?? (side === 0 && ShinobiProfile.account ? ShinobiProfile.account.username : `Player ${side + 1}`);
  }
  function playerRank(side) {
    return online?.playerRanks?.[side] ?? playerInfo[side]?.rank ?? (side === 0 ? ShinobiProfile.account?.rank : undefined) ?? defaultRank;
  }
  function playerAvatarFor(side) {
    if (online) return playerInfo[side]?.avatarUrl ?? (side === online.side ? ShinobiProfile.account?.avatarUrl : undefined) ?? defaultAvatar;
    return side === 0 ? ShinobiProfile.account?.avatarUrl ?? defaultAvatar : defaultAvatar;
  }

  function renderHud() {
    const mine = viewSide();
    [mine, 1 - mine].forEach((side, position) => {
      const banner = banners[position];
      banner.name.textContent = playerName(side);
      banner.status.textContent = playerRank(side);
      const src = playerAvatarFor(side);
      if (banner.avatar.getAttribute('src') !== src) banner.avatar.src = src;
      banner.avatar.alt = `${playerName(side)} avatar`;
    });
  }

  function renderOpponent() {
    const other = 1 - viewSide();
    const info = playerInfo[other] ?? {};
    const avatar = element('img', '', 'bs-opp-avatar');
    avatar.alt = '';
    avatar.src = playerAvatarFor(other);
    avatar.addEventListener('error', () => { avatar.src = defaultAvatar; }, { once: true });
    const lines = element('div', '', 'bs-opp-lines');
    lines.append(element('h2', playerName(other), 'bs-opp-name'), element('div', playerRank(other)));
    if (online && !info.bot) {
      lines.append(element('div', `CLAN: ${info.clan ?? 'CLANLESS'}`));
      if (info.ladderRank) lines.append(element('div', `LADDERRANK: #${info.ladderRank}`));
      if (info.ranked) lines.append(element('div', `RATIO: ${info.ranked.wins} - ${info.ranked.losses}`));
    } else if (!online) lines.append(element('div', 'LOCAL GAME'));
    const done = game.winner !== null;
    lines.append(element('div', done ? 'MATCH COMPLETE' : ownsTurn() ? 'PICK A SKILL TO QUEUE IT' : 'WAITING FOR YOUR OPPONENT', 'bs-opp-state'));
    const team = element('div', '', 'bs-opp-team');
    for (const unit of game.teams[other]) {
      const face = button('', () => {
        if (pending) {
          const target = targetForUnit(unit, legalTargets(pending.unit, pending.index));
          if (target !== undefined) choose(target);
          return;
        }
        inspect(unit);
      }, 'opponent-preview');
      face.setAttribute('aria-label', `Read opponent skills for ${unit.fighter.name}`);
      face.classList.toggle('knocked-out', unit.hp === 0);
      const photo = portrait(unit.fighter);
      if (photo) face.append(photo);
      else face.textContent = unit.fighter.name;
      team.append(face);
    }
    opponentPanel.replaceChildren(avatar, lines, team);
    if (onlineError) opponentPanel.append(element('p', onlineError, 'match-error'));
  }

  function renderEnd() {
    clearTimeout(endTimer);
    // You surrendered: that screen stays until you press Continue.
    if (surrendered) {
      endOverlay.hidden = false;
      return;
    }
    if (game.winner === null) {
      endOverlay.hidden = true;
      shownEnd = null;
      return;
    }
    const key = `${online?.id ?? 'local'}:${game.winner}`;
    if (shownEnd === key) return;
    shownEnd = key;
    const mine = viewSide();
    const won = game.winner === mine;
    const draw = game.winner === 'draw';
    const opponent = playerName(1 - mine);
    const mode = online ? `${online.mode === 'ranked' ? 'LADDER' : online.mode.toUpperCase()} BATTLE` : 'LOCAL BATTLE';
    endTimer = setTimeout(() => {
      const portraitUnit = (draw ? game.teams[mine] : game.teams[won ? mine : 1 - mine]).find(unit => unit.hp) ?? game.teams[mine][0];
      const face = portrait(portraitUnit.fighter, portraitKindFor(portraitUnit));
      // A local battle has a winner on both sides of the screen, so it shows the winner's picture.
      const art = draw ? (face?.src ?? defaultAvatar) : !online || won ? endArt.won : endArt.lost;
      const title = draw ? 'DRAW' : !online ? `PLAYER ${game.winner + 1} WINS` : won ? 'WINNER' : 'LOSER';
      let lines;
      if (!online) lines = [`${playerName(game.winner === 'draw' ? 0 : game.winner).toUpperCase()} HAS WON A ${mode}.`];
      else if (draw) lines = [`IT'S A DRAW!`, `NOBODY WON THIS ${mode} AGAINST ${opponent.toUpperCase()}.`];
      else if (won) lines = ['CONGRATULATIONS!', `YOU HAVE WON A ${mode} AGAINST ${opponent.toUpperCase()}.`];
      else lines = ['TOO BAD!', `YOU HAVE LOST A ${mode} AGAINST ${opponent.toUpperCase()}.`];
      showEndScreen({ art, alt: title, title, lines, won: won || (!online && !draw) });
      if (draw) endOverlay.querySelector('.battle-end-portrait').classList.remove('battle-end-scene');
    }, 1400);
  }

  // Surrendering ends the match for you straight away (the opponent wins) and shows the surrender screen;
  // Continue then returns you to the character select.
  async function surrenderMatch() {
    if (online) {
      try { sessionStorage.removeItem(draftKey()); } catch { /* Browser storage can be disabled. */ }
      try { await ShinobiMatchmaking.leave(); } catch (error) {
        onlineError = error.message;
        render();
        return;
      }
    }
    clearTimeout(endTimer);
    surrendered = true;
    const opponent = playerName(1 - viewSide());
    const mode = online ? `${online.mode === 'ranked' ? 'LADDER' : online.mode.toUpperCase()} BATTLE` : 'LOCAL BATTLE';
    showEndScreen({
      art: endArt.surrendered, alt: 'Surrendered', title: 'SURRENDERED', won: false,
      lines: ['YOU GAVE UP!', `YOU HAVE SURRENDERED A ${mode}${online ? ` AGAINST ${opponent.toUpperCase()}` : ''}.`],
    });
    leaveButton.textContent = 'RETURN';
  }

  function render() {
    const active = engine.active(game);
    const done = game.winner !== null;
    // Every finished match counts toward missions: local, quick, ladder, private and bot games,
    // including wins where the opponent surrendered or left.
    if (done) {
      const completed = ShinobiMissions.record(game);
      for (const mission of completed) game.log.push(`Mission complete: ${mission.name}.`);
      updateSelection();
      renderProfile();
    }
    if (pending && (done || !ownsTurn())) pending = null;
    const legal = pending ? legalTargets(pending.unit, pending.index) : [];
    document.querySelector('#turn').textContent = done
      ? game.winner === 'draw' ? 'Draw' : `Player ${game.winner + 1} wins`
      : `Player ${active + 1} · Turn ${Math.floor(game.turn / 2) + 1}`;
    readyButton.textContent = done ? 'MATCH OVER' : ownsTurn() ? 'PRESS WHEN READY' : "OPPONENT'S TURN...";
    readyButton.disabled = done || surrendered || sending || !ownsTurn();
    updateTurnClock();
    leaveButton.textContent = done || surrendered ? 'RETURN' : 'SURRENDER';
    const mine = viewSide();
    const planned = ownsTurn() && !done ? protocol.plan(game, queued, exchanges) : null;
    renderChakraSquares(planned?.pool ?? game.chakra[mine]);
    exchangeButton.disabled = done || sending || !ownsTurn();
    renderHud();
    sides.classList.toggle('targeting', Boolean(pending));
    delete sides.dataset.areaHover;
    game.teams.forEach((units, side) => {
      const own = side === mine;
      const column = columnFor(side);
      column.className = `side ${own ? 'player-characters' : 'enemy-characters right-side'}`;
      column.classList.toggle('active-side', side === active);
      column.setAttribute('aria-label', `${playerName(side)} characters`);
      column.replaceChildren(...units.map(unit => fighterCard(unit, legal, own && !done)));
    });
    renderSkillPanel(legal);
    renderOpponent();
    document.querySelector('#battle-log').replaceChildren(...game.log.slice(-12).reverse().map(text => element('li', text)));
    showBattleFeedback();
    renderEnd();
    saveDraft();
    syncTip();
    shatterFallen();
    sealKyuubi();
  }

  // When a character dies during the match, their portrait lifts, splits in half and shatters into pieces that
  // fade away; then the greyed portrait with a painted red X is left. Characters already dead when the match is
  // opened (reconnecting, spectating) just show the X.
  const lastHp = new Map();
  const shatteringUntil = new Map();
  let lastHpGame = null;
  function shatterFallen() {
    const fresh = lastHpGame !== game;
    lastHpGame = game;
    if (fresh) lastHp.clear();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const unit of game.teams.flat()) {
      const key = `${unit.side}:${unit.slot}`;
      const before = lastHp.get(key);
      lastHp.set(key, unit.hp);
      if (fresh || reduced || !(before > 0) || unit.hp !== 0) continue;
      const face = document.querySelector(`#battle .character-face[data-unit-key="${key}"]`);
      const photo = face?.querySelector('img.portrait');
      const box = face?.getBoundingClientRect();
      if (!photo?.src || !box?.width) continue;
      shatteringUntil.set(key, Date.now() + 1800);
      face.classList.add('shattering');
      shatter(photo.src, box);
      setTimeout(() => {
        const current = document.querySelector(`#battle .character-face[data-unit-key="${key}"]`);
        current?.classList.remove('shattering');
        current?.querySelector('.death-x')?.classList.add('painting');
      }, 1800);
    }
  }

  // When Kurama seals himself into an ally (The Fox Sealed), the Eight Trigrams Seal is drawn on that ally's portrait,
  // a flame ignites in its middle and burns for a couple of seconds, then the seal fades away slowly behind a flash.
  const sealedUnits = new Map();
  let sealedGame = null;
  function sealKyuubi() {
    const fresh = sealedGame !== game;
    sealedGame = game;
    if (fresh) sealedUnits.clear();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const unit of game.teams.flat()) {
      const key = `${unit.side}:${unit.slot}`;
      const before = sealedUnits.get(key);
      sealedUnits.set(key, Boolean(unit.kyuubi));
      if (fresh || reduced || before !== false || !unit.kyuubi || !unit.hp) continue;
      sealMark(key);
    }
  }

  function sealSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('class', 'kyuubi-seal-ink');
    const stroke = (d, width = 1.6) => {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('pathLength', '1');
      path.setAttribute('stroke-width', String(width));
      svg.append(path);
      return path;
    };
    const point = (r, angle) => `${(50 + r * Math.cos(angle)).toFixed(2)} ${(50 + r * Math.sin(angle)).toFixed(2)}`;
    // The Uzumaki spiral in the middle.
    let spiral = 'M50 50';
    for (let step = 1; step <= 90; step++) spiral += ` L${point(step * 0.17, step * 0.27)}`;
    stroke(spiral, 2.2);
    stroke(`M${point(19, 0)} A19 19 0 1 1 ${point(19, -0.001)}`, 1.2);
    // The eight trigrams around it, three bars each (a broken bar is two short strokes).
    const trigrams = [0b111, 0b110, 0b101, 0b100, 0b011, 0b010, 0b001, 0b000];
    trigrams.forEach((bits, i) => {
      const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const along = angle + Math.PI / 2;
      for (let bar = 0; bar < 3; bar++) {
        const r = 25 + bar * 3.2;
        const half = 4.2;
        const centre = [50 + r * Math.cos(angle), 50 + r * Math.sin(angle)];
        const end = sign => `${(centre[0] + sign * half * Math.cos(along)).toFixed(2)} ${(centre[1] + sign * half * Math.sin(along)).toFixed(2)}`;
        const gapEnd = sign => `${(centre[0] + sign * 1 * Math.cos(along)).toFixed(2)} ${(centre[1] + sign * 1 * Math.sin(along)).toFixed(2)}`;
        if (bits & (4 >> bar)) stroke(`M${end(-1)} L${end(1)}`, 1.8);
        else { stroke(`M${end(-1)} L${gapEnd(-1)}`, 1.8); stroke(`M${gapEnd(1)} L${end(1)}`, 1.8); }
      }
      // A line out from the inner ring between each pair of trigrams.
      const between = angle + Math.PI / 8;
      stroke(`M${point(20, between)} L${point(33, between)}`, 1);
    });
    // The outer marks reaching toward the edges of the portrait.
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      stroke(`M${point(37, angle)} L${point(46, angle)}`, 1.4);
      stroke(`M${point(40, angle - 0.12)} L${point(40, angle + 0.12)}`, 1.4);
    }
    return svg;
  }

  function sealMark(key) {
    const layer = element('div', '', 'kyuubi-seal-layer');
    const place = () => {
      const face = document.querySelector(`#battle .character-face[data-unit-key="${key}"]`);
      const box = face?.getBoundingClientRect();
      if (!box?.width) { layer.style.visibility = 'hidden'; return; }
      layer.style.visibility = '';
      Object.assign(layer.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    };
    const ink = sealSvg();
    const flame = element('div', '', 'kyuubi-seal-flame');
    for (const part of ['outer', 'middle', 'inner']) flame.append(element('span', '', `kyuubi-flame-${part}`));
    const flash = element('div', '', 'kyuubi-seal-flash');
    layer.append(ink, flame, flash);
    document.body.append(layer);
    place();
    // Follow the portrait while the battle redraws or the page scrolls.
    let following = true;
    const follow = () => { if (!following) return; place(); requestAnimationFrame(follow); };
    requestAnimationFrame(follow);
    // 1. The seal is drawn on, stroke by stroke.
    const strokes = [...ink.querySelectorAll('path')];
    strokes.forEach((path, index) => path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration: 420, delay: index * (650 / strokes.length), easing: 'ease-out', fill: 'both' }));
    // 2. A flame ignites in the middle and burns for a couple of seconds.
    flame.animate([{ transform: 'translate(-50%, -80%) scale(0)', opacity: 0 }, { transform: 'translate(-50%, -80%) scale(1.25)', opacity: 1, offset: .6 },
      { transform: 'translate(-50%, -80%) scale(1)', opacity: 1 }], { duration: 450, delay: 750, easing: 'ease-out', fill: 'both' });
    const burnsUntil = 750 + 450 + 2000;
    // 3. A flash, then the seal and the flame fade away slowly.
    flash.animate([{ opacity: 0 }, { opacity: .95, offset: .25 }, { opacity: 0 }], { duration: 700, delay: burnsUntil, easing: 'ease-out', fill: 'both' });
    for (const part of [ink, flame]) {
      part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1600, delay: burnsUntil + 120, easing: 'ease-in', fill: 'forwards' });
    }
    setTimeout(() => { following = false; layer.remove(); }, burnsUntil + 1900);
  }

  function shatter(src, box) {
    const { width, height } = box;
    const layer = element('div', '', 'shatter-layer');
    layer.style.cssText = `left:${box.left}px;top:${box.top}px;width:${width}px;height:${height}px`;
    document.body.append(layer);
    const tile = (parent, x, y, w, h, offsetX = 0) => {
      const node = element('div', '', 'shatter-piece');
      node.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;background-image:url("${src}");` +
        `background-size:${width}px ${height}px;background-position:-${x + offsetX}px -${y}px`;
      parent.append(node);
      return node;
    };
    // Two halves, each one solid picture while it lifts and splits, holding the shards it breaks into.
    const half = width / 2, columns = 4, rows = 9;
    const halves = [0, 1].map(side => {
      const node = tile(layer, side * half, 0, half, height);
      node.style.transformOrigin = side ? '0% 100%' : '100% 100%';
      const shards = [];
      for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) {
        const w = half / columns, h = height / rows;
        const shard = tile(node, c * w, r * h, w, h, side * half);
        shard.style.opacity = '0';
        shards.push({ shard, c, r });
      }
      return { node, side, shards };
    });
    // 1. The portrait lifts up.
    const lift = layer.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-12%) scale(1.06)' }],
      { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
    // 2. It cracks down the middle and the halves tilt apart.
    lift.finished.then(() => Promise.all(halves.map(({ node, side }) => node.animate([
      { transform: 'translateX(0) rotate(0)' },
      { transform: `translateX(${side ? 7 : -7}%) rotate(${side ? 7 : -7}deg)` },
    ], { duration: 260, easing: 'cubic-bezier(.3,1.4,.6,1)', fill: 'forwards' }).finished))).then(() => {
      // 3. Each half shatters into pieces that fly apart, spin and fade away.
      for (const { node, side, shards } of halves) {
        node.style.backgroundImage = 'none';
        const dir = side ? 1 : -1;
        for (const { shard, c, r } of shards) {
          shard.style.opacity = '1';
          const angle = (Math.random() - .5) * Math.PI;
          const dist = 30 + Math.random() * 90;
          shard.animate([
            { transform: 'translate(0, 0) rotate(0) scale(1)', opacity: 1 },
            { transform: `translate(${dir * (20 + Math.cos(angle) * dist)}px, ${Math.sin(angle) * dist + 30 + r * 6}px) ` +
              `rotate(${dir * (90 + Math.random() * 300)}deg) scale(${.2 + Math.random() * .4})`, opacity: 0 },
          ], {
            duration: 900 + Math.random() * 400, delay: (side ? c : columns - 1 - c) * 30 + Math.random() * 60,
            easing: 'cubic-bezier(.25,.6,.5,1)', fill: 'forwards',
          });
        }
      }
      setTimeout(() => layer.remove(), 1500);
    });
  }


  async function loadPlayers() {
    playerInfo = [];
    if (!online) return;
    const id = online.id;
    try {
      const response = await fetch('api/match-players', { cache: 'no-store' });
      if (!response.ok || response.status === 204) return;
      const data = await response.json();
      if (data?.id !== id || online?.id !== id) return;
      playerInfo = data.players;
      if (game) render();
    } catch {
      // The top bar keeps the names and ranks from the match itself.
    }
  }

  function showMatch() {
    window.ArenaChat?.refresh(); // Arena Chat opens the private room with the other player
    const scroll = document.querySelector('#skill-scroll');
    if (scroll.open) scroll.close();
    shownBattle = null;
    healthChanges.clear();
    battleAnnouncement.textContent = '';
    shownEnd = null;
    surrendered = false;
    endOverlay.hidden = true;
    seenChakraLosses = game.teams.map(() => game.chakraLosses.length);
    lastEnergyTurn = online && game.turn > 0 ? game.turn : null;
    inspected = null;
    scrollPanel.select('opp');
    autoSubmittedRevision = undefined;
    selection.hidden = true;
    if (connectionStatus) connectionStatus.hidden = true;
    battle.hidden = false;
    render();
    playTurnEnergy();
    readyButton.focus({ preventScroll: true });
    void loadPlayers();
  }
  document.querySelector('#start-match').addEventListener('click', async () => {
    await recoveringMatch;
    if (online || selection.hidden) return;
    const opposing = engine.randomTeam(() => 0, [...engine.ready.keys()].filter(id => !team.includes(id)));
    game = engine.create([team, opposing]);
    game.trackedMissions = ShinobiMissions.trackedMissions();
    resetDraft();
    showMatch();
  });
  function receiveOnlineMatch(snapshot) {
    if (!dedicatedBattlePage) {
      location.replace('/ingame.html?arena=shinobi');
      return;
    }
    const isNew = online?.id !== snapshot.id;
    const recorded = game?.missionsRecorded;
    if (!isNew && snapshot.actions.slice(online.actions.length).some(action => action.moves.length)) {
      playArenaSound('apply-skill');
    }
    online = snapshot;
    clockSample = { serverNow: snapshot.serverNow, receivedAt: performance.now() };
    game = ShinobiMatchProtocol.rebuild(snapshot);
    game.missionSide = snapshot.side;
    game.trackedMissions = trackedMissions;
    if (!isNew) game.missionsRecorded = recorded;
    resetDraft();
    if (isNew) restoreDraft();
    onlineError = '';
    if (isNew) showMatch();
    else {
      render();
      playTurnEnergy();
    }
  }
  function showOnlineError(error) {
    onlineError = error.message;
    if (game && online) render();
    else if (connectionStatus) {
      const retry = button('Retry', () => location.reload());
      connectionStatus.replaceChildren(error.message, ' ', retry);
    }
  }
  for (const modeButton of document.querySelectorAll('[data-match-mode]')) modeButton.addEventListener('click', async () => {
    await recoveringMatch;
    trackedMissions = ShinobiMissions.trackedMissions();
    void ShinobiMatchmaking.find([...team], modeButton.dataset.matchMode, receiveOnlineMatch, showOnlineError);
  });
  trackedMissions = ShinobiMissions.trackedMissions();
  const recoveringMatch = ShinobiMatchmaking.resume(receiveOnlineMatch, showOnlineError).then(() => {
    if (dedicatedBattlePage && !online && !onlineError) location.replace('/shinobi/index.html?view=play#match-options');
  });
  readyButton.addEventListener('click', () => {
    pending = null;
    orderPick = null;
    render();
    renderConfirmation();
    confirmation.showModal();
  });
  function submitDraft() {
    if (!readyToSubmit(protocol.plan(game, queued, exchanges))) return;
    const action = { type: 'turn', moves: [...queued], exchanges: [...exchanges], random: { ...random } };
    confirmation.close();
    if (online) void send(action);
    else if (protocol.apply(game, action)) {
      if (action.moves.length) playArenaSound('apply-skill');
      resetDraft();
      render();
      playTurnEnergy();
    }
  }
  submitTurn.addEventListener('click', submitDraft);
  function renderExchangePreview() {
    const planned = protocol.plan(game, queued, exchanges);
    for (const option of exchangeFrom.options) option.disabled = (planned?.pool[option.value] ?? 0) < 2;
    if (exchangeFrom.selectedOptions[0]?.disabled || !exchangeFrom.value) {
      exchangeFrom.value = [...exchangeFrom.options].find(option => !option.disabled)?.value ?? '';
    }
    exchangeFrom.disabled = !exchangeFrom.value;
    for (const option of exchangeTo.options) option.disabled = option.value === exchangeFrom.value;
    if (exchangeTo.selectedOptions[0]?.disabled || !exchangeTo.value) {
      exchangeTo.value = [...exchangeTo.options].find(option => !option.disabled).value;
    }
    exchangeTo.disabled = exchangeFrom.disabled;
    const next = protocol.plan(game, queued, [...exchanges, { from: exchangeFrom.value, to: exchangeTo.value }]);
    BattleChakra.renderRandomAssignments(exchangeAmounts, planned?.pool ?? {}, next?.pool ?? {});
    exchangeColumns[1].hidden = !next;
    applyExchange.disabled = !next;
    exchangeStatus.textContent = !exchangeFrom.value ? 'You need 2 available chakra of the same color.'
      : !next ? 'Leave enough chakra for the skills you’ve queued.' : '';
  }
  exchangeFrom.addEventListener('change', renderExchangePreview);
  exchangeTo.addEventListener('change', renderExchangePreview);
  exchangeButton.addEventListener('click', () => {
    renderExchangePreview();
    exchangeDialog.showModal();
  });
  applyExchange.addEventListener('click', () => {
    const from = exchangeFrom.value;
    const to = exchangeTo.value;
    const planned = protocol.plan(game, queued, exchanges);
    const next = [...exchanges, { from, to }];
    if (from === to || !planned || planned.pool[from] < 2 || !protocol.plan(game, queued, next)) {
      exchangeStatus.textContent = 'Choose a different type and leave enough chakra for your queued skills.';
      return;
    }
    exchanges = next;
    random = {};
    render();
    renderExchangePreview();
    exchangeStatus.textContent = `Exchanged 2 ${from} chakra for 1 ${to}.${exchangeFrom.disabled ? ' You need another pair to trade again.' : ''}`;
  });

  // Escape or a double click on empty battlefield: cancel the skill you are aiming, or take back the
  // skill you queued last (as on Comic and Pokémon Arena).
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !battle.hidden && !document.querySelector('dialog[open]')) cancelTargeting();
  });
  stage.addEventListener('dblclick', event => {
    if (!game || event.target.closest('button, input, select, textarea, summary, a, .bs-panel, .bs-scrolls, .game-hud, .battle-end-overlay')) return;
    if (cancelTargeting()) return;
    if (ownsTurn() && queued.length) unqueue(queued[queued.length - 1].slot);
  });
  stage.addEventListener('click', event => {
    if (pending && !event.target.closest('button, .bs-panel, .game-hud, .bs-scrolls')) cancelTargeting();
  });

  async function leaveMatch() {
    if (online && !surrendered) {
      try { sessionStorage.removeItem(draftKey()); } catch { /* Browser storage can be disabled. */ }
      try { await ShinobiMatchmaking.leave(); } catch (error) {
        onlineError = error.message;
      }
    }
    if (dedicatedBattlePage) {
      if (onlineError) {
        render();
        return;
      }
      location.replace('/shinobi/index.html?view=play#match-options');
      return;
    }
    online = null;
    surrendered = false;
    clearInterval(clockTimer);
    clearTimeout(endTimer);
    onlineError = '';
    endOverlay.hidden = true;
    battle.hidden = true;
    selection.hidden = false;
    game = null;
    resetDraft();
    renderTeam();
    document.querySelector('[data-match-mode="quick"]').focus();
  }
  leaveButton.addEventListener('click', () => {
    if (!game) return;
    if (game.winner !== null || surrendered) {
      void leaveMatch();
      return;
    }
    const lead = game.teams[viewSide()].find(unit => unit.hp) ?? game.teams[viewSide()][0];
    surrender.querySelector('.surrender-preview').src = portrait(lead.fighter)?.src ?? defaultAvatar;
    surrender.showModal();
  });
  document.querySelector('#surrender-confirm-ok').addEventListener('click', () => {
    surrender.close();
    void surrenderMatch();
  });
  document.querySelector('#surrender-confirm-cancel').addEventListener('click', () => surrender.close());
  endContinue.addEventListener('click', () => void leaveMatch());
})();
