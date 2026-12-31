'use strict';

(() => {
  const { duration, impact, portal } = window.FFArenaEngine.TETRA_PRESENTATION;
  const casting = new Image();
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'none';
  video.className = 'ff-tetra-movie';
  video.setAttribute('aria-hidden', 'true');
  let active = null;

  function preload() {
    if (video.hasAttribute('src')) return;
    casting.src = 'art/sprites/barrett-wallace-summon.png?v=1';
    video.preload = 'auto';
    video.src = 'art/sprites/barrett-wallace-tetra-disaster.mp4?v=1';
  }

  function stop() { active?.(); }

  function play({ actor, field, start, title }) {
    stop();
    preload();
    const mask = document.createElement('div');
    mask.className = 'ff-tetra-shade';
    const canvas = document.createElement('canvas');
    canvas.className = 'ff-tetra-cast';
    canvas.width = 160;
    canvas.height = 133;
    const context = canvas.getContext('2d');
    const sprite = actor?.querySelector('.pb-sheet');
    const visible = actor && field?.getClientRects().length && getComputedStyle(field).visibility !== 'hidden';
    const host = visible ? field : document.body;
    const root = document.createElement('div');
    root.className = `ff-tetra ${visible ? '' : 'ff-tetra-full'}`;
    root.setAttribute('aria-label', title);
    root.append(video);
    mask.hidden = true;
    root.classList.add('ff-tetra-wait');
    host.append(mask, root);
    if (visible) {
      actor.append(canvas);
      canvas.hidden = true;
    } else root.append(canvas);
    let resumeMusic;
    let started = false;
    let frame = 0;
    let first = true;
    let struck = false;
    let readyToPlay = false;
    let previous = -1;
    let resolveImpact;
    const finishedImpact = new Promise(resolve => { resolveImpact = resolve; });
    function finish() {
      cancelAnimationFrame(frame);
      video.pause();
      video.remove();
      root.remove();
      mask.remove();
      canvas.remove();
      actor?.classList.remove('ff-tetra-caster');
      if (sprite) sprite.style.visibility = '';
      resumeMusic?.();
      active = null;
      resolveImpact();
    }
    active = finish;
    function tick(now) {
      const elapsed = (now - start) / 1000;
      if (elapsed >= duration / 1000) { finish(); return; }
      if (elapsed >= 0 && !started) {
        started = true;
        mask.hidden = false;
        if (visible) {
          actor.classList.add('ff-tetra-caster');
          if (sprite) sprite.style.visibility = 'hidden';
          canvas.hidden = false;
        } else {
          root.classList.remove('ff-tetra-wait');
        }
        resumeMusic = window.FFArenaMusic?.cinematic(video);
      }
      if (elapsed >= 0 && first && video.readyState >= 2) {
        first = false;
        video.currentTime = elapsed;
        video.play().catch(() => {
          if (active !== finish) return;
          video.muted = true;
          return video.play().catch(() => {});
        }).then(() => { readyToPlay = !video.paused; });
      }
      if (elapsed >= 0) {
        if (readyToPlay && video.readyState >= 2 && Math.abs(video.currentTime - elapsed) > .5 && !video.seeking) video.currentTime = elapsed;
        // The encoded portal and beast share one track with the provided audio. Casting cels use that same cue clock.
        if (elapsed < portal / 1000) {
          const i = Math.min(19, Math.max(0, Math.floor(elapsed / (portal / 1000) * 20)));
          if (i !== previous && casting.complete && casting.naturalWidth && context) {
            context.clearRect(0, 0, 160, 133);
            context.drawImage(casting, i * 160, 0, 160, 133, 0, 0, 160, 133);
            previous = i;
          }
        } else if (!struck) {
          canvas.hidden = true;
          root.classList.remove('ff-tetra-wait');
        }
      }
      const mediaTime = readyToPlay ? video.currentTime : elapsed;
      if (!struck && (mediaTime >= impact / 1000 || elapsed >= impact / 1000 + .4)) {
        struck = true;
        root.classList.add('ff-tetra-wait');
        mask.classList.add('ff-tetra-impact');
        if (sprite) sprite.style.visibility = '';
        actor?.classList.remove('ff-tetra-caster');
        resolveImpact();
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return finishedImpact;
  }

  window.FFArenaTetra = { preload, play, stop };
})();
