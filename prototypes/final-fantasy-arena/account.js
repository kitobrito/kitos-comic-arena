'use strict';

const byId = id => document.getElementById(id);
const form = byId('account-form');
const status = byId('account-status');
const submit = byId('account-submit');
const mode = byId('account-mode');
const nameInput = byId('account-name');
const password = byId('account-password');
const confirmPassword = byId('signup-confirm');
const email = byId('signup-email');
const show = byId('account-show');
let registering = true;
let busy = false;

function report(message, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
}

function setMode(create, focus = true) {
  registering = create;
  byId('account-wait').hidden = true;
  form.hidden = false;
  form.parentElement.setAttribute('aria-labelledby', 'form-title');
  byId('form-title').textContent = create ? 'Create an account' : 'Sign in';
  submit.textContent = create ? 'Create account' : 'Sign in';
  mode.textContent = create ? 'Sign in' : 'Create an account';
  for (const [wrapper, input] of [[byId('account-email'), email], [byId('account-confirm'), confirmPassword]]) {
    wrapper.hidden = !create;
    input.disabled = !create;
  }
  password.autocomplete = create ? 'new-password' : 'current-password';
  byId('password-hint').hidden = !create;
  report('');
  if (focus) nameInput.focus();
}

byId('account-switch').addEventListener('click', () => setMode(false));
mode.addEventListener('click', () => setMode(!registering));
show.addEventListener('change', () => {
  password.type = confirmPassword.type = show.checked ? 'text' : 'password';
});
if (!form.hidden) setMode(true, false);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const username = nameInput.value.trim();
  if (username.length < 3) {
    report('Use at least 3 characters for your username.', true);
    nameInput.focus();
    return;
  }
  const payload = { username, password: password.value };
  if (registering) {
    if (password.value !== confirmPassword.value) {
      report('Your passwords don’t match.', true);
      confirmPassword.focus();
      return;
    }
    payload.email = email.value.trim();
    payload.confirmPassword = confirmPassword.value;
  }

  busy = submit.disabled = mode.disabled = true;
  report(registering ? 'Creating your account…' : 'Signing in…');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(registering ? '/api/register' : '/api/login', {
      method: 'POST',
      signal: controller.signal,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.ok) {
      window.location.reload();
      return;
    }
    report(result.error || (response.status >= 500
      ? 'The server is temporarily unavailable. Try again.'
      : 'Your request could not be completed. Try again.'), true);
  } catch {
    report(controller.signal.aborted ? 'The server took too long to respond. Try again.' : 'Couldn’t reach the server. Try again.', true);
  } finally {
    clearTimeout(timeout);
  }
  busy = submit.disabled = mode.disabled = false;
});
