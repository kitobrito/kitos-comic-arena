'use strict';

(() => {
  const E = window.FFArenaEngine;
  const casting = new Image();
  const videos = new Map();
  const cave = new Image();
  const cover = new Image();
  const titan = new Image();
  const fighterSheets = new Map();
  const celWidth = 188, celHeight = 165;
  const titanCel = { width: 186, height: 168, headroom: 34 };
  let active = null;

  function preload(name = 'tetra-disaster') {
    if (videos.has(name)) return videos.get(name);
    if (!casting.hasAttribute('src')) casting.src = 'art/sprites/barrett-wallace-summon.png?v=1';
    const fat = name === 'fat-chocobo';
    const isTitan = name === 'anger-of-the-land';
    const media = document.createElement(fat || isTitan ? 'audio' : 'video');
    media.playsInline = true;
    media.preload = 'auto';
    media.className = 'ff-tetra-movie';
    media.setAttribute('aria-hidden', 'true');
    media.src = `art/sprites/barrett-wallace-${name}.${fat || isTitan ? 'mp3' : 'mp4'}?v=1`;
    videos.set(name, media);
    if (fat) {
      cave.src = 'art/sprites/barrett-wallace-fat-chocobo.webp?v=2';
      cover.src = 'art/sprites/barrett-wallace-fat-chocobo-cover.png?v=2';
    }
    if (isTitan) titan.src = 'art/sprites/barrett-wallace-anger-of-the-land.webp?v=3';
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
    const fit = fitIllustration(canvas, celWidth, celHeight);
    if (!fit) return;
    const cel = chocoboCel(elapsed);
    canvas.dataset.cel = cel;
    const i = cel - 1;
    const sky = cel >= 13 && cel <= 24;
    const paddingColumn = sky ? 4 * celWidth : 0;
    const paddingRow = sky ? celHeight : 0;
    fit.drawPadding(cave, paddingColumn, paddingRow, 24);
    fit.draw(cave, (i % 8) * celWidth, Math.floor(i / 8) * celHeight);
    if (!((cel >= 25 && cel <= 30) || cel >= 41)) return;

    drawOpponents(fit.context, opponents, slot => ({
      x: fit.x(celWidth / 2 + (slot - (opponents.length - 1) / 2) * 52),
      y: fit.y(147), size: 47 * fit.scale,
    }), cel >= 41 ? Math.min(8, (elapsed - 7900) / 120) : null, fit.scale);
    if (cel >= 27 && cel <= 30 && cover.naturalWidth) fit.draw(cover, (cel - 27) * celWidth, 0);
  }

  function drawOpponents(context, opponents, position, rise, scale = 1) {
    opponents.forEach((opponent, slot) => {
      const { x, y, size } = position(slot);
      const image = opponentSheet(opponent);
      const spec = opponent.spec;
      if (image.naturalWidth) {
        context.save();
        context.translate(x, y);
        if (spec && opponent.facesRight) context.scale(-1, 1);
        const scale = spec ? Math.min(size / spec.w, size / spec.h) : size / image.naturalHeight;
        if (spec) context.drawImage(image, 0, 0, spec.w, spec.h, -(spec.ax ?? spec.w / 2) * scale,
          -(spec.feet ?? spec.h) * scale, spec.w * scale, spec.h * scale);
        else context.drawImage(image, -size / 2, -size, size, size);
        context.restore();
      }
      if (rise === null) return;
      context.textAlign = 'center';
      context.lineWidth = 2.8 * scale;
      context.strokeStyle = '#190f18';
      const lines = [opponent.damage > 0 && [`-${opponent.damage} HP`, '#ff7377'],
        opponent.stunned && ['STUNNED', '#ffe289']].filter(Boolean);
      lines.forEach(([text, color], line) => {
        const textY = y - size + (-20 + line * 13 - rise) * scale;
        context.font = `bold ${10 * scale}px monospace`;
        context.fillStyle = color;
        context.strokeText(text, x, textY);
        context.fillText(text, x, textY);
      });
    });
  }

  // Each entry follows a point on the visible top face, with space for up to three opposing fighters.
  const slab = [
    [95,116,54,3], [93,107,58,4], [93,95,65,5], [93,81,69,7], [92,69,70,9], [91,42,69,12],
    [90,40,67,11], [90,42,67,11], [90,45,66,12], [92,46,65,12], [94,44,64,13],
    [95,34,63,13], [97,24,61,13], [99,16,58,13], [102,16,55,13], [104,14,54,13],
  ];

  function fitIllustration(canvas, width, height) {
    const panelWidth = canvas.clientWidth;
    const panelHeight = canvas.clientHeight;
    if (!panelWidth || !panelHeight) return null;
    const viewWidth = Math.max(1, Math.round(panelWidth / panelHeight * height));
    if (canvas.width !== viewWidth * 2) canvas.width = viewWidth * 2;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.imageSmoothingEnabled = false;

    // Keep the center proportional and ease extra width into the scenery at the edges.
    // In narrow panels scale both axes, then extend the sky and ground.
    const halfWidth = width / 2;
    const center = viewWidth / 2;
    const scale = Math.min(1, viewWidth / width);
    const extra = center - halfWidth * scale;
    const sceneHeight = height * scale;
    const top = (height - sceneHeight) / 2;
    function screenX(x) {
      const offset = x - halfWidth;
      const edge = Math.max(0, Math.abs(offset) - 45) / (halfWidth - 45);
      return center + offset * scale + Math.sign(offset) * extra * edge * edge;
    }
    return {
      context, scale, x: screenX, y: y => top + y * scale,
      drawPadding(image, column, row, skyHeight) {
        if (top <= 0) return;
        context.drawImage(image, column, row, width, skyHeight, 0, 0, viewWidth, top);
        context.drawImage(image, column, row + height - 20, width, 20, 0, top + sceneHeight, viewWidth, top);
      },
      draw(image, column, row) {
        for (let x = 0; x < width; x += 3) {
          const right = Math.min(width, x + 3);
          const leftPixel = Math.round(screenX(x) * 2) / 2;
          const rightPixel = Math.round(screenX(right) * 2) / 2;
          if (rightPixel > leftPixel) {
            context.drawImage(image, column + x, row, right - x, height, leftPixel, top, rightPixel - leftPixel, sceneHeight);
          }
        }
      },
    };
  }

  function drawTitan(canvas, elapsed, opponents) {
    if (!titan.naturalWidth) return;
    const { width, height, headroom } = titanCel;
    const fit = fitIllustration(canvas, width, height);
    if (!fit) return;
    const phases = [[3000, 4800, 1, 8], [4800, 7100, 9, 16], [7100, 9000, 17, 24],
      [9000, 10250, 25, 32], [10250, 12250, 33, 40], [12250, 14850, 41, 48]];
    const [from, to, first, last] = phases.find(phase => elapsed < phase[1]) || phases.at(-1);
    const cel = Math.min(last, first + Math.floor((elapsed - from) / (to - from) * (last - first + 1)));
    canvas.dataset.cel = cel;
    const column = (cel - 1) % 8 * width;
    const row = Math.floor((cel - 1) / 8) * height;
    fit.drawPadding(titan, 0, 0, headroom);
    fit.draw(titan, column, row);
    const anchor = slab[cel - 27];
    if (anchor) {
      const [x, y, spread, tilt] = anchor;
      drawOpponents(fit.context, opponents, slot => {
        const offset = (slot - (opponents.length - 1) / 2) * Math.min(35, spread / 1.5);
        return { x: fit.x(x + offset), y: fit.y(headroom + y + 3 - offset * tilt / spread), size: 29 * fit.scale };
      }, null);
    }
  }

  function stop() { active?.(); }

  function play({ actor, field, start, title, name = 'tetra-disaster', opponents = [] }) {
    stop();
    const video = preload(name);
    const { duration, impact, portal } = E.summonPresentation(name);
    const fat = name === 'fat-chocobo';
    const isTitan = name === 'anger-of-the-land';
    const illustrated = fat || isTitan;
    const movie = illustrated ? document.createElement('canvas') : video;
    if (illustrated) {
      movie.width = 2 * (isTitan ? titanCel.width : celWidth);
      movie.height = 2 * (isTitan ? titanCel.height : celHeight);
      movie.className = 'ff-tetra-movie ff-illustrated-summon';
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
    if (illustrated) {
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
        if (!illustrated || elapsed < video.duration) video.currentTime = elapsed;
        if (!illustrated || elapsed < video.duration) video.play().catch(() => {
          if (active !== finish) return;
          video.muted = true;
          return video.play().catch(() => {});
        }).then(() => { readyToPlay = !video.paused; });
      }
      if (elapsed >= 0) {
        if (readyToPlay && (!illustrated || elapsed < video.duration) && video.readyState >= 2 && Math.abs(video.currentTime - elapsed) > .5 && !video.seeking) video.currentTime = elapsed;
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
          if (isTitan) drawTitan(movie, elapsed * 1000, opponents);
        }
      }
      const mediaTime = readyToPlay && !illustrated ? video.currentTime : elapsed;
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
