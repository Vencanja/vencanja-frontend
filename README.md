# Uspomena

Digital wedding (and celebration) invitations plus a photo album that the guests build. Organizers create an event, invite guests with personal links, collect RSVPs, and receive photos from guests (personal link or a QR code on the tables). After moderation the photos form the big album, and guests get a "photos are ready" email. The UI is in Serbian (default), English and Russian.

**Status (December 2026):** the MVP (milestones M0–M7) is built and deployed for testers. We are in the **testing phase**: testers report bugs and feedback, and fixes go to `main`. See [`docs/TESTING.md`](docs/TESTING.md) for the tester guide and [`docs/mvp/PROGRESS.md`](docs/mvp/PROGRESS.md) for what is done and what is still open.

## Repository layout

| Path                  | What it is                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`            | The product: Next.js 16 (App Router, TypeScript). Pages, UI, i18n (`locales/`), and the API mount at `app/api/[[...route]]`.      |
| `packages/api`        | The API: Hono + Drizzle (Postgres), Supabase Auth/Storage, Resend/SMTP email, cron jobs. Runs inside the Next.js app at `/api/*`. |
| `packages/shared`     | Rules shared by web and API: enums, gallery/RSVP/companion/phone/slug rules, sr/en/ru error messages.                             |
| `apps/demo`           | The original Vite prototype with mocked data. **Frozen**: kept as a separate demo, not developed further.                         |
| `e2e/`                | Playwright scenarios S1–S17 against the local stack (or a deployment via `E2E_BASE_URL`).                                         |
| `scripts/`            | Local stack, migrations, seeds, superadmin creation, measurement scripts.                                                         |
| `infra/observability` | Local Prometheus + Grafana.                                                                                                       |
| `docs/`               | Specs, decisions, environment, local development, progress, testing and runbook.                                                  |

## Local development

Requirements: Node 24 (`.nvmrc`), Docker (for the local Supabase stack).

```bash
npm install            # once, from the repository root (npm workspaces)
npm run dev:bootstrap  # starts local Supabase + Mailpit + Prometheus/Grafana, migrates, seeds, writes apps/web/.env.local
npm run dev            # product on http://localhost:3000
```

Later starts: `npm run dev:services` then `npm run dev`. Local emails land in Mailpit (http://localhost:54324). Everything runs without cloud accounts. Details, seeded accounts and troubleshooting: [`docs/mvp/LOCAL_DEVELOPMENT.md`](docs/mvp/LOCAL_DEVELOPMENT.md).

If `next dev` starts reloading pages in a loop after a restart, delete `apps/web/.next` and start again.

## Checks

```bash
npm run lint && npm run typecheck
npm run test:unit         # shared + API unit tests
npm run test:component    # React component tests
npm run test:integration  # API against the real local database and Storage
npm run test:e2e          # Playwright, Chromium + mobile WebKit
npm run build && npm run build:demo
```

## Deployment

Vercel project `uspomena` builds `apps/web` from `main`; every push to `main` deploys the tester site. It currently uses the **staging** Supabase project. Environments, variables and the setup checklist: [`docs/mvp/ENVIRONMENT.md`](docs/mvp/ENVIRONMENT.md). Operations (redeploy, run the cron, create a superadmin, confirm a tester): [`docs/RUNBOOK.md`](docs/RUNBOOK.md).

## Documentation

| Document                                         | Use it for                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| [`AGENTS.md`](AGENTS.md)                         | Rules for coding agents working in this repo (workflow, boundaries, checks).    |
| [`docs/TESTING.md`](docs/TESTING.md)             | Tester guide and how bug reports become fixes.                                  |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md)             | Operating the tester deployment.                                                |
| [`docs/mvp/SPEC.md`](docs/mvp/SPEC.md)           | What the MVP does: architecture, data model, API, use cases.                    |
| [`docs/mvp/DECISIONS.md`](docs/mvp/DECISIONS.md) | Decisions and deviations from the spec, with reasons.                           |
| [`docs/mvp/DOD.md`](docs/mvp/DOD.md)             | Definition of done per milestone and scenarios S1–S17.                          |
| [`docs/mvp/PROGRESS.md`](docs/mvp/PROGRESS.md)   | What each milestone delivered, open items, known issues.                        |
| `USE_CASES.txt`, `API.md`                        | The original prototype's use cases and HTTP contract (Serbian, reference only). |

## Demo (frozen prototype)

```bash
npm run dev:demo     # http://localhost:5173, mocked data in localStorage
npm run build:demo   # apps/demo/dist
docker build -f apps/demo/Dockerfile -t uspomena-demo .
```

Demo accounts: `demo@uspomena.rs / demo123` (wedding), `rodjendan@uspomena.rs / demo123` (celebration), `admin@uspomena.rs / admin123` (superadmin). Guest invitation: `/i/demo-jelena`.
