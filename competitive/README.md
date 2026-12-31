# Arena competition preview

Fantasy Arena is the first playable adapter. The preview is disabled unless
`ARENA_TOURNAMENT_PREVIEW=1` is set. Use a disposable MongoDB instance and
Arena test accounts when running a local preview. The entry point is
`/fantasy/tournaments`. The default formats are Quick Cup, Chunin Exams, and
Survival Exams. Administrators can enable the larger brackets and extended
series from the tournament creation page. A tournament retains the rule
configuration it was created with.

The tournament record holds the bracket, server deadlines, locked rosters,
results, audit entries, and awards. Each change checks the stored revision
before replacing that record. A unique index prevents a second registration
for the same account. Fantasy Arena's existing battle engine stores a replay
for each tournament game, using its tournament matchup and game number as
the battle identifier. The worker resumes from persisted tournament and
battle records. The winner and points come from a single completed tournament
record. Redeeming a cosmetic checks that record and saves spend and ownership
together. Tournament battles are separate from regular ladder rewards and
mission progression.

Fantasy character unlocks from local-only mission progress cannot be verified
on the server. The preview uses public starter characters and the account's
existing administrator or tester eligibility switches.

## Verification

Run all Fantasy Arena tests with `node --test test/ff-arena-*.test.js`.
To run the tournament integration tests against MongoDB, set
`ARENA_TOURNAMENT_TEST_MONGO` to a local disposable MongoDB URL. The tests
create and remove their own randomly named test databases.

## Pending release work

- Add playable battle and character-selection adapters for Comic, Pokémon,
  and Shinobi, including each arena's authoritative eligibility rules.
- Connect the Guild War rules to authenticated guild registration, a
  persistent war service, scheduling and rulings, the existing battle
  adapter, and a playable dashboard. The current rule tests cover blind
  selections, five-game exhaustion, challenge scheduling and attendance,
  and one player eliminating all six opponents.
- Complete multiguild championships, moderation for suspicious results,
  rating and Hall of Fame projections, and competitive classification
  administration.
- Verify each production rollout from registration through championship and
  cosmetic redemption. Publish the player announcement in the affected
  Arena's news feed with that release.
