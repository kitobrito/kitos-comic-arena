'use strict';

(() => {
    const sheet = new Image();
    const caster = new Image();
    const width = 192;
    const height = 144;
    const stage = { x: 19, y: 14, w: 154, h: 116 };
    const poses = [
        [164, 126, 1], [154, 124, 1], [155, 127, 1], [155, 128, 1], [155, 129, 1],
        [152, 129, 1], [151, 129, 1], [151, 130, 1], [142, 129, 1], [138, 128, .95],
        [137, 126, .90], [140, 121, .72], [143, 119, .55], [145, 117, .42], [117, 112, .48], [104, 88, .15],
    ];
    let active;
    function preload() {
        if (!sheet.hasAttribute('src')) sheet.src = 'art/sprites/sora-keyhole.webp?v=1';
        if (!caster.hasAttribute('src')) caster.src = 'art/sprites/sora-light.png?v=sora-2';
    }

    function stop() {
        active?.();
    }

    function drawStage(ctx, frame) {
        const x = frame % 10 * width;
        const y = Math.floor(frame / 10) * height;
        const { x: left, y: top, w, h } = stage;
        // Pull back the camera without stretching Sora or the portal. Extend the edges
        // of the scenery to fill the panel around the smaller source frame.
        ctx.drawImage(sheet, x, y, width, 1, 0, 0, width, top);
        ctx.drawImage(sheet, x, y + height - 1, width, 1, 0, top + h, width, height - top - h);
        ctx.drawImage(sheet, x, y, 1, height, 0, top, left, h);
        ctx.drawImage(sheet, x + width - 1, y, 1, height, left + w, top, width - left - w, h);
        ctx.drawImage(sheet, x, y, width, height, left, top, w, h);
    }

    function drawSharedStage(ctx, frame) {
        // Build the overlapping shots from the supplied scenery and the clean sprites.
        // The old close-ups baked Sora into the same image as the background.
        ctx.drawImage(sheet, 183, 0, 8, height, 0, 0, width, height);
        if (frame >= 13) {
            const portal = 14;
            ctx.drawImage(sheet, portal % 10 * width + 105, Math.floor(portal / 10) * height, 87, height,
                105, 0, 87, height);
        }
        if (caster.naturalWidth) {
            const pose = frame < 13 ? Math.min(2, frame - 7) : 0;
            const scale = 55 / 128;
            ctx.drawImage(caster, pose * 440, 0, 440, 230, Math.round(50 - 110 * scale),
                Math.round(128 - 211 * scale), Math.round(440 * scale), Math.round(230 * scale));
        }
    }

    function visibleHeight(image, spec) {
        const buffer = document.createElement('canvas');
        buffer.width = spec.w;
        buffer.height = spec.h;
        const context = buffer.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, spec.w, spec.h, 0, 0, spec.w, spec.h);
        const pixels = context.getImageData(0, 0, spec.w, spec.h).data;
        let top = spec.h, bottom = -1;
        for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] < 128) continue;
            const row = Math.floor(i / 4 / spec.w);
            top = Math.min(top, row);
            bottom = Math.max(bottom, row);
        }
        return bottom >= top ? bottom - top + 1 : spec.h;
    }

    function play({ field, start, target, duration }) {
        stop();
        if (!field || !target) return Promise.resolve();
        preload();
        const canvas = document.createElement('canvas');
        canvas.className = 'ff-keyhole-cinematic';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.width = width * 2;
        canvas.height = height * 2;
        const ctx = canvas.getContext('2d');
        ctx.scale(2, 2);
        ctx.imageSmoothingEnabled = false;
        const sprite = new Image();
        const portrait = new Image();
        if (target.src) sprite.src = target.src;
        portrait.src = target.portrait;
        let targetHeight;
        field.appendChild(canvas);
        return new Promise(resolve => {
            let handle;
            active = () => {
                cancelAnimationFrame(handle);
                canvas.remove();
                active = null;
                resolve();
            };
            function tick(now) {
                if (!canvas.isConnected || now - start >= duration) return stop();
                const elapsed = Math.max(0, now - start);
                const frame = Math.min(59, Math.floor(elapsed / duration * 60));
                const shared = frame >= 7 && frame <= 18;
                if (sheet.naturalWidth) {
                    if (shared) drawSharedStage(ctx, frame);
                    else drawStage(ctx, frame);
                    canvas.dataset.frame = frame + 1;
                }
                const placement = poses[frame - 5];
                if (placement && (sprite.naturalWidth || portrait.naturalWidth)) {
                    const [x, y, size] = placement;
                    ctx.save();
                    ctx.translate(shared ? x : Math.round(stage.x + x * stage.w / width),
                        shared ? y : Math.round(stage.y + y * stage.h / height));
                    if (sprite.naturalWidth && target.spec) {
                        const { w, h, ax, feet } = target.spec;
                        targetHeight ??= visibleHeight(sprite, target.spec);
                        const scale = 55 * size / targetHeight;
                        if (target.facesRight) ctx.scale(-1, 1);
                        ctx.drawImage(sprite, 0, 0, w, h, -(ax ?? w / 2) * scale, -(feet ?? h) * scale, w * scale, h * scale);
                    } else {
                        ctx.drawImage(portrait, -22 * size, -44 * size, 44 * size, 44 * size);
                    }
                    ctx.restore();
                    canvas.dataset.target = target.id;
                } else {
                    delete canvas.dataset.target;
                }
                handle = requestAnimationFrame(tick);
            }
            handle = requestAnimationFrame(tick);
        });
    }
    window.FFArenaKeyhole = { preload, play, stop };
})();
