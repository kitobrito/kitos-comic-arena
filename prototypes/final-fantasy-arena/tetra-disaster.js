'use strict';

(() => {
  const E = window.FFArenaEngine;
  const casting = new Image();
  const videos = new Map();
  const cave = new Image();
  const cover = new Image();
  const fighterSheets = new Map();
  const celWidth = 188, celHeight = 165;
  let active = null;

  function preload(name = 'tetra-disaster') {
    if (videos.has(name)) return videos.get(name);
    if (!casting.hasAttribute('src')) casting.src = 'art/sprites/barrett-wallace-summon.png?v=1';
    const fat = name === 'fat-chocobo';
    const media = document.createElement(fat ? 'audio' : 'video');
    media.playsInline = true;
    media.preload = 'auto';
    media.className = 'ff-tetra-movie';
    media.setAttribute('aria-hidden', 'true');
    media.src = `art/sprites/barrett-wallace-${name}.${fat ? 'mp3' : 'mp4'}?v=1`;
    videos.set(name, media);
    if (fat) {
      cave.src = 'art/sprites/barrett-wallace-fat-chocobo.webp?v=2';
      cover.src = 'art/sprites/barrett-wallace-fat-chocobo-cover.png?v=2';
    }
    return media;
  }

  function opponentSheet(opponent) {
    const path = opponent.src || opponent.portrait;
    if (!fighterSheets.has(path)) {
      const image = new Image();
      image.src = path;
      fighterSheets.set(path, image);
    }
    return fighterSheets.get(path);
  }

  function chocoboCel(elapsed) {
    // The recording's landing cue is about 6.7 seconds after casting begins.
    const phases = [[3000, 5410, 1, 12], [5410, 6360, 13, 24], [6360, 6710, 25, 28],
      [6710, 7900, 29, 40], [7900, 9450, 41, 48]];
    const [from, to, first, last] = phases.find(phase => elapsed < phase[1]) || phases.at(-1);
    return Math.min(last, first + Math.floor((elapsed - from) / (to - from) * (last - first + 1)));
  }

  function drawChocobo(canvas, elapsed, opponents) {
    if (!cave.naturalWidth) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = false;
    const cel = chocoboCel(elapsed);
    canvas.dataset.cel = cel;
    const i = cel - 1;
    context.drawImage(cave, (i % 8) * celWidth, Math.floor(i / 8) * celHeight, celWidth, celHeight,
      0, 0, canvas.width, canvas.height);
    if (!((cel >= 25 && cel <= 30) || cel >= 41)) return;
    context.save();
    context.scale(2, 2);
    const results = cel >= 41;
    opponents.forEach((opponent, slot) => {
      const x = celWidth / 2 + (slot - (opponents.length - 1) / 2) * 52;
      const image = opponentSheet(opponent);
      const spec = opponent.spec;
      if (image.naturalWidth) {
        context.save();
        context.translate(x, 147);
        if (spec && opponent.facesRight) context.scale(-1, 1);
        const scale = spec ? Math.min(46 / spec.w, 47 / spec.h) : 36 / image.naturalHeight;
        if (spec) context.drawImage(image, 0, 0, spec.w, spec.h, -(spec.ax ?? spec.w / 2) * scale,
          -(spec.feet ?? spec.h) * scale, spec.w * scale, spec.h * scale);
        else context.drawImage(image, -18, -36, 36, 36);
        context.restore();
      }
      if (!results) return;
      context.textAlign = 'center';
      context.lineWidth = 2.8;
      context.strokeStyle = '#190f18';
      const lines = [opponent.damage > 0 && [`-${opponent.damage} HP`, '#ff7377'],
        opponent.stunned && ['STUNNED', '#ffe289']].filter(Boolean);
      lines.forEach(([text, color], line) => {
        const y = 80 + line * 13 - Math.min(8, (elapsed - 7900) / 120);
        context.font = 'bold 10px monospace';
        context.fillStyle = color;
        context.strokeText(text, x, y);
        context.fillText(text, x, y);
      });
    });
    if (cel >= 27 && cel <= 30 && cover.naturalWidth) {
      context.drawImage(cover, (cel - 27) * celWidth, 0, celWidth, celHeight, 0, 0, celWidth, celHeight);
    }
    context.restore();
  }

  function stop() { active?.(); }

  function play({ actor, field, start, title, name = 'tetra-disaster', opponents = [] }) {
    stop();
    const video = preload(name);
    const { duration, impact, portal } = E.summonPresentation(name);
    const fat = name === 'fat-chocobo';
    const movie = fat ? document.createElement('canvas') : video;
    if (fat) {
      movie.width = 2 * celWidth;
      movie.height = 2 * celHeight;
      movie.className = 'ff-tetra-movie';
      movie.setAttribute('aria-hidden', 'true');
      opponents.forEach(opponentSheet);
    }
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
    root.append(movie);
    if (fat) {
      video.hidden = true;
      root.append(video);
    }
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
        if (!fat || elapsed < video.duration) video.currentTime = elapsed;
        if (!fat || elapsed < video.duration) video.play().catch(() => {
          if (active !== finish) return;
          video.muted = true;
          return video.play().catch(() => {});
        }).then(() => { readyToPlay = !video.paused; });
      }
      if (elapsed >= 0) {
        if (readyToPlay && (!fat || elapsed < video.duration) && video.readyState >= 2 && Math.abs(video.currentTime - elapsed) > .5 && !video.seeking) video.currentTime = elapsed;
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
          if (fat) drawChocobo(movie, elapsed * 1000, opponents);
        }
      }
      const mediaTime = readyToPlay && !fat ? video.currentTime : elapsed;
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
