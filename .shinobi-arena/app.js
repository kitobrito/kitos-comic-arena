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
let showSkills = false;
let matching = [];
let rosterPage = 0;
const rosterPageSize = 21;
const previousRosterPage = document.querySelector('#previous-roster-page');
const nextRosterPage = document.querySelector('#next-roster-page');
const skillToggle = document.querySelector('#browse-skills');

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
      ? [...new Set(saved.filter(id => byId.has(id) && ShinobiMissions.unlocked(id)))].slice(0, teamLimit)
      : [];
  } catch {
    return [];
  }
}

function image(ref, className, alt = '') {
  if (!art[ref?.asset]) return null;
  const node = element('img', '', className);
  node.alt = alt;
  node.loading = 'lazy';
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
const rankHats = new Map([
  'Academy Student', 'Genin', 'Chuunin', 'Missing-Nin', 'ANBU', 'Jounin',
  'Jinchuuriki', 'Akatsuki', 'Kage', 'Hokage',
].map(rank => [rank, 'art/rank-hats/' + rank.toLowerCase().replaceAll(' ', '-') + '-v2.png']));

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

function canDragToTeam(fighter) {
  return ShinobiMissions.unlocked(fighter.id) && !team.includes(fighter.id);
}

function canAddToTeam(fighter) {
  return canDragToTeam(fighter) && team.length < teamLimit;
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
    const next = [...team];
    next[index] = draggedFighter.id;
    updateTeam(next);
  }
}

const cards = roster.map(fighter => {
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
  function showFighterSkills() {
    selected = fighter;
    skillIndex = 0;
    updateSelection();
    renderProfile();
    openSkillScroll(fighter, { selection: true });
  }
  card.addEventListener('click', event => {
    if (suppressRosterClick === card && event.detail) {
      suppressRosterClick = null;
      return;
    }
    const previous = pendingRosterClick;
    clearTimeout(previous?.timer);
    pendingRosterClick = null;
    if (event.detail && previous?.card === card && addToTeam(fighter)) return;
    if (!event.detail || !canAddToTeam(fighter)) {
      showFighterSkills();
      return;
    }
    pendingRosterClick = { card, timer: setTimeout(() => {
      pendingRosterClick = null;
      showFighterSkills();
    }, 350) };
  });
  card.addEventListener('dblclick', () => {
    if (addToTeam(fighter)) document.querySelector('#skill-scroll.selection-skill-scroll[open]')?.close();
  });
  const terms = [fighter.name, ...fighter.skills.flatMap(skill => [skill.name, skill.classes])]
    .join(' ').toLowerCase();
  return { card, fighter, terms };
});

function updateSelection() {
  for (const { fighter, card } of cards) {
    const draggable = canDragToTeam(fighter);
    card.toggleAttribute('data-roster-draggable', draggable);
    card.setAttribute('aria-pressed', String(fighter === selected));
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
  updateTeam([...team, fighter.id]);
  return true;
}

function updateTeam(next) {
  team = next;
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

function renderTeam() {
  document.querySelector('#team-count').textContent = `${team.length} of ${teamLimit} slots filled`;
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
      updateTeam(team.filter(member => member !== id));
      document.querySelector('#add-fighter').focus();
    };
    remove.addEventListener('dblclick', removeFighter);
    remove.addEventListener('click', event => {
      if (event.detail === 0) removeFighter();
    });
    row.append(remove);
    return row;
  }));
  document.querySelector('#start-match').disabled =
    team.length !== teamLimit || !team.every(id => ShinobiCombat.ready.has(id));
  for (const button of document.querySelectorAll('[data-match-mode]')) {
    button.disabled = document.querySelector('#start-match').disabled;
  }
  const tracked = ShinobiMissions.trackedMissions();
  const single = tracked.length === 1 && ShinobiMissions.missions.find(mission => mission.id === tracked[0]);
  document.querySelector('#match-status').textContent = single ? single.displayObjectives[0]
    : tracked.length ? `${tracked.length} tracked missions` : 'Two players · Same screen';
}

function previewArrow(direction) {
  const arrow = element('button', direction < 0 ? '‹' : '›', 'preview-arrow');
  arrow.type = 'button';
  arrow.setAttribute('aria-label', direction < 0 ? 'Previous fighter' : 'Next fighter');
  arrow.disabled = matching.length === 0 || (matching.length === 1 && matching[0].fighter === selected);
  arrow.addEventListener('click', () => {
    const position = matching.findIndex(entry => entry.fighter === selected);
    const next = position < 0 ? (direction < 0 ? matching.length - 1 : 0)
      : (position + direction + matching.length) % matching.length;
    selected = matching[next].fighter;
    skillIndex = 0;
    updateSelection();
    rosterPage = Math.floor(next / rosterPageSize);
    renderRoster();
    profile.querySelector(direction < 0 ? '.preview-arrow:first-child' : '.preview-arrow:last-child').focus();
  });
  return arrow;
}

function toggleSkills() {
  showSkills = !showSkills;
  skillToggle.setAttribute('aria-pressed', String(showSkills));
  document.querySelector('#tray-skills').setAttribute('aria-pressed', String(showSkills));
  renderProfile();
}

const resetRank = document.querySelector('#reset-rank');
if (ShinobiProfile.account?.ranked) {
  resetRank.hidden = false;
  resetRank.addEventListener('click', async () => {
    if (!window.confirm('Reset your Shinobi rank to Academy Student and your ranked record to 0–0? You will keep your points and unlocked characters.')) return;
    resetRank.disabled = true;
    renderProfile();
    const status = document.querySelector('#profile-save-status');
    try {
      const response = await fetch('api/rank/reset', { method: 'POST' });
      if (!response.ok) throw new Error('Rank reset failed. Please try again.');
      Object.assign(ShinobiProfile.account, await response.json());
      status.textContent = 'Rank reset to Academy Student. Ranked record: 0–0.';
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

function purchaseButton(fighter, action = 'Buy') {
  const account = ShinobiProfile.account;
  const offer = account.offers[fighter.id];
  const buy = element('button', `${action} for ${account.characterCost} points`);
  buy.type = 'button';
  buy.setAttribute('aria-label', `${action} ${fighter.name} for ${account.characterCost} points`);
  buy.disabled = purchasePending || account.points < account.characterCost || account.ranked.wins < offer.wins;
  buy.addEventListener('click', () => purchaseCharacter(fighter));
  return buy;
}

function renderCharacterShop() {
  const account = ShinobiProfile.account;
  const query = shopSearch.value.trim().toLowerCase();
  document.querySelector('#shop-points').textContent = `${account.points.toLocaleString()} points · ${account.rank}`;
  const entries = roster.filter(fighter => account.offers[fighter.id] &&
    !ShinobiMissions.unlocked(fighter.id) && fighter.name.toLowerCase().includes(query));
  entries.sort((a, b) => account.offers[a.id].wins - account.offers[b.id].wins || a.name.localeCompare(b.name));
  document.querySelector('#shop-list').replaceChildren(...(entries.length ? entries.map(fighter => {
    const offer = account.offers[fighter.id];
    const item = element('li');
    const face = portrait(fighter);
    if (face) item.append(face);
    const info = element('div');
    info.append(element('strong', fighter.name), element('p', `Required rank: ${offer.rank}`));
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
    status.textContent = `${fighter.name} unlocked.`;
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

function renderProfile() {
  const fighter = selected;
  const locked = !ShinobiMissions.unlocked(fighter.id);
  const account = ShinobiProfile.account;
  const offer = account?.offers?.[fighter.id];
  const points = document.querySelector('#character-points');
  if (account?.points !== undefined) {
    points.hidden = false;
    points.textContent = `${account.points.toLocaleString()} points · ${account.rank} · ${account.ranked.wins} W / ${account.ranked.losses} L`;
  }
  const purchase = [];
  if (locked && offer) {
    const buy = element('button', `Buy for ${account.characterCost} points`);
    buy.type = 'button';
    buy.id = 'buy-fighter';
    const eligible = account.ranked.wins >= offer.wins;
    buy.disabled = resetRank.disabled || !eligible || account.points < account.characterCost;
    buy.addEventListener('click', () => purchaseCharacter(fighter));
    purchase.push(element('p', `Required rank: ${offer.rank}${eligible ? '' : ` (${offer.wins} ranked wins)`}`, 'metadata'), buy);
  }
  const alreadyAdded = team.includes(fighter.id);
  const feature = element('div', '', 'profile-feature');
  const heading = element('div', '', 'profile-heading');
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
  heading.append(element('h2', fighter.name));
  const add = element('button', locked ? 'View unlock mission' : alreadyAdded ? 'In your squad' : 'Add to squad');
  add.id = 'add-fighter';
  add.type = 'button';
  add.disabled = !locked && (alreadyAdded || team.length === teamLimit);
  add.addEventListener('click', () => {
    if (locked) {
      openMissions(ShinobiMissions.required(fighter.id)[0].name);
      return;
    }
    if (addToTeam(fighter)) teamList.children[team.length - 1].querySelector('button').focus();
  });
  const list = element('div', '', 'skills');
  const skillButtons = element('div', '', 'profile-skill-buttons');
  fighter.skills.forEach((skill, index) => {
    const inspect = element('button');
    inspect.type = 'button';
    inspect.title = skill.name;
    inspect.setAttribute('aria-label', skill.name);
    inspect.setAttribute('aria-pressed', String(index === skillIndex));
    const skillArt = image(skill.images.find(ref => ref.kind !== 'page-energy'), 'portrait skill-art');
    if (skillArt) inspect.append(skillArt);
    else inspect.textContent = skill.name;
    inspect.addEventListener('click', () => {
      skillIndex = index;
      renderProfile();
      profile.querySelectorAll('.profile-skill-buttons button')[index].focus();
    });
    skillButtons.append(inspect);
  });
  const skill = fighter.skills[skillIndex];
  if (skill) {
    const item = element('div', '', 'skill-description');
    item.append(element('h3', skill.name), element('p', skill.description));
    item.append(element('p', `Cooldown: ${skill.cooldown || 'Unlisted'} · Classes: ${skill.classes || 'Unlisted'}`, 'metadata'));
    const icons = skill.images.filter(ref => ref.kind === 'page-energy');
    const cost = element('p', `Chakra required: ${skill.chakra || (icons.length ? '' : 'Unlisted')}`, 'metadata');
    for (const icon of icons) {
      const node = image(icon, 'energy', icon.title || icon.alt || 'Chakra cost icon');
      if (node) cost.append(node);
    }
    item.append(cost);
    list.append(item);
  }
  const status = locked ? 'Mission locked' : ShinobiCombat.ready.has(fighter.id) ? 'Battle-ready' : 'Profile only';
  const summary = element('div', '', 'fighter-summary');
  const info = element('button', 'i', 'preview-info');
  info.type = 'button';
  info.setAttribute('aria-label', showSkills ? 'Show fighter overview' : 'Show fighter skills');
  info.addEventListener('click', () => {
    toggleSkills();
    profile.querySelector('.preview-info').focus();
  });
  const arrows = element('div', '', 'preview-navigation');
  arrows.append(previewArrow(-1), previewArrow(1));
  if (showSkills) {
    const skillView = element('div', '', 'preview-skills');
    skillView.append(heading, skillButtons, list, add, ...purchase);
    profile.replaceChildren(info, skillView, arrows);
  } else {
    summary.append(heading, element('p', ShinobiProfile.account?.username ?? 'Local player', 'metadata'),
      element('p', account?.rank ?? defaultRank, 'metadata rank-label'), element('p', status, 'metadata'),
      element('p', fighter.bio, 'fighter-bio'),
      element('p', `Unlock: ${fighter.unlock || 'Unlisted'}`, 'metadata'), add, ...purchase);
    const ranked = ShinobiProfile.account?.ranked;
    if (ranked) summary.insertBefore(element('p', `Ranked: ${ranked.wins} W · ${ranked.losses} L`, 'metadata'), add);
    feature.append(avatarFrame, summary);
    profile.replaceChildren(info, feature, arrows);
  }
  refreshScrollTeamAction();
}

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
trayFilter.addEventListener('click', () => showFilters(trayFilter.getAttribute('aria-expanded') !== 'true'));
document.querySelector('#tray-skills').addEventListener('click', toggleSkills);
const missionDialog = document.querySelector('#mission-dialog');
const missionSearch = document.querySelector('#mission-search');
const missionPurchaseStatus = document.querySelector('#mission-purchase-status');

function renderMissions() {
  const account = ShinobiProfile.account;
  const balance = document.querySelector('#mission-points');
  balance.hidden = account?.points === undefined;
  if (!balance.hidden) balance.textContent = `${account.points.toLocaleString()} points available`;
  const expanded = new Set([...missionDialog.querySelectorAll('details[open][data-mission-id]')]
    .map(entry => entry.dataset.missionId));
  const query = missionSearch.value.trim().toLowerCase();
  const visibleMissions = ShinobiMissions.missions.filter(mission =>
    mission.borderReward || mission.unlocks.some(id => byId.has(id)));
  const matches = visibleMissions.filter(mission =>
    [mission.name, mission.category, ...mission.unlocks.map(id => byId.get(id)?.name), ...mission.objectives]
      .join(' ').toLowerCase().includes(query));
  document.querySelector('#mission-count').textContent = `${matches.length} of ${visibleMissions.length} missions`;
  function missionEntry(mission) {
    const entry = element('details');
    entry.dataset.missionId = mission.id;
    entry.open = expanded.has(mission.id);
    const rewards = mission.unlocks.map(id => byId.get(id)).filter(Boolean);
    const offers = rewards.filter(fighter => account?.offers?.[fighter.id]);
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
    if (offers.length) title.append(element('span', `${account.characterCost} points${offers.length > 1 ? ' each' : ''}`, 'mission-price'));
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
      purchase.append(element('span', fighter.name));
      entry.append(purchase);
      if (ShinobiMissions.owned(fighter.id)) {
        purchase.append(element('small', 'Already unlocked'));
        continue;
      }
      purchase.append(purchaseButton(fighter, 'Unlock'));
      const offer = account.offers[fighter.id];
      if (account.ranked.wins < offer.wins) purchase.append(element('small', `Reach ${offer.rank} to buy`));
      else if (account.points < account.characterCost) purchase.append(element('small', 'Insufficient points'));
    }
    if (mission.available) {
      const complete = ShinobiMissions.complete(mission);
      const tracked = ShinobiMissions.trackedMissions().includes(mission.id);
      const equipped = mission.borderReward && ShinobiMissions.equippedBorder()?.id === mission.id;
      const status = complete ? 'Completed' : tracked ? 'Tracked' : mission.borderReward ? 'Locked' : 'Available in local matches';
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
  if (query && borders.length) borderSection.open = true;
  document.querySelector('#border-mission-list').replaceChildren(...borders.map(missionEntry));
}

function openMissions(query = '') {
  if (!missionDialog.open) missionPurchaseStatus.textContent = '';
  missionSearch.value = query;
  renderMissions();
  if (!missionDialog.open) missionDialog.showModal();
  if (query) document.querySelector('#mission-list details, #border-mission-list details')?.setAttribute('open', '');
  missionSearch.focus();
}

function refreshScrollTeamAction() {
  const scroll = document.querySelector('#skill-scroll');
  const action = scroll.querySelector('#scroll-actions button');
  if (!action || !scroll.classList.contains('selection-skill-scroll')) return;
  const source = profile.querySelector('#add-fighter');
  action.textContent = source.textContent;
  action.disabled = source.disabled;
  const buy = scroll.querySelector('#scroll-buy-fighter');
  const purchase = profile.querySelector('#buy-fighter');
  buy.hidden = !purchase;
  buy.disabled = !purchase || purchase.disabled;
  buy.textContent = purchase?.textContent ?? '';
}

function openSkillScroll(fighter, { selection = false, activeSkills = fighter.skills, portraitKind } = {}) {
  const scroll = document.querySelector('#skill-scroll');
  if (scroll.open && scroll.classList.contains('selection-skill-scroll') !== selection) scroll.close();
  const parent = selection ? document.querySelector('#selection') : document.body;
  if (scroll.parentElement !== parent) parent.append(scroll);
  scroll.classList.toggle('selection-skill-scroll', selection);
  document.querySelector('#skill-scroll-title').textContent = fighter.name;
  const face = portrait(fighter, portraitKind);
  document.querySelector('#scroll-portrait').replaceChildren(...(face ? [face] : []));
  const iconsRow = document.querySelector('#scroll-skills');
  const details = document.querySelector('#scroll-skill-details');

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
    stats.append(element('p', `Classes: ${skill.classes || 'Unlisted'}`),
      element('p', `Cooldown: ${skill.cooldown || 'Unlisted'}`));
    details.replaceChildren(heading, element('p', skill.description, 'scroll-description'), stats);
  }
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
  if (activeSkills.length) showSkill(0);
  else details.replaceChildren(element('p', 'No skills listed.'));
  const actions = document.querySelector('#scroll-actions');
  actions.replaceChildren();
  if (selection) {
    const action = element('button');
    action.type = 'button';
    action.addEventListener('click', () => {
      scroll.close();
      profile.querySelector('#add-fighter').click();
    });
    const buy = element('button');
    buy.type = 'button';
    buy.id = 'scroll-buy-fighter';
    buy.addEventListener('click', () => profile.querySelector('#buy-fighter')?.click());
    actions.append(action, buy);
    refreshScrollTeamAction();
  }
  if (!scroll.open) {
    if (selection) {
      const previouslyFocused = document.activeElement;
      const { scrollX, scrollY } = window;
      scroll.show();
      previouslyFocused?.focus({ preventScroll: true });
      window.scrollTo(scrollX, scrollY);
    } else scroll.showModal();
  }
}

missionSearch.addEventListener('input', renderMissions);
document.querySelector('#browse-missions').addEventListener('click', () => openMissions());
document.querySelector('#tray-missions').addEventListener('click', () => openMissions());
skillToggle.addEventListener('click', toggleSkills);
document.querySelector('#browse-matches').addEventListener('click', () => {
  const start = document.querySelector('#start-match');
  (start.disabled ? fighters.querySelector('button') : document.querySelector('[data-match-mode="quick"]'))?.focus();
});
updateSelection();
renderRoster();
renderTeam();
const initialView = new URLSearchParams(location.search).get('view');
if (initialView === 'missions') openMissions();
if (initialView === 'characters') fighters.querySelector('button')?.focus({ preventScroll: true });
