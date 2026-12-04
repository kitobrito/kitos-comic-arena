# Arena release notes

For every player-facing gameplay change, add a short, plain-language entry at the top of the affected Arena's public news page or news feed in the same release. Keep the newest entry first. Shinobi Arena’s public news page is `/shinobi-events`. Publish its entries through the Shinobi startup news publishers that write to the `/api/news?arena=shinobi` feed. The legacy static article is redirected and does not feed the public page.

Include a linked portrait for each character featured in a new-character or skill-change post. New-character announcements show the full kit, including passives and alternate skills. Skill-change posts show only the skills that changed. Link the portrait directly to the character’s full Characters & Skills page. On Shinobi, use a `character` news block with the roster ID and `allSkills: true` for a new character or the specific `skills` list for a skill change.

Link mission artwork in news posts directly to the featured mission. In Shinobi posts, set the image block’s `href` to `/shinobi-missions?mission=<mission-slug>` so the Missions page highlights the correct card.

For each new Shinobi fighter, set `newDrop: true` on their character block in the announcement. The Shinobi homepage uses these announcements to feature the newest releases first in New Drops.
