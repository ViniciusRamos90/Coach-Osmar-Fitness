> [!IMPORTANT]
> Development moved off Lovable (2026-11-30) and now happens locally with Claude Code.
> The GitHub repo may still be linked to the old Lovable project: never rewrite
> published git history (force push, rebase/amend/squash of pushed commits), and keep
> pushed branches in a working state. Reply to the user in Portuguese (pt-BR).

## Quality gate (always)
- `docs/ajustes-validados.md` lists every adjustment the user approved and the test that protects it. Never regress them.
- Before handing over or committing any change: run `bun run validar` (Chrome + advanced scenarios); before a release run `bun run validar:matriz` (also Safari/WebKit, Firefox and 5 device sizes) (types + unit + all browser flows) or ask the `guardiao` agent (`.claude/agents/guardiao.md`). A git pre-commit hook (`.githooks/`, `core.hooksPath`) blocks commits on type or unit-test failures.
- When the user approves a new adjustment, add a line to `docs/ajustes-validados.md` and a test for it in the same change.

## Product rules
- 100% mobile-first. The current app is the student view; the coach panel (`/admin`) is desktop-first but must also work on a phone. Context and decisions: `docs/contexto.md`.
- Accounts (owner, coach, student) and cloud data use Supabase (`src/lib/account.ts`, `src/lib/sync.ts`); login is on when `VITE_LOGIN_PAINEL=1` (set by `scripts/publicar.mjs`), off in local dev. Billing/financeiro is out of scope until a future build.

## Project rules
- App data (profile, workouts, measurements) lives on the device: `src/lib/store.tsx` keeps the same API for screens and persists optimistically through `src/lib/db.ts` (the only data access layer, localStorage for now), reloading on error — screens never touch storage directly. Swap `db.ts` for database calls in the backend phase.
- Derived values (current weight, attendance, chart series, insights) are computed in `src/lib/calc.ts`, never stored — keeps all screens consistent.
- Create/edit forms for workouts and measurements open via the store's `openForm` and render once in `FormHost`, so any screen can trigger them.
- tsconfig has `exactOptionalPropertyTypes` and `noPropertyAccessFromIndexSignature` off to keep form/state code simple.
- The AI plan (`/plano-ia`, `training-plan.*.ts`) depends on the Lovable AI Gateway and is hidden from navigation until the backend phase; keep AI calls server-side in `*.server.ts` behind `*.functions.ts` when it returns.
- Invites are link-only (user decision, 2026-12-02): the coach shares or copies the link and sends it however they like. The app sends no invite e-mail.
- Installable app (PWA, no app stores — user decision 2026-12-04): `public/manifest.webmanifest`, icons in `public/icons/`, `public/sw.js` (registered only in production by `src/lib/install.ts`). The service worker is network-first for pages, caches only same-origin `/assets/`, `/media/`, `/icons/`; it must never cache Supabase or other origins. Bump the cache names in `sw.js` if its caching rules change.
- The student onboarding (questionnaire) runs once, at sign-up; there is no "redo" button. Students arrive through the coach's invite link `/convite?nome=…&email=…` (`src/lib/local/invite.ts`); student e-mail is required in `/admin`.
- The device stays the source for screens (offline-first); `sync.ts` compares it with what was already sent, pushes the difference and pulls the rest. Access rules live in `supabase/migrations` and are tested by `scripts/banco/regras.mjs`.
- Supabase MCP (`.mcp.json`, user decision 2026-12-05): scoped to this project only, read + apply. Every database change is a new file in `supabase/migrations`, passes `scripts/banco/regras.mjs`, is shown to the user as SQL and applied with `apply_migration` only after approval. `execute_sql` is for reading only. Never delete data or drop tables/columns without explicit approval.
- The coach builds plans in `/admin` (no student-side routine editor): a plan is a `Routine` with sessions A/B/C and rest from `REST_OPTIONS` (30/60/90/120 s). No fixed weekdays (user decision 2026-12-05): the student does any session on any day; legacy `weekdays` values are kept in data but ignored. "Meu Treino" shows `studentPlan()` — the active routine whose `studentId` is the device student (`LOCAL_STUDENT_ID`; legacy routines without it count as theirs) — with a "Próximo treino" card from `nextSession()` (the one after the last completed, A→B→C); the week calendar shows only what was trained.
- Fase 1 local data (routines, catalog, sessions, prefs, students) lives in IndexedDB via Dexie in `src/lib/local/`; pure logic in `routines.ts` is unit-tested — offline-first, no account needed.
- The licensed exercise library (1,111 items, ids lib-NNNN) is generated into `src/lib/local/library-data.ts`/`library-media.ts` from the user JSON; GIFs are CDN asset pointers in `src/assets/library/`. The library lives in code (`baseLibrary()` in `db.ts`), NOT in IndexedDB — copying it there froze Safari/iPhone ~18 s on first open. Only user changes (favorites, edited metadata) are stored, in the `exerciseOverrides` table, merged by `mergeOverrides()`.
- Image resolution for exercises goes through `resolveVisual` in `src/lib/local/exercise-media.ts` (manifest keyed by exercise id, review status defaults to pending) — one place to change images.
- Tooling: use `bun` (`bun run dev`, `bun run test`); `npx` resolves the wrong binaries here.
