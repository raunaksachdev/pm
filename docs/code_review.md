# Code Review — 2026-07-12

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
