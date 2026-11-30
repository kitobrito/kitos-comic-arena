'use strict';

(() => {
  const engine = ShinobiCombat;
  const selection = document.querySelector('#selection');
  const battle = document.querySelector('#battle');
  const sides = document.querySelector('#sides');
  const panel = document.querySelector('#move-panel');
  const skillTitle = panel.querySelector('.ingameskillname');
  const skillDescription = panel.querySelector('.ingameskilldescription');
  const skillPortrait = element('div');
  const skillActions = element('div');
  const skillError = element('p', '', 'match-error');
  const opponentSkills = element('div', '', 'opponent-skill-browser');
  opponentSkills.hidden = true;
  const skillDetails = element('div', '', 'move-description');
  skillDetails.append(skillTitle, skillDescription, skillActions, skillError);
  panel.replaceChildren(opponentSkills, skillPortrait, skillDetails);
  const opponentPanel = document.querySelector('#battle-opponent');
  const scrollPanel = BattleScrollPanel.create({ opponent: opponentPanel, skills: panel, responsive: true });
  document.querySelector('.battle-footer').insertBefore(scrollPanel.panel, document.querySelector('#turn-queue'));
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
    if (!chat.open) return;
    unread = 0;
    updateUnread();
    chatLog.scrollTop = chatLog.scrollHeight;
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

  const protocol = ShinobiMatchProtocol;
  const dedicatedBattlePage = document.body.hasAttribute('data-shinobi-battle-page');
  const connectionStatus = document.querySelector('#battle-connection-status');
  const teamColumns = [...sides.querySelectorAll('[data-battle-team]')];
  for (const column of teamColumns) {
    column.classList.add('side');
    column.replaceChildren();
  }
  const hudRoot = battle.querySelector('[data-battle-hud]');
  {
    hudRoot.classList.add('battle-heading');
    for (const [selector, id] of [['.player-left', 'player-one'], ['.player-right', 'player-two']]) {
      const banner = hudRoot.querySelector(selector);
      banner.classList.add('player-banner');
      banner.id = id;
    }
    const controls = hudRoot.querySelector('[data-battle-turn-controls]');
    controls.classList.add('turn-controls');
    for (const [role, id, label] of [
      ['ready', 'end-turn', 'Press when ready'],
      ['exchange', 'exchange-chakra', 'Exchange chakra'],
    ]) {
      const previous = controls.querySelector(`[data-battle-${role}]`);
      const control = element('button', label, previous.className);
      control.setAttribute(`data-battle-${role}`, '');
      control.type = 'button';
      control.id = id;
      if (role === 'ready') {
        control.setAttribute('aria-label', 'End turn');
      }
      previous.replaceWith(control);
      if (role === 'ready') {
        const turn = element('h2');
        turn.id = 'turn';
        control.after(turn);
      }
    }
    const clock = controls.querySelector('[data-battle-clock]');
    clock.id = 'turn-clock';
    clock.setAttribute('aria-label', 'Turn time remaining');
    const currentBar = clock.querySelector('[data-battle-clock-bar]');
    const progress = element('progress');
    progress.id = 'turn-clock-bar';
    progress.max = 1;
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
    const group = element('span', '', 'chakra-group');
    group.setAttribute('role', 'img');
    group.dataset.energyCounter = type;
    group.append(element('span', '', `chakra-square ${type}`), element('span', '', 'chakra-count'));
    chakraDisplay.append(group);
    return [type, group];
  }));
  function renderChakraSquares(pool) {
    for (const type of engine.chakraTypes) {
      const group = chakraGroups[type];
      const count = pool[type];
      const label = `${count} ${type} chakra`;
      group.setAttribute('aria-label', label);
      group.title = label;
      group.lastElementChild.textContent = `${count}x`;
    }
  }
  const randomCostBadge = element('span', '', 'chakra random');
  chakraDisplay.append(randomCostBadge);
  const confirmation = document.querySelector('#turn-confirmation');
  const exchangeDialog = document.querySelector('#exchange-dialog');
  const chakraColumns = confirmation.querySelector('.chakra-container');
  const submitTurn = document.querySelector('#submit-turn');
  const randomStatus = confirmation.querySelector('#random-remaining');
  const randomPrompt = confirmation.querySelector('.chakrachoose');
  const randomCount = randomPrompt.querySelector('.chakrachoosered');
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
  confirmation.querySelector('.cancel-buttonendturn').addEventListener('click', () => confirmation.close());

  const exchangeChoices = exchangeDialog.querySelector('.exchange_chakra_choices');
  const exchangeFrom = element('select');
  const exchangeTo = element('select');
  const exchangeLabels = ['Spend', 'Receive'].map((text, index) => {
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
  exchangeDialog.querySelector('.exchange_chakra_title').textContent = 'Trade two chakra for one';
  const exchangeStatus = element('p');
  exchangeStatus.setAttribute('role', 'status');
  exchangeDialog.querySelector('#apply-exchange').before(exchangeStatus);
  exchangeDialog.querySelector('.cancel-buttonexchange').addEventListener('click', () => exchangeDialog.close());
  for (const select of [exchangeFrom, exchangeTo]) for (const type of engine.chakraTypes) {
    const option = element('option', type);
    option.value = type;
    select.append(option);
  }
  exchangeTo.selectedIndex = 1;
  let game;
  let pending;
  let inspectedSkill;
  let inspectedOpponent;
  let queued = [];
  let exchanges = [];
  let random = {};
  let online;
  let sending = false;
  let onlineError = '';
  let trackedMissions = [];
  let shownBattle;
  let lastEnergyTurn;
  let seenChakraLosses;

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
    turnClock.hidden = !online || game.winner !== null;
    if (turnClock.hidden) return;
    const tick = () => {
      const now = clockSample.serverNow + (performance.now() - clockSample.receivedAt);
      const clock = BattleClock.readTurnClock(online.turnExpiresAt, online.turnDurationMs, now);
      BattleBoard.renderTurnClock(hud, clock);
      if (clock.remaining > 0 && BattleClock.shouldSubmitTurn(clock.remaining) && ownsTurn() && !sending &&
          autoSubmittedRevision !== online.revision && (queued.length || exchanges.length)) {
        const planned = protocol.plan(game, queued, exchanges);
        if (planned && randomChakraState(planned)?.remaining === 0) {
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
    if (!fx) return;
    const faces = Array.from(sides.children, column => BattleBoard.fighterCards(column).map(BattleBoard.fighterPortrait));
    const hp = game.teams.map(units => units.map(unit => unit.hp));
    const previous = shownBattle;
    shownBattle = { hp, casts: game.battleCasts.length, winner: game.winner };
    if (!previous) {
      void fx.enter(faces.flat());
      return;
    }
    for (const cast of game.battleCasts.slice(previous.casts)) {
      const actor = faces[cast.side][cast.slot];
      const targets = cast.targets.map(({ side, slot }) => faces[side][slot]);
      const self = targets.length === 1 && targets[0] === actor;
      void fx.cast({ actor, targets, fallbackProfile: {
        delivery: self ? 'self' : targets.length > 1 ? 'area' :
          cast.classes.includes('melee') || cast.classes.includes('physical') ? 'melee' : 'ranged',
        impact: self ? 'type/buffApply' : 'impacts/directional_impact_002',
      } });
    }
    hp.forEach((units, side) => units.forEach((health, slot) => {
      const change = BattleBoard.healthChange({ hp: previous.hp[side][slot] }, { hp: health });
      if (!change.delta) return;
      const face = faces[side][slot];
      if (change.died) void fx.death(face);
      else fx.recoil(face, change.delta);
    }));
    if (previous.winner === null && (game.winner === 0 || game.winner === 1)) {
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

  function withMove(unit, index, target) {
    const move = { slot: unit.slot, skill: index,
      target: typeof target === 'string' ? target : { side: target.side, slot: target.slot } };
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

  function renderQueue() {
    const queue = document.querySelector('#turn-queue');
    queue.hidden = queued.length === 0;
    queue.replaceChildren(element('h2', 'Queued skills'));
    if (!queued.length) return;
    const list = element('ol');
    for (const [index, move] of queued.entries()) {
      const unit = game.teams[engine.active(game)][move.slot];
      const target = protocol.targetFor(game, move.target);
      const row = element('li');
      const name = engine.skillName(unit, move.skill, game);
      const label = element('span', `${name} → ${typeof target === 'string' ? target : target.fighter.name}`);
      const controls = element('div', '', 'queue-controls');
      function shift(direction) {
        [queued[index], queued[index + direction]] = [queued[index + direction], queued[index]];
        render();
      }
      const up = button('↑', () => shift(-1));
      up.disabled = index === 0;
      up.setAttribute('aria-label', `Move ${name} earlier`);
      const down = button('↓', () => shift(1));
      down.disabled = index === queued.length - 1;
      down.setAttribute('aria-label', `Move ${name} later`);
      const remove = button('Remove', () => { queued.splice(index, 1); random = {}; render(); });
      remove.setAttribute('aria-label', `Remove ${name}`);
      controls.append(up, down, remove);
      row.append(label, controls);
      list.append(row);
    }
    queue.append(list);
  }

  function renderConfirmation() {
    const planned = protocol.plan(game, queued, exchanges);
    const projection = randomChakraState(planned);
    chakraColumns.hidden = !projection || !planned.randomCost;
    randomPrompt.hidden = chakraColumns.hidden;
    if (!projection) {
      randomStatus.textContent = 'Review your queued skills and chakra assignments.';
      submitTurn.disabled = true;
      return;
    }
    const { remaining, pool } = projection;
    randomCount.textContent = String(remaining);
    randomStatus.textContent = planned.randomCost
      ? remaining ? `Choose chakra for ${remaining} random cost${remaining === 1 ? '' : 's'}.` : 'Random chakra assigned.'
      : 'Ready to resolve your queued skills.';
    submitTurn.disabled = remaining !== 0;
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

  function button(text, callback, className) {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', callback);
    return node;
  }

  function choose(target) {
    if (!pending) return;
    const draft = withMove(pending.unit, pending.index, target);
    if (protocol.plan(game, draft, exchanges)) {
      queued = draft;
      random = {};
      pending = null;
      render();
    }
  }

  function inspectOpponent(unit) {
    inspectedOpponent = { side: unit.side, slot: unit.slot };
    scrollPanel.select('skill');
    renderSkillPanel();
  }

  function currentSkills(unit) {
    const active = unit.fighter.skills.slice(0, 4).map((_, index) => {
      const skill = engine.skillFor(game, unit, index);
      return { skill, title: engine.skillName(unit, index, game, skill) };
    });
    const extras = unit.fighter.skills.slice(4).filter(skill => /^Passive:/i.test(skill.name) ||
      (skill.name === '7th Gate' && engine.effect(game, unit, 'guySeventhGate')) ||
      (skill.name === '6th Gate' && engine.effect(game, unit, 'guySixthGate')));
    return [...active, ...extras.map(skill => ({ skill, title: skill.name }))];
  }

  function renderSkillPanel(legal = []) {
    let display = inspectedSkill;
    opponentSkills.hidden = !inspectedOpponent;
    opponentSkills.replaceChildren();
    if (inspectedOpponent) {
      const { side, slot, index } = inspectedOpponent;
      const unit = game.teams[side][slot];
      const skills = currentSkills(unit);
      display = skills[index];
      const icons = element('div', '', 'opponent-skill-icons');
      icons.setAttribute('role', 'group');
      icons.setAttribute('aria-label', `${unit.fighter.name} skills`);
      for (const [position, { skill, title }] of skills.entries()) {
        const icon = button('', () => {
          inspectedOpponent.index = position;
          renderSkillPanel();
          opponentSkills.querySelectorAll('button')[position].focus({ preventScroll: true });
        });
        icon.title = title;
        icon.setAttribute('aria-label', title);
        icon.setAttribute('aria-pressed', String(position === index));
        const art = image(skill.images.find(ref => ref.kind !== 'page-energy'), 'portrait');
        if (art) icon.append(art);
        else icon.textContent = title;
        icons.append(icon);
      }
      opponentSkills.append(element('h2', unit.fighter.name), icons);
    }

    skillPortrait.replaceChildren();
    skillPortrait.hidden = true;
    skillActions.replaceChildren();
    skillTitle.hidden = !display;
    skillDescription.textContent = display?.skill.description ?? 'Select a skill to see its details.';
    if (!display) return;
    const { title, skill } = display;
    skillTitle.textContent = title;
    const preview = image(skill.images.find(ref => ref.kind !== 'page-energy'), 'move-preview');
    if (preview) {
      skillPortrait.append(preview);
      skillPortrait.hidden = false;
    }
    if (!pending || inspectedOpponent) return;
    if (legal.every(target => typeof target === 'string')) {
      for (const target of legal) skillActions.append(button(`Use on ${target}`, () => choose(target)));
    } else if (legal.length === 1 && legal[0] === pending.unit) {
      skillActions.append(button('Use on self', () => choose(legal[0])));
    } else {
      skillActions.append(element('p', 'Choose a highlighted portrait.'));
    }
    skillActions.append(button('Cancel', () => { pending = null; render(); }));
  }

  function fighterRow(unit, legal) {
    const row = element('article', '', 'fighter-row');
    row.setAttribute('data-battle-fighter', '');
    row.classList.toggle('knocked-out', unit.hp === 0);
    const gate = engine.effect(game, unit, 'guySeventhGate') ? '7th Gate'
      : engine.effect(game, unit, 'guySixthGate') ? '6th Gate' : null;
    const portraitKind = gate === '7th Gate' ? 'seventh-gate' : gate === '6th Gate' ? 'sixth-gate' : undefined;
    const face = button('', () => {
      if (pending) choose(unit);
      else if (unit.side !== (online?.side ?? engine.active(game))) inspectOpponent(unit);
      else openSkillScroll(unit.fighter, { activeSkills: currentSkills(unit).map(({ skill }) => skill), portraitKind });
    }, 'battle-face');
    face.setAttribute('aria-label', `${pending ? 'Target' : 'Read skills for'} ${unit.fighter.name}`);
    face.dataset.characterId = unit.fighter.id;
    face.setAttribute('data-battle-portrait', '');
    const photo = portrait(unit.fighter, portraitKind);
    if (photo) face.append(photo);
    addRankHat(face, online?.playerRanks?.[unit.side] ?? (unit.side === 0 ? ShinobiProfile.account?.rank : undefined));
    const details = element('div', '', 'fighter-details');
    const health = BattleBoard.createHealthBar(`${unit.fighter.name} health`, unit);
    const { hp, hpCap, displayMaxHp } = BattleBoard.healthMetrics(unit);
    const defense = unit.shields + (unit.barriers?.find(barrier => barrier.perfectSusanoo)?.points ?? 0);
    details.append(element('strong', unit.fighter.name), health,
      element('span', `${BattleBoard.formatHealth(hp, hpCap, displayMaxHp)} HP${defense ? ` · ${defense} defense` : ''}`, 'health-label'));
    if (unit.stoneGolem !== undefined) details.append(element('span', `Golem: ${unit.stoneGolem} defense`, 'health-label'));
    if (unit.side === (online?.side ?? engine.active(game))) {
      const strip = element('div', '', 'skill-strip');
      const socket = element('span', '', 'skill-socket');
      socket.setAttribute('aria-hidden', 'true');
      const queuedMove = queued.find(move => move.slot === unit.slot);
      const previewSkill = pending?.unit === unit ? pending.skill : queuedMove && engine.skillFor(game, unit, queuedMove.skill);
      if (previewSkill) {
        const preview = image(previewSkill.images.find(ref => ref.kind !== 'page-energy'), 'portrait');
        if (preview) socket.append(preview);
      }
      strip.append(socket);
      unit.fighter.skills.slice(0, 4).forEach((_, index) => {
        const skill = engine.skillFor(game, unit, index);
        const skillName = engine.skillName(unit, index, game);
        const pick = button('', () => {
          pending = { unit, index, skill };
          inspectedSkill = { title: skillName, skill };
          inspectedOpponent = null;
          scrollPanel.select('skill');
          render();
        }, 'battle-skill');
        pick.title = `${skillName}: ${skill.description}`;
        pick.setAttribute('aria-label', skillName);
        pick.setAttribute('aria-pressed', String(pending?.unit === unit && pending?.index === index));
        pick.disabled = !unit.hp || !ownsTurn() || game.winner !== null || sending || legalTargets(unit, index).length === 0;
        const icon = image(skill.images.find(ref => ref.kind !== 'page-energy'), 'portrait');
        if (icon) pick.append(icon);
        else pick.textContent = skillName;
        const cooldown = engine.cooldownRemaining(game, unit, index);
        if (cooldown) {
          pick.append(element('span', String(cooldown), 'skill-cooldown'));
          pick.setAttribute('aria-description', `Cooldown: ${cooldown} turn${cooldown === 1 ? '' : 's'}`);
        }
        strip.append(pick);
      });
      row.append(face, details, strip);
    } else {
      row.append(face, details);
    }
    BattleBoard.setFighterTarget(row, { selecting: Boolean(pending), legal: legal.includes(unit) });
    return row;
  }

  function render() {
    const active = engine.active(game);
    const done = game.winner !== null;
    if (done && (!online || online.forfeit === null)) {
      const completed = ShinobiMissions.record(game);
      for (const mission of completed) game.log.push(`Mission complete: ${mission.name}.`);
      updateSelection();
      renderProfile();
    }
    const legal = pending ? legalTargets(pending.unit, pending.index) : [];
    document.querySelector('#turn').textContent = done
      ? game.winner === 'draw' ? 'Draw' : `Player ${game.winner + 1} wins`
      : `Player ${active + 1} · Turn ${Math.floor(game.turn / 2) + 1}`;
    readyButton.disabled = done || sending || !ownsTurn();
    updateTurnClock();
    document.querySelector('#leave-match').textContent = online && !done ? 'Leave online match' : 'Return to selection';
    const visibleChakra = online?.side ?? active;
    const planned = ownsTurn() && !done ? protocol.plan(game, queued, exchanges) : null;
    renderChakraSquares(planned?.pool ?? game.chakra[visibleChakra]);
    randomCostBadge.hidden = !planned?.randomCost;
    randomCostBadge.textContent = planned?.randomCost ? `Random ${planned.randomCost}` : '';
    exchangeButton.disabled = done || sending || !ownsTurn();
    game.teams.forEach((units, side) => {
      let column = teamColumns[side];
      if (!column) {
        column = element('div', '', 'side');
        column.setAttribute('data-battle-team', '');
        teamColumns[side] = column;
        sides.append(column);
      }
      column.classList.toggle('active-side', side === active);
      column.classList.toggle('right-side', side !== (online?.side ?? 0));
      column.setAttribute('aria-label', `Player ${side + 1} fighters`);
      column.replaceChildren(...units.map(unit => fighterRow(unit, legal)));
    });
    renderSkillPanel(legal);
    const other = 1 - (online?.side ?? active);
    const portraits = element('div', '', 'opponent-portraits');
    for (const unit of game.teams[other]) {
      const face = button('', () => { if (!pending) inspectOpponent(unit); }, 'opponent-preview');
      face.disabled = Boolean(pending);
      face.setAttribute('aria-label', `Read opponent skills for ${unit.fighter.name}`);
      const photo = portrait(unit.fighter);
      if (photo) face.append(photo);
      else face.textContent = unit.fighter.name;
      portraits.append(face);
    }
    const details = element('div', '', 'opponent-details');
    details.append(element('h2', online?.players[other] ?? `Player ${other + 1}`),
      element('p', online?.playerRanks?.[other] ?? defaultRank),
      element('p', done ? 'Match complete.' : ownsTurn() ? 'Pick a skill to queue it.' : 'Waiting for your opponent.'));
    opponentPanel.replaceChildren(details, portraits);
    skillError.hidden = !onlineError;
    skillError.textContent = onlineError;
    if (onlineError) {
      opponentPanel.append(element('p', onlineError, 'match-error'));
    }
    renderQueue();
    document.querySelector('#battle-log').replaceChildren(...game.log.slice(-12).reverse().map(text => element('li', text)));
    showBattleFeedback();
    saveDraft();
  }

  function showMatch() {
    const scroll = document.querySelector('#skill-scroll');
    if (scroll.open) scroll.close();
    game.teams.forEach(([lead], side) => {
      const banner = document.querySelector(side === 0 ? '#player-one' : '#player-two');
      banner.classList.toggle('right-side', side !== (online?.side ?? 0));
      const photo = portrait(lead.fighter);
      const label = element('div');
      label.append(element('strong', online?.players[side] ?? `Player ${side + 1}`), element('span', online?.playerRanks?.[side] ?? defaultRank, 'rank-label'));
      banner.replaceChildren(...(photo ? [photo, label] : [label]));
    });
    shownBattle = null;
    seenChakraLosses = game.teams.map(() => game.chakraLosses.length);
    lastEnergyTurn = online && game.turn > 0 ? game.turn : null;
    inspectedSkill = null;
    inspectedOpponent = null;
    scrollPanel.select('opp');
    autoSubmittedRevision = undefined;
    selection.hidden = true;
    if (connectionStatus) connectionStatus.hidden = true;
    battle.hidden = false;
    render();
    playTurnEnergy();
    readyButton.focus();
  }
  document.querySelector('#start-match').addEventListener('click', async () => {
    await recoveringMatch;
    if (online || selection.hidden) return;
    const opposing = [...engine.ready.keys()].filter(id => !team.includes(id)).slice(0, 3);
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
    render();
    renderConfirmation();
    confirmation.showModal();
  });
  function submitDraft() {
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
    const next = protocol.plan(game, queued, [...exchanges, { from: exchangeFrom.value, to: exchangeTo.value }]);
    BattleChakra.renderRandomAssignments(exchangeAmounts, planned?.pool ?? {}, next?.pool ?? {});
    exchangeColumns[1].hidden = !next;
    exchangeDialog.querySelector('#apply-exchange').disabled = !next;
  }
  exchangeFrom.addEventListener('change', renderExchangePreview);
  exchangeTo.addEventListener('change', renderExchangePreview);
  exchangeButton.addEventListener('click', () => {
    exchangeStatus.textContent = '';
    renderExchangePreview();
    exchangeDialog.showModal();
  });
  document.querySelector('#apply-exchange').addEventListener('click', () => {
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
    exchangeStatus.textContent = `Exchanged two ${from} chakra for one ${to}.`;
  });
  document.querySelector('#leave-match').addEventListener('click', async () => {
    if (online) {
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
    clearInterval(clockTimer);
    onlineError = '';
    battle.hidden = true;
    selection.hidden = false;
    game = null;
    resetDraft();
    renderTeam();
    document.querySelector('#start-match').focus();
  });
})();
