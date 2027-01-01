'use strict';

(() => {
    const sheet = new Image();
    const width = 192;
    const height = 144;
    const poses = [
        [164, 126, 1], [154, 124, 1], [155, 127, 1], [155, 128, 1], [155, 129, 1],
        [152, 129, 1], [151, 129, 1], [151, 130, 1], [142, 129, 1], [138, 128, .95],
        [137, 126, .90], [140, 121, .72], [143, 119, .55], [145, 117, .42], [117, 112, .48], [104, 88, .15],
    ];
    let active;
    function preload() {
        if (!sheet.hasAttribute('src')) sheet.src = 'art/sprites/sora-keyhole.webp?v=1';
    }

    function stop() {
        active?.();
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
                if (sheet.naturalWidth) {
                    ctx.drawImage(sheet, frame % 10 * width, Math.floor(frame / 10) * height,
                        width, height, 0, 0, width, height);
                    canvas.dataset.frame = frame + 1;
                }
                const placement = poses[frame - 5];
                if (placement && (sprite.naturalWidth || portrait.naturalWidth)) {
                    const [x, y, size] = placement;
                    ctx.save();
                    ctx.translate(x, y);
                    if (sprite.naturalWidth && target.spec) {
                        const { w, h, ax, feet } = target.spec;
                        const scale = 62 * size / h;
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
