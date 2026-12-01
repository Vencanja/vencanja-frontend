# Repository instructions for coding agents

These instructions apply to every coding agent (Pi, Claude Code, …) working in this repository. The MVP (M0–M7) is built and deployed for testers; the project is in the **testing phase**: work arrives as tester bug reports, feedback and the remaining M8 items.

## 1. Establish context before editing

1. Run `git status --short` and inspect the current tree. Never discard or overwrite existing user changes.
2. Read `README.md`, `docs/TESTING.md`, `docs/mvp/PROGRESS.md` (current state) and, as relevant to the task, `docs/mvp/SPEC.md`, `docs/mvp/DOD.md`, `docs/mvp/DECISIONS.md`, `docs/mvp/ENVIRONMENT.md` and `docs/mvp/LOCAL_DEVELOPMENT.md`.
3. Read only the UC/API sections and demo source files relevant to the assigned task. `USE_CASES.txt`, `API.md` and the frozen demo are references, not permission to rewrite unrelated behavior.
4. Confirm the exact task (one bug report, one feedback item or one unchecked DoD item) and how it will be verified. Keep one task per run. **Single-branch workflow (owner decision 2026-11-29):** commit focused changes directly on `main`; every push deploys the tester site. Push only after the checks in §3 are green. Name the bug/UC/SYS IDs in the commit message.
5. Check current official Next.js, Supabase, Hono, Vercel and Resend documentation before framework/service integration. Pin dependencies and record consequential documentation differences in `DECISIONS.md`.

## 2. Non-negotiable boundaries

- Product: `apps/web` (Next.js + TypeScript). API: `packages/api` (Hono + TypeScript). Shared product/API rules: `packages/shared`.
- Demo: `apps/demo` is the moved Vite prototype and is frozen. Do not add product features, API changes, shared imports or refactors to it.
- Preserve retained routes, UI copy, translations and behavior unless SPEC explicitly changes them.
- Do not add/remove scope, introduce another framework/service, weaken security or change public contracts without recording the decision; scope changes require owner approval first.
- Browser code never reads the DB or uses the service-role key. Protected API routes enforce role and ownership; Next redirects are only UX.
- Never commit secrets or real personal data (tester emails included). Do not create billable resources, change hosted settings (Vercel, Supabase, Resend) or set up a separate production environment without owner approval.
- Development and all automated tests work entirely locally without cloud credentials (Supabase CLI Postgres/Auth/Storage, Mailpit, deterministic seeds). Never point local tests, resets or seeds at the hosted staging/tester database; inspect hosted data read-only unless the owner asks for a change.
- Keep `dev:bootstrap`, local-only reset/seed guards, redacted request logs/traces, downloadable tester diagnostic reports and local Prometheus/Grafana metrics working as local development evolves. Never point local reset/seed scripts at shared or production data.
- Do not replace required real DB/Storage integration tests with mocks. Email is doubled only at the documented `EmailSender` boundary.
- Do not delete, skip or weaken tests, lower coverage, suppress TypeScript/ESLint errors or use `@ts-ignore`/`any` to silence a design problem.

## 3. Implementation loop

For the assigned task:

1. **Baseline:** run the smallest relevant existing checks. If they fail before the change, stop and report rather than masking the failure.
2. **Implement vertically:** schema/contract → service/route → UI where applicable → tests. Keep the diff focused.
3. **Verify:** run relevant tests plus the required root checks once they exist:
   - `npm run lint`
   - `npm run typecheck`
   - `npm run build`
   - `npm run build:demo`
   - the relevant `test:unit`, `test:integration`, `test:component` and/or `test:e2e` scripts
4. Add/adjust tests for success, validation, authorization and failure paths as required by `DOD.md`; integration tests use local Supabase.
5. Update `.env.example` files and `docs/mvp/ENVIRONMENT.md` when configuration changes. Apply schema changes only through migrations.
6. Tick a DoD checkbox only after its evidence exists. Do not tick a milestone or acceptance scenario merely because code was written.
7. Review `git diff --check`, `git diff` and `git status --short`. Record deviations in `docs/mvp/DECISIONS.md` (newest entries first). For a tester bug, first add a test that reproduces it, then fix it. Push to `main` and confirm the deployment is healthy (`/api/health`).

## 4. Stop and ask instead of guessing

Stop with a concise report when:

- the requested task is ambiguous or changes scope;
- required credentials, accounts, legal/business details or owner approval are missing for an external task (missing cloud credentials never justify mocking or skipping local work);
- a tester report cannot be reproduced locally and the matching server logs are gone;
- a migration could destroy data or production rollout is unsafe;
- current service documentation makes the specified approach invalid;
- verification cannot be run or remains red. For a reproducible product failure, attach or request the sanitized diagnostic JSON and its trace/request IDs rather than pasting secrets or raw personal data.

Local development can proceed with draft legal pages and the 50 MB/event default. Public launch still requires legal review and production configuration.

## 5. Response format

Report only: what changed, files touched, commands/tests actually run and their results, DoD items evidenced, and remaining blockers/deviations. Never claim a deploy, email, OAuth flow, mobile check or external integration was verified without running it.

## 6. Task prompt for the testing phase

Use a separate session per bug or feedback item:

> Fix this tester report: <what happened, page, steps, device, time of the error>. Follow `AGENTS.md`; read `docs/TESTING.md` and the relevant SPEC section first. Reproduce it with a failing test (unit, component, integration or E2E), make the smallest fix, run the checks in AGENTS.md §3, commit on `main` with the report reference, push, and confirm the deployment is healthy. If the report is a scope change rather than a bug, stop and report it for the owner's decision.
