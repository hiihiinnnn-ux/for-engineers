# For Engineers collaboration

- Work in the active feature branch. Inspect status before editing and keep unrelated work intact.
- Use Node.js 22.12 or newer. Run npm ci, npm run typecheck, npm test, npm run test:e2e, and npm run build before review.
- Preserve independent public branding. Keep platform integrations under server adapters and configure credentials through environment variables.
- Add units, equations, assumptions, and reference cases when extending a scientific model. All computations must reproduce without a language model.
- Keep browser code free of secrets. Enforce ownership in database queries and authorization in route handlers.
- Preserve both directions of the interface and keyboard access. Verify at desktop and narrow phone widths, including reduced motion.
- Record exactly which integrations were checked with fixtures, local services, or registered environments.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
