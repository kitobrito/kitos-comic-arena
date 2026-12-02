const { once } = require('node:events');
const { test, expect } = require('@playwright/test');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'active-users-test-secret';
process.env.ALLOW_INSECURE_HTTP = 'true';
const { app, setPersistenceCollectionsForTests } = require('../../server');

const now = Date.now();
const users = {
  a: { username: 'a', profile: { activity: { lastOnlineAt: new Date(now - 60e3) } } },          // 1 min ago: counts
  b: { username: 'b', profile: { activity: { lastOnlineAt: new Date(now - 14 * 60e3) } } },     // 14 min: counts
  c: { username: 'c', profile: { activity: { lastOnlineAt: new Date(now - 16 * 60e3) } } },     // 16 min: no
  d: { username: 'd', profile: {} },                                                            // never: no
  kito: { username: 'kito', shinobiArena: { team: [] }, profile: { activity: { lastOnlineAt: new Date(now - 3 * 3600e3) } } },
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

test('Shinobi home shows the active users count', async ({ browser }) => {
  setPersistenceCollectionsForTests({ users: fakeUsers });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    // API: counts a and b only.
    const ctx = await browser.newContext();
    const api = await (await ctx.request.get(origin + '/api/active-users')).json();
    expect(api).toEqual({ ok: true, count: 2, windowMinutes: 15 });
    // Cached: second call does not hit the database again.
    await ctx.request.get(origin + '/api/active-users');
    expect(countCalls).toBe(1);

    // Desktop page render.
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin + '/shinobi');
    await expect(page.locator('#shinobi-active-users')).toHaveText('2');
    await expect(page.locator('#shinobi-active-users-note')).toHaveText('Players online in the last 15 minutes');
    await expect(page.locator('aside.aside .shinobi-active-users')).toBeVisible();

    // Mobile render.
    const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mp = await m.newPage();
    await mp.goto(origin + '/shinobi');
    await expect(mp.locator('#shinobi-active-users')).toHaveText('2');
    await expect(mp.locator('.shinobi-active-users')).toBeVisible();

    // A Shinobi game API request refreshes kito's activity (once, throttled).
    const cookie = `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username: 'kito' }, process.env.JWT_SECRET)}`;
    const k = await browser.newContext({ extraHTTPHeaders: { cookie } });
    await k.request.get(origin + '/shinobi/api/resume');
    await k.request.get(origin + '/shinobi/api/resume');
    const touches = updates.filter(([f, u]) => f.username === 'kito' && u.$set?.['profile.activity.lastOnlineAt']);
    expect(touches.length).toBe(1);
    expect(Date.now() - users.kito.profile.activity.lastOnlineAt.getTime()).toBeLessThan(10e3);
    expect(errors).toEqual([]);
  } finally { server.close(); }
});
