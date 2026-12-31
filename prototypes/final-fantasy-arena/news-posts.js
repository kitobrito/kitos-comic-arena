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

  function mountComposer(composer, { balanceOnly = false, onDraft = () => {}, onPublish = () => {} } = {}) {
    const form = composer.querySelector('form');
    const submit = form.querySelector('[type=submit]');
    const status = form.querySelector('[role=status]');
    const review = composer.querySelector('#ff-news-review');
    const back = composer.querySelector('#ff-news-back');
    const discard = composer.querySelector('#ff-news-discard');
    const titleField = form.elements.title;
    const contentField = form.elements.content;
    let pending = null;
    let balance = null;
    let manual = { title: '', content: '' };
    let draftRequest = 0;

    function showBalance(draft) {
      balance = draft;
      review.textContent = draft ? 'Reload balance draft' : 'Review balance draft';
      discard.hidden = !draft;
      back.hidden = balanceOnly || !draft;
      if (draft) contentField.removeAttribute('maxlength');
      else contentField.maxLength = 6000;
      titleField.value = draft ? draft.title : manual.title;
      contentField.value = draft ? draft.content : manual.content;
      pending = null;
    }

    function setBusy(busy) {
      review.disabled = back.disabled = discard.disabled = busy;
      submit.disabled = busy || (balanceOnly && !balance);
      titleField.readOnly = contentField.readOnly = submit.disabled;
    }

    async function checkBalance(open) {
      const request = ++draftRequest;
      if (open) { setBusy(true); status.textContent = 'Loading balance draft…'; }
      try {
        const draft = await balanceDraft();
        if (request !== draftRequest) return;
        onDraft(draft);
        review.hidden = !balanceOnly && !draft;
        if (!open) return;
        if (!balance) manual = { title: titleField.value, content: contentField.value };
        showBalance(draft);
        status.textContent = draft ? 'Review or edit the changes before publishing.' : 'There is no balance draft to review.';
      } catch (error) {
        if (open && request === draftRequest) status.textContent = error.message;
      } finally {
        if (open && request === draftRequest) setBusy(false);
      }
    }

    review.addEventListener('click', () => {
      if (balance && (titleField.value !== balance.title || contentField.value !== balance.content)
        && !window.confirm('Reload the balance draft and discard your edits to the post text?')) return;
      checkBalance(true);
    });
    back.addEventListener('click', () => {
      if ((titleField.value !== balance.title || contentField.value !== balance.content)
        && !window.confirm('Leave the balance draft and discard your edits to the post text?')) return;
      showBalance(null);
      status.textContent = '';
    });
    discard.addEventListener('click', async () => {
      if (!balance || !window.confirm('Delete this unpublished balance draft? The character changes will stay live.')) return;
      setBusy(true);
      try {
        await balanceDraft(balance);
        showBalance(null);
        review.hidden = !balanceOnly;
        onDraft(null);
        status.textContent = 'Balance draft deleted.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        setBusy(false);
      }
    });
    setBusy(false);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const title = titleField.value.trim();
      const content = contentField.value.trim();
      if (!balance && (!pending || pending.title !== title || pending.content !== content)) {
        pending = { title, content, request: crypto.randomUUID() };
      }
      const submission = balance
        ? { title, content: content === balance.content.trim() ? undefined : content, balanceKey: balance.key, revision: balance.revision }
        : pending;
      setBusy(true);
      status.textContent = 'Publishing…';
      try {
        const post = await publish(submission);
        onPublish(post);
        if (!balance) manual = { title: '', content: '' };
        showBalance(null);
        await checkBalance(false);
        status.textContent = 'Published to Fantasy Arena news.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        setBusy(false);
      }
    });
    return { checkBalance };
  }

  window.FFArenaNewsPosts = { refresh, publish, balanceDraft, mountComposer };
})();
