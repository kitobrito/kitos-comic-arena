'use strict';

globalThis.ShinobiMatchmaking = (() => {
  const dialog = document.querySelector('#queue-dialog');
  const status = document.querySelector('#queue-status');
  const cancel = document.querySelector('#cancel-queue');
  const privateForm = document.querySelector('#private-game-form');
  const opponentUsername = privateForm.elements.targetUsername;
  let timer;
  let generation = 0;
  let joined;
  let leaving;
  let polling;
  let connected = false;
  let current;
  let handleMatch;
  let handleFailure;
  let handleChat;

  async function request(route, method = 'GET', body) {
    const response = await fetch('api/' + route, {
      method,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (response.status === 204) return null;
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || 'Matchmaking is unavailable.'), { status: response.status });
    return result;
  }

  function accept(state) {
    if (state.waiting) return;
    if (current?.id === state.id && current.revision >= state.revision) {
      if (current.revision === state.revision) handleChat?.(state);
      return;
    }
    if (!current && dialog.open) playArenaSound('found-match');
    current = state;
    if (dialog.open) dialog.close();
    handleMatch(state);
    handleChat?.(state);
  }

  function poll(run) {
    if (polling?.run === run) return polling.promise;
    clearTimeout(timer);
    const flight = { run };
    polling = flight;
    flight.promise = readQueue(run).finally(() => {
      if (polling === flight) polling = null;
    });
    return flight.promise;
  }

  async function readQueue(run) {
    try {
      const state = await request('queue');
      if (run !== generation) return;
      accept(state);
      if (!current) showWaiting(state);
    } catch (error) {
      if (run !== generation) return;
      if ([401, 404].includes(error.status)) {
        connected = false;
        status.textContent = error.message;
        handleFailure(error);
        return;
      }
      status.textContent = 'Connection interrupted. Retrying…';
    }
    if (run === generation && (current?.winner ?? null) === null) timer = setTimeout(() => poll(run), 900);
  }

  function showWaiting(state) {
    status.textContent = state.targetUsername ? `Waiting for ${state.targetUsername} to search for your username…`
      : state.code ? `Room code: ${state.code}. Waiting for your opponent…`
      : `Searching for a ${state.mode || 'quick'} opponent…`;
  }

  function find(team, mode, onMatch, onFailure) {
    if (dialog.open || joined || leaving || current || connected) return;
    dialog.showModal();
    if (!ShinobiProfile.account) {
      status.textContent = 'Open Shinobi Arena from the Comic or Pokémon arena selector to use your shared account.';
      cancel.textContent = 'Close';
      return;
    }
    cancel.textContent = 'Cancel search';
    handleMatch = onMatch;
    handleFailure = onFailure;
    if (mode !== 'private') return join({ team, mode });
    status.textContent = 'Both players must search for each other’s username.';
    privateForm.reset();
    privateForm.hidden = false;
    privateForm.onsubmit = event => {
      event.preventDefault();
      void join({ team, mode, targetUsername: opponentUsername.value.trim() });
    };
  }

  async function join(options) {
    if (joined || leaving) return;
    privateForm.hidden = true;
    status.textContent = 'Joining matchmaking…';
    const run = ++generation;
    const joining = request('queue', 'POST', options);
    joined = joining;
    try {
      const state = await joining;
      if (run !== generation) return;
      connected = true;
      accept(state);
      if (state.waiting) showWaiting(state);
      await poll(run);
    } catch (error) {
      if (run === generation) {
        status.textContent = error.message;
        if (options.mode === 'private') privateForm.hidden = false;
        handleFailure(error);
      }
    } finally {
      if (joined === joining) joined = null;
    }
  }

  async function resume(onMatch, onFailure) {
    if (!ShinobiProfile.account) return;
    const run = ++generation;
    const resuming = request('resume');
    joined = resuming;
    handleMatch = onMatch;
    handleFailure = onFailure;
    try {
      const state = await resuming;
      if (run !== generation || !state) return;
      connected = true;
      if (state.waiting) {
        cancel.textContent = 'Cancel search';
        dialog.showModal();
        showWaiting(state);
      } else {
        accept(state);
      }
      if ((current?.winner ?? null) === null) void poll(run);
    } catch (error) {
      if (run === generation) handleFailure(error);
    } finally {
      if (joined === resuming) joined = null;
    }
  }

  function leave() {
    if (leaving) return leaving;
    generation++;
    clearTimeout(timer);
    const joining = joined;
    joined = null;
    connected = false;
    if (dialog.open) status.textContent = 'Cancelling search…';
    cancel.disabled = true;

    leaving = (async () => {
      if (ShinobiProfile.account) {
        if (joining) await joining.catch(() => {});
        await request('queue', 'DELETE');
      }
      current = null;
      privateForm.hidden = true;
      if (dialog.open) dialog.close();
    })().finally(() => {
      leaving = null;
      cancel.disabled = false;
    });
    return leaving;
  }

  async function act(action) {
    const match = current;
    if (!match || leaving) return;
    try {
      const state = await request('action', 'POST', { match: match.id, revision: match.revision, action });
      if (!leaving && current?.id === match.id) accept(state);
    } catch (error) {
      if (!leaving && current?.id === match.id) handleFailure(error);
    }
  }

  cancel.addEventListener('click', () => {
    leave().catch(error => {
      status.textContent = error.message;
      handleFailure?.(error);
    });
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    cancel.click();
  });
  BattleRecovery.onReturnToBattle(() => {
    if (connected && (current?.winner ?? null) === null) void poll(generation);
  });
  async function sendChat(text) {
    const match = current;
    if (!match || leaving) return;
    const state = await request('chat', 'POST', { match: match.id, text });
    if (!leaving && current?.id === match.id && current.chatEnabled) handleChat?.(state);
  }

  return { find, leave, act, resume, sendChat, onChat: callback => { handleChat = callback; } };
})();
