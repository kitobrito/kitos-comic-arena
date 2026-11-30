'use strict';

(() => {
    function onReturnToBattle(sync) {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') sync('visibility-resume');
        });
        window.addEventListener('pageshow', () => sync('page-resume'));
        window.addEventListener('online', () => sync('network-online'));
        window.addEventListener('focus', () => sync('window-focus'));
    }

    globalThis.BattleRecovery = { onReturnToBattle };
})();
