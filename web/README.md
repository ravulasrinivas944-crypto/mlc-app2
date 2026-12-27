# MLC Connect – app v2

Vite + React + TypeScript rebuild of the app in the repo root.

- `npm run demo` – run locally with an in-memory demo backend (no real data, signed in as admin)
- `npm test` – unit and sync tests (search, families, UUID ids, delta sync, offline queue, start without signal)
- `npm run build` – production build to `dist/` (published as the live site by the Pages workflow; the APK loads that site)

## How sync works (`src/sync/store.ts`)
- Opens instantly from the copy saved on the phone (IndexedDB `mlc-v2`).
- Downloads only members changed since the last sync, using a `(updated_at, id)` cursor, plus removals from
  `member_deletions`. Full download on first use or when the saved copy is older than 3 days.
  Needs `supabase/sync-v2.sql`; without it the app falls back to a full download.
- Edits show immediately and go into an outbox saved on the phone; the outbox is sent in order when online.

## How it opens without signal
- `public/sw.js` keeps the newest complete version of the app on the phone.
- The saved login (`src/sync/login.ts`) and the saved list open the app at once; the server is asked afterwards.
  Only a login the server refuses leads to the login page. A failed update is tried again by itself.

## Structure
- `src/lib` – types, text/phone helpers, search, families, CSV
- `src/sync` – IndexedDB, sync engine, merge/outbox helpers
- `src/nav` – history-based navigation (Android back, gestures)
- `src/ui` – design-system parts: icons, badges, skeletons, dialogs/sheets/toasts
- `src/screens` – Home, lists, member page, form, messages, settings, reports, team admin
- `src/styles/tokens.css` – colours, type scale, spacing, radius, dark mode
