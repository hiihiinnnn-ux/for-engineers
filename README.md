# For Engineers

**Engineering Beyond Limits.**

An immersive engineering workspace for scientific research, renewable energy simulation, interactive laboratories, and intelligent engineering workflows.

An independent project created by Ali Raed for engineers, researchers, and engineering students.

## Foundation release

- Portrait-first Arabic workspace under the name هندِسها, with an English interface, swipeable lab discovery, bottom navigation, and a five-act cinematic introduction.
- Deterministic Solar, Wind, Battery and Thermal labs with model-driven visuals, plus an interactive Grid Builder and a single-bus dispatch study.
- Energy Atlas for historical geographic data and a Research Studio for scholarly metadata, comparison, Markdown and mathematical notation.
- Project, grid, simulation and research persistence when a development database and a local session are available.

The simulations are educational estimates. See [equations, assumptions, and architecture](docs/ARCHITECTURE.md).

## Run locally

Use Node.js 22.12 or newer. The guest workspace runs without a database.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For persistence, copy .env.example to .env, start a dedicated PostgreSQL instance, and apply migrations. The included Compose service is bound to loopback.

```sh
docker compose up -d --wait postgres
npm run db:migrate
npm run dev
```

Open Projects or Settings and choose **Start local development session**. Set FE_MOCK_AI=1 in the local environment to exercise labeled fixture streaming. Registered gateway access stays unavailable until configured. Optional private setup is managed through environment variables and the deployment runtime.

## Verification

```sh
npm run typecheck
npm test
npm run test:core
npx playwright install chromium webkit
npm run test:e2e
npm run build
```

Set FE_E2E_WEBKIT=1 to add iPhone-profile WebKit coverage. To exercise persistence and signed launch fixtures, set FE_E2E_DATABASE_URL to a separate disposable PostgreSQL database and apply the migrations to that database first. The browser suite otherwise skips those two checks.

The core suite includes the scientific engine, research intelligence and the internal evaluation framework. Use the evaluation package’s fixture demo for a local run without inference.

The production build is compatible with Vercel. Apply migrations as a separate release operation using the direct PostgreSQL connection. See [contribution workflow](CONTRIBUTING.md) and [agent guidance](AGENTS.md).

## Release checks

See [release readiness](docs/RELEASE-READINESS.md), [historical data analysis](docs/ENERGY-DATA.md), and [EL signature controls](docs/SIGNATURE-CONTROLS.md). The release validation workflow uses a disposable PostgreSQL service and does not call billable AI or modify live databases. `node scripts/smoke-preview.mjs https://<preview>.vercel.app` verifies the deployed public surface and live historical data providers after a preview is ready.
