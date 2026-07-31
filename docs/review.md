# Code Review — 2026-07-31

## Scope & method

Independent review at current `HEAD` (`c0c4b60`). The application code (`backend/app/`, `frontend/src/`) has not changed since the 2026-07-13 review (`git diff 23688ed HEAD -- backend frontend` is empty) — this pass re-verifies each prior finding directly against source rather than trusting the previous writeup, and checks whether anything in the surrounding world (dependencies, advisories) has moved. Read every backend module (`ai.py`, `auth.py`, `board.py`, `db.py`, `main.py`, `models.py`) and the frontend auth/persistence/AI layer (`Workspace`, `ChatSidebar`, `KanbanColumn`, `KanbanCard`, `api.ts`, `kanban.ts`). Verified behavior by running `uv run pytest` (20/20 pass), `npm run lint` (clean), `npx vitest run` (16/16 pass), `npm run test:e2e` (6/6 pass), and `npm audit`.

**Baseline health**: still excellent — all suites green, no regressions in application code. The seven findings from the 2026-07-13 review are **all still open** (expected, since nothing has changed); one new item has appeared since then, driven entirely by newly published advisories against already-installed packages, not by any code change.

## Findings

| # | Severity | Area | Summary | Status |
|---|----------|------|---------|--------|
| 1 | High | Dependencies | `next`/`postcss`/`sharp` carry newly disclosed high-severity CVEs with no non-breaking fix available yet; the eslint-chain portion has been fixed | **New — partially fixed** |
| 2 | Medium | Security / cost | `GET /api/ai/health` is unauthenticated but triggers a paid OpenRouter call | Open (07-13 #1) |
| 3 | Medium | Data integrity | AI/PUT board is validated for shape only — a referentially broken board gets persisted and blank-screens the frontend | Open (07-13 #2) |
| 4 | Medium | UX / data loss | Board save failures are silent; a dead session means edits quietly stop persisting | Open (07-13 #3) |
| 5 | Low | Concurrency | Chat response can overwrite manual board edits made while the AI call was in flight | Open (07-13 #4) |
| 6 | Low | Efficiency | Column rename issues a `PUT /api/board` per keystroke | Open (07-13 #5) |
| 7 | Low | Security hygiene | Unsalted SHA-256 password hash; upstream exception text echoed to clients | Open (07-13 #6) |
| 8 | Low | Resource hygiene | `db.py` connections are committed but never closed | Open (07-13 #7) |

---

### 1. Dependency vulnerabilities: `next`/`postcss`/`sharp` have no non-breaking fix yet (High — new, partially fixed)

`npm audit` in `frontend/` had regressed to **20 high-severity vulnerabilities**, up from the 2 moderate/dev-only findings noted on 07-13, with nothing in `package.json` changed to cause it — these were newly published advisories against packages already pinned in this repo. **`npm audit fix` (no `--force`) has now been run**, bumping the `eslint`/`typescript-eslint`/`brace-expansion`/`glob`/`minimatch` dev-tooling chain to patched versions and reducing the count to **15**. `npm run lint`, `npx vitest run`, and `npm run test:e2e` all still pass (20/16/6 green) — no regression from the fix.

The remaining 15 are all in one cluster that did **not** resolve:

- **`next`** (bumped to `16.2.12`, the current latest release, via the fix — was `16.2.10`): still carries 9 advisories, including SSRF in Server Actions on custom servers (`GHSA-89xv-2m56-2m9x`), SSRF via attacker-controlled rewrite destination hostname (`GHSA-p9j2-gv94-2wf4`), and unauthenticated disclosure of internal Server Function endpoints (`GHSA-955p-x3mx-jcvp`). This app runs `next` in production (static export served by FastAPI) and in dev (`next dev` proxying to :8000), so this is live surface, not dev tooling.
- **`postcss` `8.4.31`** and **`sharp` `0.34.5`**: both are pinned *internally* by `next` itself (not top-level deps), so they can't be bumped independently of a `next` release.

Correction to the initial assessment in this review: I'd read the `--dry-run` output as implying a same-range patch would clear these; running it for real showed otherwise. `npm view next dist-tags.latest` confirms `16.2.12` — already installed — is the newest release, so Next.js upstream has not yet shipped a version with patched `postcss`/`sharp`. `npm audit fix --force` would downgrade to `next@9.3.3` (pre-App-Router, years old) to satisfy the advisory ranges — not a real option for this codebase.

**Action**: no action available right now beyond what's been applied. Track upstream `next` releases and re-run `npm audit` periodically (e.g. before each deploy); apply the next `16.2.x`/`16.3.x` patch as soon as one addresses these three.

### 2. Unauthenticated AI health check spends money (Medium)

`backend/app/ai.py:43-55` — `GET /api/ai/health` still has no `Depends(current_user)`, while every other data endpoint (`/board`, `/chat`, `/me`) requires a session. Each hit makes a real OpenRouter completion; on any host with the port reachable, this is a free-standing way to burn API credits with no credentials.

**Action**: add `user_id: int = Depends(current_user)` to `ai_health`, matching `/chat`.

### 3. Board integrity is enforced by prompt, not by code (Medium)

`BoardData`/`AiChatResult` (`backend/app/models.py:18-37`) still validate shape only. Nothing checks that every `cardIds` entry exists in `cards`, or that every card appears in exactly one column — the system prompt (`ai.py:21-25`) asks the model nicely, but a plausible LLM mistake on a multi-constraint JSON edit is persisted server-side (`ai.py:79-80`) and returned to a frontend that assumes referential integrity (`board.cards[cardId]` dereferences would break on a dangling id). Once saved, reload doesn't recover — the row itself is broken.

**Action**: add a `model_validator` to `BoardData` asserting (a) every `cardIds` entry exists in `cards`, (b) every card id appears in exactly one column. Reuse it for both `/chat` (fail → existing 502 path, board untouched) and `PUT /board` (fail → 422).

### 4. Silent save failures (Medium)

`frontend/src/components/Workspace.tsx:34-37` still only logs save failures to the console:

```tsx
const handleBoardChange = (next: BoardData) => {
  setBoard(next);
  saveBoard(next).catch((err) => console.error("Failed to save board:", err));
};
```

Sessions are an in-memory dict (`auth.py:11`) — a backend restart invalidates every cookie. The board stays fully interactive after that (every drag/rename/add "works" locally) while every `PUT /api/board` 401s silently. Nothing in the UI signals unsaved state, and a reload loses everything since the restart.

**Action**: surface save failures — a small "Couldn't save — sign in again" banner is enough; on a 401 specifically, flip `Workspace` to `signedOut` before more work accumulates.

### 5. Chat can revert concurrent manual edits (Low)

`POST /api/chat` reads the board at request start (`ai.py:61`) and persists the AI's full response board (`ai.py:79-80`) once it returns, seconds later. Any manual edit made while "Thinking..." is showing gets silently reverted when the chat response lands and replaces client state (`ChatSidebar.tsx:39-41`). Documented as an accepted MVP trade-off (whole-document last-writer-wins per `docs/DATABASE.md`), low real-world likelihood at single-user scope.

**Action (optional)**: treat the board as read-only while a chat request is pending — cheapest mitigation, no server-side merge needed at this stage.

### 6. Rename PUTs on every keystroke (Low)

`KanbanColumn.tsx:44` still calls `onRename` per keystroke, and `Workspace.handleBoardChange` fires a full `PUT /api/board` each time — a 20-character rename is ~20 sequential full-document writes, with no ordering guarantee on the responses.

**Action**: commit on blur (local state while typing) or debounce `saveBoard`.

### 7. Password hashing and error passthrough (Low)

- `db.py:65-66` — bare SHA-256, no salt/KDF. Fine for the single hardcoded demo credential; flag only so it isn't copied forward if real user-supplied credentials are ever added (switch to `scrypt`/`argon2` then).
- `ai.py:54` and `ai.py:73` still interpolate the raw upstream exception into the client-facing 502 detail, which can leak request ids/response bodies from the OpenAI SDK. Useful for this MVP's debugging; trim to a generic message plus server-side log before any non-local deployment.

### 8. SQLite connections leak until GC (Low)

Every `db.py` helper still uses `with connect() as conn:` — this scopes the *transaction*, not the connection lifetime, so connections are only reclaimed by GC. Benign at this scale under CPython refcounting, but worth the one-line fix.

**Action**: wrap with `contextlib.closing(connect())`.

## What's still notably good

- **Contract discipline holds**: board JSON shape is identical across TS types, Pydantic models, the stored document, and the AI Structured Outputs schema (including `cardIds` casing) — unchanged and still correct.
- **Drag-handle fix verified in place**: `KanbanCard.tsx:32-41` isolates `{...listeners}` to a dedicated grip button; the "Remove" button sits outside the draggable region — confirmed by direct read, not just prior report.
- **Test design remains solid**: backend AI tests mock at the client boundary (no key needed), e2e boots both servers against a throwaway DB and covers the real login → edit → reload → persist → chat loop end to end.
- **`Workspace` state machine** is still minimal and correct: `loading → signedOut | ready`, with fetch failures degrading to the login screen rather than a broken board.

## Info: accepted MVP trade-offs (unchanged)

- In-memory sessions (`auth.py:11`): restart logs everyone out, tokens never expire, dict grows per login. Fine for one user; cookie lacks `secure`/`max-age` (irrelevant over localhost HTTP).
- Docker container runs as root, uvicorn binds `0.0.0.0` — standard for a local demo image, revisit alongside findings 2 and 7 with any real deployment.
- Chat cost profile: each turn resends the full board plus full history — fine at current board size.

## Priority for next pass

Finding 1's fixable portion is done; the `next`/`postcss`/`sharp` cluster is blocked on an upstream release, not on action here. Of the carried-over findings, **2 and 3** (unauthenticated paid endpoint, unenforced board integrity) are the ones that turn from "Medium at MVP stage" into real incidents the moment this deploys anywhere beyond localhost — those are the next things worth fixing in code.
