'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const backgrounds = { castle: 'art/character-select-background.jpg', courtyard: 'art/battlefield.png' };
  const defaultAvatar = 'art/avatar-player.png';
  const keyPrefix = 'ff-arena-background-v1';
  const portrait = matchMedia('(max-aspect-ratio: 3/4)');
  const phoneLandscape = matchMedia('(pointer: coarse) and (orientation: landscape)');
  const screen = () => portrait.matches ? 'phone-portrait' : phoneLandscape.matches ? 'phone-landscape' : 'desktop';
  const storageKey = (layout, device) => `${keyPrefix}:${layout}:${device}`;
  const imageUrl = value => backgrounds[value] || (/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : '');
  const valueFrom = (layout, device) => {
    try { return localStorage.getItem(storageKey(layout, device)); }
    catch { return null; }
  };
  const selected = (layout, device) => valueFrom(layout, device) ?? valueFrom(layout, 'desktop') ?? 'default';
  const uploaded = (layout, device) => valueFrom(layout, `${device}:image`) ?? valueFrom(layout, 'desktop:image');
  const backgroundUrl = (layout, device) => {
    const choice = selected(layout, device);
    return imageUrl(choice === 'custom' ? uploaded(layout, device) : choice);
  };
  // A value is either a bundled path or JPEG bytes from the canvas. It cannot inject CSS.
  const paint = (element, url) => {
    if (url) element.style.setProperty('--ff-backdrop', `url("${url}")`);
    else element.style.removeProperty('--ff-backdrop');
    element.classList.toggle('ff-has-backdrop', Boolean(url));
  };
  let activeLayout = 'modern';
  let hideBattlefield = false;
  function apply() {
    const url = backgroundUrl(activeLayout, screen());
    paint($('battle'), hideBattlefield && url === backgrounds.courtyard ? '' : url);
  }
  function setLayout(layout, hidden = false) {
    activeLayout = layout;
    hideBattlefield = hidden;
    apply();
  }

  function wirePanelColor() {
    const key = 'ff-arena-panel-color-v1';
    const normal = '#1b2ab6';
    const valid = value => /^#[a-f0-9]{6}$/i.test(value || '');
    const dialog = $('panel-color-settings');
    const picker = $('panel-color-picker');
    const hex = $('panel-color-hex');
    const status = $('panel-color-status');
    let current = '';

    function paintColor(value) {
      current = valid(value) ? value.toLowerCase() : '';
      const root = document.documentElement;
      if (current) root.style.setProperty('--ff-panel-choice', current);
      else root.style.removeProperty('--ff-panel-choice');
      root.toggleAttribute('data-ff-panel-theme', Boolean(current));
      picker.value = hex.value = current || normal;
    }
    function saveColor() {
      try {
        if (current) localStorage.setItem(key, current);
        else localStorage.removeItem(key);
        status.textContent = '';
      } catch {
        status.textContent = 'The color applies now, but your browser could not save it.';
      }
    }
    try { paintColor(localStorage.getItem(key)); } catch { paintColor(''); }
    $('panel-color-open').addEventListener('click', () => dialog.showModal());
    picker.addEventListener('input', () => paintColor(picker.value));
    picker.addEventListener('change', saveColor);
    hex.addEventListener('change', () => {
      if (!valid(hex.value.trim())) {
        hex.value = current || normal;
        status.textContent = 'Enter a hex color such as #3a9072.';
        return;
      }
      paintColor(hex.value.trim());
      saveColor();
    });
    $('panel-color-reset').addEventListener('click', () => { paintColor(''); saveColor(); });
    dialog.addEventListener('close', saveColor);
  }

  async function resizeImage(file, avatar) {
    const commonType = /^image\/(jpeg|png|webp)$/i.test(file?.type || '');
    const avatarFile = avatar && (/^image\/(?:jpg|pjpeg|heic|heif)$/i.test(file?.type || '') ||
      /\.(?:jpe?g|png|webp|hei[cf])$/i.test(file?.name || ''));
    if (!file || (!commonType && !avatarFile) || file.size > 12 * 1024 * 1024) {
      throw new Error('Choose a JPG, PNG, or WebP image up to 12 MB.');
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        throw new Error('Your browser could not open this image. Try a JPG, PNG, or WebP copy.');
      }
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!width || !height) throw new Error('The image could not be read.');
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1440 / Math.max(width, height));
      canvas.width = avatar ? 128 : Math.max(1, Math.round(width * scale));
      canvas.height = avatar ? 128 : Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#03051e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (avatar) {
        const edge = Math.min(width, height);
        ctx.drawImage(image, (width - edge) / 2, (height - edge) / 2, edge, edge, 0, 0, 128, 128);
      } else {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      const limit = avatar ? 18_000 : 780_000;
      for (const quality of (avatar ? [.88, .74, .58, .42, .28] : [.88, .74, .58, .42])) {
        const jpeg = canvas.toDataURL('image/jpeg', quality);
        if (jpeg.length <= limit) return jpeg;
      }
      throw new Error('This image is too detailed to save. Try a smaller image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function wireBackground() {
    const dialog = $('background-settings');
    const layout = $('background-layout');
    const device = $('background-screen');
    const options = $('background-choice');
    const file = $('background-file');
    const status = $('background-status');
    const preview = $('background-preview');
    const outline = $('background-outline');
    const download = $('background-download');
    let revision = 0;
    function refresh() {
      const value = selected(layout.value, device.value);
      const url = backgroundUrl(layout.value, device.value);
      const storedImage = imageUrl(uploaded(layout.value, device.value));
      options.querySelector('[value=custom]').hidden = !storedImage;
      options.value = value === 'custom' && storedImage ? 'custom' : backgrounds[value] ? value : 'default';
      const template = `art/templates/${layout.value}-${device.value}.png?v=2`;
      const thumb = url || (layout.value === 'classic' ? backgrounds.castle : '');
      paint(preview, thumb);
      outline.src = template;
      download.href = template;
      download.download = `fantasy-arena-${layout.value}-${device.value}-open-field.png`;
      preview.dataset.screen = device.value;
      preview.dataset.layout = layout.value;
    }
    function save(value, image = null) {
      try {
        if (image) localStorage.setItem(storageKey(layout.value, `${device.value}:image`), image);
        localStorage.setItem(storageKey(layout.value, device.value), value);
        status.textContent = 'Background saved.';
      } catch {
        status.textContent = 'Your browser could not save this background. Free up space or try another image.';
      }
      refresh();
      apply();
    }
    function changed() {
      revision++;
      file.value = '';
      status.textContent = '';
      refresh();
    }
    for (const button of document.querySelectorAll('[data-open-background]')) {
      button.addEventListener('click', () => {
        if ($('pb-menu').open) $('pb-menu').close();
        layout.value = activeLayout;
        device.value = screen();
        changed();
        dialog.showModal();
      });
    }
    dialog.addEventListener('close', () => { revision++; });
    $('open-background-templates').addEventListener('click', () => $('background-templates').showModal());
    layout.addEventListener('change', changed);
    device.addEventListener('change', changed);
    options.addEventListener('change', () => {
      revision++;
      file.value = '';
      save(options.value);
    });
    file.addEventListener('change', async () => {
      const request = ++revision;
      const chosen = file.files[0];
      if (!chosen) return;
      status.textContent = 'Preparing background…';
      try {
        const image = await resizeImage(chosen, false);
        if (request === revision) save('custom', image);
      } catch (error) {
        if (request === revision) status.textContent = error.message || 'The image could not be read.';
      } finally {
        if (request === revision) file.value = '';
      }
    });
    portrait.addEventListener('change', apply);
    phoneLandscape.addEventListener('change', apply);
    window.addEventListener('storage', event => {
      if (!event.key || event.key.startsWith(keyPrefix)) {
        apply();
        if (dialog.open) refresh();
      }
    });
  }

  async function saveAvatarImage(image) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch('/fantasy-arena/api/avatar', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !Object.hasOwn(result, 'avatarUrl')) {
        throw new Error(result.error || 'Your avatar could not be saved. Try again.');
      }
      if (image) {
        if (!result.avatarUrl) throw new Error('The server did not return your new avatar. Try again.');
        const saved = await fetch(result.avatarUrl, { credentials: 'same-origin', signal: controller.signal });
        if (!saved.ok || !saved.headers.get('Content-Type')?.startsWith('image/jpeg') || !(await saved.blob()).size) {
          throw new Error('Your avatar was saved, but the picture could not be loaded. Try again.');
        }
      }
      return result.avatarUrl;
    } catch (error) {
      if (controller.signal.aborted) throw new Error('The avatar request timed out. Try again.');
      if (error instanceof TypeError) throw new Error('Could not reach the avatar server. Try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  function wireAvatar(currentAvatar, saveAvatar) {
    const dialog = $('avatar-settings');
    const preview = $('avatar-preview');
    const status = $('avatar-status');
    const file = $('avatar-file');
    const save = $('save-avatar');
    const reset = $('reset-avatar');
    let pending = null;
    let revision = 0;
    let saving = false;
    $('open-avatar').addEventListener('click', () => {
      revision++;
      pending = null;
      file.value = '';
      preview.src = currentAvatar() || defaultAvatar;
      status.textContent = '';
      save.disabled = true;
      dialog.showModal();
    });
    dialog.addEventListener('close', () => { revision++; });
    file.addEventListener('change', async () => {
      const request = ++revision;
      const chosen = file.files[0];
      if (!chosen) return;
      pending = null;
      save.disabled = true;
      status.textContent = 'Preparing avatar…';
      try {
        const image = await resizeImage(chosen, true);
        if (request !== revision) return;
        pending = image;
        preview.src = image;
        save.disabled = false;
        status.textContent = 'Preview ready. Press Save avatar to apply it.';
      } catch (error) {
        if (request !== revision) return;
        preview.src = currentAvatar() || defaultAvatar;
        status.textContent = error.message || 'This image could not be prepared.';
      } finally {
        if (request === revision) file.value = '';
      }
    });
    async function submit(image) {
      if (saving) return;
      revision++;
      saving = true;
      save.disabled = reset.disabled = file.disabled = true;
      status.textContent = 'Saving avatar…';
      try {
        const url = await saveAvatar(image);
        pending = null;
        preview.src = url || defaultAvatar;
        status.textContent = image ? 'Avatar saved.' : 'Account avatar restored.';
      } catch (error) {
        status.textContent = error.message || 'The avatar could not be saved.';
      } finally {
        saving = false;
        save.disabled = !pending;
        reset.disabled = file.disabled = false;
      }
    }
    save.addEventListener('click', () => { if (pending) submit(pending); });
    reset.addEventListener('click', () => submit(null));
  }

  window.FFAppearance = { setLayout, wireAvatar, saveAvatarImage, init(currentAvatar, saveAvatar) {
    wirePanelColor();
    wireBackground();
    wireAvatar(currentAvatar, saveAvatar);
  } };
})();
