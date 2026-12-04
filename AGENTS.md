# Arena release notes

For every player-facing gameplay change, add a short, plain-language entry at the top of the affected Arena's public news page or news feed in the same release. Keep the newest entry first. Shinobi Arena’s public news page is `/shinobi-events`. Publish its entries through the Shinobi startup news publishers that write to the `/api/news?arena=shinobi` feed. The legacy static article is redirected and does not feed the public page.

For every new character or skill change, include the affected character’s portrait and full skill kit in the news post, including passives and alternate skills. Link the portrait directly to the character’s full Characters & Skills page. On Shinobi, use a `character` news block with the roster ID and `allSkills: true` so the layout uses the linked portrait and complete catalog kit.

Link mission artwork in news posts directly to the featured mission. In Shinobi posts, set the image block’s `href` to `/shinobi-missions?mission=<mission-slug>` so the Missions page highlights the correct card.
