# Release candidate — recovery handoff

Preserve the recovered local work (including the Atlas and signature control changes). The local snapshot's parent is `3f3e8ef25d70332b1ad85641be1773daa731a732`; the remote development branch was still at `e76a07484c434034650637881fbb78dcb3f21f26` at inspection. Do not reset, clean, force-push, or overwrite the working tree. Use a new release branch and normal push.

## Deployment preparation

- Vercel project: `for-engineers`, Node.js 22.x, Next.js, repository root. Created but not connected/deployed yet. Preview-only `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` are configured in Vercel. Gateway, local and mock flags are disabled.
- Neon project: `for-engineers`, `soft-bird-35441702`, Frankfurt, PostgreSQL 17, database `for_engineers`. Existing `release-preview` branch has both Prisma migrations applied, with checksums matching the recovered SQL files. Production is empty and has not been migrated.
- Do not reuse the preview database in production. Before the production migration, explicitly select the production branch, verify the direct connection privately and use `npm run db:migrate`. Never use `migrate reset` or `db push` on production.
- `APP_ORIGIN` must be the exact HTTPS origin without a trailing slash for a registered production deployment. Preview may use the platform-provided `VERCEL_URL`; registered launches still require explicit `APP_ORIGIN` plus official credentials. No guessed mini-app ID or keys.
- No real inference: keep `FE_ENABLE_GATEWAY=0` until the owner approves a registered app credential and a bounded test.

## Local and CI checks

Run Node 22, `npm ci`, `npm run typecheck`, `npm run test:core`, `npm test`, `npm run build`, `npx playwright install chromium webkit`, `npm run test:e2e`. Use a disposable local PostgreSQL database for `FE_E2E_DATABASE_URL`, never the Neon preview or production URL in browser fixture tests. CI has its own PostgreSQL 17 service and executes migrations there. Audit production dependencies with `npm audit --omit=dev --audit-level=high` and review findings rather than automatically upgrading. The new CI workflow uses no production secrets.

After a reviewed commit is pushed, link the existing Vercel project, create a preview deployment (not production), and run `node scripts/smoke-preview.mjs https://<preview>.vercel.app`. If preview is protected, configure the optional bypass value only in your local process environment. The smoke test verifies live providers, not model inference. Run browser tests against local fixture mode and manually inspect actual deployed mobile screens separately, including iOS and Android WebViews. No production promotion or custom domain until the owner approves.

## Verification at recovery

The 85 imported core tests passed using Node 22.16 and the locally available TypeScript 5.8.3. The host could not resolve npm registry DNS, so the new unit tests, full application typecheck, production build, browser checks and preview smoke are not yet independently run. The release workflow and handoff script are intended to run these on the owner's machine or GitHub Actions. No production SSO or model test occurred.

## Widget setup

Set the service's `ALSAF_WIDGET_KEY` in the production environment. The existing mini-app ID and host API base URL are reused. Publishing is administrator-initiated, global-only and same-origin; no separate internal job key, scope setting or enable flag is needed. Live publication requires a valid registered key and an authorized administrator session; the automated tests use fixtures.
