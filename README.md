# Kien Comic Arena

This project is already structured to run as a public website:

- Express serves the HTML, JS, CSS, images, and audio files.
- The frontend uses the current site origin for API requests.
- In-game live updates use WebSockets on the same host.
- Player data, matchmaking, missions, and news are stored in MongoDB.

## Beta Version 1.2

Feature updates:

- Added the Raid on the Xenomorph Hive special PvE mission flow.
- Added mission-list fight actions for special PvE missions so players can jump into team selection and start the fight.
- Added admin bypass support for special PvE mission level requirements.
- Added selection and in-game mission panels for PvE unlock fights and replay access.
- Added in-game match chat with mute, unread, quick emoji, and message controls.
- Moved the in-game chat button under the music, SFX, skill FX, and volume controls.

## Deploy On Render

The repository includes [`render.yaml`](/home/kienevil1/Kien-Naruto-Arena/render.yaml), so the shortest path is Render.

1. Push this repo to GitHub.
2. Create a new Blueprint on Render and point it at the repo.
3. Set the required environment variables:
`MONGODB_URI`
`JWT_SECRET`
4. Optionally set `CORS_ORIGIN=https://your-domain.com` if you want to restrict cross-origin requests to your custom domain.
5. Deploy.

After deploy, your game will be available on the generated `onrender.com` URL. You can then attach your own domain.

## Required Environment Variables

- `MONGODB_URI`: MongoDB connection string.
- `JWT_SECRET`: Secret used to sign login sessions.

## Optional Environment Variables

- An admin can use **Launch Fantasy Arena** on `/fantasy` to open the arena to signed-in players. **Post maintenance notice** displays an announcement on Fantasy Arena pages. Both settings are saved in MongoDB. `FANTASY_ARENA_PUBLIC=1` is also available as a deployment override.

- `MONGODB_DB`
- `MONGODB_USERS_COLLECTION`
- `MONGODB_MATCHES_COLLECTION`
- `MONGODB_APP_STATE_COLLECTION`
- `MONGODB_NEWS_POSTS_COLLECTION`
- `JWT_EXPIRY`
- `SESSION_COOKIE_NAME`
- `SESSION_MAX_AGE_MS`
- `CORS_ORIGIN`
- `ENABLE_BATTLE_BOTS`

## Local Run

```bash
npm install
npm start
```

The server will fail fast if `MONGODB_URI` or `JWT_SECRET` are missing.

## Reference homepage layout
The live Comic homepage and `/pokemon` share `index.html` and now opt into `styles/reference-home.css` plus `scripts/reference-home.js`. The reference desktop grid is 780px wide: 182px + 10px + 182px + 10px + 396px, with a 217px masthead, 73px wordmark and 144px illustration. Comic uses Deadpool/Superman/Spider-Man and red/cyan accents; Pokémon uses Mewtwo/Charizard/Pikachu and gold/cyan accents. Existing auth, launch buttons, arena switching, admin tools, release images, news paging, live leaderboards, and Gen 2 chooser retain their original DOM nodes, IDs and listeners. The shared tri-portal routing remains loaded; this homepage hides its extra header and opts out of its legacy color mutation. Other game/account/battle pages keep their existing styles. The exact `<body class="home-classic-page">` markup must remain intact because the `/pokemon` route uses it to add the arena declaration. No live data, API, account or battle logic changed.

The compact character-release rail uses one “New Drops” heading for each arena. Suppress the legacy release-panel::before badge so it cannot overlap the heading or portraits.

Pokémon homepage outer background is split at the viewport center: white on the left and Poké Ball red on the right. Apply this only in active Pokémon mode; the Comic backdrop stays as before.

## Site-wide reference design
`scripts/tri-portal.js`, already present on every website page, loads `styles/reference-site.css` and `scripts/reference-site.js` for all non-game screens. The original two-column inner-page Haki measurements are 187px + 6px + 587px within the same 780px frame; all 44 interior documents share that frame, retaining each page’s forms, controls, links, IDs and controllers. Homepage keeps its existing 3-column arrangement. Both site colors and the Pokémon white-left/red-right backdrop follow the active arena. Page-family styles cover manuals, character rosters, mission cards, leaderboards, profiles/clans, registration/account tools, news and editors. Coverage, aliases and protected gameplay routes are in `docs/reference-layout-coverage.json`. Never load the reference bundles on `ingame`, selection/launch pages, the Pokémon team-selection alias, playable Shattered TCG, or playable prototypes. No gameplay files, shared battle styles or battle logic were modified.
