'use strict';

(() => {
    const root = '/fantasy-arena/launch-status';
    const controls = document.getElementById('ff-launch-admin');
    const dialog = document.getElementById('ff-launch-dialog');
    const confirm = document.getElementById('ff-launch-confirm');
    const cancel = document.getElementById('ff-launch-cancel');
    const error = document.getElementById('ff-launch-error');
    const notice = document.createElement('aside');
    const message = document.createElement('p');
    const dismiss = document.createElement('button');
    const actions = {
        launch: ['Launch Fantasy Arena', 'Anyone with an Arena account will be able to enter Fantasy Arena. This also clears the maintenance notice.', 'Launch now'],
        maintenance: ['Post maintenance notice', 'Players will see “Fantasy Arena is in maintenance and will be back soon.”', 'Post notice'],
    };
    let state;
    let dismissedRevision;
    let action;
    let saving = false;
    let refreshing = false;

    notice.className = 'ff-site-notice';
    notice.hidden = true;
    message.setAttribute('role', 'status');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => {
        dismissedRevision = state?.revision;
        notice.hidden = true;
    });
    notice.append(message, dismiss);
    document.body.prepend(notice);

    function render(next) {
        if (state && next.revision < state.revision) return;
        state = next;
        if (controls) {
            controls.querySelector('[role="status"]').textContent = next.maintenance
                ? 'Maintenance notice is showing' : next.live ? 'Fantasy Arena is live' : 'Private playtest';
            for (const button of controls.querySelectorAll('[data-ff-launch]')) {
                button.disabled = button.dataset.ffLaunch === 'launch' ? next.live && !next.maintenance : next.maintenance;
            }
        }
        const visible = next.maintenance && next.revision !== dismissedRevision;
        notice.hidden = !visible;
        const text = visible ? 'Fantasy Arena is in maintenance and will be back soon.' : '';
        if (message.textContent !== text) message.textContent = text;
    }

    async function refresh() {
        if (document.hidden || refreshing) return;
        refreshing = true;
        try {
            const response = await fetch(root, { cache: 'no-store' });
            if (response.ok) render(await response.json());
        } catch {
            // The next check retries without clearing the most recent notice.
        } finally {
            refreshing = false;
        }
    }

    controls?.addEventListener('click', event => {
        const button = event.target.closest('[data-ff-launch]');
        if (!button || button.disabled || saving) return;
        action = button.dataset.ffLaunch;
        const [title, description, label] = actions[action];
        document.getElementById('ff-launch-title').textContent = title;
        document.getElementById('ff-launch-details').textContent = description;
        confirm.textContent = label;
        error.textContent = '';
        dialog.showModal();
    });

    cancel?.addEventListener('click', () => dialog.close());
    dialog?.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    confirm?.addEventListener('click', async () => {
        if (saving) return;
        saving = confirm.disabled = cancel.disabled = true;
        error.textContent = 'Saving…';
        try {
            const response = await fetch(root, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, confirm: true }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || typeof result.revision !== 'number') throw new Error(result.error || 'Could not save. Try again.');
            render(result);
            dialog.close();
            if (action === 'launch') window.location.reload();
        } catch (failure) {
            error.textContent = failure.message || 'Could not save. Try again.';
        } finally {
            saving = confirm.disabled = cancel.disabled = false;
        }
    });

    void refresh();
    setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
})();
