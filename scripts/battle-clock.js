'use strict';

(() => {
    const durationMs = 60_000;

    function readTurnClock(expiresAt, duration = durationMs, now = Date.now()) {
        const remaining = expiresAt == null ? duration : Math.max(0, expiresAt - now);
        return { remaining, ratio: remaining / Math.max(1, duration), seconds: Math.ceil(remaining / 1000) };
    }

    const shouldSubmitTurn = (remaining) => remaining <= 750;
    const clock = { durationMs, readTurnClock, shouldSubmitTurn };
    if (typeof module === 'object' && module.exports) module.exports = clock;
    else globalThis.BattleClock = clock;
})();
