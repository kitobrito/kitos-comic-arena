'use strict';

const { roster, art } = globalThis.shinobiRoster;
const byId = new Map(roster.map(fighter => [fighter.id, fighter]));
const storageKey = 'shinobi-arena-squad-v1';
const teamLimit = 3;
const search = document.querySelector('#search');
const playable = document.querySelector('#playable');
const fighters = document.querySelector('#fighters');
const teamList = document.querySelector('#team');
const profile = document.querySelector('#profile');
let selected = roster[0];
let team = loadTeam();
let skillIndex = 0;
let matching = [];
let focusedFighter = null;
let rosterPage = 0;
// The Arena select (the Comic/Pokémon Arena screen, arena-select.js) shows the whole roster in one scrolling grid,
// and a click puts the character on its stage instead of opening their skills.
const stageSelect = window.ShinobiUiLayout?.select === 'match';
const rosterPageSize = stageSelect ? Infinity : 21;
const previousRosterPage = document.querySelector('#previous-roster-page');
const nextRosterPage = document.querySelector('#next-roster-page');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function loadTeam() {
  try {
    const saved = ShinobiProfile.account ? ShinobiProfile.account.team : JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(saved)
      ? pairedTeam([...new Set(saved.filter(id => byId.has(id) && ShinobiMissions.unlocked(id)))].slice(0, teamLimit))
      : [];
  } catch {
    return [];
  }
}

function image(ref, className, alt = '') {
  if (!art[ref?.asset]) return null;
  const node = element('img', '', className);
  node.alt = alt;
  // Not lazy: icons sit in clipped, scaled panels where lazy loading never fires, and only on-screen ones are built.
  node.decoding = 'async';
  node.src = art[ref.asset];
  return node;
}

function portrait(fighter, kind = 'pageborda') {
  const ref = fighter.images.find(ref => ref.kind === kind) ?? fighter.images.find(ref => ref.kind === 'pageborda');
  return image(ref, 'portrait');
}

const defaultAvatar = 'art/anbu-mask.png';
const playerAvatar = element('img', '', 'portrait');
playerAvatar.alt = 'Player avatar';
playerAvatar.addEventListener('error', () => { playerAvatar.src = defaultAvatar; }, { once: true });
playerAvatar.src = ShinobiProfile.account?.avatarUrl || defaultAvatar;

const defaultRank = 'Academy Student';
// Christmas versions of every hat during December (the player's own clock).
const hatStyle = new Date().getMonth() === 11 ? '-xmas' : '-v2';
const rankHats = new Map([
  'Academy Student', 'Genin', 'Chuunin', 'Missing-Nin', 'ANBU', 'Jounin',
  'Sannin', 'Jinchuuriki', 'Akatsuki', 'Kage',
  // Titles of the #1 to #6 Kage on the ladder.
  'Ten-Tails Jinchuuriki', 'Hokage', 'Tsuchikage', 'Raikage', 'Mizukage', 'Kazekage',
].map(rank => [rank, 'art/rank-hats/' + rank.toLowerCase().replaceAll(' ', '-') + hatStyle + '.png']));

const volumeControls = [...document.querySelectorAll('[data-shinobi-volume]')];
const volumeKey = 'shinobi-arena-volume';
const musicKey = 'shinobi-arena-music-muted';
const musicControls = [...document.querySelectorAll('[data-shinobi-music]')];
const music = new Audio();
music.loop = true;
music.preload = 'none';
music.src = '../assets/audio/track1.mp3';
let musicMuted = true;
let volume = 25;
let audioContext;
let audioGain;
const routedAudio = new WeakSet();
try {
  musicMuted = localStorage.getItem(musicKey) !== 'false';
  const saved = localStorage.getItem(volumeKey);
  if (saved !== null && Number.isFinite(Number(saved))) volume = Math.max(0, Math.min(100, Number(saved)));
} catch {}
function setAudioLevel(audio) {
  audio.muted = volume === 0;
  audio.volume = routedAudio.has(audio) ? 1 : volume / 100;
}

function playArenaAudio(audio) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (AudioContext) {
    try {
      if (!audioContext) {
        audioContext = new AudioContext();
        audioGain = audioContext.createGain();
        audioGain.connect(audioContext.destination);
      }
      if (!routedAudio.has(audio)) {
        audioContext.createMediaElementSource(audio).connect(audioGain);
        routedAudio.add(audio);
      }
      audioGain.gain.value = volume / 100;
      if (audioContext.state !== 'running') void audioContext.resume().catch(() => {});
    } catch {
      // Browsers without media routing can still use the media element's volume and mute.
    }
  }
  setAudioLevel(audio);
  void audio.play().catch(() => {});
}

function syncMusic() {
  setAudioLevel(music);
  if (musicMuted || !volume) music.pause();
  else if (music.paused) playArenaAudio(music);
}
function updateMusicControls() {
  for (const control of musicControls) {
    control.setAttribute('aria-pressed', String(musicMuted));
    control.textContent = musicMuted ? 'Unmute music' : 'Mute music';
  }
}
for (const control of musicControls) {
  control.addEventListener('click', () => {
    musicMuted = !musicMuted;
    try { localStorage.setItem(musicKey, String(musicMuted)); } catch {}
    updateMusicControls();
    syncMusic();
  });
}
for (const eventName of ['click', 'keydown']) {
  document.addEventListener(eventName, event => {
    if (!event.target.closest?.('[data-shinobi-music]')) syncMusic();
  });
}
updateMusicControls();
syncMusic();

const sounds = new Map();
document.addEventListener('click', event => {
  if (event.target.closest?.('button:not(:disabled), a[href], summary')) playArenaSound('click');
});
function playArenaSound(name) {
  if (!volume) return;
  if (!sounds.has(name)) sounds.set(name, new Audio(`../assets/audio/sounds/${name}.mp3`));
  const sound = sounds.get(name);
  sound.currentTime = 0;
  playArenaAudio(sound);
}
for (const control of volumeControls) {
  control.value = volume;
  control.addEventListener('input', () => {
    volume = Number(control.value);
    for (const slider of volumeControls) slider.value = volume;
    if (audioGain) audioGain.gain.value = volume / 100;
    for (const sound of sounds.values()) setAudioLevel(sound);
    syncMusic();
    try { localStorage.setItem(volumeKey, String(volume)); } catch {}
  });
  control.addEventListener('change', () => playArenaSound('click'));
}

function addRankHat(frame, rank = defaultRank) {
  const source = rankHats.get(rank);
  if (!source) return;
  const hat = element('img', '', 'rank-hat');
  hat.alt = '';
  hat.src = source;
  hat.dataset.rank = rank;
  frame.classList.add('rank-frame');
  frame.append(hat);
}

let draggedFighter;
let rosterDrag;
let dragPreview;
let dragFrame;
let pendingRosterClick;
let suppressRosterClick;

// Paired fighters (Fukasaku (S) and Shima (S)) always join and leave the squad together, taking two slots.
// (Function declarations, so the saved squad can be loaded with them at the top of the file.)
function partnerOf(id) { return byId.get(id)?.pair ?? null; }
// A character that takes the whole team (Juubi - Ten-Tails): the team it brings, slot by slot, for it or one of its
// members (the Ten-Tails Fissions, which can't be picked on their own).
function squadFor(id) { return byId.get(id)?.squad ?? byId.get(byId.get(id)?.squadOf)?.squad ?? null; }
function withPartner(id) { return squadFor(id) ?? [id, partnerOf(id)].filter(Boolean); }
function pairedName(fighter) { return withPartner(fighter.id).map(id => byId.get(id).name).join(' and '); }
// Drops paired fighters whose partner is missing (for example a squad saved before the pair existed).
// The Juubi always brings his whole team, and a Fission never stays without him.
function pairedTeam(members) {
  const leader = members.find(id => byId.get(id)?.squad);
  if (leader) return [...byId.get(leader).squad];
  return members.filter(id => !squadFor(id) && (!partnerOf(id) || members.includes(partnerOf(id))));
}
// The squad after putting `fighter` in slot `index` (replacing whoever is there, with their partner), or null when
// there is no room. Dropping the Sages on a full squad also replaces the fighter after (or before) that slot.
function placeInTeam(members, fighter, index = members.length) {
  // The Juubi replaces the whole squad; anyone placed on the Juubi's team replaces all three.
  if (squadFor(fighter.id)) return [...squadFor(fighter.id)];
  if (members.some(squadFor)) return [fighter.id, partnerOf(fighter.id)].filter(Boolean);
  let next = [...members];
  const replacing = index < next.length;
  if (replacing) {
    const out = next[index];
    next = next.filter(id => !withPartner(out).includes(id));
    index = Math.min(index, next.length);
  }
  const joining = withPartner(fighter.id).filter(id => !next.includes(id));
  while (replacing && next.length + joining.length > teamLimit) {
    const spare = [...next.slice(index), ...next.slice(0, index).reverse()].find(id => !partnerOf(id));
    if (!spare) break;
    if (next.indexOf(spare) < index) index--;
    next.splice(next.indexOf(spare), 1);
  }
  if (next.length + joining.length > teamLimit) return null;
  next.splice(index, 0, ...joining);
  return next;
}

function canDragToTeam(fighter) {
  return withPartner(fighter.id).every(id => ShinobiMissions.unlocked(id)) && !team.includes(fighter.id);
}

function canAddToTeam(fighter) {
  // The Juubi can always be added: he takes the whole team, replacing the squad.
  if (byId.get(fighter.id)?.squad) return canDragToTeam(fighter);
  return canDragToTeam(fighter) && !byId.get(fighter.id)?.squadOf && team.length + withPartner(fighter.id).length <= teamLimit;
}

function finishRosterDrag() {
  rosterDrag?.card.removeAttribute('data-roster-drag-source');
  rosterDrag = null;
  draggedFighter = null;
  cancelAnimationFrame(dragFrame);
  dragPreview?.remove();
  dragPreview = null;
  delete teamList.dataset.dragTarget;
}

function startRosterDrag(fighter) {
  if (!canDragToTeam(fighter)) return false;
  clearTimeout(pendingRosterClick?.timer);
  pendingRosterClick = null;
  const scroll = document.querySelector('#skill-scroll.selection-skill-scroll[open]');
  scroll?.close();
  draggedFighter = fighter;
  rosterDrag.card.dataset.rosterDragSource = '';
  teamList.dataset.dragTarget = '';
  return true;
}

function scrollRosterDrag() {
  if (!draggedFighter || !rosterDrag) return;
  const y = rosterDrag.y;
  const height = window.visualViewport?.height ?? innerHeight;
  if (y > height - 48) window.scrollBy(0, 10);
  else if (y < 48) window.scrollBy(0, -10);
  dragFrame = requestAnimationFrame(scrollRosterDrag);
}

function moveRosterDrag(fighter, x, y) {
  if (!draggedFighter && Math.hypot(x - rosterDrag.clientX, y - rosterDrag.clientY) > 8 && startRosterDrag(fighter)) {
    dragPreview = portrait(fighter) ?? element('span', fighter.name);
    dragPreview.classList.add('roster-drag-preview');
    dragPreview.setAttribute('aria-hidden', 'true');
    document.body.append(dragPreview);
    if (rosterDrag.touch) dragFrame = requestAnimationFrame(scrollRosterDrag);
  }
  if (draggedFighter) {
    rosterDrag.y = y;
    dragPreview.style.transform = `translate(${x}px, ${y}px) translate(-50%, -65%)`;
  }
}

function releaseRosterDrag(card, x, y) {
  if (draggedFighter) {
    suppressRosterClick = card;
    dropRosterFighter(document.elementFromPoint(x, y));
  }
  finishRosterDrag();
}

function dropRosterFighter(target) {
  const slot = target?.closest('.squad-slot');
  if (!slot || !teamList.contains(slot) || !draggedFighter || !canDragToTeam(draggedFighter)) return;
  const index = [...teamList.children].indexOf(slot);
  if (index >= team.length) {
    addToTeam(draggedFighter);
  } else {
    const next = placeInTeam(team, draggedFighter, index);
    if (next) updateTeam(next);
  }
}

// A Ten-Tails Fission only comes with the Juubi, so it has no card of its own here (the Characters & Skills page
// still lists it).
const cards = roster.filter(fighter => !fighter.squadOf && !fighter.retired).map(fighter => {
  const card = element('button', '', 'fighter');
  card.type = 'button';
  card.title = fighter.name;
  card.setAttribute('aria-label', fighter.name);
  const photo = portrait(fighter);
  if (photo) {
    photo.draggable = false;
    card.append(photo);
  }
  card.addEventListener('pointerdown', event => {
    suppressRosterClick = null;
    if (event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary || !canDragToTeam(fighter)) return;
    const { pointerId, clientX, clientY } = event;
    rosterDrag = { card, pointerId, clientX, clientY };
    card.setPointerCapture(pointerId);
  });
  card.addEventListener('pointermove', event => {
    if (rosterDrag?.pointerId === event.pointerId) moveRosterDrag(fighter, event.clientX, event.clientY);
  });
  card.addEventListener('pointerup', event => {
    if (rosterDrag?.pointerId === event.pointerId) releaseRosterDrag(card, event.clientX, event.clientY);
  });
  card.addEventListener('lostpointercapture', event => {
    if (rosterDrag?.pointerId === event.pointerId) finishRosterDrag();
  });
  card.addEventListener('touchstart', event => {
    suppressRosterClick = null;
    if (event.touches.length !== 1 || !canDragToTeam(fighter)) return;
    const { identifier, clientX, clientY } = event.touches[0];
    rosterDrag = { card, touch: true, identifier, clientX, clientY };
  }, { passive: true });
  card.addEventListener('touchmove', event => {
    if (!rosterDrag?.touch) return;
    if (event.touches.length !== 1) return finishRosterDrag();
    const touch = event.touches[0];
    if (touch.identifier !== rosterDrag.identifier) return;
    moveRosterDrag(fighter, touch.clientX, touch.clientY);
    if (draggedFighter && event.cancelable) event.preventDefault();
  }, { passive: false });
  card.addEventListener('touchend', event => {
    if (!rosterDrag?.touch) return;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === rosterDrag.identifier);
    if (!touch) return;
    if (draggedFighter && event.cancelable) event.preventDefault();
    releaseRosterDrag(card, touch.clientX, touch.clientY);
  }, { passive: false });
  card.addEventListener('touchcancel', () => {
    if (rosterDrag?.touch) finishRosterDrag();
  });
  card.addEventListener('contextmenu', event => {
    if (rosterDrag) event.preventDefault();
  });
  if (!photo) card.append(element('span', fighter.name.split(' ').map(word => word[0]).join('').slice(0, 3)));
  card.dataset.initial = fighter.name.replace(/^[^A-Za-z]+/, '').charAt(0).toUpperCase();
  function showFighterSkills() {
    selected = fighter;
    focusedFighter = fighter;
    skillIndex = -1;
    updateSelection();
    renderProfile();
    if (!stageSelect) openSkillScroll(fighter, { selection: true });
  }
  // As on Comic and Pokémon Arena: one click shows the character's scroll, a double click
  // (or a quick second tap) adds them to your team.
  let lastTap = 0;
  card.addEventListener('click', event => {
    if (suppressRosterClick === card && event.detail) {
      suppressRosterClick = null;
      return;
    }
    const now = Date.now();
    const second = event.detail >= 2 || (event.detail && now - lastTap < 380);
    lastTap = event.detail ? now : 0;
    if (second && addToTeam(fighter)) return;
    if (!second || selected !== fighter) showFighterSkills();
  });
  card.addEventListener('dblclick', () => addToTeam(fighter));
  // Search finds a class by either name ("Bypassing" or the text it replaced).
  const terms = [fighter.name, fighter.previousName, ...fighter.skills.flatMap(skill =>
    [skill.name, skill.classes, globalThis.ShinobiTerms?.newSkill(skill, fighter).classes ?? ''])]
    .join(' ').toLowerCase();
  return { card, fighter, terms };
});

function updateSelection() {
  for (const { fighter, card } of cards) {
    const draggable = canDragToTeam(fighter);
    card.toggleAttribute('data-roster-draggable', draggable);
    card.setAttribute('aria-pressed', String(fighter === focusedFighter));
    card.classList.toggle('mission-locked', !ShinobiMissions.unlocked(fighter.id));
  }
}

function rosterPageCount() {
  return Math.max(1, Math.ceil(matching.length / rosterPageSize));
}

function renderRoster() {
  const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  matching = cards.filter(entry => (!playable.checked || ShinobiCombat.ready.has(entry.fighter.id)) &&
    terms.every(term => entry.terms.includes(term)));
  const pageCount = rosterPageCount();
  rosterPage = Math.min(rosterPage, pageCount - 1);
  fighters.replaceChildren(...matching.slice(rosterPage * rosterPageSize, (rosterPage + 1) * rosterPageSize)
    .map(({ card, fighter }) => {
      if (!team.includes(fighter.id)) return card;
      const blank = element('div', '', 'fighter roster-squad-placeholder');
      blank.setAttribute('aria-hidden', 'true');
      return blank;
    }));
  previousRosterPage.disabled = nextRosterPage.disabled = pageCount === 1;
  fighters.scrollTop = 0;
  document.querySelector('#matches').textContent = `${matching.length} fighters · Page ${rosterPage + 1} of ${pageCount}`;
  renderProfile();
}

function addToTeam(fighter) {
  if (!canAddToTeam(fighter)) return false;
  updateTeam(placeInTeam(team, fighter));
  return true;
}

function updateTeam(next) {
  team = pairedTeam(next);
  try {
    if (ShinobiProfile.account) ShinobiProfile.save('team', team);
    else localStorage.setItem(storageKey, JSON.stringify(team));
  } catch {
    // Squad selection still works when browser storage is disabled.
  }
  updateSelection();
  renderTeam();
  renderRoster();
}

function readyLine() {
  const line = document.querySelector('#team-count');
  const fighter = focusedFighter;
  let text;
  if (team.length === teamLimit) text = 'YOU ARE READY TO START A GAME';
  else if (fighter && !ShinobiMissions.unlocked(fighter.id)) {
    const action = ShinobiMissions.missionOnlyCharacters.has(fighter.id) ? 'COMPLETE THE MISSION' : 'COMPLETE A MISSION OR VISIT THE STORE';
    text = `${action} TO UNLOCK ${fighter.name}.`;
  }
  else if (fighter && partnerOf(fighter.id) && !team.includes(fighter.id) && !canAddToTeam(fighter)) {
    text = `${pairedName(fighter)} fight together and need two free team slots.`;
  }
  else if (fighter && squadFor(fighter.id) && byId.get(fighter.id).squad && !team.includes(fighter.id) && canAddToTeam(fighter)) {
    text = `DOUBLE-CLICK TO ADD ${fighter.name}. THEY TAKE YOUR WHOLE TEAM WITH TWO TEN-TAILS FISSIONS.`;
  }
  else if (fighter && canAddToTeam(fighter)) text = partnerOf(fighter.id)
    ? `DOUBLE-CLICK TO ADD ${pairedName(fighter)} TO YOUR TEAM.` : `DOUBLE-CLICK ${fighter.name} TO ADD THEM TO YOUR TEAM.`;
  else text = `CHOOSE 3 SHINOBI ARENA CHARACTERS TO ENABLE MATCH START. (${team.length}/${teamLimit})`;
  line.textContent = text.toUpperCase();
  line.classList.toggle('long', text.length > 32);
}

function renderTeam() {
  teamList.replaceChildren(...Array.from({ length: teamLimit }, (_, slot) => {
    const id = team[slot];
    const row = element('li', '', 'squad-slot');
    if (!id) {
      row.append(element('span', String(slot + 1)));
      return row;
    }
    const fighter = byId.get(id);
    const remove = element('button', '', 'squad-portrait');
    remove.type = 'button';
    remove.title = `Double-click to remove ${fighter.name}`;
    remove.setAttribute('aria-label', `Remove ${fighter.name}`);
    const photo = portrait(fighter);
    if (photo) remove.append(photo);
    else remove.textContent = fighter.name[0];
    const removeFighter = () => {
      updateTeam(team.filter(member => !withPartner(id).includes(member)));
      (fighters.querySelector('.fighter:not(.roster-squad-placeholder)') ?? document.querySelector('#tray-filter')).focus();
    };
    let lastTap = 0;
    remove.addEventListener('dblclick', removeFighter);
    remove.addEventListener('click', event => {
      const now = Date.now();
      if (event.detail === 0) removeFighter();
      else if (event.detail === 1 && now - lastTap < 380) removeFighter();
      else if (event.detail === 1) {
        selected = fighter;
        focusedFighter = fighter;
        skillIndex = -1;
        updateSelection();
        renderProfile();
        // The Arena select shows them on its stage instead (the info button opens the scroll).
        if (!stageSelect) openSkillScroll(fighter, { selection: true });
      }
      lastTap = event.detail === 1 ? now : 0;
    });
    row.append(remove);
    return row;
  }));
  const startDisabled = team.length !== teamLimit || !team.every(id => ShinobiCombat.ready.has(id));
  document.querySelector('#start-match').disabled = startDisabled;
  for (const button of document.querySelectorAll('[data-match-mode]')) button.disabled = startDisabled;
  const tracked = ShinobiMissions.trackedMissions();
  const single = tracked.length === 1 && ShinobiMissions.missions.find(mission => mission.id === tracked[0]);
  document.querySelector('#match-status').textContent = single ? `Tracking: ${single.displayObjectives[0]}`
    : tracked.length ? `${tracked.length} tracked missions` : '';
  readyLine();
}

const resetRank = document.querySelector('#reset-rank');
if (ShinobiProfile.account?.ranked) {
  resetRank.hidden = false;
  resetRank.addEventListener('click', async () => {
    if (!window.confirm('Reset your Shinobi rank to Academy Student (level 1) and your ranked record to 0–0? You will keep your points and unlocked characters.')) return;
    resetRank.disabled = true;
    renderProfile();
    const status = document.querySelector('#profile-save-status');
    try {
      const response = await fetch('api/rank/reset', { method: 'POST' });
      if (!response.ok) throw new Error('Rank reset failed. Please try again.');
      Object.assign(ShinobiProfile.account, await response.json());
      status.textContent = 'Rank reset to Academy Student, level 1. Ranked record: 0–0.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      resetRank.disabled = false;
      renderProfile();
    }
  });
}

const shop = document.querySelector('#character-shop');
const shopSearch = document.querySelector('#shop-search');
const shopButton = document.querySelector('#unlock-characters');
const shopStatus = document.querySelector('#shop-status');
shopButton.hidden = !ShinobiProfile.account?.offers;
shopButton.addEventListener('click', () => {
  shopStatus.textContent = '';
  shopSearch.value = '';
  renderCharacterShop();
  shop.showModal();
  shopSearch.focus();
});
shopSearch.addEventListener('input', renderCharacterShop);

// A character's store price: it rises with the rank its unlock requires.
function priceOf(id) {
  const account = ShinobiProfile.account;
  return account?.offers?.[id]?.price ?? account?.characterCost;
}

// The character's rank, and the extra cost while it is above the player's own rank.
function rankNote(offer) {
  const extra = (offer.price ?? 0) - (offer.basePrice ?? offer.price ?? 0);
  return extra > 0 ? `${offer.rank} rank · +${extra} points until you reach ${offer.rank}` : `${offer.rank} rank`;
}

function purchaseButton(fighter, action = 'Buy') {
  const account = ShinobiProfile.account;
  const offer = account.offers[fighter.id];
  const cost = priceOf(fighter.id);
  const buy = element('button', `${action} for ${cost} points`);
  buy.type = 'button';
  buy.setAttribute('aria-label', `${action} ${offer.pairName ? `${fighter.name} and ${offer.pairName}` : fighter.name} for ${cost} points`);
  buy.disabled = purchasePending || account.points < cost;
  buy.addEventListener('click', () => purchaseCharacter(fighter));
  return buy;
}

function renderCharacterShop() {
  const account = ShinobiProfile.account;
  const query = shopSearch.value.trim().toLowerCase();
  document.querySelector('#shop-points').textContent = `${account.points.toLocaleString()} points · ${account.rank}`;
  const entries = roster.filter(fighter => account.offers[fighter.id] &&
    !ShinobiMissions.unlocked(fighter.id) && fighter.name.toLowerCase().includes(query));
  entries.sort((a, b) => account.offers[a.id].level - account.offers[b.id].level || a.name.localeCompare(b.name));
  document.querySelector('#shop-list').replaceChildren(...(entries.length ? entries.map(fighter => {
    const offer = account.offers[fighter.id];
    const item = element('li');
    const face = portrait(fighter);
    if (face) item.append(face);
    const info = element('div');
    info.append(element('strong', fighter.name), element('p', rankNote(offer)));
    if (offer.pairName) info.append(element('p', `Also unlocks ${offer.pairName}: they fight as a pair.`));
    item.append(info, purchaseButton(fighter));
    return item;
  }) : [element('li', query ? 'No matching locked characters.' : 'All characters available for purchase are unlocked.')]));
}

let purchasePending = false;
async function purchaseCharacter(fighter) {
  if (purchasePending) return;
  purchasePending = true;
  resetRank.disabled = true;
  renderProfile();
  const status = shop.open ? shopStatus : missionDialog.open ? missionPurchaseStatus : document.querySelector('#profile-save-status');
  if (shop.open) renderCharacterShop();
  if (missionDialog.open) renderMissions();
  status.textContent = '';
  try {
    await ShinobiProfile.flush().catch(() => {});
    const response = await fetch('api/characters/purchase', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characterId: fighter.id }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    Object.assign(ShinobiProfile.account, result);
    updateSelection();
    status.textContent = `${pairedName(fighter)} unlocked.`;
  } catch (error) {
    status.textContent = error.message || 'Character purchase failed.';
  } finally {
    purchasePending = false;
    resetRank.disabled = false;
    renderProfile();
    if (shop.open) renderCharacterShop();
    if (missionDialog.open) renderMissions();
  }
}

function playerLines() {
  const account = ShinobiProfile.account;
  if (!account) return ['Local player', defaultRank, 'CLAN: CLANLESS', 'POINTS: 0', 'LADDERRANK: --', 'RATIO: 0 - 0'];
  const ranked = account.ranked ?? { wins: 0, losses: 0 };
  return [
    account.username,
    `${account.rank ?? defaultRank} · LEVEL ${account.level ?? 1}`,
    `CLAN: ${account.clan || 'CLANLESS'}`,
    `POINTS: ${(account.points ?? 0).toLocaleString()}`,
    `LADDERRANK: ${account.ladderRank ? `#${account.ladderRank}` : '--'}`,
    `RATIO: ${ranked.wins} - ${ranked.losses}`,
  ];
}

function renderProfile() {
  const avatarFrame = element('div', '', 'feature-art');
  avatarFrame.append(playerAvatar);
  const border = ShinobiMissions.equippedBorder();
  if (border) {
    avatarFrame.classList.add('avatar-border-equipped');
    const overlay = element('img', '', 'avatar-border-overlay');
    overlay.src = border.borderReward;
    overlay.alt = '';
    avatarFrame.append(overlay);
  }
  const info = element('div', '', 'ss-info');
  playerLines().forEach((text, index) => {
    const line = element('div', text, `ss-line${index === 0 ? ' ss-name' : ''}${text.length > 19 ? ' tight' : ''}`);
    if (index === 3) line.id = 'character-points';
    info.append(line);
  });
  profile.replaceChildren(avatarFrame, info);
  refreshScrollTeamAction();
  readyLine();
}

// For the Arena select (arena-select.js): which character is featured, and showing or opening them.
window.ShinobiSelect = {
  focused: () => focusedFighter,
  feature(id) {
    const fighter = byId.get(id);
    if (!fighter) return;
    selected = fighter;
    focusedFighter = fighter;
    skillIndex = -1;
    updateSelection();
    renderProfile();
  },
  // index: open on that skill (the skill bar above the featured picture) instead of the character's story.
  openSkills(id, index) {
    const fighter = byId.get(id) ?? focusedFighter;
    if (fighter) openSkillScroll(fighter, { selection: true, skill: index });
  },
  add(id) {
    const fighter = byId.get(id);
    return fighter ? addToTeam(fighter) : false;
  },
  shown: () => matching.map(entry => entry.fighter.id),
  account: () => ShinobiProfile.account,
};

function resetRosterPage() {
  rosterPage = 0;
  renderRoster();
}
search.addEventListener('input', resetRosterPage);
playable.addEventListener('change', resetRosterPage);
function changeRosterPage(offset) {
  const total = rosterPageCount();
  rosterPage = (rosterPage + offset + total) % total;
  renderRoster();
}
previousRosterPage.addEventListener('click', () => changeRosterPage(-1));
nextRosterPage.addEventListener('click', () => changeRosterPage(1));
document.querySelector('#ready-filter').textContent = `Battle-ready only (${ShinobiCombat.ready.size})`;
const trayFilter = document.querySelector('#tray-filter');
function showFilters(open) {
  document.querySelector('.roster-tools').toggleAttribute('data-open', open);
  trayFilter.setAttribute('aria-expanded', String(open));
  if (open) search.focus();
}
document.querySelector('#browse-roster').addEventListener('click', () => showFilters(true));
trayFilter.addEventListener('click', () => {
  showFilters(trayFilter.getAttribute('aria-expanded') !== 'true');
});
document.addEventListener('click', event => {
  if (trayFilter.getAttribute('aria-expanded') !== 'true' || event.target.closest('.roster-tools, #tray-filter, #browse-roster')) return;
  showFilters(false);
});
const missionDialog = document.querySelector('#mission-dialog');
const missionSearch = document.querySelector('#mission-search');
const missionPurchaseStatus = document.querySelector('#mission-purchase-status');

const missionsOnOpen = new Set();

function renderMissions() {
  const account = ShinobiProfile.account;
  const balance = document.querySelector('#mission-points');
  balance.hidden = account?.points === undefined;
  if (!balance.hidden) balance.textContent = `${account.points.toLocaleString()} points available`;
  const expanded = new Set([...missionDialog.querySelectorAll('details[open][data-mission-id]')]
    .map(entry => entry.dataset.missionId));
  const query = missionSearch.value.trim().toLowerCase();
  // In game, only missions still left to do: a mission is done once it is completed or the player already
  // has every character it unlocks (most characters are unlocked from the start). The site's Missions page
  // still lists them all.
  const done = mission => ShinobiMissions.complete(mission) || (!mission.borderReward &&
    mission.unlocks.filter(id => byId.has(id)).every(id => ShinobiMissions.owned(id)));
  // A mission finished while the window is open (say, by buying its character) stays until it is reopened.
  const visibleMissions = ShinobiMissions.missions.filter(mission =>
    (mission.borderReward || mission.unlocks.some(id => byId.has(id))) && (!done(mission) || missionsOnOpen.has(mission.id)));
  if (!missionDialog.open) visibleMissions.forEach(mission => missionsOnOpen.add(mission.id));
  const matches = visibleMissions.filter(mission =>
    [mission.name, mission.category, ...mission.unlocks.map(id => byId.get(id)?.name), ...mission.objectives]
      .join(' ').toLowerCase().includes(query));
  document.querySelector('#mission-count').textContent = visibleMissions.length
    ? `${matches.length} of ${visibleMissions.length} missions left`
    : 'All missions completed. Every mission is still listed on the Missions page.';
  function missionEntry(mission) {
    const entry = element('details');
    entry.dataset.missionId = mission.id;
    entry.open = expanded.has(mission.id);
    const rewards = mission.unlocks.map(id => byId.get(id)).filter(Boolean);
    // A pair (Fukasaku (S) and Shima (S)) is one purchase, so it gets one row.
    const offers = rewards.filter((fighter, index) => account?.offers?.[fighter.id] &&
      !rewards.slice(0, index).some(earlier => earlier.id === partnerOf(fighter.id)));
    const summary = element('summary');
    const overview = element('span', '', 'mission-overview');
    const artwork = mission.image && image(mission.image, 'mission-art');
    const path = globalThis.shinobiMissionArt?.[mission.id];
    const banner = artwork ?? element('img', '', 'mission-art');
    if (!artwork) {
      banner.src = mission.borderReward ?? path ?? (rewards.length ? portrait(rewards[0])?.src : null) ?? 'art/anbu-mask.png';
      banner.loading = 'lazy';
      banner.alt = '';
    }
    if (mission.borderReward) banner.classList.add('border-mission-art');
    const title = element('span', '', 'mission-title');
    title.append(element('strong', mission.name));
    if (rewards.length) title.append(element('span', `Unlocks ${rewards.map(fighter => fighter.name).join(', ')}`, 'mission-reward-label'));
    const rank = ShinobiProfile.account?.missionRanks?.[mission.id];
    if (rank) title.append(element('span', `Required rank: ${rank}`, 'mission-reward-label'));
    if (offers.length) title.append(element('span', `${priceOf(offers[0].id)} points${offers.length > 1 ? ' each' : partnerOf(offers[0].id) ? ' for both' : ''}`, 'mission-price'));
    overview.append(banner, title);
    for (const fighter of rewards) {
      const face = portrait(fighter);
      if (!face) continue;
      face.classList.add('mission-reward-portrait');
      face.title = fighter.name;
      overview.append(face);
    }
    summary.append(overview);
    entry.append(summary);
    for (const fighter of offers) {
      const purchase = element('div', '', 'mission-purchase');
      purchase.append(element('span', pairedName(fighter)));
      entry.append(purchase);
      if (ShinobiMissions.owned(fighter.id)) {
        purchase.append(element('small', 'Already unlocked'));
        continue;
      }
      purchase.append(purchaseButton(fighter, 'Unlock'));
      const offer = account.offers[fighter.id];
      if (offer.price > offer.basePrice) purchase.append(element('small', rankNote(offer)));
      if (account.points < priceOf(fighter.id)) purchase.append(element('small', 'Insufficient points'));
    }
    if (mission.available) {
      const complete = ShinobiMissions.complete(mission);
      const tracked = ShinobiMissions.trackedMissions().includes(mission.id);
      const equipped = mission.borderReward && ShinobiMissions.equippedBorder()?.id === mission.id;
      const status = complete ? 'Completed' : tracked ? 'Tracked' : mission.borderReward ? 'Locked' : 'Progresses in any match: local, quick, ladder or private';
      entry.append(element('p', status, 'mission-status'));
      if (mission.borderReward && complete) {
        const equip = element('button', equipped ? 'Remove border' : 'Equip border');
        equip.type = 'button';
        equip.addEventListener('click', () => {
          ShinobiMissions.toggleBorder(mission);
          renderProfile();
          openMissions(mission.name);
        });
        entry.append(equip);
      }
      if (mission.custom) {
        entry.append(element('p', 'Custom objective'));
        if (!complete) {
          const track = element('button', tracked ? 'Stop tracking' : 'Track mission');
          track.type = 'button';
          track.addEventListener('click', () => {
            if (tracked) ShinobiMissions.untrack(mission);
            else ShinobiMissions.track(mission);
            openMissions(mission.name);
            renderTeam();
          });
          entry.append(track);
        }
      }
    } else entry.append(element('p', mission.objectives.length ? 'Catalog reference' : 'Objectives missing from the catalog.'));
    if (mission.displayObjectives.length) {
      const items = element('ul');
      mission.displayObjectives.forEach((text, index) => {
        const progress = mission.available && !ShinobiMissions.complete(mission)
          ? ` (${ShinobiMissions.count(mission, index)}/${mission.rules[index].goal})` : '';
        items.append(element('li', text + progress));
      });
      entry.append(items);
    }
    return entry;
  }
  document.querySelector('#mission-list').replaceChildren(...matches.filter(mission => !mission.borderReward).map(missionEntry));
  const borders = matches.filter(mission => mission.borderReward);
  const borderSection = document.querySelector('#border-missions');
  borderSection.hidden = borders.length === 0;
  borderSection.querySelector('summary').textContent =
    `Border Missions (${borders.length}) · the hardest missions, rewarding avatar borders`;
  if (query && borders.length) borderSection.open = true;
  document.querySelector('#border-mission-list').replaceChildren(...borders.map(missionEntry));
}

function openMissions(query = '') {
  if (!missionDialog.open) {
    missionPurchaseStatus.textContent = '';
    missionsOnOpen.clear();
  }
  missionSearch.value = query;
  renderMissions();
  if (!missionDialog.open) missionDialog.showModal();
  if (query) document.querySelector('#mission-list details, #border-mission-list details')?.setAttribute('open', '');
  missionSearch.focus();
}

// The actions on the character scroll: add the character to your team, open their unlock mission,
// or buy them. Comic and Pokémon Arena add with a double click; these buttons do the same by touch.
const scrollActions = document.querySelector('#scroll-actions');
const addFighterButton = element('button', 'Add to squad');
addFighterButton.type = 'button';
addFighterButton.id = 'add-fighter';
addFighterButton.addEventListener('click', () => {
  const fighter = selected;
  if (!ShinobiMissions.unlocked(fighter.id)) {
    openMissions(ShinobiMissions.required(fighter.id)[0]?.name ?? fighter.name);
    return;
  }
  if (addToTeam(fighter)) teamList.children[team.length - 1]?.querySelector('button')?.focus();
});
const buyFighterButton = element('button');
buyFighterButton.type = 'button';
buyFighterButton.id = 'buy-fighter';
buyFighterButton.hidden = true;
buyFighterButton.addEventListener('click', () => purchaseCharacter(selected));
scrollActions.append(addFighterButton, buyFighterButton);

function refreshScrollTeamAction() {
  const fighter = selected;
  const locked = !ShinobiMissions.unlocked(fighter.id);
  const alreadyAdded = team.includes(fighter.id);
  addFighterButton.textContent = locked ? 'View unlock mission' : alreadyAdded ? 'In your squad'
    : byId.get(fighter.id)?.squad ? 'Add the whole team' : partnerOf(fighter.id) ? 'Add both to squad' : 'Add to squad';
  addFighterButton.disabled = !locked && (alreadyAdded || !canAddToTeam(fighter));
  const account = ShinobiProfile.account;
  const offer = account?.offers?.[fighter.id];
  buyFighterButton.hidden = !(locked && offer);
  if (!buyFighterButton.hidden) {
    buyFighterButton.textContent = `Buy for ${priceOf(fighter.id)} points`;
    buyFighterButton.title = rankNote(offer);
    buyFighterButton.disabled = purchasePending || resetRank.disabled || account.points < priceOf(fighter.id);
  }
  const role = document.querySelector('#scroll-role');
  if (role && document.querySelector('#skill-scroll').classList.contains('selection-skill-scroll')) {
    role.textContent = `Role: ${ShinobiRoles.role(fighter)}` +
      (locked ? (offer ? ` · Locked · ${offer.rank} rank` : ' · Locked') : '');
  }
  fitScrollTitle();
  requestAnimationFrame(fitScrollTitle);
}

// Long names (e.g. "Edo Tensei Susanoo Madara (S)") shrink to fit before the unlock/buy buttons.
function fitScrollTitle() {
  const scroll = document.querySelector('#skill-scroll');
  const title = document.querySelector('#skill-scroll-title');
  title.style.fontSize = '';
  const roleLine = document.querySelector('#scroll-role');
  if (roleLine) roleLine.style.display = '';
  if (!scroll.open || !scroll.classList.contains('selection-skill-scroll')) return;
  const heading = title.parentElement;
  const actions = document.querySelector('#scroll-actions');
  const close = heading.querySelector('form');
  const shown = actions ? Array.from(actions.children).filter(button => button.offsetWidth) : [];
  const room = shown.length
    ? actions.offsetLeft + Math.min(...shown.map(button => button.offsetLeft)) - heading.offsetLeft - 10
    : heading.clientWidth - (close ? close.offsetWidth : 0) - 10;
  for (let size = 20; size > 12 && title.scrollWidth > room; size -= 1) title.style.fontSize = `${size - 1}px`;
  // Hide the role line rather than show a cut-off scrap of it when the title fills the space.
  const role = document.querySelector('#scroll-role');
  if (role) role.style.display = role.textContent && room - title.scrollWidth < 90 ? 'none' : '';
}

function openSkillScroll(fighter, { selection = false, activeSkills = fighter.skills, portraitKind, skill: openOn } = {}) {
  const scroll = document.querySelector('#skill-scroll');
  if (scroll.open && scroll.classList.contains('selection-skill-scroll') !== selection) scroll.close();
  // The Arena select shows the scroll as a pop-up over the whole page (like Comic and Pokémon Arena's skill viewer).
  const parent = selection && !stageSelect ? document.querySelector('#selection') : document.body;
  if (scroll.parentElement !== parent) parent.append(scroll);
  scroll.classList.toggle('selection-skill-scroll', selection);
  document.querySelector('#skill-scroll-title').textContent = fighter.name;
  document.querySelector('#scroll-role').textContent = '';
  const face = portrait(fighter, portraitKind);
  const portraitBox = document.querySelector('#scroll-portrait');
  portraitBox.replaceChildren(...(face ? [face] : []));
  portraitBox.title = selection ? `About ${fighter.name}` : '';
  const iconsRow = document.querySelector('#scroll-skills');
  const details = document.querySelector('#scroll-skill-details');

  function showBio() {
    for (const icon of iconsRow.children) icon.setAttribute('aria-pressed', 'false');
    details.replaceChildren(element('p', fighter.bio || 'No biography listed.', 'scroll-bio'));
  }
  function showSkill(index) {
    const skill = activeSkills[index];
    for (const [position, icon] of Array.from(iconsRow.children).entries()) {
      icon.setAttribute('aria-pressed', String(position === index));
    }
    const heading = element('div', '', 'scroll-skill-heading');
    const cost = element('p', 'Chakra: ', 'scroll-chakra');
    const icons = skill.images.filter(ref => ref.kind === 'page-energy');
    if (skill.chakra || !icons.length) cost.append(skill.chakra || 'None listed');
    for (const ref of icons) {
      const icon = image(ref, 'energy', ref.alt || 'Chakra');
      if (icon) cost.append(icon);
    }
    heading.append(element('h3', skill.name), cost);
    const stats = element('div', '', 'scroll-skill-stats');
    // Worded as Settings > Terms says (../scripts/shinobi-terms.js); the engine still reads the text as written.
    const shown = globalThis.ShinobiTerms?.skill(skill, fighter) ?? skill;
    stats.append(element('p', `Classes: ${shown.classes || 'Unlisted'}`),
      element('p', `Cooldown: ${skill.cooldown || 'Unlisted'}`));
    details.replaceChildren(heading, element('p', shown.description, 'scroll-description'), stats);
  }
  portraitBox.onclick = selection ? showBio : null;
  iconsRow.replaceChildren(...activeSkills.map((skill, index) => {
    const button = element('button', '', 'scroll-skill-icon');
    button.type = 'button';
    button.title = skill.name;
    button.setAttribute('aria-label', skill.name);
    button.addEventListener('click', () => showSkill(index));
    const icon = image(skill.images.find(ref => ref.kind !== 'page-energy'), 'portrait');
    if (icon) button.append(icon);
    else button.textContent = skill.name;
    return button;
  }));
  iconsRow.scrollLeft = 0;
  // Like Comic and Pokémon Arena, the scroll opens on the character's story; a skill icon shows that skill.
  if (Number.isInteger(openOn) && activeSkills[openOn]) showSkill(openOn);
  else if (selection) showBio();
  else if (activeSkills.length) showSkill(0);
  else details.replaceChildren(element('p', 'No skills listed.'));
  scrollActions.hidden = !selection;
  if (selection) refreshScrollTeamAction();
  if (!scroll.open) {
    if (selection && !stageSelect) {
      const previouslyFocused = document.activeElement;
      const { scrollX, scrollY } = window;
      scroll.show();
      previouslyFocused?.focus({ preventScroll: true });
      window.scrollTo(scrollX, scrollY);
    } else scroll.showModal();
  }
}
document.querySelector('#skill-scroll').addEventListener('close', () => {
  focusedFighter = null;
  updateSelection();
  readyLine();
});

// The Missions and Store panels close on a clear tap or click anywhere outside them: the press and the
// release both land outside the panel, without dragging (so scrolling or pinching never closes them).
function closeOnOutsideTap(dialog) {
  let press = null;
  const outside = event => {
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  };
  dialog.addEventListener('pointerdown', event => {
    press = event.isPrimary && outside(event) ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
  });
  dialog.addEventListener('pointercancel', () => { press = null; });
  dialog.addEventListener('pointerup', event => {
    const start = press;
    press = null;
    if (!start || start.id !== event.pointerId || !outside(event)) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return;
    event.preventDefault();
    dialog.close();
  });
}
closeOnOutsideTap(missionDialog);
closeOnOutsideTap(shop);

missionSearch.addEventListener('input', renderMissions);
document.querySelector('#browse-missions').addEventListener('click', () => openMissions());
document.querySelector('#tray-missions').addEventListener('click', () => openMissions());
// STYLES: the avatar borders you can earn and equip.
document.querySelector('#tray-styles').addEventListener('click', () => {
  openMissions();
  const borders = document.querySelector('#border-missions');
  if (!borders.hidden) {
    borders.open = true;
    borders.scrollIntoView({ block: 'start' });
  }
});

// The menu (top left), as on Comic and Pokémon Arena.
const arenaMenu = document.querySelector('#arena-menu');
const arenaMenuButton = document.querySelector('#arena-menu-button');
function setArenaMenu(open) {
  arenaMenu.hidden = !open;
  arenaMenuButton.setAttribute('aria-expanded', String(open));
}
arenaMenuButton.addEventListener('click', () => {
  setArenaMenu(arenaMenu.hidden);
});
document.addEventListener('click', event => {
  if (arenaMenu.hidden || event.target.closest('#arena-menu, #arena-menu-button')) return;
  setArenaMenu(false);
});
arenaMenu.addEventListener('click', event => {
  if (event.target.closest('button:not(#reset-rank)')) setArenaMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !arenaMenu.hidden) {
    setArenaMenu(false);
    arenaMenuButton.focus();
  }
});
document.querySelector('#fullscreen-toggle').addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
  else void document.documentElement.requestFullscreen?.().catch(() => {});
});
async function logout() {
  try {
    await ShinobiProfile.flush().catch(() => {});
    await fetch('/api/logout', { method: 'POST', credentials: 'include' });
  } catch {
    // The login page clears the session either way.
  } finally {
    location.href = '/selection-login.html?arena=shinobi&view=play';
  }
}
document.querySelector('#logout-button').addEventListener('click', logout);
document.querySelector('#menu-logout').addEventListener('click', logout);

updateSelection();
renderRoster();
renderTeam();
const initialView = new URLSearchParams(location.search).get('view');
if (initialView === 'missions') openMissions();
if (initialView === 'characters') fighters.querySelector('button')?.focus({ preventScroll: true });
