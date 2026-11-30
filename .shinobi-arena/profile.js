'use strict';

globalThis.ShinobiProfile = (() => {
  const account = globalThis.shinobiAccount;
  let writes = Promise.resolve();
  function save(field, value) {
    if (!account) return;
    const body = JSON.stringify({ field, value });
    writes = writes.catch(() => {}).then(async () => {
      const response = await fetch('api/profile', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body,
      });
      if (!response.ok) throw new Error('Shinobi profile could not be saved.');
    });
    writes.catch(error => {
      const status = document.querySelector('#profile-save-status');
      if (status) status.textContent = error.message;
    });
  }
  return { account, save, flush: () => writes };
})();
