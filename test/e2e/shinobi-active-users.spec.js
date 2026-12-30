const { once } = require('node:events');
const { test, expect } = require('@playwright/test');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'shinobi-browser-local-test-secret';
process.env.ALLOW_INSECURE_HTTP = 'true';
const { app, setPersistenceCollectionsForTests } = require('../../server');

const now = Date.now();
const users = {
  a: { username: 'a', profile: { activity: { lastOnlineAt: new Date(now - 60e3) } } },          // 1 min ago: counts
  b: { username: 'b', profile: { activity: { lastOnlineAt: new Date(now - 14 * 60e3) } } },     // 14 min: counts
  c: { username: 'c', profile: { activity: { lastOnlineAt: new Date(now - 16 * 60e3) } } },     // 16 min: no
  d: { username: 'd', profile: {} },                                                            // never: no
  kito: { username: 'kito', shinobiArena: { team: [] }, profile: { activity: { lastOnlineAt: new Date(now - 3 * 3600e3) } } },
  boss: { username: 'boss', role: 'admin', profile: { activity: { lastOnlineAt: new Date(now - 3 * 3600e3) } } },
};
let countCalls = 0;
const updates = [];
const fakeUsers = {
  findOne: async (q) => users[q.username] || null,
  countDocuments: async (q) => {
    countCalls++;
    const since = q['profile.activity.lastOnlineAt'].$gte;
    return Object.values(users).filter(u => u.profile?.activity?.lastOnlineAt >= since).length;
  },
  updateOne: async (filter, update) => {
    updates.push([filter, update]);
    const u = users[filter.username];
    if (u && update.$set?.['profile.activity.lastOnlineAt']) (u.profile ??= {}).activity = { ...(u.profile.activity || {}), lastOnlineAt: update.$set['profile.activity.lastOnlineAt'] };
    return { matchedCount: 1, modifiedCount: 1 };
  },
  find: () => ({ toArray: async () => [], project() { return this; }, sort() { return this; }, limit() { return this; } }),
};
async function signedIn(browser, origin, username, options = {}) {
  const context = await browser.newContext(options);
  await context.addCookies([{ name: process.env.SESSION_COOKIE_NAME || 'comic_session', value: jwt.sign({ username }, process.env.JWT_SECRET), url: origin }]);
  return context;
}

test('Shinobi home shows the active users count to admins only', async ({ browser }) => {
  setPersistenceCollectionsForTests({ users: fakeUsers });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const errors = [];
    // Guests: no count from the API, no panel on the page.
    const guest = await browser.newContext();
    expect((await guest.request.get(origin + '/api/active-users')).status()).toBe(401);
    const guestPage = await guest.newPage();
    guestPage.on('pageerror', e => errors.push(e.message));
    const guestMe = guestPage.waitForResponse(r => r.url().endsWith('/api/me'));
    await guestPage.goto(origin + '/shinobi');
    expect((await guestMe).status()).toBe(401);
    await guestPage.waitForTimeout(500);
    await expect(guestPage.locator('.shinobi-active-users')).toBeHidden();

    // Regular players: same.
    const player = await signedIn(browser, origin, 'kito');
    expect((await player.request.get(origin + '/api/active-users')).status()).toBe(403);
    const playerPage = await player.newPage();
    playerPage.on('pageerror', e => errors.push(e.message));
    const playerMe = playerPage.waitForResponse(r => r.url().endsWith('/api/me'));
    await playerPage.goto(origin + '/shinobi');
    const playerMeBody = await (await playerMe).json();
    expect(playerMeBody.user.username).toBe('kito');
    await playerPage.waitForTimeout(500);
    await expect(playerPage.locator('.shinobi-active-users')).toBeHidden();
    expect(countCalls).toBe(0);

    // Admins: counts a and b.
    const admin = await signedIn(browser, origin, 'boss');
    const adminPage = await admin.newPage();
    adminPage.on('pageerror', e => errors.push(e.message));
    await adminPage.goto(origin + '/shinobi');
    await expect(adminPage.locator('aside.aside .shinobi-active-users')).toBeVisible();
    await expect(adminPage.locator('#shinobi-active-users')).toHaveText('2');
    await expect(adminPage.locator('#shinobi-active-users-note')).toHaveText('Players online in the last 15 minutes');
    const api = await (await admin.request.get(origin + '/api/active-users')).json();
    expect(api).toEqual({ ok: true, count: 2, windowMinutes: 15 });
    expect(countCalls).toBe(1); // cached

    // Mobile admin render.
    const m = await signedIn(browser, origin, 'boss', { viewport: { width: 390, height: 844 } });
    const mp = await m.newPage();
    await mp.goto(origin + '/shinobi');
    await expect(mp.locator('.shinobi-active-users')).toBeVisible();
    await expect(mp.locator('#shinobi-active-users')).toHaveText('2');

    // A Shinobi game API request refreshes the player's activity (once, throttled).
    await player.request.get(origin + '/shinobi/api/resume');
    await player.request.get(origin + '/shinobi/api/resume');
    const touches = updates.filter(([f, u]) => f.username === 'kito' && u.$set?.['profile.activity.lastOnlineAt'] && Object.keys(u.$set).length === 1);
    expect(touches.length).toBe(1);
    expect(errors).toEqual([]);
  } finally { server.close(); }
});
