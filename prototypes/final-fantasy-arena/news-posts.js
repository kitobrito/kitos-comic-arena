'use strict';

(() => {
  const feed = window.FFArenaNews;
  const builtIn = [...feed];
  const endpoint = '/fantasy-arena/editor/news';
  let requestNumber = 0;
  const publishedHere = new Map();

  function update(posts) {
    const authored = new Map(posts.map(post => [post.key, post]));
    for (const [key, post] of publishedHere) if (!authored.has(key)) authored.set(key, post);
    const all = [...authored.values(), ...builtIn];
    const date = post => post.createdAt || post.date;
    all.sort((a, b) => date(b).localeCompare(date(a)));
    feed.splice(0, feed.length, ...all);
  }

  async function refresh() {
    const number = ++requestNumber;
    try {
      const response = await fetch(endpoint, { cache: 'no-store' });
      if (!response.ok) return;
      const { posts } = await response.json();
      if (Array.isArray(posts) && number === requestNumber) update(posts);
    } catch { /* keep the built-in news available if authored posts cannot load */ }
  }

  async function publish(draft) {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    });
    const result = await response.json();
    if (!response.ok || !result.post) throw new Error(result.error || 'Could not publish the post.');
    publishedHere.set(result.post.key, result.post);
    update(feed.filter(post => post.createdAt));
    await refresh();
    return result.post;
  }

  async function balanceDraft(current) {
    const path = current ? '?key=' + encodeURIComponent(current.key) + '&revision=' + current.revision : '';
    const response = await fetch(endpoint + '/draft' + path, { method: current ? 'DELETE' : 'GET', cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load the balance draft.');
    return result.draft;
  }

  window.FFArenaNewsPosts = { refresh, publish, balanceDraft };
})();
