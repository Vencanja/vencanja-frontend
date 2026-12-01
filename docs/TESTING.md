# Testing phase

The MVP is deployed for testers. This page is for testers (what to try, how to report) and for whoever turns reports into fixes.

## Where

- **Tester site:** https://uspomena-kohl.vercel.app. It deploys from `main` on every push and uses the **staging** database: test data only, it can be reset.
- Languages: Serbian (default), English, Russian. Switch on the landing page or any guest page.

## Getting an account

1. Open the site → **Napravi nalog** (Create account), enter an email and a password (at least 8 characters), accept the terms.
2. While no email domain is verified (see "Known limits"), email confirmation is switched off on staging, so you go straight to onboarding. If you still land on "check your email", ask the owner to confirm your account (see `docs/RUNBOOK.md`).
3. Finish onboarding (wedding or celebration, names, date, city, phone).

## What to test

Use a phone for the guest side; it is the main device for guests.

| Area | Try |
|---|---|
| Organizer | Dashboard; guests (add, edit, delete, import a list, copy the personal link, WhatsApp/Viber share); invitation look (11 templates, colour, texts, schedule); settings (photo rules, gallery opening, language, password, phone); account deletion. |
| Guest invitation | Open a personal link (`/i/…`): envelope, schedule, map, RSVP with companions, change the answer, leave an email for "photos are ready". |
| Photos | Upload from the personal link and the QR link (`/w/<slug>/upload`): several photos, camera and gallery, bad connection. Organizer approves/hides/deletes, downloads all photos as ZIP. Big album: wall, per guest, slideshow on a TV. Gallery for guests (`/i/…/galerija`, `/w/<slug>/galerija`). |
| Notifications | Open the gallery, then "Notify guests" on the dashboard (see "Known limits" about email). |
| Admin | Superadmin only (`/admin`): accounts list, create account, edit retention/storage limit, reset password, deactivate, delete. |
| Languages | Every page in sr/en/ru; wedding vs. celebration wording. |

## How to report a problem

One report per problem. Include:

1. **What you did** (steps), **what you expected**, **what happened**.
2. **Page address** and **device/browser** (e.g. iPhone 15, Safari).
3. A **screenshot** if the problem is visual.
4. For errors: the **exact time** (to the minute) and the error text. Server logs are kept for only one hour, so report errors right away; the time lets us find the exact request.

Tag the report as **Bug** (something is broken), **Feedback** (works, but confusing or could be better) or **Idea** (something new). Ideas and feedback that change scope go to the owner first.

## Known limits on the tester site

- **Email:** Resend runs in test mode until a domain is verified, so emails ("photos are ready", password reset, email change) reach only the Resend account owner's address. Other testers will not receive emails.
- **Retention:** event data is deleted automatically 3 months after the event date (one warning email 30 days before). A daily job runs at 01:00 UTC.
- **Storage:** 50 MB of photos per event by default; the superadmin can raise it per account.
- **Legal pages** are drafts with placeholders.
- **Analytics:** anonymous, cookieless Vercel Web Analytics is on.

## From report to fix (for developers and agents)

1. Reproduce locally (`npm run dev:bootstrap`, then `npm run dev`). For a server error, look up the request in Vercel runtime logs by time and path (Hobby keeps only 1 hour); each log line has `requestId`/`traceId`. Product pages do not show a copyable error ID yet (only the local `/dev/diagnostics` page does).
2. Write a failing test first (unit, component, integration or E2E, whichever is closest to the bug).
3. Fix, run the checks from `AGENTS.md` §3, commit on `main` naming the report, push.
4. Check the deployment (`/api/health` → `ok`) and ask the tester to retry.
5. Record behaviour changes in `docs/mvp/DECISIONS.md`; anything that changes scope waits for the owner.
