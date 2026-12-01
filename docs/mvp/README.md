# Uspomena MVP – handoff guide

This folder holds the MVP specification, decisions, environment and progress records for Uspomena.

## What to read, in order

1. [`SPEC.md`](SPEC.md): what we build, architecture, data model, API changes, new use cases, non-functional requirements.
2. [`DECISIONS.md`](DECISIONS.md): architecture review, accepted corrections, open owner decisions and implementation deviations.
3. [`ENVIRONMENT.md`](ENVIRONMENT.md): variable ownership, local/external setup and canonical command names.
4. [`LOCAL_DEVELOPMENT.md`](LOCAL_DEVELOPMENT.md): cloud-free M0–M6 setup, deterministic seeds, structured logs and Prometheus/Grafana metrics.
5. [`DOD.md`](DOD.md): general DoD, milestones M0 – M8 with checklists, acceptance scenarios S1 – S17, final DoD.
6. `../../USE_CASES.txt`: behavior of every existing feature (UC-01 – UC-76), in Serbian.
7. `../../API.md`: the current HTTP contract, in Serbian.
8. `../../apps/demo/src/mock/server.js`: the prototype's reference implementation of the business rules.

The specs are written in English. The app UI itself must support Serbian (default), English and Russian.

## Current phase: testing

M0–M7 are implemented and merged into `main`, which deploys the tester site (staging data). The remaining M8 items (load test, real-phone QA, own production Supabase project, verified email domain, legal review) stay open in [`DOD.md`](DOD.md). Day-to-day work is now tester bug reports and feedback: see [`../TESTING.md`](../TESTING.md), [`../RUNBOOK.md`](../RUNBOOK.md) and the repository [`AGENTS.md`](../../AGENTS.md).

## Rules for the agent

- One task per session (one bug, one feedback item or one DoD item). Single branch: focused commits directly on `main`, pushed only when the checks are green; the commit names the bug/UC/SYS IDs.
- For a bug, add a test that reproduces it before fixing it. Never weaken or skip tests to make them pass.
- Tick items in `DOD.md` only once they are shown to work. Record deviations in `DECISIONS.md` (newest first); scope changes wait for the owner's approval.
- Check current Next.js, Vercel, Supabase, Hono and Resend docs before configuring anything; don't rely on memory.
- Never commit secrets or tester personal data. Ask the owner before creating billable resources or changing hosted settings.

## Owner decisions (interview, 2026-11-22)

| Topic | Decision |
|---|---|
| Backend | Node + TypeScript API |
| Repo | Monorepo in this repo |
| Hosting | Vercel + managed DB (Supabase Postgres) |
| Photos | Supabase Storage |
| Email | Resend |
| Custom design and album print requests | Cut from MVP |
| Accounts | Public self-signup, no payments; superadmin keeps all powers |
| Auth | Email verification, forgot password, change email and password; Google sign-in built but hidden for the launch (lean scope, 2026-11-28) |
| Signup | Short form + onboarding wizard |
| Demo | Mock build kept separately |
| Local development | Fully local M0–M6; Supabase CLI + Inbucket, deterministic seeds, no hosted services |
| Observability | Pino correlated/redacted logs and traces; downloadable tester diagnostic JSON; local Prometheus + Grafana dashboard |
| Limits | No payments or commercial quotas; **50 MB/event default**, adjustable per account by the superadmin (UC-88) |
| Photo extras | Thumbnail + web version (no HEIC, no video) |
| Tests | Full pyramid (unit, integration, component, E2E, coverage thresholds) |
| Privacy | Legal pages, account self-deletion (no confirmation email), auto-retention with one 30-day warning (lean scope, 2026-11-28) |
| Retention | Configurable by superadmin, default 3 months |
| Analytics | Anonymous, cookieless Vercel Web Analytics, no consent bar (owner decision 2026-11-29; the 2026-11-28 lean scope had none) |
| Events per account | One |
| Spec language | English (app UI stays Serbian, English, Russian) |

Decisions made by the spec author rather than the owner (open to change):

- **Next.js for the product + Hono for the API** (SPEC D2, D11, D15). These are complementary choices; M0/M1 prove the mounted adapter, server-only service calls and `sharp` locally, then M7 verifies them on Vercel before launch.
- **Supabase Auth** instead of custom auth (SPEC D4).
- **Hono + Drizzle** (SPEC D2, D3).
- **Direct-to-Storage upload** via signed URLs, because of Vercel function body limits (SPEC D5).
- **Download all originals (ZIP)** added as required because data is auto-deleted after 3 months (UC-85).
- Coverage thresholds: shared 90%, API 80%, web 60%.

The v1.1 review also corrected signup email localization, secure email change, session revocation, photo pagination, notification claiming, UTC scheduling and migration rollout. The storage decision is resolved: **50 MB/event by default**, intentionally low for development and adjustable per account by the superadmin. Legal review (Q3) remains a launch gate.
