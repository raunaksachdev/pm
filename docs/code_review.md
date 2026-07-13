# Code Review — 2026-07-13

## Scope & method

Review of the new code landed since the last review (`ae223d6`), primarily commit `23688ed` ("Adding backend changes"): the entire FastAPI backend (`backend/app/`), the frontend auth/persistence/AI layer (`Workspace`, `LoginForm`, `ChatSidebar`, `src/lib/api.ts`, the reworked `KanbanBoard`), Docker packaging, run scripts, and the new test suites. Read every new source, config, and test file. Verified behavior by running `uv run pytest` (20/20 pass), `npm run lint` (clean), `npm run test:unit` (16/16 pass), `npm run test:e2e` (6/6 pass — full stack: login, persistence across reload, drag, mocked-key chat), and `npm audit`.

**Baseline health**: excellent. All suites green, lint clean, no stray debug code. The backend is small and idiomatic (routers per concern, Pydantic models mirroring the frontend types, AI client mocked in tests so no key is needed). All seven findings from the 2026-07-12 review are resolved (see "Previous findings" below). Findings here are refinements appropriate to an MVP, plus two mediums worth fixing before anyone deploys this beyond localhost.

## Findings

| # | Severity | Area | Summary |
|---|----------|------|---------|
| 1 | Medium | Security / cost | `GET /api/ai/health` is unauthenticated but triggers a paid OpenRouter call |
| 2 | Medium | Data integrity | AI/PUT board is validated for shape only — a referentially broken board gets persisted and blank-screens the frontend |
| 3 | Medium | UX / data loss | Board save failures are silent; a dead session means edits quietly stop persisting |
| 4 | Low | Concurrency | Chat response can overwrite manual board edits made while the AI call was in flight |
| 5 | Low | Efficiency | Column rename issues a `PUT /api/board` per keystroke |
| 6 | Low | Security hygiene | Unsalted SHA-256 password hash; upstream exception text echoed to clients |
| 7 | Low | Resource hygiene | `db.py` connections are committed but never closed |
| — | Info | — | In-memory sessions, root Docker user, 2 moderate npm audit findings — acceptable at MVP stage |

---

### 1. Unauthenticated AI health check spends money (Medium)

`backend/app/ai.py:43-55` — `GET /api/ai/health` has no `Depends(current_user)`, and each hit makes a real OpenRouter completion. Every other data endpoint (`/board`, `/chat`, `/me`) requires a session. The Docker image binds uvicorn to `0.0.0.0:8000`, so on any shared or exposed host, anyone who can reach the port can burn API credits in a loop with no credentials.

**Action**: add `user_id: int = Depends(current_user)` to `ai_health`, matching `/chat`. The tests in `test_chat.py:50-58` would need a `signed_in` fixture instead of `client`.

### 2. Board integrity is enforced by prompt, not by code (Medium)

The system prompt (`ai.py:21-27`) instructs the model that "every id in a column's cardIds must exist in cards, and every card must appear in exactly one column" — but nothing verifies this. `AiChatResult`/`BoardData` (`models.py`) validate shape only, so a model response that, say, moves a card's id into a column but omits the card from `cards` passes Pydantic, is **persisted** by `ai.py:79-80`, and is returned to the frontend. `KanbanBoard.tsx:162` then does `board.cards[cardId]` → `undefined` → `KanbanCard` dereferences `card.id` → render crash. Because the broken board was saved server-side, reloading doesn't recover — the user is stuck until the DB row is fixed by hand. The same gap exists on `PUT /api/board`, though the frontend only sends boards it can already render.

LLMs following multi-constraint instructions on a ~60-line JSON document will get this wrong occasionally; this is the one place in the new code where a plausible AI mistake becomes durable corruption.

**Action**: add a `model_validator` to `BoardData` asserting (a) every `cardIds` entry exists in `cards`, (b) every card id appears in exactly one column. On `/chat`, a validation failure should become the existing 502 "unparseable response" path (board stays untouched); on `PUT /board` it surfaces as a normal 422. One validator covers both endpoints and the stored document.

### 3. Silent save failures (Medium)

`frontend/src/components/Workspace.tsx:34-37`:

```tsx
const handleBoardChange = (next: BoardData) => {
  setBoard(next);
  saveBoard(next).catch((err) => console.error("Failed to save board:", err));
};
```

Sessions live in an in-memory dict (`auth.py:11`), so a backend restart invalidates every cookie. A signed-in user keeps a fully interactive board — every drag, rename, add, and delete appears to work — while every `PUT /api/board` 401s into the console. On reload, all of it is gone. Nothing in the UI ever indicates unsaved state.

**Action**: on save failure, surface it — simplest fit for this codebase is a small "Couldn't save — sign in again" banner in `Workspace`, and on a 401 specifically, flip to `signedOut` so the user re-authenticates before losing more work.

### 4. Chat can revert concurrent manual edits (Low)

`POST /api/chat` reads the board at request start (`ai.py:61`), the AI call takes seconds, and a non-null result is persisted whole (`ai.py:80`). Any drag/rename/add the user makes while "Thinking..." is showing was PUT against the same document and is silently reverted when the chat lands (`ChatSidebar.tsx:39-41` replaces client state with the response board). Whole-document last-writer-wins is a deliberate MVP design (`docs/DATABASE.md`), and the single-user scope keeps real-world likelihood low — flagging so it's a known limitation, not a surprise.

**Action** (optional): cheapest mitigation is UI-side — treat the board as read-only while a chat request is pending. A server-side merge is not worth building at this stage.

### 5. Rename PUTs on every keystroke (Low)

`KanbanColumn.tsx:44` calls `onRename` per keystroke, and `Workspace.handleBoardChange` fires `saveBoard` each time — typing a 20-character column title issues ~20 sequential `PUT /api/board` requests, each rewriting the full JSON document. Harmless locally, but it's the only unthrottled network path in the app and responses can complete out of order.

**Action**: commit the rename on blur (local state while typing), or debounce `saveBoard`. Blur-commit also pairs naturally with the existing empty-title → "Untitled" blur guard.

### 6. Password hashing and error passthrough (Low)

- `db.py:65-66` hashes with bare SHA-256 — no salt, no KDF. For a single hardcoded demo credential this is fine and matches the "no over-engineering" standard; flagged only so it isn't copied into any future real-user auth. If credentials ever become user-supplied, switch to `hashlib.scrypt` or `argon2`.
- `ai.py:54` and `ai.py:73` interpolate the raw upstream exception into the client-facing 502 detail. OpenAI SDK exception strings can include request ids and upstream response bodies. Convenient for this MVP's debugging (the ChatSidebar surfaces it in the error bubble); trim it to a generic message plus server-side log before any non-local deployment.

### 7. SQLite connections leak until GC (Low)

Every `db.py` helper uses `with connect() as conn:` — but `sqlite3`'s connection context manager scopes the *transaction* (commit/rollback), not the connection, so no connection is ever closed; they're reclaimed only when the GC collects them. Benign under CPython refcounting at this scale, but it's an easy idiom fix.

**Action**: wrap with `contextlib.closing(connect())`, or add a small helper that commits and closes.

### Info: accepted MVP trade-offs

- **In-memory sessions** (`auth.py:11`): restart logs everyone out, tokens never expire, dict grows per login. Documented design; fine for one user. Cookie lacks `secure`/`max-age` — irrelevant over localhost HTTP.
- **Docker**: container runs as root and uvicorn binds `0.0.0.0`. Standard for a local demo image; revisit with any real deployment (which is when findings 1 and 6 also stop being "Low/Medium" and become blockers).
- **npm audit**: down from 14 findings (2 critical) to **2 moderate**, both in dev tooling — the prior review's action was taken.
- **Chat cost profile**: each turn resends the full board plus full history. Fine at this board size; noted in case boards grow.

## What's notably good

- **Contract discipline**: the board JSON shape is genuinely identical across the TS types, Pydantic models, stored document, and Structured Outputs schema (including `cardIds` casing), and `test_chat.py:87-109` pins the prompt/history wiring.
- **Test design**: the `FakeClient` in `test_chat.py` mocks at the client boundary so AI tests need no key; e2e boots both servers with a throwaway DB (`playwright.config.ts:16`) and covers the real login → edit → reload → persist loop.
- **Server-side persistence of AI updates** (`ai.py:79-80`): the board is saved before the response returns, so a frontend crash mid-chat can't lose an AI edit.
- **`Workspace` state machine** is minimal and correct: `loading → signedOut | ready`, with fetch failures degrading to the login screen instead of a broken board.

## Previous findings (2026-07-12 review) — all resolved

| # | Finding | Status |
|---|---------|--------|
| 1 | Drag listeners covered whole card incl. Remove button | Fixed — dedicated drag-handle button (`KanbanCard.tsx:32-41`); Remove is outside the listener region |
| 2 | Playwright artifact tracked; output dirs not ignored | Fixed — file untracked, `/test-results/` and `/playwright-report/` in `frontend/.gitignore` |
| 3 | 14 npm audit findings (2 critical) | Fixed — 2 moderate remain, dev-only |
| 4 | Plan Part 1 deliverables missing | Fixed — `frontend/`, `backend/`, `scripts/` AGENTS.md written; `docs/PLAN.md` enriched |
| 5 | Unused create-next-app SVGs | Fixed — deleted |
| 6 | Whitespace-only card title silently no-ops | Fixed — inline "Title cannot be empty." error (`NewCardForm.tsx:17-20`) |
| 7 | Column title had no empty guard | Fixed — blur reverts empty titles to "Untitled" (`KanbanColumn.tsx:45-49`) |

---

# Code Review — 2026-07-12 (archived)

## Scope & method

Full repo review at commit `ae223d6` (main). Read every source, config, and test file in `frontend/` (the only directory with real code — `backend/` and `scripts/` are one-line placeholders), plus `AGENTS.md`, `docs/PLAN.md`, and `.gitignore`. Verified behavior by running `npm install`, `npm run lint`, `npm run test:unit`, `npm run test:e2e`, `npm audit`, and inspecting `git status`/`git log` for tracked files.

**Baseline health**: lint clean, 6/6 unit tests pass, 3/3 e2e tests pass. No `console.log`, `TODO`, `any`, `@ts-ignore`, or `eslint-disable` in source. The codebase is small (~500 lines across 6 components + 1 lib module) and generally clean. Findings below are mostly refinements, not signs of a troubled codebase.

## Findings

| # | Severity | Area | Summary |
|---|----------|------|---------|
| 1 | Medium | Correctness / a11y | Drag listeners span the whole card, including the nested "Remove" button |
| 2 | Medium | Repo hygiene | Playwright test artifact committed to git; `test-results/`/`playwright-report/` not ignored |
| 3 | Medium | Dependencies | 14 `npm audit` findings (2 critical, 7 high) in dev tooling |
| 4 | Low | Process | Part 1 deliverables from `docs/PLAN.md` (enriched plan, `frontend/AGENTS.md`) not yet done |
| 5 | Low | Cleanup | Unused `create-next-app` boilerplate SVGs in `public/` |
| 6 | Low | UX correctness | Whitespace-only card title silently no-ops on submit |
| 7 | Low | Data integrity | Column rename has no guard against empty/whitespace titles |
| — | Info | — | Board state is in-memory only (expected at this phase; see Part 7 of the plan) |

---

### 1. Drag listeners cover the whole card, including the delete button (Medium)

`frontend/src/components/KanbanCard.tsx:20-31` spreads `{...attributes}` and `{...listeners}` from `useSortable` onto the outer `<article>`, which also contains the "Remove" `<button>`:

```tsx
<article ref={setNodeRef} style={style} {...attributes} {...listeners} ...>
  ...
  <button onClick={() => onDelete(card.id)} ...>Remove</button>
</article>
```

Two consequences:
- **Accessibility**: `attributes` includes `role="button"` and `tabIndex` from dnd-kit, so the article is itself a focusable/interactive element that *contains* a real `<button>`. Nested interactive controls are a standard a11y anti-pattern (confusing for screen readers and keyboard users, since there are two overlapping "clickable" regions).
- **Pointer conflict risk**: every pointer-down anywhere on the card — including on the Remove button — is captured by the sortable pointer sensor before it reaches the button's own click handler. The current `activationConstraint: { distance: 6 }` in `KanbanBoard.tsx:24` masks this for a clean click, but it's fragile (touch devices, trackpad jitter, or a future keyboard/keyboard-sensor addition would surface it), and none of the existing tests (unit or e2e) exercise a drag-then-click-delete sequence, so a regression here wouldn't be caught.

**Action**: give the card an explicit drag handle (small grip icon/area) that receives `{...listeners}`, and keep the Remove button outside the draggable listener region — or at minimum add `onPointerDown={(e) => e.stopPropagation()}` to the Remove button.

### 2. Playwright artifact committed to git; output dirs not ignored (Medium)

`frontend/test-results/.last-run.json` is tracked in git (added in the initial commit — confirmed via `git log -- frontend/test-results/.last-run.json`). `frontend/.gitignore` covers `/node_modules`, `/.next`, `/coverage`, `.env*`, etc., but has no entry for `test-results/` or `playwright-report/`. `playwright.config.ts:9` sets `trace: "retain-on-failure"`, so any local failing run will generate trace `.zip` files in `test-results/` that are one `git add .` away from being committed.

**Action**:
```bash
git rm --cached frontend/test-results/.last-run.json
```
and add to `frontend/.gitignore`:
```
/test-results/
/playwright-report/
```

### 3. Dependency vulnerabilities (Medium)

`npm audit` in `frontend/` reports **14 vulnerabilities: 2 critical, 7 high, 4 moderate, 1 low**, concentrated in the test/build toolchain: `vitest` (critical — arbitrary file read/execute when the Vitest UI server is listening), `vite`, `rollup`, `ws`, `postcss`, `picomatch`. These are devDependencies, not shipped in the production bundle, but `vite`'s dev-server path-traversal/arbitrary-file-read advisories are relevant if `next dev`/`vitest --ui` is ever bound to a non-localhost interface (e.g. inside the eventual Docker container during development).

**Action**: run `npm audit fix` (non-breaking fixes) now; evaluate `npm audit fix --force` for the `vitest`/`vite` major bump separately (re-run `npm run test:all` after, since it may pull in `next@16.2.10`).

### 4. Plan Part 1 deliverables outstanding (Low / process)

`docs/PLAN.md` Part 1 calls for the plan to be "enriched" into a per-part checklist with tests/success criteria, a `frontend/AGENTS.md` describing the existing frontend code, and user sign-off — none of these exist yet. `backend/AGENTS.md` and `scripts/AGENTS.md` are still single-line placeholders ("This file should be updated..."). Not a code defect, but worth closing out before further scaffolding (Part 2) work, since it's an explicit prerequisite in the plan itself.

### 5. Unused boilerplate assets (Low)

`frontend/public/{vercel,next,window,file,globe}.svg` are the default `create-next-app` starter assets. None are referenced anywhere in `src/` (verified via grep).

**Action**: delete the five unused SVGs.

### 6. Whitespace-only card title silently fails (Low)

`frontend/src/components/NewCardForm.tsx:13-21`: the title `<input>` has `required`, but a whitespace-only value passes HTML validation and is only caught by `formState.title.trim()` in `handleSubmit`, which just `return`s — the form stays open with no error shown, so clicking "Add card" appears to do nothing.

**Action**: trim on the input's `onChange`, or show an inline validation message when the trimmed value is empty.

### 7. Column title has no empty-string guard (Low)

`frontend/src/components/KanbanColumn.tsx:42-47` feeds every keystroke straight into `onRename` with no trim/empty check, and `KanbanBoard.tsx`'s `handleRenameColumn` applies it unconditionally. A user can clear a column title to an empty string with no fallback.

**Action**: ignore or revert-on-blur when the trimmed title is empty.

### Info: in-memory-only board state

`KanbanBoard.tsx` holds all state in a single `useState`, seeded from `initialData` in `kanban.ts` — a page refresh discards all edits. This is expected given the project is still pre-backend (Part 7 of `docs/PLAN.md` wires up persistence); no action needed now, just flagging so it isn't mistaken for a bug.

## Non-issues worth noting

- No `dangerouslySetInnerHTML` or unescaped user input anywhere — no XSS surface in current code.
- `createId()` uses `Math.random()` for card IDs; acceptable since IDs are only DOM/state keys, not security tokens.
- TypeScript config (`strict: true`) and ESLint (`eslint-config-next`) are both active and passing clean.
